type Listener = (seconds: number) => void;

let now = 0;
let playing = false;
const listeners = new Set<Listener>();
const playListeners = new Set<(on: boolean) => void>();

export function time(): number {
  return now;
}

export function setTime(seconds: number): void {
  if (seconds === now) return;
  now = seconds;
  for (const fn of listeners) fn(now);
}

export function onTime(fn: Listener): void {
  listeners.add(fn);
}

export function isPlaying(): boolean {
  return playing;
}

export function setPlaying(on: boolean): void {
  if (on === playing) return;
  playing = on;
  for (const fn of playListeners) fn(on);
}

export function onPlaying(fn: (on: boolean) => void): void {
  playListeners.add(fn);
}

export function timecode(seconds: number, rate: number): string {
  const frames = Math.round(seconds * rate);
  const fps = Math.max(1, Math.round(rate));
  const f = frames % fps;
  const total = Math.floor(frames / fps);
  const s = total % 60;
  const m = Math.floor(total / 60);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${two(m)}:${two(s)}:${two(f)}`;
}
