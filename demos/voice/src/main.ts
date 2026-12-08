import { startLipSync, type LipSync, type Player, type ShapeReader } from '@catchlight/player';
import { icon } from '../../../frontend/src/ui/icons';
import { label, q, setClass, setText, startShell } from '../../../demo/src/kit/shell';
import './voice.css';

const SIDE = `<div class="demo-tabs"><button type="button" class="is-active">Voice</button></div>
<div class="demo-pane">
<p class="demo-head">Speak with</p>
<div class="vo-sources">
<button class="ui-btn vo-src" type="button" data-src="sing">${icon('voice')}<span>Sing the vowels</span></button>
<button class="ui-btn vo-src" type="button" data-src="mic">${icon('voice')}<span>Your microphone</span></button>
<label class="ui-btn vo-src" data-src="file">${icon('open')}<span>An audio file</span><input type="file" accept="audio/*" hidden></label>
<button class="ui-btn ui-btn-ghost vo-stop" type="button" disabled><span>Stop</span></button></div>
<p class="demo-head">Read the voice with</p>
<div class="ui-segmented vo-reader"><button type="button" class="is-active" data-reader="fitted">Fitted</button><button type="button" data-reader="formants">Formants</button></div>
<p class="demo-note">Fitted is catchlight's default, a small network fitted to synthesized speech. Formants reads the vowels by rule. The same two readers bake a line into a clip in FormAvatar.</p>
<p class="demo-head">Mouth shapes now</p>
<div class="vo-level"><span class="vo-level-fill"></span></div>
<div class="vo-meters"></div>
<p class="demo-head">Feeling</p>
<div class="demo-chips vo-expr"></div>
<audio class="vo-audio" hidden></audio>
</div>`;

const VOWELS: Array<[string, number, number, number]> = [['a', 800, 1200, 2500], ['e', 400, 2000, 2600], ['i', 270, 2300, 3000], ['o', 450, 800, 2600], ['u', 300, 870, 2250]];

const shell = startShell({ page: 'voice', side: SIDE, zone: 'head' });
const side = shell.side;
const meters = q(side, '.vo-meters');
const levelFill = q(side, '.vo-level-fill');
const stopBtn = q<HTMLButtonElement>(side, '.vo-stop');
const audio = q<HTMLAudioElement>(side, '.vo-audio');
let reader: ShapeReader = 'fitted';
let lip: LipSync | null = null;
let singer: { context: AudioContext; timer: number } | null = null;
let player: Player | null = null;
const bars = new Map<string, HTMLElement>();

function stopAll(): void {
  lip?.stop();
  lip = null;
  if (singer) { clearTimeout(singer.timer); void singer.context.close(); singer = null; }
  audio.pause();
  player?.clearVoice();
  for (const b of Array.from(side.querySelectorAll('.vo-src'))) setClass(b, 'is-active', false);
  stopBtn.disabled = true;
}

function started(src: string, said: string): void {
  setClass(q(side, `.vo-src[data-src="${src}"]`), 'is-active', true);
  stopBtn.disabled = false;
  shell.say(said);
}

function sing(context: AudioContext, out: AudioNode): number {
  const t0 = context.currentTime + 0.05;
  const source = context.createOscillator();
  source.type = 'sawtooth';
  source.frequency.setValueAtTime(140, t0);
  const vibrato = context.createOscillator();
  const depth = context.createGain();
  vibrato.frequency.value = 5;
  depth.gain.value = 3;
  vibrato.connect(depth).connect(source.frequency);
  const voice = context.createGain();
  voice.gain.setValueAtTime(0, t0);
  const filters = [0, 1, 2].map((i) => {
    const f = context.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = [9, 12, 14][i];
    const g = context.createGain();
    g.gain.value = [1, 0.6, 0.3][i];
    source.connect(f).connect(g).connect(voice);
    return f;
  });
  voice.connect(out);
  let t = t0;
  const order = [0, 1, 2, 3, 4, 0, 3, 2, 1, 4, 0, 0];
  for (const i of order) {
    const [, f1, f2, f3] = VOWELS[i];
    filters[0].frequency.setValueAtTime(f1, t);
    filters[1].frequency.setValueAtTime(f2, t);
    filters[2].frequency.setValueAtTime(f3, t);
    source.frequency.setValueAtTime(120 + i * 12, t);
    voice.gain.setValueAtTime(0, t);
    voice.gain.linearRampToValueAtTime(0.5, t + 0.05);
    voice.gain.setValueAtTime(0.5, t + 0.38);
    voice.gain.linearRampToValueAtTime(0, t + 0.46);
    t += 0.6;
  }
  source.start(t0);
  vibrato.start(t0);
  source.stop(t);
  vibrato.stop(t);
  return (t - context.currentTime) * 1000;
}

