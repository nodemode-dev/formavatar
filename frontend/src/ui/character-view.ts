import { onShellMounted } from '../app';
import { characterStore, type CharacterNode, type CharacterView } from '../io/character';
import { el, patchList, q, setAttr, setClass, setDisabled, setHidden, setText, setTitle, store, stored } from './dom';
import { commands } from './commands';
import { openExport } from './export-dialog';
import { PANELS_RESET } from './preferences';
import { icon } from './icons';
import { runCommand } from './run';
import { Stage } from './stage';

const VIEW = `<div class="ui-char-head"><h1 class="ui-char-title">No character</h1><span class="ui-char-where"></span>
<div class="ui-char-tools"><button class="ui-btn ui-btn-ghost ui-char-formvis" type="button" title="Open the FormVis document this character was rigged from, to change its parts" hidden>${icon('layers')}<span>Open in FormVis</span></button><button class="ui-btn ui-btn-ghost ui-char-again" type="button" title="Rig again from the source, after changing it; edits made here since are not kept" hidden><span>Rig Again</span></button><button class="ui-btn ui-btn-ghost ui-char-export" type="button" title="Send to FormVFX or FormCut, or export a video, frames, a still, a .clm file or a web page" hidden>${icon('export')}<span>Export</span></button><button class="ui-icon-btn ui-char-undo" type="button" title="Undo the last character edit" aria-label="Undo the last character edit" disabled>${icon('undo')}</button><button class="ui-icon-btn ui-char-redo" type="button" title="Redo the character edit" aria-label="Redo the character edit" disabled>${icon('redo')}</button></div></div>
<div class="ui-char-work"><div class="ui-char-stage-col"><div class="ui-char-stage-host"></div><div class="ui-tl-split" role="separator" aria-orientation="horizontal" aria-label="Resize the timeline" tabindex="0"></div><section class="ui-timeline" aria-label="Timeline" tabindex="-1"></section></div><div class="ui-side" aria-label="Character panels">
<nav class="ui-side-strip" aria-label="Character panels, folded"><button class="ui-icon-btn" type="button" data-strip="pose" title="Pose" aria-label="Pose">${icon('pose')}</button><button class="ui-icon-btn" type="button" data-strip="faces" title="Faces" aria-label="Faces">${icon('smile')}</button><button class="ui-icon-btn" type="button" data-strip="motion" title="Motion" aria-label="Motion">${icon('wind')}</button><button class="ui-icon-btn" type="button" data-strip="voice" title="Voice" aria-label="Voice">${icon('voice')}</button><span class="ui-side-strip-sep"></span><button class="ui-icon-btn" type="button" data-strip="layers" title="Layers" aria-label="Layers">${icon('layers')}</button><button class="ui-icon-btn ui-side-unfold" type="button" data-strip="unfold" title="Show the panels" aria-label="Show the panels">${icon('chevronLeft')}</button></nav>
<section class="ui-group ui-group-pose"><div class="ui-group-head"><div class="ui-group-tabs" role="tablist" aria-label="Pose and faces"><button class="ui-group-tab is-active" type="button" role="tab" aria-selected="true" data-tab="pose">Pose</button><button class="ui-group-tab" type="button" role="tab" aria-selected="false" data-tab="faces">Faces</button><button class="ui-group-tab" type="button" role="tab" aria-selected="false" data-tab="motion">Motion</button><button class="ui-group-tab" type="button" role="tab" aria-selected="false" data-tab="voice">Voice</button></div><button class="ui-icon-btn ui-side-fold" type="button" title="Fold the panels to icons" aria-label="Fold the panels to icons">${icon('chevronRight')}</button></div><div class="ui-group-body" data-body="pose"></div><div class="ui-group-body" data-body="faces" hidden></div><div class="ui-group-body" data-body="motion" hidden></div><div class="ui-group-body" data-body="voice" hidden></div></section>
<div class="ui-split" role="separator" aria-orientation="horizontal" aria-label="Resize Pose and Layers" tabindex="0"></div>
<section class="ui-group ui-group-layers"><div class="ui-group-head"><div class="ui-group-tabs"><span class="ui-group-tab is-active">Layers <span class="ui-char-layers-count"></span></span></div></div><div class="ui-layer-bar" hidden></div><div class="ui-char-scroll" hidden><ol class="ui-char-tree" aria-label="Layers, in drawing order"></ol></div></section>
</div></div>`;

