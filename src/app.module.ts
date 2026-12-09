import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ClientModule } from './client/client.module.js';
import {
  ControllerController,
  StorageAccessGuard,
} from './controller/storage.controller.js';
import { ServiceService } from './service/storage.service.js';

@Module({
  imports: [ConfigModule.forRoot(), ClientModule],
  controllers: [AppController, ControllerController],
  providers: [AppService, ServiceService, StorageAccessGuard],
})
export class AppModule {}
