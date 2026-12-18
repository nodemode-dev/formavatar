import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { runCommand } from '../run';
import { current, listen, refresh, select, selection } from './store';
import type { PrimOp, ShapeLayer, ToonityState } from './store';
import { sharedTools } from './tools';
import type { Tool } from './tools';

const VIEW = `<div class="tn-puppet tn-shapes">
<div class="tn-row">
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="shape" aria-pressed="false" title="Shape tool (S): click to start a shape layer, or with one selected, add a circle to it; Shift adds it as a soft blend">Shape</button>
</div>
<ol class="tn-tree tn-shape-list" aria-label="Liquid Shapes layers and their shapes"></ol>
<p class="tn-empty">No Liquid Shapes yet. Pick the Shape tool and click the stage.</p>
<div class="tn-row">
<label class="tn-field">Fill <input class="tn-shape-color" type="color" value="#fa7317" aria-label="The selected layer's fill"></label>
<label class="tn-field">Combine <select class="tn-shape-op" aria-label="How the picked shape combines with the ones before it">
<option value="union">Union</option><option value="subtract">Subtract</option><option value="intersect">Intersect</option><option value="blend">Blend</option>
</select></label>
<label class="tn-field">Soft <input class="tn-shape-soft" type="number" min="0" step="1" value="0" aria-label="How far a blend melts, in world units"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="set" title="Apply the combine and soft values to the picked shape">Apply</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="remove" title="Remove the picked shape">Remove Shape</button>
</div>
<div class="tn-row">
<label class="tn-field">Move <input class="tn-shape-key" data-key="x" type="number" step="1" value="0" aria-label="Move across"><input class="tn-shape-key" data-key="y" type="number" step="1" value="0" aria-label="Move up"></label>
<label class="tn-field">Turn <input class="tn-shape-key" data-key="angle" type="number" step="1" value="0" aria-label="Turn in degrees"></label>
<label class="tn-field">Scale <input class="tn-shape-key" data-key="sx" type="number" step="0.05" value="1" aria-label="Scale across"><input class="tn-shape-key" data-key="sy" type="number" step="0.05" value="1" aria-label="Scale up"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="key" title="Key the picked shape's move, turn and scale at the current frame">Key Shape</button>
</div>
</div>`;

const hex = (c: number[]): string => `#${c.slice(0, 3).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const list = q<HTMLOListElement>(root, '.tn-shape-list');
  const empty = q(root, '.tn-empty');
  const color = q<HTMLInputElement>(root, '.tn-shape-color');
  const op = q<HTMLSelectElement>(root, '.tn-shape-op');
  const soft = q<HTMLInputElement>(root, '.tn-shape-soft');
  const rows = new Map<string, HTMLLIElement>();
  let picked: string | null = null;

  const layerOf = (s: ToonityState): ShapeLayer | undefined => (s.doc?.shapes ?? []).find((l) => l.node === selection());

  const paint = (s: ToonityState): void => {
    const layers = s.doc?.shapes ?? [];
    const layer = layerOf(s);
    if (!layer || (picked && !layer.prims.some((p) => p.id === picked))) picked = null;
    const keep = new Set<string>();
    let before: Element | null = list.firstElementChild;
    const place = (key: string, kind: string, name: string, data: Record<string, string>, on: boolean): void => {
      keep.add(key);
      let row = rows.get(key);
      if (!row) {
        row = el<HTMLLIElement>(`<li class="tn-node" role="option" tabindex="-1"><span class="tn-kind"></span><span class="tn-name"></span></li>`);
        Object.assign(row.dataset, data);
        rows.set(key, row);
      }
      if (row !== before) list.insertBefore(row, before);
      before = row.nextElementSibling;
      setText(q(row, '.tn-kind'), kind);
      setText(q(row, '.tn-name'), name);
      setAttr(row, 'aria-selected', String(on));
    };
    for (const l of layers) {
      place(`L:${l.node}`, 'layer', l.node, { layer: l.node }, l.node === selection() && !picked);
      if (l.node !== selection()) continue;
      for (const p of l.prims) place(`P:${l.node}:${p.id}`, p.op ?? 'union', `${p.id} (${p.kind})`, { layer: l.node, prim: p.id }, p.id === picked);
    }
    for (const [key, row] of rows) if (!keep.has(key)) { row.remove(); rows.delete(key); }
    empty.toggleAttribute('hidden', layers.length > 0);
    if (layer && document.activeElement !== color) {
      const want = hex(layer.color);
      if (color.value !== want) color.value = want;
    }
    setDisabled(color, !layer);
    for (const act of ['set', 'remove', 'key']) setDisabled(q<HTMLButtonElement>(root, `[data-act="${act}"]`), !picked);
    const prim = layer?.prims.find((p) => p.id === picked);
    if (prim && document.activeElement !== op && op.value !== (prim.op ?? 'union')) op.value = prim.op ?? 'union';
    if (prim && document.activeElement !== soft && soft.value !== String(prim.soft ?? 0)) soft.value = String(prim.soft ?? 0);
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const tool = t.closest<HTMLElement>('.tn-tool')?.dataset.tool;
    if (tool) { sharedTools()?.setTool(tool as Tool); return; }
    const row = t.closest<HTMLElement>('.tn-node');
    if (row?.dataset.layer) {
      picked = row.dataset.prim ?? null;
      if (row.dataset.layer !== selection()) select(row.dataset.layer);
      else paint(current());
      return;
    }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    const node = selection();
    if (!act || !picked || !node) return;
    if (act === 'set') void runCommand('toonity.shape_prim_set', { node, id: picked, op: op.value as PrimOp, soft: Math.max(0, Number(soft.value) || 0) });
    if (act === 'remove') void runCommand('toonity.shape_prim_remove', { node, id: picked });
    if (act === 'key') {
      const args: Record<string, unknown> = { node, id: picked, frame: Math.round(current().frame ?? 0) };
      for (const i of root.querySelectorAll<HTMLInputElement>('.tn-shape-key')) args[i.dataset.key ?? ''] = Number(i.value);
      void runCommand('toonity.key_shape', args);
    }
  });

  color.addEventListener('change', () => {
    const node = selection();
    if (node && layerOf(current())) void runCommand('toonity.shape_style_set', { node, color: rgb(color.value) });
  });

  listen((s) => paint(s));
  sharedTools()?.onTool((tool) => {
    for (const b of root.querySelectorAll<HTMLButtonElement>('.tn-tool')) setAttr(b, 'aria-pressed', String(b.dataset.tool === tool));
  });
  dock.register('shapes', 'Liquid Shapes', () => ({ id: 'shapes', title: 'Liquid Shapes', el: root, shown: () => void refresh() }));
});