const SPLIT_KEY = 'formavatar.poseShare';
const FOLD_KEY = 'formavatar.sideFolded';

export interface CharacterParts { stage: Stage; pose: HTMLElement; faces: HTMLElement; motion: HTMLElement; voice: HTMLElement; layers: HTMLElement; tree: HTMLElement; work: HTMLElement; timeline: HTMLElement }
let parts: CharacterParts | null = null;
const waiting: ((p: CharacterParts) => void)[] = [];

export function onCharacterView(fn: (p: CharacterParts) => void): void {
  if (parts) fn(parts);
  else waiting.push(fn);
}

const ROW = `<li class="ui-char-row"><button class="ui-icon-btn ui-char-eye" type="button"></button><span class="ui-char-name" spellcheck="false"></span><span class="ui-char-kind"></span><button class="ui-icon-btn ui-char-lock" type="button"></button></li>`;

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
  const look = [n.kind];
  if (typeof n.opacity === 'number' && n.opacity < 1) look.push(`${Math.round(n.opacity * 100)}%`);
  if (n.blend && n.blend !== 'Normal') look.push(n.blend.replace(/([a-z])([A-Z])/g, '$1 $2'));
  setText(q(row, '.ui-char-kind'), look.join(' · '));
  setTitle(row, `${n.id} · depth ${n.z}`);
}

