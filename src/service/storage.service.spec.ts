import { ConfigService } from '@nestjs/config';
import { ClientService } from '../client/jupiter.client.service.js';
import { ServiceService } from './storage.service.js';

describe('ServiceService', () => {
  it('delegates folder and document creation to the client', async () => {
    const client = new ClientService(new ConfigService());
    const createFolder = vi
      .spyOn(client, 'createFolder')
      .mockResolvedValue({ id: 'f1' });
    const createDocument = vi
      .spyOn(client, 'createDocument')
      .mockResolvedValue({ id: 'd1' });
    const logout = vi
      .spyOn(client, 'logout')
      .mockResolvedValue({ loggedOut: true });
    const service = new ServiceService(client);
    const folder = { parentId: 'UG1', metaData: { 'field 1': 'AE' } };
    const document = { name: 'Invoice' };
    const file = {
      buffer: Buffer.from('x'),
      originalname: 'a.pdf',
      mimetype: 'application/pdf',
    };

    await expect(service.createFolder(folder)).resolves.toEqual({ id: 'f1' });
    await expect(service.createDocument(document, file)).resolves.toEqual({
      id: 'd1',
    });
    await service.logout('t');
    expect(logout).toHaveBeenCalledWith('t');
    expect(createFolder).toHaveBeenCalledWith(folder);
    expect(createDocument).toHaveBeenCalledWith(document, file);
  });
});
