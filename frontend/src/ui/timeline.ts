import { catalogue } from '../io/catalogue';
import { clipStore, type ClipView, type ClipsState } from '../io/clips';
import { onCharacterView } from './character-view';
import { q, setAttr, setClass, setDisabled, setHidden } from './dom';
import { icon } from './icons';
import { PointMenu, type PointItem } from './point-menu';
import { invoke, runCommand } from './run';
import type { Stage } from './stage';

const VIEW = `<div class="ui-group-head ui-tl-head">
<select class="ui-input ui-tl-clip" aria-label="Clip"></select>
<button class="ui-icon-btn" type="button" data-act="new" title="New clip" aria-label="New clip">${icon('add')}</button>
<button class="ui-icon-btn" type="button" data-act="duplicate" title="Duplicate the clip" aria-label="Duplicate the clip">${icon('copy')}</button>
<button class="ui-icon-btn" type="button" data-act="rename" title="Rename the clip" aria-label="Rename the clip">${icon('edit')}</button>
<button class="ui-icon-btn" type="button" data-act="remove" title="Remove the clip" aria-label="Remove the clip">${icon('delete')}</button>
<button class="ui-icon-btn ui-tl-clip-more" type="button" data-act="clip-menu" title="Clip" aria-label="Clip" aria-haspopup="menu">${icon('more')}</button>
<span class="ui-tl-sep"></span>
<span class="ui-tl-transport"></span>
<span class="ui-tl-grow"></span>
<span class="ui-tl-timing"></span>
<button class="ui-icon-btn" type="button" data-act="fold" title="Fold the timeline" aria-label="Fold the timeline">${icon('chevronDown')}</button>
</div>
<div class="ui-tl-body"></div>
<div class="ui-group-empty" data-empty="closed">Open a character to animate it.</div>
<div class="ui-group-empty" data-empty="none" hidden><p>This character has no clips yet.</p><button class="ui-btn" type="button" data-act="new">${icon('add')}<span>New clip</span></button></div>`;

export interface TimelineParts { root: HTMLElement; body: HTMLElement; head: HTMLElement; stage: Stage; clip: () => ClipView | null }
type Hook = (t: TimelineParts) => void;
const hooks: Hook[] = [];
let mounted: TimelineParts | null = null;

export function onTimeline(fn: Hook): void {
  if (mounted) fn(mounted);
  else hooks.push(fn);
}

function uniqueName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;
  for (let i = 2; ; i++) if (!taken.includes(`${base} ${i}`)) return `${base} ${i}`;
}

onCharacterView(({ timeline, stage }) => {
  timeline.innerHTML = VIEW;
  const head = q(timeline, '.ui-tl-head');
  const body = q(timeline, '.ui-tl-body');
  const select = q<HTMLSelectElement>(timeline, '.ui-tl-clip');
  const closed = q(timeline, '[data-empty="closed"]');
  const none = q(timeline, '[data-empty="none"]');
  let state: ClipsState = clipStore.view();

  const paint = (s: ClipsState): void => {
    state = s;
    setHidden(closed, s.open);
    setHidden(none, !(s.open && !s.names.length));
    setHidden(body, !(s.open && s.current));
    setClass(timeline, 'has-clip', Boolean(s.open && s.current));
    const names = s.names.join('\n');
    if (select.dataset.names !== names) {
      select.dataset.names = names;
      select.replaceChildren(...s.names.map((n) => new Option(n, n)));
    }
    if (s.current && select.value !== s.current.name) select.value = s.current.name;
    select.disabled = !s.names.length;
    for (const b of Array.from(head.querySelectorAll<HTMLButtonElement>('[data-act="duplicate"], [data-act="rename"], [data-act="remove"]'))) setDisabled(b, !s.current);
  };

  select.addEventListener('change', () => clipStore.choose(select.value));
  const clipMenu = new PointMenu('Clip');
  timeline.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (button?.dataset.act === 'clip-menu') {
      const r = button.getBoundingClientRect();
      const item = (label: string, glyph: string, name: string): PointItem => ({ label, icon: glyph, run: () => { head.querySelector<HTMLElement>(`:scope > [data-act="${name}"]`)?.click(); } });
      clipMenu.openAt(r.left, r.bottom + 4, [item('New clip', 'add', 'new'), ...(state.current ? [item('Duplicate the clip', 'copy', 'duplicate'), item('Rename the clip', 'edit', 'rename'), item('Remove the clip', 'delete', 'remove')] : [])], button);
      return;
    }
    const act = button?.dataset.act;
    const current = state.current;
    if (act === 'new') {
      const name = uniqueName('Clip', state.names);
      void runCommand('clip.new', { name, seconds: 10, rate: 30 }).then((ok) => { if (ok) clipStore.choose(name); });
    }
    if (act === 'duplicate' && current) {
      const name = uniqueName(`${current.name} copy`, state.names);
      void runCommand('clip.duplicate', { clip: current.name, name }).then((ok) => { if (ok) clipStore.choose(name); });
    }
    if (act === 'rename' && current) { const cmd = catalogue.find('clip.rename'); if (cmd) invoke(cmd, { clip: current.name }); }
    if (act === 'remove' && current) void runCommand('clip.remove', { clip: current.name });
  });

  clipStore.onChange(paint);
  paint(state);
  clipStore.start();
  mounted = { root: timeline, body, head, stage, clip: () => state.current };
  for (const fn of hooks.splice(0)) fn(mounted);
  setAttr(timeline, 'data-ready', 'true');
});
