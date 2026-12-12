import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service.js';

export class HttpClientError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'HttpClientError';
  }
}

export interface GetJsonOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

@Injectable()
export class HttpClient {
  private readonly logger = new Logger(HttpClient.name);

  constructor(private readonly config: AppConfigService) {}

  async getJson<T>(url: string, options: GetJsonOptions = {}): Promise<T> {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      throw new HttpClientError(`Apenas HTTPS é permitido: ${parsed.origin}`);
    }

    const response = await fetch(parsed, {
      headers: {
        Accept: 'application/json',
        'User-Agent': this.config.get('HTTP_USER_AGENT'),
        ...options.headers,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new HttpClientError(
        `GET ${parsed.origin}${parsed.pathname} respondeu ${response.status}`,
        response.status,
      );
    }

    const body = await this.readLimited(
      response,
      options.maxBytes ?? DEFAULT_MAX_BYTES,
    );

    try {
      return JSON.parse(body) as T;
    } catch {
      this.logger.warn(`Resposta não é JSON válido: ${parsed.origin}`);
      throw new HttpClientError('Resposta inválida do servidor remoto');
    }
  }

  private async readLimited(
    response: Response,
    maxBytes: number,
  ): Promise<string> {
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > maxBytes) {
      throw new HttpClientError('Resposta excede o tamanho máximo permitido');
    }
    if (!response.body) return '';

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        throw new HttpClientError('Resposta excede o tamanho máximo permitido');
      }
      chunks.push(value);
    }

    return Buffer.concat(chunks).toString('utf8');
  }
}
