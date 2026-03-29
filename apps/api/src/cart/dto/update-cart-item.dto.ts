import { Transform } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class UpdateCartItemDto {
  @IsInt()
  @Min(1)
  @Max(999)
  @Transform(({ value }: { value: unknown }) => parseInt(String(value), 10))
  quantity: number;
}
