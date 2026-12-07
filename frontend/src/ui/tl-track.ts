import { clipStore, type ClipLane, type ClipView } from '../io/clips';
import { el, patchList, q, setAttr, setText } from './dom';
import { icon } from './icons';
import { onTime, time } from './tl-clock';
import { onTimeline } from './timeline';

const BODY = `<div class="ui-tl-names"><div class="ui-tl-corner">Lanes</div><ol class="ui-tl-audio-names"></ol><ol class="ui-tl-name-list"></ol></div>
<div class="ui-tl-track"><div class="ui-tl-ruler"></div><div class="ui-tl-loop"></div><ol class="ui-tl-audio-lanes"></ol><ol class="ui-tl-lane-list"></ol><div class="ui-tl-end"></div><div class="ui-tl-playhead"></div></div>`;

const NAME = `<li class="ui-tl-name"><span class="ui-tl-name-label"><span class="ui-tl-name-kind"></span><span class="ui-tl-name-text"></span></span><select class="ui-input ui-tl-ease" aria-label="Ease"><option>Cubic</option><option>Linear</option><option>Stepped</option><option>Nearest</option></select><button class="ui-icon-btn ui-tl-drop" type="button">${icon('close')}</button></li>`;

const KIND: Record<string, string> = { control: '', param: 'param', expression: 'face', viseme: 'mouth' };

export const laneKey = (l: ClipLane): string => `${l.kind}:${l.target}`;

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
        setText(q(n, '.ui-tl-name-kind'), KIND[l.kind] ?? l.kind);
        setText(q(n, '.ui-tl-name-text'), l.target.replace(/_/g, ' '));
        const ease = q<HTMLSelectElement>(n, '.ui-tl-ease');
        if (ease.value !== l.ease) ease.value = l.ease;
        const drop = q<HTMLButtonElement>(n, '.ui-tl-drop');
        drop.title = `Remove the ${l.target} lane`;
        setAttr(drop, 'aria-label', drop.title);
      },
    });
    patchList(lanes, c.lanes, {
      key: laneKey,
      create: () => el('<li class="ui-tl-lane"></li>'),
      update: (n, l) => {
        patchList(n, l.keys, {
          key: (k) => String(k[0]),
          create: () => el('<button class="ui-tl-key" type="button"></button>'),
          update: (b, k) => {
            b.style.left = pct(k[0], c);
            b.dataset.frame = String(k[0]);
            b.title = `${(k[0] / c.rate).toFixed(2)} s: ${Math.round(k[1] * 1000) / 1000}`;
            setAttr(b, 'aria-label', `Key of ${l.target} at ${(k[0] / c.rate).toFixed(2)} seconds`);
          },
        });
      },
    });
    placeHead(time());
  };

  clipStore.onChange(paint);
  onTime(placeHead);
  new ResizeObserver(() => placeHead(time())).observe(track);
  paint();
});
