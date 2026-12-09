import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Storage API')
      .setVersion('1.0')
      .addApiKey(
        { type: 'apiKey', in: 'header', name: 'x-storage-api-key' },
        'storageApiKey',
      )
      .build();
    SwaggerModule.setup('docs', app, () =>
      SwaggerModule.createDocument(app, config),
    );
  }
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
