import { IsNotEmpty, IsString } from 'class-validator';

export class SuperAdminRefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
