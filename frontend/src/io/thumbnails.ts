import { Player } from '@catchlight/player';
import { binary } from './api';
import { playerRuntime } from './runtime';

const W = 384;
const H = 288;
const urls = new Map<string, string>();
const listeners = new Set<(key: string) => void>();

export function onThumbnail(fn: (key: string) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function thumbnailUrl(key: string): string | undefined {
  return urls.get(key);
}

function remember(key: string, png: Blob): void {
  const old = urls.get(key);
  urls.set(key, URL.createObjectURL(png));
  if (old) URL.revokeObjectURL(old);
  for (const fn of listeners) fn(key);
}

let queue: Promise<unknown> = Promise.resolve();

function draw(bytes: ArrayBuffer): Promise<Blob | null> {
  const next = queue.then(() => drawNow(bytes));
  queue = next.catch(() => undefined);
  return next;
}

async function drawNow(bytes: ArrayBuffer): Promise<Blob | null> {
  const wasm = await playerRuntime();
  const image = await Player.snapshot(wasm, bytes, { width: W, height: H, padding: 0.12 });
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d')?.putImageData(image, 0, 0);
  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function keepFrom(key: string, source: string): Promise<void> {
  const bytes = await binary('GET', source);
  if (!bytes) return;
  const png = await draw(bytes);
  if (!png) return;
  await binary('PUT', `/api/thumbnails/${key}`, png);
  remember(key, png);
}

const asked = new Set<string>();

export async function fetchKept(key: string, makeFrom?: string): Promise<void> {
  if (urls.has(key) || asked.has(key)) return;
  asked.add(key);
  const kept = await binary('GET', `/api/thumbnails/${key}`);
  if (kept) { remember(key, new Blob([kept], { type: 'image/png' })); return; }
  if (makeFrom) await keepFrom(key, makeFrom);
}
