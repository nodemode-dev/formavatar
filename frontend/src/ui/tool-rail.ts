import { onShellMounted } from '../app';
import { commands } from './commands';
import { el, setAttr, setClass } from './dom';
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

onShellMounted(({ hosts }) => {
  const rail = hosts.panel;
  rail.setAttribute('aria-label', 'Stage tools');
  setAttr(rail, 'role', 'toolbar');
  setAttr(rail, 'aria-orientation', 'vertical');
  const buttons = new Map<string, HTMLButtonElement>();
  RAIL.forEach((t, i) => {
    if (i > 0 && RAIL[i - 1].kind !== t.kind) rail.append(el('<span class="ui-rail-dash" aria-hidden="true"></span>'));
    const b = el<HTMLButtonElement>(`<button class="ui-rail-tool" type="button">${icon(t.glyph)}</button>`);
    b.title = `${t.title} (${t.keys})`;
    setAttr(b, 'aria-label', t.title);
    b.addEventListener('click', () => commands.get(`stage.${t.id}`)?.run());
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