onShellMounted(({ hosts }) => {
  const main = hosts.main;
  main.setAttribute('aria-label', 'Character');
  main.innerHTML = VIEW;
  const title = q(main, '.ui-char-title');
  const where = q(main, '.ui-char-where');
  const undo = q<HTMLButtonElement>(main, '.ui-char-undo');
  const redo = q<HTMLButtonElement>(main, '.ui-char-redo');
  const layersCount = q(main, '.ui-char-layers-count');
  const formvis = q<HTMLButtonElement>(main, '.ui-char-formvis');
  const again = q<HTMLButtonElement>(main, '.ui-char-again');
  formvis.addEventListener('click', () => { void runCommand('rig.open_in_formvis'); });
  again.addEventListener('click', () => { void runCommand('rig.again'); });
  const exporting = q<HTMLButtonElement>(main, '.ui-char-export');
  exporting.addEventListener('click', openExport);
  const titleTools = document.querySelector<HTMLElement>('.ui-topbar-tools');
  if (titleTools) {
    titleTools.prepend(undo, redo, el('<span class="ui-topbar-sep" aria-hidden="true"></span>'));
    titleTools.append(exporting);
    setClass(exporting, 'ui-btn-ghost', false);
    setClass(exporting, 'ui-topbar-export', true);
  }
  const scroll = q(main, '.ui-char-scroll');
  const tree = q<HTMLOListElement>(main, '.ui-char-tree');
  let editing: string | null = null;
  let nodes: CharacterNode[] = [];

  const paint = (v: CharacterView): void => {
    nodes = v.nodes;
    const s = v.state;
    setText(title, s.open ? (s.name ?? 'Untitled character') : 'No character');
    setText(layersCount, s.open ? String(v.nodes.length) : '');
    const from = s.project ?? s.path ?? (s.source ? `rigged from ${s.source.replace(/^.*[\\/]/, '')}` : 'demo character');
    setText(where, s.open ? `${from}${s.unsaved ? ' · unsaved' : ''}` : '');
    setDisabled(undo, !s.open || !s.undo);
    setDisabled(redo, !s.open || !s.redo);
    setHidden(formvis, !(s.open && s.source && /\.(fvd|fmv|formvis)$/i.test(s.source)));
    setHidden(again, !(s.open && s.source));
    setHidden(exporting, !s.open);
    setHidden(scroll, !s.open);
    const depth = depths(v.nodes);
    patchList<CharacterNode>(tree, v.nodes, {
      key: (n) => n.id,
      create: () => el(ROW),
      update: (row, n) => { if (v.whole || v.changed.has(n.id)) fill(row, n, depth.get(n.id) ?? 0, editing === n.id); },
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

  const pose = q(main, '.ui-group-pose');
  pose.addEventListener('click', (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>('.ui-group-tab[data-tab]');
    if (!tab) return;
    for (const t of Array.from(pose.querySelectorAll<HTMLElement>('.ui-group-tab[data-tab]'))) {
      setClass(t, 'is-active', t === tab);
      setAttr(t, 'aria-selected', String(t === tab));
    }
    for (const b of Array.from(pose.querySelectorAll<HTMLElement>('.ui-group-body'))) setHidden(b, b.dataset.body !== tab.dataset.tab);
  });

  const side = q(main, '.ui-side');
  const work = q(main, '.ui-char-work');
  const fold = (folded: boolean): void => {
    setClass(side, 'is-collapsed', folded);
    setClass(work, 'is-side-collapsed', folded);
    store(FOLD_KEY, folded ? '1' : '0');
  };
  fold(stored(FOLD_KEY) === '1');
  commands.add({ id: 'panels.fold', title: 'Fold the Side Panels', summary: 'Fold the side column to a strip of icons to give the Stage room, or unfold it.', icon: 'chevronRight', group: 'View', keys: 'Mod+\\', enabled: () => characterStore.view().state.open, run: () => fold(!side.classList.contains('is-collapsed')) });
  q(main, '.ui-side-fold').addEventListener('click', () => fold(true));
  q(side, '.ui-side-strip').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-strip]');
    if (!b) return;
    fold(false);
    const tab = pose.querySelector<HTMLElement>(`.ui-group-tab[data-tab="${b.dataset.strip ?? ''}"]`);
    if (tab) { tab.click(); tab.focus(); }
    else if (b.dataset.strip === 'layers') q(main, '.ui-group-layers').scrollIntoView({ block: 'nearest' });
  });
  const split = q(main, '.ui-split');
  const share = (pct: number): void => {
    const v = Math.min(85, Math.max(15, pct));
    side.style.setProperty('--pose-share', `${v}%`);
    setAttr(split, 'aria-valuenow', String(Math.round(v)));
  };
  share(Number(stored(SPLIT_KEY) ?? '55') || 55);
  window.addEventListener(PANELS_RESET, () => {
    fold(false);
    share(55);
    store(SPLIT_KEY, '55');
  });
  split.addEventListener('pointerdown', (e) => {
    split.setPointerCapture(e.pointerId);
    const box = side.getBoundingClientRect();
    const move = (m: PointerEvent): void => share(((m.clientY - box.top) / box.height) * 100);
    const up = (): void => {
      split.removeEventListener('pointermove', move);
      store(SPLIT_KEY, side.style.getPropertyValue('--pose-share').replace('%', ''));
    };
    split.addEventListener('pointermove', move);
    split.addEventListener('pointerup', up, { once: true });
  });
  split.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const now = Number(side.style.getPropertyValue('--pose-share').replace('%', '')) || 55;
    share(now + (e.key === 'ArrowUp' ? -5 : 5));
    store(SPLIT_KEY, side.style.getPropertyValue('--pose-share').replace('%', ''));
  });

  const stage = new Stage();
  const onStage = (): boolean => characterStore.view().state.open && !work.closest('[hidden]') && work.offsetWidth > 0;
  commands.add(
    { id: 'view.zoom_in', title: 'Zoom In', summary: 'Zoom the Stage in, about its centre.', icon: 'zoomIn', group: 'View', keys: 'Mod+=', enabled: onStage, run: () => stage.zoomStep(true) },
    { id: 'view.zoom_out', title: 'Zoom Out', summary: 'Zoom the Stage out, about its centre.', icon: 'zoomOut', group: 'View', keys: 'Mod+-', enabled: onStage, run: () => stage.zoomStep(false) },
    { id: 'view.fit', title: 'Fit on Screen', summary: 'Frame the whole character, or the head in Head framing, again.', icon: 'fit', group: 'View', keys: 'Mod+0', enabled: onStage, run: () => stage.fitView() },
    { id: 'view.actual', title: 'Zoom to 100%', summary: 'Zoom back to the framing\'s own size, keeping where the view is.', icon: 'fit', group: 'View', keys: 'Mod+1', enabled: onStage, run: () => stage.zoomAt(1) },
  );
  q(main, '.ui-char-stage-host').append(stage.root);
  parts = { stage, pose: q(pose, '[data-body="pose"]'), faces: q(pose, '[data-body="faces"]'), motion: q(pose, '[data-body="motion"]'), voice: q(pose, '[data-body="voice"]'), layers: q(main, '.ui-group-layers'), tree, work: q(main, '.ui-char-work'), timeline: q(main, '.ui-timeline') };
  for (const fn of waiting.splice(0)) fn(parts);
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
