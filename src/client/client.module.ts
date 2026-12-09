import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClientService } from './jupiter.client.service.js';

@Module({
  imports: [ConfigModule],
  providers: [ClientService],
  exports: [ClientService],
})
export class ClientModule {}
