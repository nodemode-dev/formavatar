import type { Player } from '@catchlight/player';
import { icon } from '../../../frontend/src/ui/icons';
import { label, q, setClass, setText, startShell } from '../../../demo/src/kit/shell';
import './animate.css';

type Ease = 'linear' | 'in' | 'out' | 'in_out' | 'back' | 'hold';
interface Key { frame: number; value: number; ease: Ease }

const RATE = 30;
const EASES: Array<[Ease, string]> = [['linear', 'Linear'], ['in', 'Ease in'], ['out', 'Ease out'], ['in_out', 'Ease in and out'], ['back', 'Overshoot'], ['hold', 'Hold']];
const SHAPE: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  in_out: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  hold: () => 0,
};
const LANES = ['head_yaw', 'head_pitch', 'head_roll', 'body_yaw', 'body_roll', 'mouth_smile', 'mouth_open', 'eye_left_open', 'eye_right_open', 'brow_left_height', 'brow_right_height'];

const SIDE = `<div class="demo-tabs"><button type="button" class="is-active">Pose</button></div>
<div class="demo-pane"><p class="demo-note">Pose with the sliders, move the playhead, then Key the pose. A key's ease shapes the move to the next key on its lane.</p><div class="demo-controls"></div></div>`;

const BOTTOM = `<div class="an-bar">
<button class="ui-icon-btn an-start" type="button" title="Back to the start (Home)">${icon('stop')}</button>
<button class="ui-icon-btn an-play" type="button" title="Play or pause (Space)">${icon('play')}</button>
<button class="ui-icon-btn an-loop is-on" type="button" title="Loop">${icon('loop')}</button>
<span class="an-time">00:00:00</span>
<button class="ui-btn ui-btn-primary an-key" type="button">${icon('key')}<span>Key the pose</span></button>
<span class="demo-sep"></span>
<label class="an-ease-field"><span>Ease of the selected keys</span><select class="ui-input an-ease" disabled>${EASES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
<button class="ui-btn ui-btn-ghost an-delete" type="button" disabled><span>Delete keys</span></button>
<span class="an-spacer"></span>
<button class="ui-btn ui-btn-ghost an-clear" type="button"><span>Clear the clip</span></button></div>
<div class="an-body"><div class="an-names"></div><div class="an-track"><div class="an-ruler"></div><div class="an-lanes"></div><div class="an-head"></div></div></div>`;

const shell = startShell({ page: 'animate', side: SIDE, bottom: BOTTOM });
const bottom = shell.bottom as HTMLElement;
const names = q(bottom, '.an-names');
const lanesEl = q(bottom, '.an-lanes');
const track = q(bottom, '.an-track');
const head = q(bottom, '.an-head');
const ruler = q(bottom, '.an-ruler');
const easeSel = q<HTMLSelectElement>(bottom, '.an-ease');
const delBtn = q<HTMLButtonElement>(bottom, '.an-delete');
const timeEl = q(bottom, '.an-time');
const playBtn = q<HTMLButtonElement>(bottom, '.an-play');

const frames = 4 * RATE;
const clip = new Map<string, Key[]>();
const pose = new Map<string, number>();
const sel = new Set<string>();
let frame = 0;
let playing = false;
let loop = true;
let player: Player | null = null;
const sliders = new Map<string, (v: number) => void>();

function seed(): void {
  const k = (lane: string, list: Array<[number, number, Ease?]>): void => { clip.set(lane, list.map(([s, v, e]) => ({ frame: Math.round(s * RATE), value: v, ease: e ?? 'in_out' }))); };
  k('head_yaw', [[0, 0], [0.7, -0.55, 'back'], [2.1, 0.45, 'in_out'], [3.4, 0]]);
  k('head_roll', [[0, 0], [0.7, 0.35], [2.1, -0.3], [3.4, 0]]);
  k('head_pitch', [[0, 0], [1.2, 0.35, 'out'], [1.5, -0.25, 'out'], [1.8, 0.25, 'out'], [2.2, 0]]);
  k('mouth_smile', [[0, 0, 'out'], [0.8, 0.9, 'linear'], [3, 0.9, 'in'], [3.8, 0]]);
  k('brow_left_height', [[0, 0, 'out'], [0.6, 0.6, 'hold'], [2.6, 0]]);
  k('brow_right_height', [[0, 0, 'out'], [0.6, 0.6, 'hold'], [2.6, 0]]);
}

