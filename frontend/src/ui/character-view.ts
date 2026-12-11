import { onShellMounted } from '../app';
import { characterStore, type CharacterNode, type CharacterView } from '../io/character';
import { el, patchList, q, setAttr, setClass, setDisabled, setHidden, setText, setTitle } from './dom';
import { commands } from './commands';
import { openExport } from './export-dialog';
import { PANELS_RESET } from './preferences';
import { icon } from './icons';
import { thumbRow, thumbsFor, watchThumbs } from './layer-thumbs';
import { runCommand } from './run';
import { api } from '../io/api';
import { notice, noticeError } from './notice';
import { Dock, WORKSPACES } from './panel-dock';
import { Stage } from './stage';

const VIEW = `<div class="ui-char-head"><h1 class="ui-char-title">No character</h1><span class="ui-char-where"></span>
<div class="ui-char-tools"><button class="ui-btn ui-btn-ghost ui-char-formvis" type="button" title="Open the FormVis document this character was rigged from, to change its parts" hidden>${icon('layers')}<span>Open in FormVis</span></button><button class="ui-btn ui-btn-ghost ui-char-again" type="button" title="Rig again from the source, after changing it; the clips are kept, other edits made here since are not" hidden><span>Rig Again</span></button><button class="ui-btn ui-btn-ghost ui-char-export" type="button" title="Send to FormVFX or FormCut, or export a video, frames, a still, a .clm file or a web page" hidden>${icon('export')}<span>Export</span></button><button class="ui-icon-btn ui-char-undo" type="button" title="Undo the last character edit" aria-label="Undo the last character edit" disabled>${icon('undo')}</button><button class="ui-icon-btn ui-char-redo" type="button" title="Redo the character edit" aria-label="Redo the character edit" disabled>${icon('redo')}</button></div></div>
<div class="ui-char-work ui-char-dock-host"></div>`;

const LAYERS = `<div class="ui-panel-layers"><div class="ui-char-scroll" hidden><ol class="ui-char-tree" aria-label="Layers, in drawing order"></ol></div></div>`;
const WORKSPACE_TABS = `<div class="ui-segmented ui-char-workspaces" role="tablist" aria-label="Workspace"></div>`;

export interface CharacterParts { stage: Stage; pose: HTMLElement; faces: HTMLElement; motion: HTMLElement; voice: HTMLElement; layers: HTMLElement; tree: HTMLElement; work: HTMLElement; timeline: HTMLElement; dock: Dock }
let parts: CharacterParts | null = null;
const waiting: ((p: CharacterParts) => void)[] = [];

export function onCharacterView(fn: (p: CharacterParts) => void): void {
  if (parts) fn(parts);
  else waiting.push(fn);
}

const ROW = `<li class="ui-char-row"><button class="ui-icon-btn ui-char-eye" type="button"></button><span class="ui-char-thumb" aria-hidden="true"></span><span class="ui-char-name" spellcheck="false"></span><span class="ui-char-kind"></span><button class="ui-icon-btn ui-char-lock" type="button"></button></li>`;

function depths(nodes: CharacterNode[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const n of nodes) out.set(n.id, n.parent ? (out.get(n.parent) ?? 0) + 1 : 0);
  return out;
}

function fill(row: HTMLElement, n: CharacterNode, depth: number, editing: boolean): void {
  row.style.setProperty('--depth', String(depth));
  setClass(row, 'is-hidden', !n.enabled);
  const eye = q<HTMLButtonElement>(row, '.ui-char-eye');
  const label = n.enabled ? `Hide ${n.name}` : `Show ${n.name}`;
  setTitle(eye, label);
  setAttr(eye, 'aria-label', label);
  setAttr(eye, 'aria-pressed', n.enabled ? 'true' : 'false');
  const glyph = n.enabled ? 'shown' : 'hidden';
  if (eye.dataset.glyph !== glyph) { eye.dataset.glyph = glyph; eye.innerHTML = icon(glyph); }
  if (!editing) setText(q(row, '.ui-char-name'), n.name);
  const look: string[] = [];
  if (typeof n.opacity === 'number' && n.opacity < 1) look.push(`${Math.round(n.opacity * 100)}%`);
  if (n.blend && n.blend !== 'Normal') look.push(n.blend.replace(/([a-z])([A-Z])/g, '$1 $2'));
  setText(q(row, '.ui-char-kind'), look.join(' · '));
  if (row.dataset.kind !== n.kind) row.dataset.kind = n.kind;
  setTitle(row, [n.name, n.kind.replace(/_/g, ' '), ...look, `depth ${n.z}`].join(' · '));
}