async function startSinging(): Promise<void> {
  if (!player) return;
  stopAll();
  const context = new AudioContext();
  const out = context.createGain();
  out.connect(context.destination);
  const p = player;
  lip = await startLipSync(p, out, { reader });
  const again = (): void => { if (singer) singer.timer = window.setTimeout(again, sing(context, out)); };
  singer = { context, timer: 0 };
  await context.resume();
  again();
  started('sing', 'Singing a, e, i, o, u from a formant synthesizer in this page');
}

async function startMic(): Promise<void> {
  if (!player) return;
  stopAll();
  try {
    lip = await startLipSync(player, undefined, { reader });
    started('mic', 'Listening to your microphone; nothing leaves this page');
  } catch (err) {
    shell.say(err instanceof Error ? `The microphone was not opened: ${err.message}` : 'The microphone was not opened.');
  }
}

async function startFile(file: File): Promise<void> {
  if (!player) return;
  stopAll();
  audio.src = URL.createObjectURL(file);
  lip = await startLipSync(player, audio, { reader, delaySound: true });
  await audio.play();
  started('file', `Playing ${file.name}`);
}

q(side, '.vo-src[data-src="sing"]').addEventListener('click', () => void startSinging());
q(side, '.vo-src[data-src="mic"]').addEventListener('click', () => void startMic());
const fileInput = q<HTMLInputElement>(side, '.vo-src[data-src="file"] input');
fileInput.addEventListener('change', () => { const f = fileInput.files?.[0]; fileInput.value = ''; if (f) void startFile(f); });
audio.addEventListener('ended', () => { stopAll(); shell.say('The file has ended.'); });
stopBtn.addEventListener('click', () => { stopAll(); shell.say('Stopped.'); });
for (const b of Array.from(side.querySelectorAll<HTMLButtonElement>('.vo-reader button'))) {
  b.addEventListener('click', () => {
    reader = (b.dataset.reader as ShapeReader) ?? 'fitted';
    for (const o of Array.from(side.querySelectorAll('.vo-reader button'))) setClass(o, 'is-active', o === b);
    const on = side.querySelector<HTMLElement>('.vo-src.is-active')?.dataset.src;
    if (on === 'sing') void startSinging();
    else if (on === 'mic') void startMic();
  });
}

function meter(): void {
  const v = lip?.voice ?? player?.voice();
  levelFill.style.transform = `scaleX(${Math.min(1, (v?.level ?? 0) * 3)})`;
  for (const [name, bar] of bars) bar.style.transform = `scaleX(${Math.min(1, v?.visemes[name] ?? 0)})`;
  requestAnimationFrame(meter);
}

shell.onPlayer((p) => {
  stopAll();
  player = p;
  p.stop();
  const shapes = p.lipSyncVisemes().length ? p.lipSyncVisemes() : p.visemes();
  bars.clear();
  meters.replaceChildren(...shapes.map((name) => {
    const row = document.createElement('div');
    row.className = 'vo-meter';
    row.innerHTML = '<span class="vo-meter-name"></span><span class="vo-meter-track"><span class="vo-meter-fill"></span></span>';
    setText(q(row, '.vo-meter-name'), label(name));
    bars.set(name, q(row, '.vo-meter-fill'));
    return row;
  }));
  let shown: string | undefined;
  const expr = q(side, '.vo-expr');
  expr.replaceChildren(...p.expressions().map((name) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ui-btn';
    b.textContent = label(name);
    b.addEventListener('click', () => {
      shown = shown === name ? undefined : name;
      p.express(shown, { weight: 1, fade: 0.35 });
      for (const o of Array.from(expr.children)) setClass(o, 'is-active', o === b && shown !== undefined);
    });
    return b;
  }));
  shell.say('Pick something to speak with: the vowel synthesizer needs no microphone');
});
requestAnimationFrame(meter);
