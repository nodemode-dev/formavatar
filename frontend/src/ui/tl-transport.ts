import { api } from '../io/api';
import { clipStore, type ClipView } from '../io/clips';
import { commands } from './commands';
import { notice, noticeError } from './notice';
import { el, q, setAttr, setClass, setText, store, stored } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { arm, isArmed, setTakeClock, takeLanes } from './take';
import { isPlaying, onPlaying, onTime, setPlaying, setTime, time, timecode } from './tl-clock';
import { onTimeline } from './timeline';

interface Sample { params?: Record<string, number>; controls?: Record<string, number>; expressions?: Record<string, number> }

const TRANSPORT = `<button class="ui-icon-btn" type="button" data-tl="start" title="Back to the start" aria-label="Back to the start">${icon('stop')}</button>
<button class="ui-icon-btn ui-tl-play" type="button" data-tl="play"></button>
<button class="ui-icon-btn" type="button" data-tl="loop" title="Loop the clip" aria-label="Loop the clip">${icon('loop')}</button>
<button class="ui-icon-btn ui-tl-rec" type="button" data-tl="record" title="Record a take: play, then drag the Pose sliders" aria-label="Record a take">${icon('record')}</button>
<span class="ui-tl-time" aria-live="off"></span>
<button class="ui-icon-btn" type="button" data-tl="key" title="Key the pose at the playhead" aria-label="Key the pose at the playhead">${icon('key')}</button>
<button class="ui-icon-btn" type="button" data-tl="snap" title="Snap to keys" aria-label="Snap to keys">${icon('magnet')}</button>`;

const LOOP_KEY = 'formavatar.tlLoop';
const SNAP_KEY = 'formavatar.tlSnap';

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
  let raf = 0;
  let lastT = 0;
  let held: Sample | null = null;
  let asking = false;
  let wanted: number | null = null;

  const clip = (): ClipView | null => clipStore.view().current;

  const paintToggles = (): void => {
    for (const [b, on] of [[loopBtn, loop], [snapBtn, snap], [recBtn, isArmed()]] as const) {
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-pressed', String(on));
    }
    const playing = isPlaying();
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

  const tick = (): void => {
    raf = 0;
    if (!isPlaying()) return;
    const c = clip();
    const t = stage.clipTime();
    if (c && t !== undefined) {
      if (!loop && t + 1e-6 < lastT) { pause(c.seconds); return; }
      lastT = t;
      setTime(Math.min(t, c.seconds));
    }
    raf = requestAnimationFrame(tick);
  };

  const play = (): void => {
    const c = clip();
    if (!c) return;
    release();
    if (!stage.playClip(c.name)) return;
    lastT = 0;
    setTime(0);
    setPlaying(true);
    if (!raf) raf = requestAnimationFrame(tick);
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
    stage.stopClip();
    setPlaying(false);
    const t = at ?? time();
    setTime(t);
    if (isArmed()) { arm(false); paintToggles(); void sendTake().then(() => sampleAt(t)); return; }
    sampleAt(t);
  };

  setTakeClock(() => (isPlaying() ? stage.clipTime() : undefined));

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
    if (act === 'play') { if (isPlaying()) pause(); else play(); }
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
  commands.add(
    { id: 'timeline.play', title: 'Play or Pause the Clip', summary: 'Play the timeline\'s clip on the Stage, or pause it where it is.', icon: 'play', group: 'Timeline', keys: 'P', run: () => press('play') },
    { id: 'timeline.start', title: 'Back to the Clip\'s Start', summary: 'Stop and put the playhead at the clip\'s start.', icon: 'stop', group: 'Timeline', run: () => press('start') },
    { id: 'timeline.key', title: 'Key the Pose', summary: 'Key the current pose into the clip at the playhead.', icon: 'key', group: 'Timeline', keys: 'K', run: () => press('key') },
    { id: 'timeline.record', title: 'Arm Recording', summary: 'Arm or disarm recording a take: play, then drag the Pose sliders.', icon: 'record', group: 'Timeline', keys: 'R', run: () => press('record') },
  );

  stage.root.addEventListener('stage-loaded', () => {
    held = null;
    if (isPlaying()) { const c = clip(); if (c) stage.playClip(c.name); lastT = 0; }
    else if (clip()) sampleAt(time());
  });

  let current = '';
  clipStore.onChange((s) => {
    const name = s.current?.name ?? '';
    if (name !== current) { current = name; pause(); release(); setTime(0); }
    paintClock(time());
  });
  onTime(paintClock);
  onPlaying(paintToggles);
  paintToggles();
  paintClock(0);
});
