import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, IsUUID, Min, ValidateNested } from 'class-validator';

export class ImageOrderItem {
  @IsUUID()
  id!: string;

  @IsInt()
  @Min(0)
  sortOrder!: number;
}

export class UpdateProductImagesDto {
  /**
   * Full ordered list of image IDs to keep.
   * Images NOT in this list will be permanently deleted.
   */
  @IsArray()
  @ArrayMinSize(0)
  @ValidateNested({ each: true })
  @Type(() => ImageOrderItem)
  images!: ImageOrderItem[];
}
