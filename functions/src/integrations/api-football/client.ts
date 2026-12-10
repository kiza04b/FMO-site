/**
 * Cliente da API-Football (v3) EXCLUSIVAMENTE para uso no servidor.
 *
 * - A chave é recebida por parâmetro (vinda de um segredo das Cloud Functions) e nunca é
 *   registrada em log, incluída em erros ou devolvida ao chamador.
 * - Orçamento de requisições por execução/dia e cache injetável evitam estourar a cota
 *   (plano gratuito: 100 requisições/dia, conforme a página de preços consultada em 2026-12-10).
 * - Nenhuma chamada de rede acontece nos testes: `fetchImpl` é injetável.
 */
export const API_FOOTBALL_BASE_URL = 'https://v3.football.api-sports.io';

export class ApiFootballError extends Error {
  constructor(
    readonly code: 'config' | 'budget' | 'http' | 'api' | 'rate-limit' | 'network',
    message: string,
  ) {
    super(message);
    this.name = 'ApiFootballError';
  }
}

export interface CachePort {
  get(key: string): Promise<unknown | undefined>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
}

export interface ApiFootballOptions {
  apiKey: string;
  /** Máximo de requisições REAIS (cache não conta) nesta instância. Padrão conservador. */
  maxRequests?: number;
  cache?: CachePort;
  cacheTtlSeconds?: number;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

export interface ApiEnvelope<T> {
  get: string;
  errors: unknown;
  results: number;
  paging?: { current: number; total: number };
  response: T[];
}

export class ApiFootballClient {
  private used = 0;
  private readonly max: number;
  private readonly fetchImpl: typeof fetch;
  private readonly ttl: number;
  /** Restante da cota diária informado pela API no último retorno (null = desconhecido). */
  remainingToday: number | null = null;

  constructor(private readonly opts: ApiFootballOptions) {
    if (!opts.apiKey || opts.apiKey.trim().length < 8) {
      throw new ApiFootballError('config', 'Chave da API-Football ausente (configure o segredo).');
    }
    this.max = opts.maxRequests ?? 20;
    this.ttl = opts.cacheTtlSeconds ?? 6 * 3600;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  get requestsUsed(): number {
    return this.used;
  }

  async get<T>(
    path: string,
    params: Record<string, string | number> = {},
  ): Promise<ApiEnvelope<T>> {
    const qs = Object.keys(params)
      .sort()
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`)
      .join('&');
    const url = `${this.opts.baseUrl ?? API_FOOTBALL_BASE_URL}/${path.replace(/^\//, '')}${qs ? `?${qs}` : ''}`;
    const cacheKey = `api-football:${path}?${qs}`;
    const hit = await this.opts.cache?.get(cacheKey);
    if (hit) return hit as ApiEnvelope<T>;

    if (this.used >= this.max) {
      throw new ApiFootballError(
        'budget',
        `Limite de ${this.max} requisições por execução atingido.`,
      );
    }
    if (this.remainingToday !== null && this.remainingToday <= 0) {
      throw new ApiFootballError('rate-limit', 'Cota diária da API-Football esgotada.');
    }
    this.used++;
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        headers: { 'x-apisports-key': this.opts.apiKey, accept: 'application/json' },
      });
    } catch {
      // Mensagem fixa: nunca ecoa a URL/cabeçalhos do erro original.
      throw new ApiFootballError('network', 'Falha de rede ao consultar a API-Football.');
    }
    const remaining = Number(res.headers.get('x-ratelimit-requests-remaining'));
    if (Number.isFinite(remaining) && res.headers.get('x-ratelimit-requests-remaining') !== null) {
      this.remainingToday = remaining;
    }
    if (res.status === 429)
      throw new ApiFootballError('rate-limit', 'Limite de requisições da API-Football excedido.');
    if (!res.ok) throw new ApiFootballError('http', `A API-Football respondeu HTTP ${res.status}.`);
    const body = (await res.json()) as ApiEnvelope<T>;
    // A API devolve 200 com `errors` preenchido (objeto ou lista) em caso de falha lógica.
    const errs = body.errors;
    const hasErrors = Array.isArray(errs)
      ? errs.length > 0
      : errs && typeof errs === 'object'
        ? Object.keys(errs).length > 0
        : false;
    if (hasErrors) {
      const text = Array.isArray(errs) ? errs.join('; ') : Object.values(errs as object).join('; ');
      throw new ApiFootballError('api', `Erro da API-Football: ${text}`.slice(0, 300));
    }
    await this.opts.cache?.set(cacheKey, body, this.ttl);
    return body;
  }
}
