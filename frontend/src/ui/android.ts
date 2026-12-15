export interface AndroidBridge {
  save(token: string, path: string, name: string, mime: string): void;
  share(token: string, path: string, name: string, mime: string): void;
  termuxProbe(token: string): void;
  termuxAllow(token: string): void;
  termuxStart(token: string, id: string): void;
}

type Holder = { FormavatarAndroid?: AndroidBridge; __formavatarAndroidDone?: (token: string, said: string) => void; __FORM_PLATFORM__?: { os?: string; form?: string } };

const holder = window as unknown as Holder;
const waiting = new Map<string, (said: string) => void>();
let serial = 0;

const MIME: Record<string, string> = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', gif: 'image/gif', png: 'image/png', wav: 'audio/wav',
  fav: 'application/x-formavatar', clm: 'application/octet-stream', zip: 'application/zip',
};

export const onAndroid = (): boolean => document.documentElement.dataset.platform === 'android';

export function bridge(): AndroidBridge | null {
  return onAndroid() ? holder.FormavatarAndroid ?? null : null;
}

holder.__formavatarAndroidDone = (token: string, said: string): void => {
  const fn = waiting.get(token);
  waiting.delete(token);
  fn?.(said);
};

export function ask(start: (token: string) => void): Promise<string> {
  serial += 1;
  const token = `fa-${serial}-${Date.now()}`;
  return new Promise((done) => {
    waiting.set(token, done);
    start(token);
  });
}

export function mimeOf(path: string): string | null {
  const ending = path.toLowerCase().replace(/^.*\./, '');
  return MIME[ending] ?? null;
}

export function saveToDevice(path: string): Promise<string> {
  const b = bridge();
  const mime = mimeOf(path);
  if (!b || !mime) return Promise.resolve('');
  const name = path.replace(/^.*[\\/]/, '');
  return ask((t) => b.save(t, path, name, mime));
}

export function shareFromDevice(path: string): Promise<string> {
  const b = bridge();
  const mime = mimeOf(path);
  if (!b || !mime) return Promise.resolve('');
  const name = path.replace(/^.*[\\/]/, '');
  return ask((t) => b.share(t, path, name, mime));
}

if (onAndroid()) {
  window.addEventListener('form-platform', () => {
    const form = holder.__FORM_PLATFORM__?.form;
    const next = form === 'desktop' || form === 'tablet' ? form : 'phone';
    if (document.documentElement.dataset.form !== next) document.documentElement.dataset.form = next;
  });
}
