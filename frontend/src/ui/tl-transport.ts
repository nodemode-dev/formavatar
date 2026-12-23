import { api } from '../io/api';
import { clipStore, type ClipView } from '../io/clips';
import { commands } from './commands';
import { notice, noticeError } from './notice';
import { el, q, setAttr, setClass, setText, store, stored } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { arm, handOver, isArmed, setTakeClock, takeLanes } from './take';
import { isPlaying, onPlaying, onTime, setPlaying, setTime, time, timecode } from './tl-clock';
import { onTimeline } from './timeline';

interface Sample { params?: Record<string, number>; controls?: Record<string, number>; expressions?: Record<string, number>; visemes?: Record<string, number> }
interface Table { clip: string; rate: number; frames: number; step?: number; columns: [string, string][]; rows: number[][] }

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];

const rowOf = (tb: Table, frame: number): Sample => {
  const out: Required<Sample> = { params: {}, controls: {}, expressions: {}, visemes: {} };
  const step = Math.max(1, tb.step ?? 1);
  const last = tb.rows.length - 1;
  const at = Math.max(0, Math.min(last, frame / step));
  const i0 = Math.floor(at);
  const i1 = Math.min(last, i0 + 1);
  const mix = at - i0;
  const a = tb.rows[i0] ?? [];
  const b = tb.rows[i1] ?? a;
  tb.columns.forEach(([kind, target], i) => {
    const bucket = (out as Record<string, Record<string, number>>)[`${kind}s`];
    if (bucket) bucket[target] = (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * mix;
  });
  return out;
};

const TRANSPORT = `<button class="ui-icon-btn" type="button" data-tl="start" title="Back to the start" aria-label="Back to the start">${icon('stop')}</button>
<button class="ui-icon-btn ui-tl-play" type="button" data-tl="play"></button>
<button class="ui-icon-btn" type="button" data-tl="loop" title="Loop the clip" aria-label="Loop the clip">${icon('loop')}</button>
<button class="ui-icon-btn ui-tl-rec" type="button" data-tl="record" title="Record a take: play, then drag the Pose sliders" aria-label="Record a take">${icon('record')}</button>
<span class="ui-tl-time" aria-live="off"></span>
<button class="ui-icon-btn ui-tl-speed" type="button" data-tl="speed" title="Playback speed" aria-label="Playback speed">1x</button>
<button class="ui-icon-btn" type="button" data-tl="key" title="Key the pose at the playhead" aria-label="Key the pose at the playhead">${icon('key')}</button>
<button class="ui-icon-btn" type="button" data-tl="snap" title="Snap to keys" aria-label="Snap to keys">${icon('magnet')}</button>`;

const LOOP_KEY = 'formavatar.tlLoop';
const SNAP_KEY = 'formavatar.tlSnap';
const SPEED_KEY = 'formavatar.tlSpeed';

onTimeline(({ head, body, stage }) => {
  const box = q(head, '.ui-tl-transport');
  box.replaceChildren(...Array.from(el(`<div>${TRANSPORT}</div>`).children));
  const playBtn = q<HTMLButtonElement>(box, '[data-tl="play"]');
  const loopBtn = q<HTMLButtonElement>(box, '[data-tl="loop"]');
  const recBtn = q<HTMLButtonElement>(box, '[data-tl="record"]');
  const snapBtn = q<HTMLButtonElement>(box, '[data-tl="snap"]');
  const clock = q(box, '.ui-tl-time');
  const track = q(body, '.ui-tl-track');
  let loop = stored(LOOP_KEY) !== '0';
  let snap = stored(SNAP_KEY) !== '0';
  const speedBtn = q<HTMLButtonElement>(box, '[data-tl="speed"]');
  let speed = SPEEDS.includes(Number(stored(SPEED_KEY))) ? Number(stored(SPEED_KEY)) : 1;
  let raf = 0;
  let table: Table | null = null;
  let loading = false;
  let waiting = false;
  let startT = 0;
  let startWall = 0;
  let lastFrame = -1;
  let held: Sample | null = null;
  let asking = false;
  let wanted: number | null = null;

  const clip = (): ClipView | null => clipStore.view().current;

  const paintSpeed = (): void => {
    setText(speedBtn, `${speed}x`);
    speedBtn.title = `Playback speed: ${speed}x. Click for the next`;
  };

  const setSpeed = (next: number): void => {
    if (isPlaying()) { startT = time(); startWall = performance.now(); }
    speed = next;
    store(SPEED_KEY, String(next));
    paintSpeed();
  };

  const paintToggles = (): void => {
    for (const [b, on] of [[loopBtn, loop], [snapBtn, snap], [recBtn, isArmed()]] as const) {
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-pressed', String(on));
    }
    const playing = isPlaying();
    if (playBtn.dataset.shows === String(playing)) return;
    playBtn.dataset.shows = String(playing);
    playBtn.innerHTML = icon(playing ? 'pause' : 'play');
    playBtn.title = playing ? 'Pause' : 'Play the clip';
    setAttr(playBtn, 'aria-label', playBtn.title);
  };

  const paintClock = (t: number): void => {
    const c = clip();
    setText(clock, c ? timecode(t, c.rate) : '00:00:00');
  };

  const sampleAt = (t: number): void => {
    const c = clip();
    if (!c) return;
    wanted = t;
    if (asking) return;
    asking = true;
    const at = wanted;
    wanted = null;
    void api.run('clip.sample', { clip: c.name, time: at }).then((r) => {
      const s = (r as { result?: Sample }).result;
      if (s && !isPlaying()) { stage.applySample(s); held = s; }
    }).catch(() => undefined).finally(() => {
      asking = false;
      if (wanted !== null) sampleAt(wanted);
    });
  };

  const release = (): void => {
    if (held) stage.releaseSample(held);
    held = null;
  };

  const span = (c: ClipView): [number, number] => {
    const [ls, le] = c.loop;
    return loop && le > ls ? [ls / c.rate, le / c.rate] : [0, c.seconds];
  };

  const show = (t: number): void => {
    if (!table) return;
    const frame = Math.min(table.frames, Math.max(0, Math.round(t * table.rate)));
    if (frame === lastFrame) return;
    lastFrame = frame;
    const row = rowOf(table, frame);
    stage.applySample(row);
    held = row;
  };

  const tick = (now: number): void => {
    raf = 0;
    if (!isPlaying()) return;
    const c = clip();
    if (!c) return;
    const [from, to] = span(c);
    let t = startT + ((now - startWall) / 1000) * speed;
    if (t >= to) {
      if (!loop) { show(c.seconds); pause(c.seconds); return; }
      startT = from;
      startWall = now;
      t = from;
      setTime(t);
      setPlaying(false);
      setPlaying(true);
    }
    show(t);
    setTime(t);
    raf = requestAnimationFrame(tick);
  };

  const fetchTable = async (c: ClipView): Promise<Table | null> => {
    try {
      return ((await api.run('clip.table', { clip: c.name })) as { result?: Table }).result ?? null;
    } catch (err) {
      noticeError(err);
      return null;
    }
  };

  const play = async (): Promise<void> => {
    const c = clip();
    if (!c || loading || isPlaying()) return;
    loading = true;
    const tb = await fetchTable(c);
    loading = false;
    if (!tb || clip()?.name !== c.name) return;
    if (!stage.showPlaying(true)) {
      if (!waiting) {
        waiting = true;
        notice('The character is still being drawn; the clip plays as soon as it is on the Stage.', 'info');
        stage.root.addEventListener('stage-loaded', () => { waiting = false; if (clip()?.name === c.name) void play(); }, { once: true });
      }
      return;
    }
    const [from, to] = span(c);
    let at = time();
    if (at < from - 1e-6 || at >= to - 0.5 / c.rate) at = from;
    table = tb;
    lastFrame = -1;
    startT = at;
    startWall = performance.now();
    setTime(at);
    show(at);
    setPlaying(true);
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const refreshTable = async (): Promise<void> => {
    const c = clip();
    if (!c || !isPlaying()) return;
    const tb = await fetchTable(c);
    if (tb && isPlaying() && clip()?.name === tb.clip) { table = tb; lastFrame = -1; }
  };

  const sendTake = async (): Promise<void> => {
    const c = clip();
    const takes = takeLanes();
    if (!c || !takes.length) return;
    const kept: string[] = [];
    for (const t of takes) {
      try {
        const reply = (await api.run('clip.record', { clip: c.name, kind: t.kind, target: t.target, samples: t.samples })) as { result?: { take?: { keys: number; frames: number } } };
        const take = reply.result?.take;
        if (take) kept.push(`${t.target.replace(/_/g, ' ')} ${take.keys} keys over ${take.frames} frames`);
      } catch (err) {
        noticeError(err);
      }
    }
    if (kept.length) notice(`Take recorded: ${kept.join(', ')}.`, 'ok');
  };

  const pause = (at?: number): void => {
    if (!isPlaying()) return;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    stage.showPlaying(false);
    setPlaying(false);
    const t = at ?? time();
    setTime(t);
    if (isArmed()) { arm(false); paintToggles(); void handOver(sendTake).then(() => sampleAt(t)); return; }
    sampleAt(t);
  };

  setTakeClock(() => (isPlaying() ? time() : undefined));

  const toTime = (clientX: number): number => {
    const c = clip();
    if (!c) return 0;
    const r = track.getBoundingClientRect();
    let x = Math.max(0, Math.min(r.width, clientX - r.left));
    if (snap) {
      let best = 7;
      for (const k of Array.from(track.querySelectorAll<HTMLElement>('.ui-tl-key'))) {
        const kx = k.getBoundingClientRect().left + k.offsetWidth / 2 - r.left;
        if (Math.abs(kx - x) < best) { best = Math.abs(kx - x); x = kx; }
      }
    }
    const frame = Math.round((x / Math.max(1, r.width)) * c.frames);
    return frame / c.rate;
  };

  track.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.ui-tl-key, .ui-tl-run, .ui-tl-lane-list') || e.button !== 0 || !clip()) return;
    pause();
    track.closest<HTMLElement>('.ui-timeline')?.focus({ preventScroll: true });
    track.setPointerCapture(e.pointerId);
    const t = toTime(e.clientX);
    setTime(t);
    sampleAt(t);
    const move = (m: PointerEvent): void => { const tt = toTime(m.clientX); setTime(tt); sampleAt(tt); };
    const up = (): void => { track.removeEventListener('pointermove', move); };
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', up, { once: true });
  });

  track.addEventListener('tl-seek', (e) => {
    const t = (e as CustomEvent<number>).detail;
    pause();
    setTime(t);
    sampleAt(t);
  });

  box.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-tl]')?.dataset.tl;
    const c = clip();
    if (act === 'play') { if (isPlaying()) pause(); else void play(); }
    if (act === 'speed') { setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]); return; }
    if (act === 'start') { pause(); setTime(0); sampleAt(0); }
    if (act === 'loop') { loop = !loop; store(LOOP_KEY, loop ? '1' : '0'); }
    if (act === 'snap') { snap = !snap; store(SNAP_KEY, snap ? '1' : '0'); }
    if (act === 'record') { arm(!isArmed()); }
    if (act === 'key' && c) void runCommand('clip.key_pose', { clip: c.name, time: time() });
    paintToggles();
  });

  body.closest<HTMLElement>('.ui-timeline')?.addEventListener('keydown', (e) => {
    const c = clip();
    if (!c || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || (e.target as HTMLElement).closest('input, select')) return;
    e.preventDefault();
    pause();
    const step = (e.shiftKey ? 10 : 1) / c.rate;
    const t = Math.min(c.seconds, Math.max(0, Math.round((time() + (e.key === 'ArrowRight' ? step : -step)) * c.rate) / c.rate));
    setTime(t);
    sampleAt(t);
  });

  const press = (act: string): void => box.querySelector<HTMLButtonElement>(`[data-tl="${act}"]`)?.click();
  const seek = (t: number): void => {
    const c = clip();
    if (!c) return;
    pause();
    const at = Math.min(c.seconds, Math.max(0, Math.round(t * c.rate) / c.rate));
    setTime(at);
    sampleAt(at);
  };
  const stepFrame = (n: number): void => { const c = clip(); if (c) seek(time() + n / c.rate); };
  const stepKey = (dir: 1 | -1): void => {
    const c = clip();
    if (!c) return;
    const here = Math.round(time() * c.rate);
    const frames = [...new Set(c.lanes.flatMap((l) => l.keys.map(([f]) => Math.round(f))))].sort((a, b) => a - b);
    const next = dir > 0 ? frames.find((f) => f > here) : [...frames].reverse().find((f) => f < here);
    if (next !== undefined) seek(next / c.rate);
  };
  const hasClip = (): boolean => clip() !== null;
  commands.add(
    { id: 'timeline.play', title: 'Play or Pause the Clip', summary: 'Play the timeline\'s clip on the Stage from the playhead, or pause it where it is.', icon: 'play', group: 'Timeline', enabled: hasClip, run: () => press('play') },
    { id: 'timeline.start', title: 'Back to the Clip\'s Start', summary: 'Stop and put the playhead at the clip\'s start.', icon: 'stop', group: 'Timeline', enabled: hasClip, run: () => press('start') },
    { id: 'timeline.end', title: 'To the Clip\'s End', summary: 'Stop and put the playhead at the clip\'s last frame.', icon: 'chevronRight', group: 'Timeline', enabled: hasClip, run: () => { const c = clip(); if (c) seek(c.seconds); } },
    { id: 'timeline.prev_frame', title: 'Previous Frame', summary: 'Pause and step the playhead back one frame.', icon: 'chevronLeft', group: 'Timeline', enabled: hasClip, run: () => stepFrame(-1) },
    { id: 'timeline.next_frame', title: 'Next Frame', summary: 'Pause and step the playhead on one frame.', icon: 'chevronRight', group: 'Timeline', enabled: hasClip, run: () => stepFrame(1) },
    { id: 'timeline.prev_key', title: 'Previous Key', summary: 'Pause and put the playhead on the nearest key before it, on any lane.', icon: 'chevronLeft', group: 'Timeline', enabled: hasClip, run: () => stepKey(-1) },
    { id: 'timeline.next_key', title: 'Next Key', summary: 'Pause and put the playhead on the nearest key after it, on any lane.', icon: 'chevronRight', group: 'Timeline', enabled: hasClip, run: () => stepKey(1) },
    { id: 'timeline.loop', title: 'Loop the Clip', summary: 'Turn looping over the clip\'s loop range on or off.', icon: 'loop', group: 'Timeline', run: () => press('loop') },
    { id: 'timeline.slower', title: 'Play Slower', summary: 'Step the playback speed down: 2x, 1.5x, 1x, 0.5x, 0.25x.', icon: 'chevronDown', group: 'Timeline', run: () => setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(speed) - 1)]) },
    { id: 'timeline.faster', title: 'Play Faster', summary: 'Step the playback speed up: 0.25x, 0.5x, 1x, 1.5x, 2x.', icon: 'chevronUp', group: 'Timeline', run: () => setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + 1)]) },
    { id: 'timeline.key', title: 'Key the Pose', summary: 'Key the current pose into the clip at the playhead.', icon: 'key', group: 'Timeline', keys: 'K', run: () => press('key') },
    { id: 'timeline.record', title: 'Arm Recording', summary: 'Arm or disarm recording a take: play, then drag the Pose sliders.', icon: 'record', group: 'Timeline', keys: 'R', run: () => press('record') },
  );

  stage.root.addEventListener('stage-loaded', () => {
    held = null;
    lastFrame = -1;
    if (isPlaying()) stage.showPlaying(true);
    else if (clip()) sampleAt(time());
  });

  let current = '';
  clipStore.onChange((s) => {
    const name = s.current?.name ?? '';
    if (name !== current) { current = name; pause(); release(); table = null; setTime(0); }
    else if (isPlaying()) void refreshTable();
    else if (name) sampleAt(time());
    paintClock(time());
  });
  onTime(paintClock);
  onPlaying(paintToggles);
  paintToggles();
  paintSpeed();
  paintClock(0);
});
