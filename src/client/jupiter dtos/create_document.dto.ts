import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateDocumentDto {
  @ApiProperty({ example: 'Invoice 42' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ example: 'UG38' })
  @IsString()
  @IsOptional()
  parentId?: string;

  @ApiPropertyOptional({ example: '2' })
  @IsString()
  @IsOptional()
  parenttype?: string = '2';

  @ApiPropertyOptional({ example: 'UG7' })
  @IsString()
  @IsOptional()
  indexclassid?: string = 'UG7';

  @ApiPropertyOptional({
    example: 'pdf',
    description: 'Defaults to the uploaded file extension.',
  })
  @IsString()
  @IsOptional()
  ext?: string;
}

export interface UploadedDocumentFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}
