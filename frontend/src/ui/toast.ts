import { el } from './dom';
import { onNotice, type NoticeAction, type Tone } from './notice';

const SHOW_MS: Record<Tone, number> = { info: 3600, ok: 3600, error: 6000 };
const ACTION_MS = 15000;
const MAX = 4;
const timers = new WeakMap<Element, number>();

function place(root: HTMLElement): void {
  const stage = Array.from(document.querySelectorAll<HTMLElement>('.ui-stage')).find((s) => s.offsetWidth > 0 && s.offsetHeight > 0);
  const r = stage?.getBoundingClientRect();
  root.style.left = r ? `${Math.round(r.left + r.width / 2)}px` : '';
  root.style.bottom = r ? `${Math.round(window.innerHeight - r.bottom) + 16}px` : '';
}

function toast(text: string, tone: Tone, action?: NoticeAction): void {
  const root = document.getElementById('toast-root');
  if (!root || !text) return;
  place(root);
  const same = Array.from(root.children).find((n) => n.textContent === text && (n as HTMLElement).dataset.tone === tone);
  if (same) {
    window.clearTimeout(timers.get(same));
    timers.set(same, window.setTimeout(() => same.remove(), SHOW_MS[tone]));
    return;
  }
  const node = el(`<div class="ui-toast" role="${tone === 'error' ? 'alert' : 'status'}"></div>`);
  node.dataset.tone = tone;
  node.textContent = text;
  if (action) {
    const act = el<HTMLButtonElement>('<button class="ui-btn ui-toast-act" type="button"></button>');
    act.textContent = action.label;
    act.addEventListener('click', () => { node.remove(); action.run(); });
    node.classList.add('has-act');
    node.append(act);
  }
  root.append(node);
  while (root.children.length > MAX) root.firstElementChild?.remove();
  timers.set(node, window.setTimeout(() => node.remove(), action ? ACTION_MS : SHOW_MS[tone]));
}

onNotice(({ text, tone, action }) => toast(text, tone, action));
