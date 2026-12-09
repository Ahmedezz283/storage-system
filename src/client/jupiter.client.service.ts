import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { extname } from 'node:path';
import type {
  CreateDocumentDto,
  UploadedDocumentFile,
} from './jupiter dtos/create_document.dto.js';
import type { CreateFolderDto } from './jupiter dtos/create_folder.dto.js';

const DOCUMENT_CREATE_PATH = '/WSEnterprise/rest/document/create';
const FOLDER_CREATE_PATH = '/WSEnterprise/rest/folder/create';
const LOGIN_PATH = '/WSEnterprise/rest/oauth2/token';
const LOGOUT_PATH = '/WSEnterprise/rest/oauth2/logout';

type JupiterRequestOptions = Omit<RequestInit, 'redirect'> & {
  json?: unknown;
  form?: FormData;
  auth?: boolean;
  token?: string;
};

@Injectable()
export class ClientService {
  private readonly logger = new Logger(ClientService.name);
  private token?: string;

  constructor(private readonly config: ConfigService) {}

  async login(credentials: Record<string, unknown>) {
    const path = this.config.get<string>('JUPITER_LOGIN_PATH') ?? LOGIN_PATH;
    const query = new URLSearchParams(
      Object.entries(credentials).map(([k, v]) => [k, String(v)]),
    );
    const result = await this.request(`${path}?${query}`, {
      method: 'POST',
      auth: false,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    if (result === undefined || result === null) {
      throw new BadGatewayException('Jupiter login returned no result');
    }
    if (process.env.NODE_ENV !== 'production') {
      this.logger.log(`Jupiter login response: ${JSON.stringify(result)}`);
    }
    return result;
  }

  async getToken(): Promise<string> {
    const raw = this.config.get<string>('JUPITER_LOGIN_JSON');
    if (!raw) {
      throw new ServiceUnavailableException(
        'Jupiter login credentials are not configured',
      );
    }
    let credentials: Record<string, unknown>;
    try {
      credentials = JSON.parse(raw);
    } catch {
      throw new ServiceUnavailableException(
        'JUPITER_LOGIN_JSON is not valid JSON',
      );
    }

    const clientId = this.config.get<string>('JUPITER_CLIENT_ID');
    const result = await this.login({
      grant_type: 'password',
      ...(clientId ? { client_id: clientId } : {}),
      ...credentials,
    });
    const field =
      this.config.get<string>('JUPITER_LOGIN_TOKEN_FIELD') ?? 'access_token';
    const token = field
      .split('.')
      .reduce<unknown>(
        (value, key) =>
          value && typeof value === 'object'
            ? (value as Record<string, unknown>)[key]
            : undefined,
        result,
      );
    if (typeof token !== 'string' || !token) {
      throw new BadGatewayException('Jupiter login returned no access token');
    }
    return token;
  }

  async signIn() {
    this.token = await this.getToken();
    return { loggedIn: true };
  }

  async logout(token?: string) {
    const current = token ?? this.token;
    if (!current) {
      throw new BadRequestException(
        'No active Jupiter session in this app; pass the token to log out',
      );
    }
    const path = this.config.get<string>('JUPITER_LOGOUT_PATH') ?? LOGOUT_PATH;
    await this.request(path, { method: 'POST', token: current });
    if (current === this.token) this.token = undefined;
    return { loggedOut: true };
  }

  async createFolder(input: CreateFolderDto) {
    return this.request(FOLDER_CREATE_PATH, {
      method: 'POST',
      json: {
        itemType: '2',
        parentType: '1',
        indexClassId: 'UG7',
        ext: '2',
        ...input,
      },
    });
  }

  async createDocument(input: CreateDocumentDto, file: UploadedDocumentFile) {
    const form = new FormData();
    const { ext, ...fields } = input;
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) form.append(key, value);
    }
    form.append('ext', ext ?? extname(file.originalname).slice(1));
    form.append(
      'filestream',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      file.originalname,
    );
    return this.request(DOCUMENT_CREATE_PATH, { method: 'POST', form });
  }

  private async request(
    path: string,
    options: JupiterRequestOptions,
    retried = false,
  ): Promise<unknown> {
    const baseUrl = this.config.get<string>('JUPITER_BASE_URL');
    if (!baseUrl) {
      throw new ServiceUnavailableException(
        'Jupiter base URL is not configured',
      );
    }
    const url = new URL(path, baseUrl);
    const { json, form, auth = true, token, ...requestOptions } = options;
    const headers = new Headers(requestOptions.headers);
    headers.set(
      'x-storage-api-key',
      this.config.get<string>('FDAL_STORAGE_API_KEY') ?? '',
    );
    if (auth) {
      if (!token) this.token ??= await this.getToken();
      headers.set('Authorization', `Bearer ${token ?? this.token}`);
    }
    if (json) {
      headers.set('Content-Type', 'application/json');
      requestOptions.body = JSON.stringify(json);
    } else if (form) {
      requestOptions.body = form;
    }
    const response = await fetch(url.toString(), {
      ...requestOptions,
      headers,
      redirect: 'manual',
    });
    if (response.status === 401 && auth && !token && !retried) {
      this.token = undefined;
      return this.request(path, options, true);
    }
    if (!response.ok) {
      if (response.status === 502) {
        throw new BadGatewayException('Jupiter service is unavailable');
      } else if (response.status === 504) {
        throw new GatewayTimeoutException('Jupiter service timed out');
      } else {
        const text = await response.text();
        throw new Error(
          `Jupiter request failed with status ${response.status}: ${text}`,
        );
      }
    }
    const text = await response.text();
    return text ? JSON.parse(text) : undefined;
  }
}
