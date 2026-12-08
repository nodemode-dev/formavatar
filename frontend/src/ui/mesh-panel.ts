import { api } from '../io/api';
import { characterStore } from '../io/character';
import { onCharacterView } from './character-view';
import { commands } from './commands';
import { el, q, setAttr, setClass, setHidden, setText, store, stored } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import type { Draft } from './stage';

interface View extends Draft { node?: string | null; count: number }
interface Reply { result?: View & { editing?: boolean; changed?: boolean; undo?: boolean; redo?: boolean } }

const VIEW = `<section class="ui-mesh-part-box"><h3 class="ui-move-head">Part</h3><p class="ui-mesh-part"></p>
<button class="ui-btn ui-btn-primary ui-mesh-begin" type="button">${icon('mesh')}<span>Edit the mesh</span></button></section>
<section class="ui-mesh-draft" hidden><p class="ui-mesh-counts" role="status"></p>
<div class="ui-mesh-end"><button class="ui-btn ui-btn-primary ui-mesh-apply" type="button">${icon('check')}<span>Apply</span></button><button class="ui-btn ui-mesh-cancel" type="button"><span>Cancel</span></button><button class="ui-icon-btn ui-mesh-frame" type="button" title="Frame the part on the Stage" aria-label="Frame the part on the Stage">${icon('fit')}</button><button class="ui-icon-btn ui-mesh-picture" type="button" title="Show the part's own picture under the mesh, with the rest of the character faded" aria-label="Show the part's picture under the mesh" aria-pressed="true">${icon('image')}</button></div>
<h3 class="ui-move-head">Automesh</h3>
<div class="ui-segmented ui-mesh-kind" role="group" aria-label="Automesh"><button type="button" data-kind="contour" class="is-active">Contour</button><button type="button" data-kind="grid">Grid</button></div>
<div class="ui-mesh-auto"><label class="ui-mesh-field"><span class="ui-mesh-a">Spacing</span><input class="ui-num" type="number" min="1" step="1" value="24"></label><label class="ui-mesh-field"><span class="ui-mesh-b">Margin</span><input class="ui-num" type="number" min="0" step="1" value="4"></label><button class="ui-btn ui-mesh-make" type="button"><span>Make</span></button></div>
<h3 class="ui-move-head">Vertices</h3>
<div class="ui-mesh-tools" role="toolbar" aria-label="Mesh draft"><button class="ui-icon-btn" type="button" data-op="undo" title="Undo in the draft (Mod+Z)" aria-label="Undo in the draft">${icon('undo')}</button><button class="ui-icon-btn" type="button" data-op="redo" title="Redo in the draft (Mod+Shift+Z)" aria-label="Redo in the draft">${icon('redo')}</button><button class="ui-icon-btn" type="button" data-op="delete" title="Delete the picked vertices (Delete)" aria-label="Delete the picked vertices">${icon('trash')}</button><button class="ui-icon-btn" type="button" data-op="edge" title="Join or part the two picked vertices with an edge the triangles follow (E)" aria-label="Join or part two vertices">${icon('magnet')}</button><button class="ui-icon-btn" type="button" data-op="all" title="Pick every vertex (Mod+A)" aria-label="Pick every vertex">${icon('check')}</button></div>
<p class="ui-note">Drag vertices on the Stage; drag empty Stage to pick with a box. Shift adds to the pick. Double-click adds a vertex. The character is shown at rest while you edit.</p></section>`;

/** The Mesh panel: one part's mesh as a draft on the Stage, with automesh, vertex tools and Apply, which refits the
 *  part's keyed deforms to the new vertices as one undo step. */
