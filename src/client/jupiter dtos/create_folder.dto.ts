import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateFolderDto {
  @ApiPropertyOptional({ example: '2', description: 'Defaults to "2".' })
  @IsString()
  @IsOptional()
  itemType?: string;

  @ApiProperty({ example: 'UG1' })
  @IsString()
  @IsNotEmpty()
  parentId!: string;

  @ApiPropertyOptional({ example: '1', description: 'Defaults to "1".' })
  @IsString()
  @IsOptional()
  parentType?: string;

  @ApiPropertyOptional({ example: 'UG7', description: 'Defaults to "UG7".' })
  @IsString()
  @IsOptional()
  indexClassId?: string;

  @ApiPropertyOptional({ example: '2', description: 'Defaults to "2".' })
  @IsString()
  @IsOptional()
  ext?: string;

  @ApiProperty({ example: { 'field 1': 'AE' } })
  @IsObject()
  metaData!: Record<string, unknown>;
}