function sample(keys: Key[], f: number): number | undefined {
  if (!keys.length) return undefined;
  if (f <= keys[0].frame) return keys[0].value;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (f < b.frame) return a.value + (b.value - a.value) * SHAPE[a.ease]((f - a.frame) / (b.frame - a.frame));
  }
  return keys[keys.length - 1].value;
}

const id = (lane: string, f: number): string => `${lane}@${f}`;
const xOf = (f: number): number => (f / frames) * 100;

function paintTime(): void {
  const s = Math.floor(frame / RATE);
  setText(timeEl, `00:${String(s).padStart(2, '0')}:${String(Math.round(frame % RATE)).padStart(2, '0')}`);
  head.style.transform = `translateX(${(frame / frames) * track.clientWidth}px)`;
}

function apply(): void {
  if (!player) return;
  for (const lane of LANES) {
    const v = sample(clip.get(lane) ?? [], frame);
    const shown = v ?? pose.get(lane) ?? 0;
    pose.set(lane, shown);
    player.setControl(lane, Math.abs(shown) < 1e-3 ? undefined : shown);
    sliders.get(lane)?.(shown);
  }
}

function paintKeys(): void {
  for (const row of Array.from(lanesEl.children) as HTMLElement[]) {
    const lane = row.dataset.lane ?? '';
    const keys = clip.get(lane) ?? [];
    const have = new Map(Array.from(row.children).map((k) => [(k as HTMLElement).dataset.frame, k as HTMLElement]));
    for (const key of keys) {
      let k = have.get(String(key.frame));
      have.delete(String(key.frame));
      if (!k) {
        k = document.createElement('span');
        k.className = 'an-key-dot';
        k.dataset.frame = String(key.frame);
        row.append(k);
      }
      k.style.left = `${xOf(key.frame)}%`;
      k.dataset.ease = key.ease;
      k.title = `${label(lane)} ${key.value.toFixed(2)} at ${(key.frame / RATE).toFixed(2)} s, ${EASES.find((e) => e[0] === key.ease)?.[1]}`;
      setClass(k, 'is-selected', sel.has(id(lane, key.frame)));
    }
    for (const gone of have.values()) gone.remove();
  }
  const picked = [...sel].map((s) => { const [lane, f] = s.split('@'); return clip.get(lane)?.find((k) => k.frame === Number(f)); }).filter(Boolean) as Key[];
  easeSel.disabled = picked.length === 0;
  delBtn.disabled = picked.length === 0;
  if (picked.length && picked.every((k) => k.ease === picked[0].ease)) easeSel.value = picked[0].ease;
}

function build(): void {
  names.replaceChildren(...LANES.map((lane) => { const n = document.createElement('div'); n.className = 'an-name'; n.textContent = label(lane); return n; }));
  lanesEl.replaceChildren(...LANES.map((lane) => { const r = document.createElement('div'); r.className = 'an-lane'; r.dataset.lane = lane; return r; }));
  ruler.replaceChildren(...Array.from({ length: frames / RATE + 1 }, (_, s) => { const t = document.createElement('span'); t.style.left = `${xOf(s * RATE)}%`; t.textContent = `${s}s`; return t; }));
  paintKeys();
}

function seek(f: number): void {
  frame = Math.max(0, Math.min(frames, f));
  paintTime();
  apply();
}

let last = 0;
function tick(now: number): void {
  if (!playing) return;
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  let f = frame + dt * RATE;
  if (f >= frames) {
    if (loop) f %= frames;
    else { f = frames; setPlaying(false); }
  }
  frame = f;
  paintTime();
  apply();
  requestAnimationFrame(tick);
}

function setPlaying(on: boolean): void {
  playing = on;
  playBtn.innerHTML = icon(on ? 'pause' : 'play');
  if (on) { last = 0; requestAnimationFrame(tick); }
}