onCharacterView(({ dock, stage, tree }) => {
  const root = el('<div class="ui-group-body ui-move ui-mesh" data-body="mesh"></div>');
  root.innerHTML = VIEW;
  dock.register('mesh', 'Mesh', () => ({ id: 'mesh', title: 'Mesh', el: root, shown: () => void sync() }));
  const partText = q(root, '.ui-mesh-part');
  const begin = q<HTMLButtonElement>(root, '.ui-mesh-begin');
  const draftBox = q(root, '.ui-mesh-draft');
  const counts = q(root, '.ui-mesh-counts');
  const [aIn, bIn] = Array.from(root.querySelectorAll<HTMLInputElement>('.ui-mesh-auto input'));
  const undo = q<HTMLButtonElement>(root, '[data-op="undo"]');
  const redo = q<HTMLButtonElement>(root, '[data-op="redo"]');
  let kind: 'contour' | 'grid' = 'contour';
  let selected: string | null = null;
  let editing: string | null = null;
  let picked: number[] = [];
  let view: View | null = null;
  let busy = false;

  const nameOf = (id: string | null): string => characterStore.view().nodes.find((n) => n.id === id)?.name ?? id ?? '';
  const isPart = (id: string | null): boolean => characterStore.view().nodes.some((n) => n.id === id && n.kind === 'part');

  const paint = (): void => {
    const part = isPart(selected);
    setText(partText, editing ? `Editing ${nameOf(editing)}.` : part ? nameOf(selected) : 'Pick a part on the Stage or in Layers.');
    setHidden(begin, Boolean(editing));
    begin.disabled = !part || !characterStore.view().state.open;
    setHidden(draftBox, !editing);
    if (view) setText(counts, `${view.vertices.length} vertices, ${view.triangles.length} triangles, ${picked.length} picked`);
  };

  const show = (reply: Reply | null): void => {
    const r = reply?.result;
    if (!r || r.editing === false) { view = null; editing = null; pictureFor = null; picture = null; stage.editDraft(null); paint(); return; }
    view = r;
    if (r.node) editing = r.node;
    stage.editDraft({ vertices: r.vertices, triangles: r.triangles, edges: r.edges });
    if (editing) void loadPicture(editing);
    paint();
  };

  const state = async (): Promise<void> => {
    const r = (await api.run('mesh.state').catch(() => null)) as Reply | null;
    if (r?.result?.editing === false) { show(r); return; }
    if (r?.result) { undo.disabled = !r.result.undo; redo.disabled = !r.result.redo; show(r); }
  };

  const sync = async (): Promise<void> => { if (characterStore.view().state.open) await state(); else show(null); };

  const run = async (name: string, params: Record<string, unknown> = {}): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      const r = (await api.run(name, params)) as Reply;
      if (name === 'mesh.cancel' || name === 'mesh.apply') { show(null); return; }
      show(r);
      await state();
    } catch (err) {
      noticeError(err);
    } finally {
      busy = false;
    }
  };

  begin.addEventListener('click', () => { if (selected) void run('mesh.begin', { node: selected }).then(() => { if (editing) requestAnimationFrame(() => stage.frameDraft()); }); });
  q(root, '.ui-mesh-frame').addEventListener('click', () => stage.frameDraft());
  const pictureBtn = q<HTMLButtonElement>(root, '.ui-mesh-picture');
  let picture: { url: string; corners: [number, number][] } | null = null;
  let pictureFor: string | null = null;
  let pictureOn = stored('formavatar.meshPicture') !== '0';
  const paintPicture = (): void => {
    setAttr(pictureBtn, 'aria-pressed', String(pictureOn));
    setClass(pictureBtn, 'is-active', pictureOn);
    stage.draftTexture(editing && pictureFor === editing ? picture : null, pictureOn);
  };
  const loadPicture = async (node: string): Promise<void> => {
    if (pictureFor === node) { paintPicture(); return; }
    pictureFor = node;
    picture = null;
    const r = (await api.run('mesh.texture').catch(() => null)) as { result?: { image?: string; corners?: [number, number][] } } | null;
    if (pictureFor !== node) return;
    picture = r?.result?.image && r.result.corners ? { url: r.result.image, corners: r.result.corners } : null;
    paintPicture();
  };
  pictureBtn.addEventListener('click', () => { pictureOn = !pictureOn; store('formavatar.meshPicture', pictureOn ? '1' : '0'); paintPicture(); });
  q(root, '.ui-mesh-kind').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]');
    if (!b) return;
    kind = b.dataset.kind === 'grid' ? 'grid' : 'contour';
    for (const t of Array.from(root.querySelectorAll<HTMLElement>('[data-kind]'))) setClass(t, 'is-active', t === b);
    setText(q(root, '.ui-mesh-a'), kind === 'grid' ? 'Columns' : 'Spacing');
    setText(q(root, '.ui-mesh-b'), kind === 'grid' ? 'Rows' : 'Margin');
    aIn.value = kind === 'grid' ? '6' : '24';
    bIn.value = kind === 'grid' ? '6' : '4';
  });
  q(root, '.ui-mesh-make').addEventListener('click', () => { void run('mesh.auto', { kind, a: Number(aIn.value), b: Number(bIn.value) }); });
  const op = (name: string): void => {
    if (!editing) return;
    if (name === 'undo' || name === 'redo') void run(`mesh.${name}`);
    else if (name === 'delete' && picked.length) void run('mesh.delete', { vertices: picked });
    else if (name === 'edge') { if (picked.length === 2) void run('mesh.edge', { vertices: picked }); else notice('Pick exactly two vertices to join or part them.', 'info'); }
    else if (name === 'all' && view) stage.pickDraft(view.vertices.map((_v, i) => i));
  };
  q(root, '.ui-mesh-tools').addEventListener('click', (e) => { const n = (e.target as HTMLElement).closest<HTMLElement>('[data-op]')?.dataset.op; if (n) op(n); });
  q(root, '.ui-mesh-apply').addEventListener('click', () => {
    const node = editing;
    void run('mesh.apply').then(() => { if (node && !editing) notice(`${nameOf(node)} has its new mesh; Undo takes it back.`, 'ok'); });
  });
  q(root, '.ui-mesh-cancel').addEventListener('click', () => { void run('mesh.cancel'); });

  stage.root.addEventListener('draft-picked', (e) => { picked = (e as CustomEvent<number[]>).detail; paint(); });
  stage.root.addEventListener('draft-move', (e) => { const d = (e as CustomEvent<{ vertices: number[]; dx: number; dy: number }>).detail; void run('mesh.move', d); });
  stage.root.addEventListener('draft-add', (e) => { const [x, y] = (e as CustomEvent<[number, number]>).detail; void run('mesh.add', { x, y }); });
  tree.addEventListener('layer-select', (e) => { selected = (e as CustomEvent<string | null>).detail; paint(); });

  window.addEventListener('keydown', (e) => {
    if (!editing || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
    const at = e.target instanceof Node ? e.target : null;
    const here = !at || at === document.body || at === document.documentElement || stage.root.contains(at) || root.contains(at);
    if (!here) return;
    const mod = e.metaKey || e.ctrlKey;
    let name = '';
    if (mod && e.key.toLowerCase() === 'z') name = e.shiftKey ? 'redo' : 'undo';
    else if (mod && e.key.toLowerCase() === 'a') name = 'all';
    else if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) name = 'delete';
    else if (!mod && e.key.toLowerCase() === 'e') name = 'edge';
    else if (e.key === 'Escape') { stage.pickDraft([]); e.preventDefault(); return; }
    if (!name) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    op(name);
  }, { capture: true });

  characterStore.onChange((v) => { if (!v.state.open && editing) show(null); else paint(); });
  commands.add({ id: 'mesh.edit_window', title: 'Edit the Part Mesh', summary: 'Open the picked part\'s mesh as a draft on the Stage, in the Layers and Mesh workspace.', icon: 'mesh', group: 'Character', enabled: () => isPart(selected), run: () => { dock.switchTo('Layers and Mesh'); if (selected && !editing) void run('mesh.begin', { node: selected }); } });
  paint();
});
