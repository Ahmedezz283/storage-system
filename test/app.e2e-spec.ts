import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { ServiceService } from '../src/service/storage.service.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ FDAL_STORAGE_API_KEY: 'test-key' }))
      .overrideProvider(ServiceService)
      .useValue({
        createFolder: (body: { parentId: string }) => ({
          item: { parentId: body.parentId },
        }),
        createDocument: (
          body: { name: string },
          file: { originalname: string; buffer: Buffer },
        ) => ({
          item: {
            name: body.name,
            file: file.originalname,
            size: file.buffer.length,
          },
        }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('validates and creates folders from JSON', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/storage/folders')
      .send({ parentId: 'UG1' })
      .expect(400);
    await request(server)
      .post('/storage/folders')
      .send({ parentId: 'UG1', metaData: { 'field 1': 'AE' } })
      .expect(201, { item: { parentId: 'UG1' } });
  });

  it('creates documents from multipart and requires a file', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/storage/documents')
      .field('name', 'Invoice')
      .expect(400);
    await request(server)
      .post('/storage/documents')
      .attach('file', Buffer.from('hello'), 'invoice.pdf')
      .expect(400);
    await request(server)
      .post('/storage/documents')
      .field('name', 'Invoice')
      .attach('file', Buffer.from('hello'), 'invoice.pdf')
      .expect(201, { item: { name: 'Invoice', file: 'invoice.pdf', size: 5 } });
  });

  afterEach(async () => {
    await app.close();
  });
});
