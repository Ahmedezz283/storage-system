import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ServiceService } from '../service/storage.service.js';
import {
  ControllerController,
  StorageAccessGuard,
} from './storage.controller.js';

describe('ControllerController', () => {
  const createFolder = vi.fn().mockResolvedValue({ id: 'f1' });
  const createDocument = vi.fn().mockResolvedValue({ id: 'd1' });
  const signIn = vi.fn().mockResolvedValue({ loggedIn: true });
  const logout = vi.fn().mockResolvedValue({ loggedOut: true });
  let controller: ControllerController;

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      controllers: [ControllerController],
      providers: [
        StorageAccessGuard,
        { provide: ConfigService, useValue: new ConfigService() },
        {
          provide: ServiceService,
          useValue: { createFolder, createDocument, logout, signIn },
        },
      ],
    }).compile();
    controller = module.get(ControllerController);
  });

  it('login triggers a sign-in', async () => {
    await expect(controller.login()).resolves.toEqual({ loggedIn: true });
    expect(signIn).toHaveBeenCalled();
  });

  it('logout passes the optional token to the service', async () => {
    await controller.logout({ token: 't' });
    expect(logout).toHaveBeenCalledWith('t');
  });

  it('createFolder calls the service with the body', async () => {
    const folder = { parentId: 'UG1', metaData: { 'field 1': 'AE' } };
    await expect(controller.createFolder(folder)).resolves.toEqual({
      id: 'f1',
    });
    expect(createFolder).toHaveBeenCalledWith(folder);
  });

  it('createDocument calls the service with the body and file', async () => {
    const file = {
      buffer: Buffer.from('x'),
      originalname: 'a.pdf',
      mimetype: 'application/pdf',
    };
    await expect(
      controller.createDocument(file, { name: 'Invoice' }),
    ).resolves.toEqual({ id: 'd1' });
    expect(createDocument).toHaveBeenCalledWith({ name: 'Invoice' }, file);
  });

  it('createDocument rejects a missing file', () => {
    expect(() => controller.createDocument(undefined, { name: 'x' })).toThrow(
      BadRequestException,
    );
    expect(createDocument).not.toHaveBeenCalled();
  });
});
