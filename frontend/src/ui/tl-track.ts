import { clipStore, type ClipLane, type ClipView } from '../io/clips';
import { el, patchList, q, setAttr, setText } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { onTime, time } from './tl-clock';
import { onTimeline } from './timeline';

const BODY = `<div class="ui-tl-names"><div class="ui-tl-corner">Lanes</div><ol class="ui-tl-audio-names"></ol><ol class="ui-tl-name-list"></ol></div>
<div class="ui-tl-track"><div class="ui-tl-ruler"></div><div class="ui-tl-loop"></div><ol class="ui-tl-audio-lanes"></ol><ol class="ui-tl-lane-list"></ol><div class="ui-tl-end"></div><div class="ui-tl-playhead"></div></div>`;

const NAME = `<li class="ui-tl-name"><span class="ui-tl-name-label"><span class="ui-tl-name-kind"></span><span class="ui-tl-name-text"></span></span><select class="ui-input ui-tl-ease" aria-label="Ease"><option>Cubic</option><option>Linear</option><option>Stepped</option><option>Nearest</option></select><button class="ui-icon-btn ui-tl-drop" type="button">${icon('close')}</button></li>`;

const KIND: Record<string, string> = { control: '', param: 'param', expression: 'face', viseme: 'mouth' };

export const laneKey = (l: ClipLane): string => `${l.kind}:${l.target}`;

/** The colour group a lane is drawn in, after what it drives, so the timeline reads like FormVFX's coloured layer bars. */
export function laneGroup(l: ClipLane): string {
  if (l.kind === 'viseme') return 'mouth';
  if (l.kind === 'expression') return 'face';
  const t = l.target;
  if (/^head|neck/.test(t)) return 'head';
  if (/^(body|torso|leg|breath)/.test(t)) return 'body';
  if (/^(eye|iris|blink)/.test(t)) return 'eyes';
  if (/^(brow|eyebrow)/.test(t)) return 'brows';
  if (/^(mouth|lip|jaw|teeth|tongue|speech|cheek|face_blush|blush)/.test(t)) return 'mouth';
  if (/^(arm|hand|shoulder)/.test(t)) return 'arms';
  if (/hair/.test(t)) return 'hair';
  return 'other';
}

interface Mark { frame: number; end: number; value: number; run: boolean; count: number }

const RUN_PX = 22;

/** Keys closer than RUN_PX on screen are drawn as one bar from the first to the last with a diamond at each end, so a
 *  recorded take reads as a run instead of a fence of diamonds; spread-out keys stay one diamond each. */
function marks(keys: Array<[number, number]>, perFrame: number): Mark[] {
  const out: Mark[] = [];
  let i = 0;
  while (i < keys.length) {
    let j = i;
    while (j + 1 < keys.length && (keys[j + 1][0] - keys[j][0]) * perFrame < RUN_PX) j++;
    if (j - i >= 2) {
      out.push({ frame: keys[i][0], end: keys[j][0], value: keys[i][1], run: true, count: j - i + 1 });
      out.push({ frame: keys[i][0], end: keys[i][0], value: keys[i][1], run: false, count: 1 });
      out.push({ frame: keys[j][0], end: keys[j][0], value: keys[j][1], run: false, count: 1 });
    } else {
      for (let k = i; k <= j; k++) out.push({ frame: keys[k][0], end: keys[k][0], value: keys[k][1], run: false, count: 1 });
    }
    i = j + 1;
  }
  return out;
}

export function pct(frame: number, clip: ClipView): string {
  return `${(frame / Math.max(1, clip.frames)) * 100}%`;
}