playBtn.addEventListener('click', () => setPlaying(!playing));
q(bottom, '.an-start').addEventListener('click', () => { setPlaying(false); seek(0); });
const loopBtn = q(bottom, '.an-loop');
loopBtn.addEventListener('click', () => { loop = !loop; setClass(loopBtn, 'is-on', loop); });
q(bottom, '.an-key').addEventListener('click', () => {
  const at = Math.round(frame);
  for (const lane of LANES) {
    const v = pose.get(lane) ?? 0;
    const keys = clip.get(lane) ?? [];
    const had = keys.find((k) => k.frame === at);
    if (had) had.value = v;
    else if (Math.abs(v) > 1e-3 || keys.length) { keys.push({ frame: at, value: v, ease: 'in_out' }); keys.sort((a, b) => a.frame - b.frame); clip.set(lane, keys); }
  }
  paintKeys();
  shell.say(`Keyed the pose at ${(at / RATE).toFixed(2)} s`);
});
easeSel.addEventListener('change', () => {
  for (const s of sel) { const [lane, f] = s.split('@'); const k = clip.get(lane)?.find((x) => x.frame === Number(f)); if (k) k.ease = easeSel.value as Ease; }
  paintKeys();
  apply();
});
const remove = (): void => {
  for (const s of sel) { const [lane, f] = s.split('@'); clip.set(lane, (clip.get(lane) ?? []).filter((k) => k.frame !== Number(f))); }
  sel.clear();
  paintKeys();
  apply();
};
delBtn.addEventListener('click', remove);
q(bottom, '.an-clear').addEventListener('click', () => { clip.clear(); sel.clear(); paintKeys(); apply(); shell.say('The clip is empty; key a pose to start one.'); });

track.addEventListener('pointerdown', (e) => {
  const dot = (e.target as HTMLElement).closest<HTMLElement>('.an-key-dot');
  const box = lanesEl.getBoundingClientRect();
  const toFrame = (x: number): number => Math.round(((x - box.left) / Math.max(1, box.width)) * frames);
  if (!dot) {
    if (!e.shiftKey) { sel.clear(); paintKeys(); }
    setPlaying(false);
    seek(toFrame(e.clientX));
    const move = (m: PointerEvent): void => seek(toFrame(m.clientX));
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', () => track.removeEventListener('pointermove', move), { once: true });
    return;
  }
  const lane = dot.closest<HTMLElement>('.an-lane')?.dataset.lane ?? '';
  const from = Number(dot.dataset.frame);
  if (!e.shiftKey && !sel.has(id(lane, from))) sel.clear();
  sel.add(id(lane, from));
  paintKeys();
  const key = clip.get(lane)?.find((k) => k.frame === from);
  const move = (m: PointerEvent): void => {
    if (!key) return;
    const to = Math.max(0, Math.min(frames, toFrame(m.clientX)));
    const keys = clip.get(lane) ?? [];
    if (to === key.frame || keys.some((k) => k !== key && k.frame === to)) return;
    sel.delete(id(lane, key.frame));
    key.frame = to;
    sel.add(id(lane, to));
    keys.sort((a, b) => a.frame - b.frame);
    paintKeys();
    apply();
  };
  track.setPointerCapture(e.pointerId);
  track.addEventListener('pointermove', move);
  track.addEventListener('pointerup', () => track.removeEventListener('pointermove', move), { once: true });
});

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, select, textarea')) return;
  if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
  else if (e.key === 'Home') { setPlaying(false); seek(0); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); remove(); }
  else if (e.key.toLowerCase() === 'k') q<HTMLButtonElement>(bottom, '.an-key').click();
});
new ResizeObserver(paintTime).observe(track);

const ROW = '<div class="ui-pose-row"><label class="ui-pose-name"></label><input class="ui-range" type="range" min="-1" max="1" step="0.01" value="0"><input class="ui-num" type="number" min="-1" max="1" step="0.01" value="0"></div>';

shell.onPlayer((p) => {
  player = p;
  p.stop();
  const have = new Set(p.controls());
  const rows = LANES.filter((l) => have.has(l)).map((lane) => {
    const t = document.createElement('template');
    t.innerHTML = ROW;
    const r = t.content.firstElementChild as HTMLElement;
    setText(q(r, '.ui-pose-name'), label(lane));
    const range = q<HTMLInputElement>(r, '.ui-range');
    const num = q<HTMLInputElement>(r, '.ui-num');
    const paint = (v: number): void => { range.value = String(v); if (document.activeElement !== num) num.value = v.toFixed(2); range.style.setProperty('--fill', `${((v + 1) / 2) * 100}%`); };
    sliders.set(lane, paint);
    const set = (v: number): void => { const c = Math.max(-1, Math.min(1, v)); pose.set(lane, c); paint(c); p.setControl(lane, Math.abs(c) < 1e-3 ? undefined : c); };
    range.addEventListener('input', () => { setPlaying(false); set(Number(range.value)); });
    num.addEventListener('change', () => { setPlaying(false); set(Number(num.value)); });
    return r;
  });
  q(shell.side, '.demo-controls').replaceChildren(...rows);
  if (!clip.size) seed();
  build();
  seek(0);
  setPlaying(true);
  shell.say('Playing Greeting, a clip made in this page: pause, pick a key, change its ease');
});
