import { onShellMounted } from '../app';
import { commands, keyCaps, keyLabel } from './commands';
import { el, q, setAttr, setClass, setHidden, setHtml, setText } from './dom';
import { icon } from './icons';
import { flip, onTools, tools, useTool, type Tool, type Toggle } from './stage-tools';

interface RailTool { id: Tool | Toggle; glyph: string; title: string; keys: string; kind: 'tool' | 'toggle' }

const RAIL: RailTool[] = [
  { id: 'pick', glyph: 'target', title: 'Pick a part on the Stage', keys: 'V', kind: 'tool' },
  { id: 'pan', glyph: 'hand', title: 'Move the view (or hold Space, or drag with the middle button)', keys: 'H', kind: 'tool' },
  { id: 'look', glyph: 'eye', title: 'Eyes follow the pointer', keys: 'L', kind: 'toggle' },
  { id: 'blink', glyph: 'blink', title: 'Blinking', keys: 'B', kind: 'toggle' },
  { id: 'motion', glyph: 'wind', title: 'Moving parts: hair and cloth sway', keys: 'M', kind: 'toggle' },
  { id: 'zones', glyph: 'layers', title: 'Show the hit zones', keys: 'Z', kind: 'toggle' },
  { id: 'mesh', glyph: 'mesh', title: 'Show the selected part\'s mesh', keys: 'W', kind: 'toggle' },
];

for (const t of RAIL) {
  commands.add({
    id: `stage.${t.id}`,
    title: t.kind === 'tool' ? `${t.id === 'pick' ? 'Pick' : 'Pan'} Tool` : t.title,
    summary: t.title,
    icon: t.glyph,
    group: 'Stage',
    keys: t.keys,
    run: () => { if (t.kind === 'tool') useTool(t.id as Tool); else flip(t.id as Toggle); },
  });
}

const TIP_DELAY_MS = 350;
let tip: HTMLElement | null = null;
let tipTimer = 0;

/** The family's rail flyout: the tool's name and its key as a cap, beside the rail, in place of the system tooltip. */
function showTip(b: HTMLElement, label: string, keys: string, delay = TIP_DELAY_MS): void {
  window.clearTimeout(tipTimer);
  tipTimer = window.setTimeout(() => {
    tip ??= (document.getElementById('overlay-root') ?? document.body).appendChild(el('<div class="ui-rail-tip" role="tooltip" hidden><span class="ui-rail-tip-label"></span><span class="ui-rail-tip-keys"></span></div>'));
    setText(q(tip, '.ui-rail-tip-label'), label);
    setHtml(q(tip, '.ui-rail-tip-keys'), keyCaps(keyLabel(keys)), keys);
    const r = b.getBoundingClientRect();
    tip.style.left = `${Math.round(r.right + 8)}px`;
    tip.style.top = `${Math.round(r.top + r.height / 2)}px`;
    setHidden(tip, false);
  }, delay);
}

function hideTip(): void {
  window.clearTimeout(tipTimer);
  if (tip) setHidden(tip, true);
}

onShellMounted(({ hosts }) => {
  const rail = hosts.panel;
  rail.setAttribute('aria-label', 'Stage tools');
  setAttr(rail, 'role', 'toolbar');
  setAttr(rail, 'aria-orientation', 'vertical');
  const buttons = new Map<string, HTMLButtonElement>();
  RAIL.forEach((t, i) => {
    if (i > 0 && RAIL[i - 1].kind !== t.kind) rail.append(el('<span class="ui-rail-dash" aria-hidden="true"></span>'));
    const b = el<HTMLButtonElement>(`<button class="ui-rail-tool" type="button">${icon(t.glyph)}</button>`);
    setAttr(b, 'aria-label', t.title);
    setAttr(b, 'aria-keyshortcuts', t.keys);
    b.addEventListener('click', () => { hideTip(); commands.get(`stage.${t.id}`)?.run(); });
    b.addEventListener('pointerenter', () => showTip(b, t.title, t.keys));
    b.addEventListener('focus', () => showTip(b, t.title, t.keys, 0));
    b.addEventListener('pointerleave', hideTip);
    b.addEventListener('blur', hideTip);
    buttons.set(t.id, b);
    rail.append(b);
  });
  const paint = (): void => {
    const s = tools();
    for (const t of RAIL) {
      const on = t.kind === 'tool' ? s.tool === t.id : s[t.id as Toggle];
      const b = buttons.get(t.id);
      setClass(b ?? null, 'is-active', on);
      if (b) setAttr(b, 'aria-pressed', String(on));
    }
  };
  onTools(paint);
  paint();
});