onTimeline(({ body }) => {
  body.innerHTML = BODY;
  const names = q<HTMLOListElement>(body, '.ui-tl-name-list');
  const lanes = q<HTMLOListElement>(body, '.ui-tl-lane-list');
  const ruler = q(body, '.ui-tl-ruler');
  const loop = q(body, '.ui-tl-loop');
  const end = q(body, '.ui-tl-end');
  const head = q(body, '.ui-tl-playhead');
  const track = q(body, '.ui-tl-track');
  let clip: ClipView | null = null;

  const placeHead = (seconds: number): void => {
    if (!clip) return;
    const x = (seconds / clip.seconds) * track.clientWidth;
    head.style.transform = `translateX(${Math.max(0, Math.min(track.clientWidth - 1, x))}px)`;
  };

  const paint = (): void => {
    clip = clipStore.view().current;
    if (!clip) return;
    const c = clip;
    const step = c.seconds > 120 ? 10 : c.seconds > 30 ? 5 : 1;
    track.style.setProperty('--tl-sec', `${(step / c.seconds) * 100}%`);
    const ticks: number[] = [];
    for (let s = 0; s <= c.seconds + 1e-6; s += step) ticks.push(Math.round(s * 1000) / 1000);
    patchList(ruler, ticks, {
      key: (s) => String(s),
      create: () => el('<span class="ui-tl-tick"></span>'),
      update: (n, s) => { setText(n, `${s}s`); n.style.left = `${(s / c.seconds) * 100}%`; },
    });
    const [ls, le] = c.loop;
    loop.style.left = pct(ls, c);
    loop.style.width = `${((le - ls) / Math.max(1, c.frames)) * 100}%`;
    loop.title = `Loops from ${(ls / c.rate).toFixed(2)} s to ${(le / c.rate).toFixed(2)} s`;
    end.style.left = 'calc(100% - 1px)';
    patchList(names, c.lanes, {
      key: laneKey,
      create: () => el(NAME),
      update: (n, l) => {
        n.style.setProperty('--lane-c', `var(--lane-${laneGroup(l)})`);
        setText(q(n, '.ui-tl-name-kind'), KIND[l.kind] ?? l.kind);
        setText(q(n, '.ui-tl-name-text'), l.target.replace(/_/g, ' '));
        const ease = q<HTMLSelectElement>(n, '.ui-tl-ease');
        if (ease.value !== l.ease) ease.value = l.ease;
        const drop = q<HTMLButtonElement>(n, '.ui-tl-drop');
        drop.title = `Remove the ${l.target} lane`;
        setAttr(drop, 'aria-label', drop.title);
      },
    });
    const perFrame = track.clientWidth / Math.max(1, c.frames);
    patchList(lanes, c.lanes, {
      key: laneKey,
      create: () => el('<li class="ui-tl-lane"></li>'),
      update: (n, l) => {
        n.style.setProperty('--lane-c', `var(--lane-${laneGroup(l)})`);
        patchList(n, marks(l.keys, perFrame), {
          key: (m) => `${m.run ? 'r' : 'k'}:${m.frame}`,
          create: (m) => el(m.run ? '<span class="ui-tl-run" aria-hidden="true"></span>' : '<button class="ui-tl-key" type="button"></button>'),
          update: (b, m) => {
            b.style.left = pct(m.frame, c);
            b.dataset.frame = String(m.frame);
            if (m.run) {
              b.style.width = `${((m.end - m.frame) / Math.max(1, c.frames)) * 100}%`;
              b.dataset.end = String(m.end);
              b.title = `${m.count} keys from ${(m.frame / c.rate).toFixed(2)} s to ${(m.end / c.rate).toFixed(2)} s`;
              return;
            }
            b.title = `${(m.frame / c.rate).toFixed(2)} s: ${Math.round(m.value * 1000) / 1000}`;
            setAttr(b, 'aria-label', `Key of ${l.target} at ${(m.frame / c.rate).toFixed(2)} seconds`);
          },
        });
      },
    });
    placeHead(time());
  };

  clipStore.onChange(paint);
  onTime(placeHead);
  let width = 0;
  new ResizeObserver(() => {
    if (Math.abs(track.clientWidth - width) > 24) { width = track.clientWidth; paint(); }
    else placeHead(time());
  }).observe(track);
  track.addEventListener('tl-zoom', paint);
  loop.innerHTML = '<span class="ui-tl-loop-edge" data-edge="in" title="Drag where the loop starts"></span><span class="ui-tl-loop-edge" data-edge="out" title="Drag where the loop ends"></span>';
  loop.addEventListener('pointerdown', (e) => {
    const edge = (e.target as HTMLElement).closest<HTMLElement>('.ui-tl-loop-edge')?.dataset.edge;
    const c = clip;
    if (!edge || !c || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const grip = e.target as HTMLElement;
    grip.setPointerCapture(e.pointerId);
    let [ls, le] = c.loop;
    const frameAt = (x: number): number => {
      const r = track.getBoundingClientRect();
      return Math.round((Math.max(0, Math.min(r.width, x - r.left)) / Math.max(1, r.width)) * c.frames);
    };
    const move = (m: PointerEvent): void => {
      const f = frameAt(m.clientX);
      if (edge === 'in') ls = Math.min(f, le - 1);
      else le = Math.max(f, ls + 1);
      loop.style.left = pct(ls, c);
      loop.style.width = `${((le - ls) / Math.max(1, c.frames)) * 100}%`;
    };
    const up = (): void => {
      grip.removeEventListener('pointermove', move);
      if (ls === c.loop[0] && le === c.loop[1]) return;
      void runCommand('clip.set_timing', { clip: c.name, loop_start: ls / c.rate, loop_end: le / c.rate }).then((ok) => { if (!ok) paint(); });
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up, { once: true });
  });
  paint();
});
