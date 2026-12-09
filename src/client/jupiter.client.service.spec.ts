import {
  BadGatewayException,
  GatewayTimeoutException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientService } from './jupiter.client.service.js';

const DOCUMENT_URL =
  'https://jupiter.example/WSEnterprise/rest/document/create';
const FOLDER_URL = 'https://jupiter.example/WSEnterprise/rest/folder/create';

describe('ClientService', () => {
  let service: ClientService;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    service = new ClientService(
      new ConfigService({
        JUPITER_BASE_URL: 'https://jupiter.example/api/v1/',
        FDAL_STORAGE_API_KEY: 'key',
      }),
    );
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(service, 'getToken').mockResolvedValue('tok');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('createFolder posts JSON to the create endpoint', async () => {
    const folder = { parentId: 'UG1', metaData: { 'field 1': 'AE' } };
    fetchMock.mockResolvedValue(Response.json({ id: 'f1' }));

    await expect(service.createFolder(folder)).resolves.toEqual({
      id: 'f1',
    });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(FOLDER_URL);
    expect(new Headers(options?.headers).get('authorization')).toBe(
      'Bearer tok',
    );
    expect(options?.method).toBe('POST');
    expect(JSON.parse(options?.body as string)).toEqual({
      itemType: '2',
      parentId: 'UG1',
      parentType: '1',
      indexClassId: 'UG7',
      ext: '2',
      metaData: { 'field 1': 'AE' },
    });
    expect(new Headers(options?.headers).get('content-type')).toBe(
      'application/json',
    );
  });

  it('createDocument posts multipart form data with the file', async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 'd1' }));

    await expect(
      service.createDocument(
        { name: 'Invoice', parentId: 'UG38' },
        {
          buffer: Buffer.from('hello'),
          originalname: 'invoice.pdf',
          mimetype: 'application/pdf',
        },
      ),
    ).resolves.toEqual({ id: 'd1' });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(DOCUMENT_URL);
    expect(options?.method).toBe('POST');
    // fetch must generate the multipart Content-Type (with boundary) itself.
    expect(new Headers(options?.headers).has('content-type')).toBe(false);
    const form = options?.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get('name')).toBe('Invoice');
    expect(form.get('parentId')).toBe('UG38');
    expect(form.get('ext')).toBe('pdf');
    const file = form.get('filestream') as File;
    expect(file.name).toBe('invoice.pdf');
    expect(file.type).toBe('application/pdf');
    expect(await file.text()).toBe('hello');
  });

  it('logs in again and retries once on a 401', async () => {
    const getToken = vi
      .spyOn(service, 'getToken')
      .mockResolvedValueOnce('old')
      .mockResolvedValueOnce('new');
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ id: 'f1' }));

    await expect(
      service.createFolder({ parentId: 'UG1', metaData: {} }),
    ).resolves.toEqual({ id: 'f1' });
    expect(getToken).toHaveBeenCalledTimes(2);
    const second = fetchMock.mock.calls[1][1];
    expect(new Headers(second?.headers).get('authorization')).toBe(
      'Bearer new',
    );
  });

  it('maps upstream 502 and 504 to gateway exceptions', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 502 }));
    await expect(
      service.createFolder({ parentId: 'UG1', metaData: {} }),
    ).rejects.toBeInstanceOf(BadGatewayException);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 504 }));
    await expect(
      service.createFolder({ parentId: 'UG1', metaData: {} }),
    ).rejects.toBeInstanceOf(GatewayTimeoutException);
  });

  it('fails when the base URL is not configured', async () => {
    const unconfigured = new ClientService(new ConfigService({}));
    await expect(
      unconfigured.createFolder({ parentId: 'UG1', metaData: {} }),
    ).rejects.toThrow('Jupiter base URL is not configured');
  });

  describe('logout', () => {
    it('logs out the cached token and clears it', async () => {
      fetchMock.mockResolvedValue(Response.json({ id: 'f1' }));
      await service.createFolder({ parentId: 'UG1', metaData: {} });
      fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

      await expect(service.logout()).resolves.toEqual({ loggedOut: true });
      const [url, options] = fetchMock.mock.calls[1];
      expect(url).toBe(
        'https://jupiter.example/WSEnterprise/rest/oauth2/logout',
      );
      expect(options?.method).toBe('POST');
      expect(new Headers(options?.headers).get('authorization')).toBe(
        'Bearer tok',
      );

      // cache cleared: the next call logs in again
      fetchMock.mockResolvedValue(Response.json({ id: 'f2' }));
      await service.createFolder({ parentId: 'UG1', metaData: {} });
      expect(service.getToken).toHaveBeenCalledTimes(2);
    });

    it('logs out an explicit token without logging in or retrying', async () => {
      fetchMock.mockResolvedValue(new Response(null, { status: 401 }));

      await expect(service.logout('given')).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(service.getToken).not.toHaveBeenCalled();
      expect(
        new Headers(fetchMock.mock.calls[0][1]?.headers).get('authorization'),
      ).toBe('Bearer given');
    });

    it('rejects when there is no session and no token', async () => {
      await expect(service.logout()).rejects.toThrow(
        'No active Jupiter session',
      );
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('login console output', () => {
    it('logs the login response and keeps the token on signIn', async () => {
      const log = vi
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => undefined);
      const signIn = new ClientService(
        new ConfigService({
          JUPITER_BASE_URL: 'https://jupiter.example',
          JUPITER_LOGIN_JSON: '{"username":"u","password":"p"}',
        }),
      );
      fetchMock.mockResolvedValueOnce(Response.json({ access_token: 'abc' }));

      await expect(signIn.signIn()).resolves.toEqual({ loggedIn: true });
      expect(log).toHaveBeenCalledWith(
        'Jupiter login response: {"access_token":"abc"}',
      );

      // the token is cached: logout needs no argument
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
      await signIn.logout();
      expect(
        new Headers(fetchMock.mock.calls[1][1]?.headers).get('authorization'),
      ).toBe('Bearer abc');
      log.mockRestore();
    });
  });

  describe('getToken', () => {
    const loginService = (extra: Record<string, string> = {}) =>
      new ClientService(
        new ConfigService({
          JUPITER_BASE_URL: 'https://jupiter.example/api/v1/',
          JUPITER_LOGIN_PATH: '/auth/token',
          JUPITER_LOGIN_JSON:
            '{"grant_type":"password","username":"user","password":"p\\\\w&x","client_id":"cid"}',
          ...extra,
        }),
      );

    it('posts the credentials as query params and returns access_token', async () => {
      fetchMock.mockResolvedValue(Response.json({ access_token: 'abc' }));

      await expect(loginService().getToken()).resolves.toBe('abc');
      const [url, options] = fetchMock.mock.calls[0];
      const called = new URL(url as string);
      expect(called.origin + called.pathname).toBe(
        'https://jupiter.example/auth/token',
      );
      expect(Object.fromEntries(called.searchParams)).toEqual({
        grant_type: 'password',
        username: 'user',
        password: 'p\\w&x',
        client_id: 'cid',
      });
      expect(options?.method).toBe('POST');
      expect(options?.body).toBeUndefined();
      const headers = new Headers(options?.headers);
      expect(headers.get('content-type')).toBe(
        'application/x-www-form-urlencoded',
      );
      expect(headers.has('authorization')).toBe(false);
    });

    it('reads a nested token from JUPITER_LOGIN_TOKEN_FIELD', async () => {
      fetchMock.mockResolvedValue(Response.json({ session: { token: 'n' } }));

      await expect(
        loginService({ JUPITER_LOGIN_TOKEN_FIELD: 'session.token' }).getToken(),
      ).resolves.toBe('n');
    });

    it('rejects a response without the token', async () => {
      fetchMock.mockResolvedValue(Response.json({ session: {} }));

      await expect(loginService().getToken()).rejects.toThrow(
        'Jupiter login returned no access token',
      );
    });

    it('defaults the login path to the Jupiter OAuth2 token endpoint', async () => {
      fetchMock.mockResolvedValue(Response.json({ access_token: 'abc' }));
      const service = new ClientService(
        new ConfigService({
          JUPITER_BASE_URL: 'https://jupiter.example',
          JUPITER_LOGIN_JSON: '{"username":"user"}',
        }),
      );

      await service.getToken();
      expect(new URL(fetchMock.mock.calls[0][0] as string).pathname).toBe(
        '/WSEnterprise/rest/oauth2/token',
      );
    });

    it('adds grant_type and client_id when the JSON only has user and password', async () => {
      fetchMock.mockResolvedValue(Response.json({ access_token: 'abc' }));
      const service = new ClientService(
        new ConfigService({
          JUPITER_BASE_URL: 'https://jupiter.example',
          JUPITER_LOGIN_JSON: '{"username":"user","password":"pw"}',
          JUPITER_CLIENT_ID: 'cid',
        }),
      );

      await service.getToken();
      const url = new URL(fetchMock.mock.calls[0][0] as string);
      expect(Object.fromEntries(url.searchParams)).toEqual({
        grant_type: 'password',
        client_id: 'cid',
        username: 'user',
        password: 'pw',
      });
    });

    it('rejects when credentials are not configured', async () => {
      await expect(
        loginService({ JUPITER_LOGIN_JSON: '' }).getToken(),
      ).rejects.toThrow('Jupiter login credentials are not configured');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
