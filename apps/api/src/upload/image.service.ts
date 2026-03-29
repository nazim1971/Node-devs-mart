import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';

import type { MultipartFile } from '@fastify/multipart';
import {
  Injectable,
  Logger,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

@Injectable()
export class ImageService {
  private readonly logger = new Logger(ImageService.name);
  private readonly provider: string;

  constructor(private readonly config: ConfigService) {
    this.provider = this.config.get<string>('STORAGE_PROVIDER', 'local');
  }

  /**
   * Validates, buffers, and stores an uploaded image file.
   * Returns the public URL (path for local, full URL for S3/Cloudinary).
   */
  async upload(part: MultipartFile, folder = 'general'): Promise<string> {
    if (!ALLOWED_MIME_TYPES.has(part.mimetype)) {
      throw new UnsupportedMediaTypeException(
        `File type '${part.mimetype}' is not allowed. Accepted: JPEG, PNG, WebP, GIF.`,
      );
    }

    const buffer = await part.toBuffer();

    if (buffer.byteLength > MAX_BYTES) {
      throw new PayloadTooLargeException('Image must be smaller than 10 MB.');
    }

    const ext = path.extname(part.filename) || '.jpg';
    const fileName = `${crypto.randomUUID()}${ext}`;

    switch (this.provider) {
      case 's3':
        return this.uploadToS3(buffer, fileName, part.mimetype, folder);
      case 'cloudinary':
        return this.uploadToCloudinary(buffer, folder);
      default:
        return this.saveLocally(buffer, fileName, folder);
    }
  }

  private async saveLocally(buffer: Buffer, fileName: string, folder: string): Promise<string> {
    const uploadDir = path.join(process.cwd(), 'uploads', folder);
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, fileName), buffer);

    this.logger.debug(`Saved locally: uploads/${folder}/${fileName}`);
    return `/uploads/${folder}/${fileName}`;
  }

  private async uploadToS3(
    buffer: Buffer,
    fileName: string,
    mimeType: string,
    folder: string,
  ): Promise<string> {
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');

    const region = this.config.getOrThrow<string>('AWS_REGION');
    const bucket = this.config.getOrThrow<string>('AWS_S3_BUCKET');
    const key = `${folder}/${fileName}`;

    const client = new S3Client({ region });
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      }),
    );

    const url = `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
    this.logger.debug(`Uploaded to S3: ${url}`);
    return url;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private uploadToCloudinary(_buffer: Buffer, _folder: string): Promise<string> {
    throw new Error(
      'Cloudinary provider is not yet implemented. Use STORAGE_PROVIDER=local or s3.',
    );
  }
}
