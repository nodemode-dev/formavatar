import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { runCommand } from '../run';
import { current, listen, refresh, selection } from './store';
import type { ToonityState } from './store';

const VIEW = `<div class="tn-puppet tn-scene">
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="view" aria-pressed="false" title="Look through the scene camera, or show the rig as posed so bones and handles line up">Camera View</button>
</div>
<p class="tn-bound tn-camera-line"></p>
<div class="tn-row">
<label class="tn-field">Pan X <input class="tn-cam-x" type="number" step="10" value="0" aria-label="Camera pan across"></label>
<label class="tn-field">Pan Y <input class="tn-cam-y" type="number" step="10" value="0" aria-label="Camera pan up"></label>
<label class="tn-field">Zoom <input class="tn-cam-zoom" type="number" min="0.05" max="20" step="0.1" value="1" aria-label="Camera zoom"></label>
<label class="tn-field">Roll <input class="tn-cam-roll" type="number" step="1" value="0" aria-label="Camera roll in degrees"></label>
</div>
<div class="tn-row">
<label class="tn-field">Key mode <select class="tn-cam-mode" aria-label="How the camera key leaves for the next">
<option value="linear">Linear</option><option value="ease">Ease</option><option value="ease_in">Ease In</option><option value="ease_out">Ease Out</option><option value="bounce">Bounce</option><option value="elastic">Elastic</option><option value="step">Step</option>
</select></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="key" title="Key the camera at the current frame with these values">Key Camera</button>
</div>
<p class="tn-bound tn-timing-line"></p>
<div class="tn-row">
<label class="tn-field">Animate on <select class="tn-every" aria-label="Hold each pose for this many frames">
<option value="1">ones</option><option value="2">twos</option><option value="3">threes</option><option value="4">fours</option>
</select></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="mute" aria-pressed="false" title="Turn the selected part's keyed channels off without losing their keys">Mute</button>
</div>
</div>`;

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const viewBtn = q<HTMLButtonElement>(root, '[data-act="view"]');
  const muteBtn = q<HTMLButtonElement>(root, '[data-act="mute"]');
  const cameraLine = q(root, '.tn-camera-line');
  const timingLine = q(root, '.tn-timing-line');
  const every = q<HTMLSelectElement>(root, '.tn-every');
  const field = (c: string): HTMLInputElement => q<HTMLInputElement>(root, c);
  const target = (): string | null => selection() ?? (current().doc?.timeline?.lanes ?? []).find((l) => l.node === 'camera')?.node ?? null;

  const paint = (s: ToonityState): void => {
    const lanes = s.doc?.timeline?.lanes ?? [];
    const cam = lanes.filter((l) => l.node === 'camera');
    const keys = new Set(cam.flatMap((l) => l.keys.map((k) => k.frame)));
    setText(cameraLine, cam.length ? `The camera has keys on ${keys.size} frame${keys.size === 1 ? '' : 's'}. Plates set further back with depth move less.` : 'No camera keys. Key the camera to pan, zoom or roll the shot.');
    setAttr(viewBtn, 'aria-pressed', String(!!s.camera));
    const node = target();
    const mine = lanes.filter((l) => l.node === node);
    setDisabled(muteBtn, !mine.length);
    if (every.disabled !== !mine.length) every.disabled = !mine.length;
    const muted = mine.length > 0 && mine.every((l) => l.muted);
    setAttr(muteBtn, 'aria-pressed', String(muted));
    setText(muteBtn, muted ? 'Unmute' : 'Mute');
    const on = String(mine[0]?.every ?? 1);
    if (every.value !== on && document.activeElement !== every) every.value = on;
    setText(timingLine, !node ? 'Select a keyed part to set its timing.' : mine.length ? `${node}: ${mine.length} keyed channel${mine.length === 1 ? '' : 's'}.` : `${node} has no keys yet.`);
  };

  root.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'view') { void runCommand('toonity.camera_view', { on: !current().camera }); return; }
    if (act === 'key') {
      const num = (c: string, d: number): number => { const v = Number(field(c).value); return Number.isFinite(v) ? v : d; };
      void runCommand('toonity.camera_set', {
        x: num('.tn-cam-x', 0), y: num('.tn-cam-y', 0), zoom: Math.min(20, Math.max(0.05, num('.tn-cam-zoom', 1))), angle: num('.tn-cam-roll', 0),
        interp: q<HTMLSelectElement>(root, '.tn-cam-mode').value, frame: Math.round(current().frame ?? 0),
      });
      return;
    }
    const node = target();
    if (act === 'mute' && node) {
      const mine = (current().doc?.timeline?.lanes ?? []).filter((l) => l.node === node);
      void runCommand('toonity.lane_set', { node, muted: !mine.every((l) => l.muted) });
    }
  });
  every.addEventListener('change', () => {
    const node = target();
    if (node) void runCommand('toonity.lane_set', { node, every: Number(every.value) });
  });

  listen((s) => paint(s));
  dock.register('scene', 'Scene and Camera', () => ({ id: 'scene', title: 'Scene and Camera', el: root, shown: () => void refresh() }));
});
