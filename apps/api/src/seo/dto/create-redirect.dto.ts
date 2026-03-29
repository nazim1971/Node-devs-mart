import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class CreateRedirectDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  @Matches(/^\//, { message: 'fromPath must start with /' })
  fromPath: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  toPath: string;
}
