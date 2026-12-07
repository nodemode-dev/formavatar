import { onShellMounted } from '../app';
import { characterStore, type CharacterNode, type CharacterView } from '../io/character';
import { live } from '../io/live';
import { el, patchList, q, setAttr, setClass, setDisabled, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { runCommand } from './run';

const VIEW = `<div class="ui-char-head"><h1 class="ui-char-title">No character</h1><span class="ui-char-where"></span>
<div class="ui-char-tools"><button class="ui-icon-btn ui-char-undo" type="button" title="Undo the last character edit" aria-label="Undo the last character edit" disabled>${icon('undo')}</button><button class="ui-icon-btn ui-char-redo" type="button" title="Redo the character edit" aria-label="Redo the character edit" disabled>${icon('redo')}</button></div></div>
<div class="ui-char-body"><div class="ui-char-empty"><span class="ui-char-mark">${icon('character')}</span><p class="ui-char-lead">No character is open. Open a demo character, or ask an agent in the dock to open a .clm or .fav file.</p><div class="ui-char-samples" aria-label="Demo characters"></div></div>
<div class="ui-char-scroll" hidden><ol class="ui-char-tree" aria-label="Parts in drawing order"></ol></div></div>`;

const ROW = `<li class="ui-char-row"><button class="ui-icon-btn ui-char-eye" type="button"></button><span class="ui-char-name" spellcheck="false"></span><span class="ui-char-kind"></span></li>`;
const SAMPLE = '<button class="ui-btn ui-char-sample" type="button"></button>';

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
  setText(q(row, '.ui-char-kind'), n.kind);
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
  const empty = q(main, '.ui-char-empty');
  const samples = q(main, '.ui-char-samples');
  const scroll = q(main, '.ui-char-scroll');
  const tree = q<HTMLOListElement>(main, '.ui-char-tree');
  let editing: string | null = null;
  let nodes: CharacterNode[] = [];

  const paint = (v: CharacterView): void => {
    nodes = v.nodes;
    const s = v.state;
    setText(title, s.open ? (s.name ?? 'Untitled character') : 'No character');
    setText(where, s.open ? `${s.project ?? s.path ?? 'demo character'}${s.unsaved ? ' · unsaved' : ''}` : '');
    setDisabled(undo, !s.open || !s.undo);
    setDisabled(redo, !s.open || !s.redo);
    setHidden(empty, s.open);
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

  samples.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.ui-char-sample');
    if (b?.dataset.key) void runCommand('character.open_sample', { name: b.dataset.key });
  });

  live.onState((state) => {
    if (state !== 'open') return;
    characterStore.samples().then((list) => {
      patchList(samples, list, { key: (s) => s.name, create: () => el(SAMPLE), update: (b, s) => setText(b, s.name) });
    }).catch(() => undefined);
  });

  characterStore.onChange(paint);
  paint(characterStore.view());
  characterStore.start();
});
