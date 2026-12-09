import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LogoutDto {
  @ApiPropertyOptional({
    description:
      'Bearer token of the session to end. Defaults to the token this app is holding.',
  })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  token?: string;
}
