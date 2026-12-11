import { ApiError } from '../io/api';

export type Tone = 'info' | 'ok' | 'error';
export interface NoticeAction { label: string; run(): void }
export interface Notice { text: string; tone: Tone; action?: NoticeAction }

const listeners = new Set<(n: Notice) => void>();

export function onNotice(fn: (n: Notice) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function notice(text: string, tone: Tone = 'info', action?: NoticeAction): void {
  for (const fn of listeners) fn(action ? { text, tone, action } : { text, tone });
}

export function noticeError(err: unknown): void {
  notice(err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong', 'error');
}
