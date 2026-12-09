import {
  BadRequestException,
  Body,
  CanActivate,
  Controller,
  Injectable,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CreateDocumentDto,
  type UploadedDocumentFile,
} from '../client/jupiter dtos/create_document.dto.js';
import { LogoutDto } from '../client/jupiter dtos/logout.dto.js';
import { CreateFolderDto } from '../client/jupiter dtos/create_folder.dto.js';
import { ServiceService } from '../service/storage.service.js';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

@Injectable()
export class StorageAccessGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  // TODO: re-enable the x-storage-api-key check (FDAL_STORAGE_API_KEY).
  canActivate(): boolean {
    return true;
  }
}

@ApiTags('Storage')
@ApiSecurity('storageApiKey')
@ApiUnauthorizedResponse({ description: 'Missing or invalid storage API key.' })
@Controller('storage')
@UseGuards(StorageAccessGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class ControllerController {
  constructor(private readonly storage: ServiceService) {}

  @Post('login')
  @ApiOperation({
    summary:
      'Log in to Jupiter; the full response is printed in the server console',
  })
  @ApiCreatedResponse({
    description: 'Logged in; token is kept by the server.',
  })
  login() {
    return this.storage.signIn();
  }

  @Post('logout')
  @ApiOperation({
    summary: 'Log out of Jupiter (current session, or the given token)',
  })
  @ApiCreatedResponse({ description: 'Session ended.' })
  @ApiBadRequestResponse({ description: 'No session to log out of.' })
  logout(@Body() body: LogoutDto) {
    return this.storage.logout(body.token);
  }

  @Post('folders')
  @ApiOperation({ summary: 'Create a folder (JSON body)' })
  @ApiCreatedResponse({ description: 'Folder created.' })
  @ApiBadRequestResponse({ description: 'Invalid folder input.' })
  createFolder(@Body() body: CreateFolderDto) {
    return this.storage.createFolder(body);
  }

  @Post('documents')
  @ApiOperation({ summary: 'Upload a document (multipart/form-data)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'name'],
      properties: {
        file: { type: 'string', format: 'binary' },
        name: { type: 'string' },
        parentId: { type: 'string' },
        ext: { type: 'string' },
      },
    },
  })
  @ApiCreatedResponse({ description: 'Document created.' })
  @ApiBadRequestResponse({ description: 'Missing file or invalid fields.' })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }),
  )
  createDocument(
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Body() body: CreateDocumentDto,
  ) {
    if (!file) throw new BadRequestException('A file is required');
    return this.storage.createDocument(body, file);
  }
}
