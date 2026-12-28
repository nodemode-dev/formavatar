export interface Health { ok: boolean; version?: string; started?: number; restart?: boolean }

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, message: string, code = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const TOKEN_STORE = 'formavatar-token';
const TIMEOUT_MS = 30000;
const SLOW_MS = 630000;
const SLOW = new Set(['rig.formvis', 'rig.psd', 'rig.folder', 'rig.again', 'toonity.cutout_folder', 'voice.speak', 'take.import', 'take.bake', 'take.peaks', 'toonity.switch_bake_voice']);

function waitFor(name: string, params: Record<string, unknown>): number {
  if (name === 'export.status') return TIMEOUT_MS + (Number(params.wait) || 0) * 1000;
  return SLOW.has(name) ? SLOW_MS : TIMEOUT_MS;
}
let cachedToken = '';

function keptToken(): string {
  try { return sessionStorage.getItem(TOKEN_STORE) ?? ''; } catch { return ''; }
}

function keepToken(value: string): void {
  try { sessionStorage.setItem(TOKEN_STORE, value); } catch { return; }
}

export function token(): string {
  if (cachedToken) return cachedToken;
  const holder = window as unknown as { __FORMAVATAR_TOKEN?: unknown };
  const given = holder.__FORMAVATAR_TOKEN;
  delete holder.__FORMAVATAR_TOKEN;
  if (typeof given === 'string' && given) {
    cachedToken = given;
    return cachedToken;
  }
  cachedToken = keptToken();
  return cachedToken;
}

const CLAIM = /(?:^#|&)claim=([A-Za-z0-9_-]{16,128})(?:&|$)/;

export async function claimKey(): Promise<void> {
  const found = CLAIM.exec(location.hash);
  if (!found) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  try {
    const res = await fetch('/api/window/key', { method: 'POST', headers: { 'X-FormAvatar-Claim': found[1] } });
    if (!res.ok) return;
    const body = (await res.json()) as { key?: unknown };
    if (typeof body.key === 'string' && /^[A-Za-z0-9_-]+$/.test(body.key)) {
      cachedToken = body.key;
      keepToken(body.key);
    }
  } catch {
    return;
  }
}

export function keyHeaders(): Record<string, string> {
  const tok = token();
  return tok ? { 'X-FormAvatar-Token': tok } : {};
}

export function socketUrl(path: string): string {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const tok = token();
  return `${scheme}://${location.host}${path}${tok ? `${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(tok)}` : ''}`;
}

async function failure(res: Response): Promise<ApiError> {
  let message = res.statusText || `Request failed (${res.status})`;
  let code = '';
  try {
    const data = await res.json() as { detail?: unknown; message?: unknown; code?: unknown };
    const detail = data.detail;
    if (typeof detail === 'string') message = detail;
    else if (detail && typeof detail === 'object') {
      const d = detail as { message?: unknown; code?: unknown };
      if (typeof d.message === 'string') message = d.message;
      if (typeof d.code === 'string') code = d.code;
    } else if (typeof data.message === 'string') message = data.message;
    if (typeof data.code === 'string') code = data.code;
  } catch {
    return new ApiError(res.status, message, code);
  }
  return new ApiError(res.status, message, code);
}

export async function call<T>(method: string, path: string, body?: unknown, wait = TIMEOUT_MS): Promise<T> {
  const headers: Record<string, string> = { ...keyHeaders() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), wait);
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? null : JSON.stringify(body), signal: ctl.signal });
  } catch (e) {
    throw new ApiError(0, e instanceof DOMException && e.name === 'AbortError' ? 'The engine did not answer in time' : 'The engine is not reachable');
  } finally {
    window.clearTimeout(timer);
  }
  if (!res.ok) throw await failure(res);
  if (res.status === 204) return undefined as T;
  return await res.json() as T;
}

export async function binary(method: 'GET' | 'PUT', path: string, body?: Blob): Promise<ArrayBuffer | null> {
  const headers: Record<string, string> = { ...keyHeaders() };
  if (body) headers['Content-Type'] = body.type || 'application/octet-stream';
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body ?? null, cache: 'no-store' });
  } catch {
    throw new ApiError(0, 'The engine is not reachable');
  }
  if ((res.status === 404 || res.status === 204) && method === 'GET') return null;
  if (!res.ok) throw await failure(res);
  return method === 'GET' ? await res.arrayBuffer() : null;
}

export const api = {
  health: (): Promise<Health> => call('GET', '/api/health'),
  commands: (): Promise<unknown> => call('GET', '/api/commands'),
  run: (name: string, params: Record<string, unknown> = {}): Promise<unknown> => call('POST', '/api/commands/run', { name, params }, waitFor(name, params)),
};
