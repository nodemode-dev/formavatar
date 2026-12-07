import { clipStore } from '../io/clips';
import { takeStore, type Take } from '../io/takes';
import { el, patchList, q, setText } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { onPlaying, time } from './tl-clock';
import { onTimeline } from './timeline';

const NAME = `<li class="ui-tl-name ui-tl-audio-name"><span class="ui-tl-name-label"><span class="ui-tl-name-kind">voice</span><span class="ui-tl-name-text"></span></span><button class="ui-icon-btn" type="button" data-audio="bake" title="Bake lip sync" aria-label="Bake lip sync">${icon('voice')}</button><button class="ui-icon-btn ui-tl-drop" type="button" data-audio="off" title="Take it off the clip" aria-label="Take it off the clip">${icon('close')}</button></li>`;
const LANE = `<li class="ui-tl-lane ui-tl-audio"><div class="ui-tl-take"><canvas class="ui-tl-wave"></canvas><span class="ui-tl-trim" data-edge="in"></span><span class="ui-tl-trim" data-edge="out"></span></div></li>`;

let context: AudioContext | null = null;
const decoded = new Map<string, Promise<AudioBuffer>>();
let sources: AudioBufferSourceNode[] = [];

function buffer(id: string): Promise<AudioBuffer> {
  let p = decoded.get(id);
  if (!p) {
    context ??= new AudioContext();
    const ctx = context;
    p = takeStore.bytes(id).then((b) => { if (!b) throw new Error('no audio'); return ctx.decodeAudioData(b.slice(0)); });
    decoded.set(id, p);
  }
  return p;
}

function drawWave(canvas: HTMLCanvasElement, peaks: number[], from: number, to: number): void {
  const w = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
  const h = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g || !peaks.length) return;
  g.clearRect(0, 0, w, h);
  g.fillStyle = getComputedStyle(canvas).color;
  const a = Math.floor(from * peaks.length);
  const b = Math.max(a + 1, Math.ceil(to * peaks.length));
  for (let x = 0; x < w; x++) {
    const p = peaks[Math.min(peaks.length - 1, a + Math.floor(((b - a) * x) / w))] ?? 0;
    const bar = Math.max(1, p * h * 0.9);
    g.fillRect(x, (h - bar) / 2, 1, bar);
  }
}

onTimeline(({ body }) => {
  const names = q<HTMLOListElement>(body, '.ui-tl-audio-names');
  const lanes = q<HTMLOListElement>(body, '.ui-tl-audio-lanes');
  let placed: Take[] = [];

  const paint = (): void => {
    const c = clipStore.view().current;
    placed = c ? takeStore.takes().filter((t) => t.clip === c.name) : [];
    patchList(names, placed, {
      key: (t) => t.id,
      create: () => el(NAME),
      update: (n, t) => { setText(q(n, '.ui-tl-name-text'), t.name); },
    });
    patchList(lanes, placed, {
      key: (t) => t.id,
      create: () => el(LANE),
      update: (n, t) => {
        if (!c) return;
        const used = t.seconds - t.trim_in - t.trim_out;
        const block = q(n, '.ui-tl-take');
        block.style.left = `${(t.start / c.seconds) * 100}%`;
        block.style.width = `${(used / c.seconds) * 100}%`;
        block.title = `${t.name}: ${used.toFixed(2)} s from ${t.start.toFixed(2)} s`;
        const canvas = q<HTMLCanvasElement>(n, '.ui-tl-wave');
        void takeStore.waveform(t.id).then((p) => requestAnimationFrame(() => drawWave(canvas, p, t.trim_in / t.seconds, (t.seconds - t.trim_out) / t.seconds)));
      },
    });
  };

  names.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-audio]')?.dataset.audio;
    const id = (e.target as HTMLElement).closest<HTMLElement>('.ui-tl-audio-name')?.dataset.key;
    if (!id) return;
    if (act === 'off') void runCommand('take.place', { take: id, clip: '' });
    if (act === 'bake') void runCommand('take.bake', { take: id, mode: 'visemes' }).then((ok) => { if (!ok) void runCommand('take.bake', { take: id, mode: 'mouth' }); });
  });

  lanes.addEventListener('pointerdown', (e) => {
    const block = (e.target as HTMLElement).closest<HTMLElement>('.ui-tl-take');
    const id = block?.closest<HTMLElement>('.ui-tl-audio')?.dataset.key;
    const t = placed.find((x) => x.id === id);
    const c = clipStore.view().current;
    if (!block || !t || !c) return;
    e.stopPropagation();
    const edge = (e.target as HTMLElement).dataset.edge;
    const track = lanes.getBoundingClientRect();
    const perPx = c.seconds / Math.max(1, track.width);
    const x0 = e.clientX;
    block.setPointerCapture(e.pointerId);
    let dt = 0;
    const move = (m: PointerEvent): void => {
      dt = Math.round(((m.clientX - x0) * perPx) * c.rate) / c.rate;
      if (!edge) block.style.left = `${(Math.max(0, t.start + dt) / c.seconds) * 100}%`;
      else if (edge === 'out') block.style.width = `${(Math.max(0.05, t.seconds - t.trim_in - t.trim_out + dt) / c.seconds) * 100}%`;
      else { block.style.left = `${((t.start + dt) / c.seconds) * 100}%`; block.style.width = `${(Math.max(0.05, t.seconds - t.trim_in - t.trim_out - dt) / c.seconds) * 100}%`; }
    };
    const up = (): void => {
      block.removeEventListener('pointermove', move);
      if (!dt) return;
      if (!edge) void runCommand('take.place', { take: t.id, clip: c.name, start: Math.max(0, t.start + dt) });
      else if (edge === 'out') void runCommand('take.trim', { take: t.id, trim_out: Math.max(0, t.trim_out - dt) }).then((ok) => { if (!ok) paint(); });
      else void runCommand('take.trim', { take: t.id, trim_in: Math.max(0, t.trim_in + dt) }).then((ok) => { if (ok) void runCommand('take.place', { take: t.id, clip: c.name, start: Math.max(0, t.start + dt) }); else paint(); });
    };
    block.addEventListener('pointermove', move);
    block.addEventListener('pointerup', up, { once: true });
  });

  onPlaying((on) => {
    for (const s of sources) { try { s.stop(); } catch { continue; } }
    sources = [];
    if (!on) return;
    const at = time();
    context ??= new AudioContext();
    const ctx = context;
    void ctx.resume();
    for (const t of placed) {
      void buffer(t.id).then((b) => {
        const used = t.seconds - t.trim_in - t.trim_out;
        const into = at - t.start;
        if (into >= used) return;
        const src = ctx.createBufferSource();
        src.buffer = b;
        src.connect(ctx.destination);
        const wait = Math.max(0, -into);
        src.start(ctx.currentTime + wait, t.trim_in + Math.max(0, into), used - Math.max(0, into));
        sources.push(src);
      }).catch(() => undefined);
    }
  });

  clipStore.onChange(paint);
  takeStore.onChange(paint);
  takeStore.start();
  paint();
});
