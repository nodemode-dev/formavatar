import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { runCommand } from '../run';
import { bindings, current, listen, refresh, selection } from './store';
import type { ToonityState } from './store';
import { sharedTools } from './tools';
import type { Tool } from './tools';
import { brush, loadWeights, onWeights, weightInfo } from './weights';
import type { BrushMode } from './weights';

const VIEW = `<div class="tn-puppet tn-weights">
<div class="tn-row">
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="weight" aria-pressed="false" title="Weight brush (Shift+W): in Rig mode, drag over the selected part to paint the chosen bone's weight; hold Shift to subtract">Weight Brush</button>
</div>
<p class="tn-bound tn-weights-part"></p>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="auto" title="Start painted weights from the part's region or flexible binding">Start Painted Weights</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="normalize" title="Make every vertex's weights add up to one, dropping weights under 0.01">Normalize</button>
</div>
<div class="tn-row">
<label class="tn-field">Bone <select class="tn-weight-bone" aria-label="The bone the brush paints"></select></label>
<div class="ui-segmented" role="group" aria-label="Brush mode">
<button type="button" data-mode="add" aria-pressed="true">Add</button>
<button type="button" data-mode="subtract" aria-pressed="false">Subtract</button>
<button type="button" data-mode="smooth" aria-pressed="false">Smooth</button>
</div>
</div>
<div class="tn-row">
<label class="tn-field">Radius <input class="tn-weight-radius" type="number" min="1" max="1000" step="1" value="40" aria-label="Brush radius in world units"></label>
<label class="tn-field">Strength <input class="tn-weight-strength" type="number" min="0" max="1" step="0.05" value="0.5" aria-label="Brush strength, 0 to 1"></label>
</div>
<div class="tn-row">
<label class="tn-field">Mirror from <select class="tn-weight-from" aria-label="A painted part to mirror onto the selected part"></select></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="mirror" title="Copy the chosen part's weights onto the selected part across x = 0, swapping left and right bones">Mirror</button>
</div>
<table class="tn-weight-table" aria-label="Mean weight per bone"><thead><tr><th scope="col">Bone</th><th scope="col">Mean weight</th></tr></thead><tbody></tbody></table>
</div>`;

function options(select: HTMLSelectElement, values: string[], chosen: string): void {
  const have = [...select.options].map((o) => o.value);
  if (have.join('\n') !== values.join('\n')) {
    select.replaceChildren(...values.map((v) => { const o = document.createElement('option'); o.value = v; o.textContent = v; return o; }));
  }
  if (select.value !== chosen && values.includes(chosen)) select.value = chosen;
}

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const part = q(root, '.tn-weights-part');
  const boneSelect = q<HTMLSelectElement>(root, '.tn-weight-bone');
  const fromSelect = q<HTMLSelectElement>(root, '.tn-weight-from');
  const radius = q<HTMLInputElement>(root, '.tn-weight-radius');
  const strength = q<HTMLInputElement>(root, '.tn-weight-strength');
  const body = q<HTMLTableSectionElement>(root, '.tn-weight-table tbody');
  const rows = new Map<string, HTMLTableRowElement>();
  let shown = '';

  const paintTable = (): void => {
    const w = weightInfo();
    const list = w && w.node === selection() ? w.bones : [];
    const keep = new Set<string>();
    let before: Element | null = body.firstElementChild;
    list.forEach((b, i) => {
      keep.add(b);
      let row = rows.get(b);
      if (!row) {
        row = el<HTMLTableRowElement>('<tr><th scope="row"></th><td></td></tr>');
        rows.set(b, row);
      }
      if (row !== before) body.insertBefore(row, before);
      before = row.nextElementSibling;
      setText(q(row, 'th'), b);
      setText(q(row, 'td'), (w?.mean[i] ?? 0).toFixed(3));
    });
    for (const [b, row] of rows) if (!keep.has(b)) { row.remove(); rows.delete(b); }
    options(boneSelect, list, brush.bone);
  };

  const paint = (s: ToonityState): void => {
    const node = selection();
    const bound = node ? bindings().find((b) => b.node === node) : undefined;
    const painted = bound?.mode === 'painted';
    setText(part, !node ? 'Select a bound part.' : !bound ? `${node} is not bound.` : painted ? `${node}: painted weights on ${bound.bones.join(', ')}.` : `${node}: bound by ${bound.mode}.`);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="auto"]'), !bound || !['region', 'flexible', 'painted'].includes(bound.mode));
    setDisabled(q<HTMLButtonElement>(root, '[data-act="normalize"]'), !painted);
    const sources = (s.doc?.bindings ?? []).filter((b) => b.mode === 'painted' && b.node !== node).map((b) => b.node);
    options(fromSelect, sources, fromSelect.value);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="mirror"]'), !bound || sources.length === 0);
    const sign = (bound?.weights ?? []).reduce((a, v) => (a * 31 + v) % 1000000007, 0);
    const key = `${node ?? ''}|${painted ? bound?.bones.join(',') : ''}|${sign}`;
    if (key !== shown) { shown = key; void loadWeights(node, painted); }
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const tool = t.closest<HTMLElement>('.tn-tool')?.dataset.tool;
    if (tool) { sharedTools()?.setTool(tool as Tool); return; }
    const m = t.closest<HTMLElement>('[data-mode]')?.dataset.mode as BrushMode | undefined;
    if (m) {
      brush.mode = m;
      for (const b of root.querySelectorAll<HTMLButtonElement>('[data-mode]')) setAttr(b, 'aria-pressed', String(b.dataset.mode === m));
      return;
    }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    const node = selection();
    if (!act || !node) return;
    if (act === 'auto') void runCommand('toonity.weights_auto', { node });
    if (act === 'normalize') void runCommand('toonity.weights_normalize', { node, prune: 0.01 });
    if (act === 'mirror' && fromSelect.value) void runCommand('toonity.weights_mirror', { from: fromSelect.value, node });
  });

  boneSelect.addEventListener('change', () => { brush.bone = boneSelect.value; });
  radius.addEventListener('change', () => { const v = Number(radius.value); if (v > 0) brush.radius = v; });
  strength.addEventListener('change', () => { const v = Number(strength.value); if (v >= 0 && v <= 1) brush.strength = v; });

  onWeights(() => paintTable());
  listen((s) => paint(s));
  sharedTools()?.onTool((tool) => {
    for (const b of root.querySelectorAll<HTMLButtonElement>('.tn-tool')) setAttr(b, 'aria-pressed', String(b.dataset.tool === tool));
  });
  dock.register('weights', 'Weights', () => ({ id: 'weights', title: 'Weights', el: root, shown: () => { void refresh(); paint(current()); } }));
});
