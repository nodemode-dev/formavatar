import { api } from '../io/api';

const SIZE = 48;
const cache = new Map<string, string>();
const wanted: HTMLElement[] = [];
let observer: IntersectionObserver | null = null;
let busy = false;
let owner = '';

const idOf = (key: string): string => `${owner}\u0000${key}`;

function show(box: HTMLElement, url: string): void {
  const value = `url("${url}")`;
  if (box.style.backgroundImage !== value) box.style.backgroundImage = value;
  box.classList.add('is-ready');
}

async function pump(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    while (wanted.length) {
      const box = wanted.shift() as HTMLElement;
      const id = box.dataset.for ?? '';
      const node = box.dataset.node ?? '';
      if (!id || !box.isConnected) continue;
      let url = cache.get(id);
      if (!url) {
        try {
          const reply = (await api.run('character.part_image', { node, size: SIZE })) as { result?: { image?: string } };
          url = reply.result?.image ?? '';
        } catch {
          url = '';
        }
        cache.set(id, url);
      }
      if (url && box.dataset.for === id) show(box, url);
    }
  } finally {
    busy = false;
  }
}

/** Watch a scrolling layer list: a row's thumbnail is asked for only once it is near the visible part. */
export function watchThumbs(scroll: HTMLElement): void {
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer?.unobserve(entry.target);
      const box = (entry.target as HTMLElement).querySelector<HTMLElement>('.ui-char-thumb');
      if (box?.dataset.for && !box.classList.contains('is-ready')) wanted.push(box);
    }
    void pump();
  }, { root: scroll, rootMargin: '160px 0px' });
}

/** The character the rows belong to; a new one starts a new cache, so a re-rig never shows the old pictures. */
export function thumbsFor(character: string): void {
  if (character === owner) return;
  owner = character;
  cache.clear();
  wanted.length = 0;
}

/** Point a row's thumbnail at its part; groups keep an empty box of the same size, so nothing shifts. */
export function thumbRow(row: HTMLElement, key: string, kind: string): void {
  const box = row.querySelector<HTMLElement>('.ui-char-thumb');
  if (!box) return;
  const id = kind === 'part' ? idOf(key) : '';
  if (box.dataset.for === id) return;
  box.dataset.for = id;
  box.dataset.node = key;
  box.classList.remove('is-ready');
  if (box.style.backgroundImage) box.style.backgroundImage = '';
  if (!id) return;
  const hit = cache.get(id);
  if (hit) { show(box, hit); return; }
  observer?.observe(row);
}
