import { clipStore } from '../io/clips';
import { el, q, setAttr, setClass, store, stored } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { onTimeline } from './timeline';

const TIMING = `<label>Length<input class="ui-num" type="number" min="0.1" max="600" step="0.5" data-field="seconds" aria-label="Length in seconds"><span>s</span></label>
<label>Rate<input class="ui-num" type="number" min="1" max="240" step="1" data-field="rate" aria-label="Frames a second"><span>fps</span></label>
<label>Loop<input class="ui-num" type="number" min="0" step="0.1" data-field="loop_start" aria-label="Loop start in seconds"><span>to</span><input class="ui-num" type="number" min="0" step="0.1" data-field="loop_end" aria-label="Loop end in seconds"></label>`;

const HEIGHT_KEY = 'formavatar.tlHeight';
const FOLD_KEY = 'formavatar.tlFolded';

onTimeline(({ head, root }) => {
  const timing = q(head, '.ui-tl-timing');
  timing.replaceChildren(...Array.from(el(`<div>${TIMING}</div>`).children));
  const field = (name: string): HTMLInputElement => q<HTMLInputElement>(timing, `[data-field="${name}"]`);

  const paint = (): void => {
    const c = clipStore.view().current;
    setClass(timing, 'is-off', !c);
    if (!c) return;
    const values: Record<string, number> = { seconds: c.seconds, rate: c.rate, loop_start: c.loop[0] / c.rate, loop_end: c.loop[1] / c.rate };
    for (const [name, v] of Object.entries(values)) {
      const input = field(name);
      const text = String(Math.round(v * 100) / 100);
      if (document.activeElement !== input && input.value !== text) input.value = text;
    }
  };

  timing.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const c = clipStore.view().current;
    const v = Number(input.value);
    if (!c || !Number.isFinite(v) || !input.dataset.field) return;
    void runCommand('clip.set_timing', { clip: c.name, [input.dataset.field]: v }).then((ok) => { if (!ok) paint(); });
  });

  const col = root.closest<HTMLElement>('.ui-char-stage-col');
  const split = col?.querySelector<HTMLElement>('.ui-tl-split');
  const fold = q<HTMLButtonElement>(head, '[data-act="fold"]');
  let folded = stored(FOLD_KEY) === '1';
  const paintFold = (): void => {
    setClass(col, 'is-tl-folded', folded);
    fold.innerHTML = icon(folded ? 'chevronLeft' : 'chevronDown');
    fold.title = folded ? 'Show the timeline' : 'Fold the timeline';
    setAttr(fold, 'aria-label', fold.title);
    setAttr(fold, 'aria-expanded', String(!folded));
  };
  fold.addEventListener('click', () => { folded = !folded; store(FOLD_KEY, folded ? '1' : '0'); paintFold(); });
  const height = (px: number): void => col?.style.setProperty('--tl-h', `${Math.round(Math.min(560, Math.max(120, px)))}px`);
  height(Number(stored(HEIGHT_KEY) ?? '220') || 220);
  split?.addEventListener('pointerdown', (e) => {
    if (!col || folded) return;
    split.setPointerCapture(e.pointerId);
    const bottom = col.getBoundingClientRect().bottom;
    const move = (m: PointerEvent): void => height(bottom - m.clientY - 3);
    split.addEventListener('pointermove', move);
    split.addEventListener('pointerup', () => {
      split.removeEventListener('pointermove', move);
      store(HEIGHT_KEY, col.style.getPropertyValue('--tl-h').replace('px', ''));
    }, { once: true });
  });

  clipStore.onChange(paint);
  paint();
  paintFold();
});
