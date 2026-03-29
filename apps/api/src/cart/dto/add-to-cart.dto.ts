import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class AddToCartDto {
  @IsUUID(4)
  productId: string;

  @IsOptional()
  @IsUUID(4)
  variantId?: string;

  @IsInt()
  @Min(1)
  @Max(999)
  @Transform(({ value }: { value: unknown }) => parseInt(String(value), 10))
  quantity: number;
}
