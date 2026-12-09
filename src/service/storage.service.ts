import { Injectable } from '@nestjs/common';
import type {
  CreateDocumentDto,
  UploadedDocumentFile,
} from '../client/jupiter dtos/create_document.dto.js';
import type { CreateFolderDto } from '../client/jupiter dtos/create_folder.dto.js';
import { ClientService } from '../client/jupiter.client.service.js';

@Injectable()
export class ServiceService {
  constructor(private readonly client: ClientService) {}

  createFolder(input: CreateFolderDto) {
    return this.client.createFolder(input);
  }

  signIn() {
    return this.client.signIn();
  }

  logout(token?: string) {
    return this.client.logout(token);
  }

  createDocument(input: CreateDocumentDto, file: UploadedDocumentFile) {
    return this.client.createDocument(input, file);
  }
}