onShellMounted(({ hosts }) => {
  const main = hosts.main;
  main.setAttribute('aria-label', 'Character');
  main.innerHTML = VIEW;
  const title = q(main, '.ui-char-title');
  const where = q(main, '.ui-char-where');
  const undo = q<HTMLButtonElement>(main, '.ui-char-undo');
  const redo = q<HTMLButtonElement>(main, '.ui-char-redo');
  const layersPanel = el(LAYERS);
  const formvis = q<HTMLButtonElement>(main, '.ui-char-formvis');
  const again = q<HTMLButtonElement>(main, '.ui-char-again');
  formvis.addEventListener('click', () => { void runCommand('rig.open_in_formvis'); });
  again.addEventListener('click', () => {
    void api.run('rig.again', {}).then((reply) => {
      const carried = (reply as { carried?: { clips: string[]; dropped: string[][] } }).carried;
      if (!carried) return;
      const lost = carried.dropped.length;
      notice(`Rigged again with ${carried.clips.length} clip${carried.clips.length === 1 ? '' : 's'} kept` + (lost ? `; ${lost} lane${lost === 1 ? '' : 's'} the new rig has no param for ${lost === 1 ? 'was' : 'were'} left out (${carried.dropped.slice(0, 3).map(([c, t]) => `${c}: ${t}`).join(', ')}${lost > 3 ? ', ...' : ''}).` : '.'), lost ? 'info' : 'ok');
    }, noticeError);
  });
  const exporting = q<HTMLButtonElement>(main, '.ui-char-export');
  exporting.addEventListener('click', openExport);
  const titleTools = document.querySelector<HTMLElement>('.ui-topbar-tools');
  if (titleTools) {
    titleTools.prepend(undo, redo, el('<span class="ui-topbar-sep" aria-hidden="true"></span>'));
    titleTools.append(exporting);
    setClass(exporting, 'ui-btn-ghost', false);
    setClass(exporting, 'ui-topbar-export', true);
  }
  const scroll = q(layersPanel, '.ui-char-scroll');
  watchThumbs(scroll);
  const tree = q<HTMLOListElement>(layersPanel, '.ui-char-tree');
  let editing: string | null = null;
  let nodes: CharacterNode[] = [];

  const paint = (v: CharacterView): void => {
    nodes = v.nodes;
    const s = v.state;
    setText(title, s.open ? (s.name ?? 'Untitled character') : 'No character');
    const from = s.project ?? s.path ?? (s.source ? `rigged from ${s.source.replace(/^.*[\\/]/, '')}` : 'demo character');
    setText(where, s.open ? `${from} · ${v.nodes.length} layers${s.unsaved ? ' · unsaved' : ''}` : '');
    setDisabled(undo, !s.open || !s.undo);
    setDisabled(redo, !s.open || !s.redo);
    setHidden(formvis, !(s.open && s.source && /\.(fvd|fmv|formvis)$/i.test(s.source)));
    setHidden(again, !(s.open && s.source));
    setHidden(exporting, !s.open);
    setHidden(scroll, !s.open);
    const depth = depths(v.nodes);
    thumbsFor(s.open ? `${s.tab ?? ''}|${s.path ?? ''}|${s.name ?? ''}` : '');
    patchList<CharacterNode>(tree, v.nodes, {
      key: (n) => n.id,
      create: () => el(ROW),
      update: (row, n) => {
        if (v.whole || v.changed.has(n.id)) fill(row, n, depth.get(n.id) ?? 0, editing === n.id);
        thumbRow(row, n.id, n.kind);
      },
    });
  };

  const finish = (row: HTMLElement, keep: boolean): void => {
    const id = row.dataset.key;
    const name = q(row, '.ui-char-name');
    name.removeAttribute('contenteditable');
    editing = null;
    const before = nodes.find((n) => n.id === id)?.name ?? '';
    const text = (name.textContent ?? '').trim();
    if (!keep || !id || !text || text === before) { setText(name, before); return; }
    void runCommand('character.rename_node', { node: id, name: text }).then((ok) => { if (!ok) setText(name, before); });
  };

  tree.addEventListener('click', (e) => {
    const eye = (e.target as HTMLElement).closest<HTMLButtonElement>('.ui-char-eye');
    const id = eye?.closest<HTMLElement>('.ui-char-row')?.dataset.key;
    if (!eye || !id) return;
    void runCommand('character.show_node', { node: id, shown: eye.getAttribute('aria-pressed') !== 'true' });
  });

  const rename = (row: HTMLElement): void => {
    const name = q(row, '.ui-char-name');
    if (!row.dataset.key || editing) return;
    editing = row.dataset.key;
    name.setAttribute('contenteditable', 'plaintext-only');
    name.focus();
    const range = document.createRange();
    range.selectNodeContents(name);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  };

  tree.addEventListener('dblclick', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-char-name')?.closest<HTMLElement>('.ui-char-row');
    if (row) rename(row);
  });

  tree.addEventListener('keydown', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-char-row');
    if (row && !editing && e.key === 'F2') { e.preventDefault(); rename(row); return; }
    if (!row || editing !== row.dataset.key) return;
    if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLElement).blur(); }
    if (e.key === 'Escape') { e.preventDefault(); finish(row, false); }
  });

  tree.addEventListener('focusout', (e) => {
    const name = e.target as HTMLElement;
    const row = name.classList.contains('ui-char-name') ? name.closest<HTMLElement>('.ui-char-row') : null;
    if (row && editing === row.dataset.key) finish(row, true);
  });

  undo.addEventListener('click', () => { void runCommand('character.undo'); });
  redo.addEventListener('click', () => { void runCommand('character.redo'); });

  const work = q(main, '.ui-char-work');
  const dock = new Dock();
  work.append(dock.el);
  const body = (id: string): HTMLElement => el(`<div class="ui-group-body" data-body="${id}"></div>`);
  const panels = { pose: body('pose'), faces: body('faces'), motion: body('motion'), voice: body('voice') };
  const timelinePanel = el('<section class="ui-timeline" aria-label="Timeline" tabindex="-1"></section>');
  const stageHost = el('<div class="ui-char-stage-host"></div>');
  dock.register('layers', 'Layers', () => ({ id: 'layers', title: 'Layers', el: layersPanel }));
  dock.register('stage', 'Stage', () => ({ id: 'stage', title: 'Stage', el: stageHost }));
  dock.register('timeline', 'Timeline', () => ({ id: 'timeline', title: 'Timeline', el: timelinePanel }));
  dock.register('pose', 'Pose', () => ({ id: 'pose', title: 'Pose', el: panels.pose }));
  dock.register('faces', 'Faces', () => ({ id: 'faces', title: 'Faces', el: panels.faces }));
  dock.register('motion', 'Physics', () => ({ id: 'motion', title: 'Physics', el: panels.motion }));
  dock.register('voice', 'Voice', () => ({ id: 'voice', title: 'Voice', el: panels.voice }));

  const switcher = el(WORKSPACE_TABS);
  q(main, '.ui-char-head').insertBefore(switcher, q(main, '.ui-char-tools'));
  for (const name of Object.keys(WORKSPACES)) {
    const b = el<HTMLButtonElement>(`<button type="button" role="tab"></button>`);
    b.dataset.workspace = name;
    setText(b, name);
    switcher.append(b);
  }
  switcher.addEventListener('click', (e) => {
    const name = (e.target as HTMLElement).closest<HTMLElement>('[data-workspace]')?.dataset.workspace;
    if (name) dock.switchTo(name);
  });
  dock.onWorkspace = (name) => {
    for (const b of Array.from(switcher.children) as HTMLElement[]) {
      setClass(b, 'is-active', b.dataset.workspace === name);
      setAttr(b, 'aria-selected', String(b.dataset.workspace === name));
    }
  };
  commands.add(
    { id: 'panels.fold', title: 'Maximize the Stage', summary: 'Give the Stage the whole window, or put the panels back.', icon: 'maximize', group: 'View', keys: 'Mod+\\', enabled: () => characterStore.view().state.open, run: () => dock.toggleMaximize('stage') },
    { id: 'workspace.reset', title: 'Reset the Workspace', summary: 'Lay the current workspace out as it first was.', icon: 'reset', group: 'Window', enabled: () => characterStore.view().state.open, run: () => dock.resetWorkspace() },
    ...Object.keys(WORKSPACES).map((name) => ({ id: `workspace.${name.toLowerCase().replace(/[^a-z]+/g, '_')}`, title: `${name} Workspace`, summary: `Switch the character view to the ${name} workspace.`, icon: 'layers', group: 'Window', enabled: () => characterStore.view().state.open, run: () => dock.switchTo(name) })),
  );
  window.addEventListener(PANELS_RESET, () => dock.resetAll());

  const stage = new Stage();
  const onStage = (): boolean => characterStore.view().state.open && !work.closest('[hidden]') && work.offsetWidth > 0;
  commands.add(
    { id: 'view.zoom_in', title: 'Zoom In', summary: 'Zoom the Stage in, about its centre.', icon: 'zoomIn', group: 'View', keys: 'Mod+=', enabled: onStage, run: () => stage.zoomStep(true) },
    { id: 'view.zoom_out', title: 'Zoom Out', summary: 'Zoom the Stage out, about its centre.', icon: 'zoomOut', group: 'View', keys: 'Mod+-', enabled: onStage, run: () => stage.zoomStep(false) },
    { id: 'view.fit', title: 'Fit on Screen', summary: 'Frame the whole character, or the head in Head framing, again.', icon: 'fit', group: 'View', keys: 'Mod+0', enabled: onStage, run: () => stage.fitView() },
    { id: 'view.actual', title: 'Zoom to 100%', summary: 'Zoom back to the framing\'s own size, keeping where the view is.', icon: 'fit', group: 'View', keys: 'Mod+1', enabled: onStage, run: () => stage.zoomAt(1) },
  );
  stageHost.append(stage.root);
  parts = { stage, ...panels, layers: layersPanel, tree, work, timeline: timelinePanel, dock };
  for (const fn of waiting.splice(0)) fn(parts);
  dock.load();
  let selected: string | null = null;
  const select = (id: string | null, reveal: boolean): void => {
    if (selected === id) return;
    if (selected) setClass(tree.querySelector<HTMLElement>(`.ui-char-row[data-key="${CSS.escape(selected)}"]`), 'is-selected', false);
    selected = id;
    const row = id ? tree.querySelector<HTMLElement>(`.ui-char-row[data-key="${CSS.escape(id)}"]`) : null;
    setClass(row, 'is-selected', true);
    if (row && reveal) row.scrollIntoView({ block: 'nearest' });
    tree.dispatchEvent(new CustomEvent('layer-select', { detail: id }));
    stage.showMesh(id);
  };
  stage.root.addEventListener('stage-pick', (e) => select((e as CustomEvent<string | null>).detail, true));
  tree.addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-char-row');
    if (row && !(e.target as HTMLElement).closest('.ui-char-eye, .ui-char-lock')) select(row.dataset.key ?? null, false);
  });
  void characterStore.ready.then(() => { if (characterStore.view().state.open) void stage.load(); });

  characterStore.onChange(paint);
  paint(characterStore.view());
  characterStore.start();
});
