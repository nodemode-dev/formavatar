import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import { current, listen, refresh, selection } from './store';
import type { Lane, ToonityState } from './store';
import { sharedTools } from './tools';

const PAD = 160;
const SVG = 'http://www.w3.org/2000/svg';

const VIEW = `<div class="tn-puppet tn-controllers">
<div class="tn-row" role="group" aria-label="Deformer tool">
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="deform" aria-pressed="false" title="Deformer tool (D): drag a curve deformer's point to bend its part; in Animate mode this keys it">Deform</button>
</div>
<ol class="tn-tree tn-controller-list" aria-label="Pose controllers"></ol>
<p class="tn-empty">No pose controllers. Name one and make a grid or a slider.</p>
<div class="tn-row">
<label class="tn-field">Name <input class="tn-controller-name" type="text" maxlength="128" aria-label="Name for a new controller"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="grid" title="Make a 3 by 3 grid controller, for a head turn">New Grid</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="slider" title="Make a slider controller with poses at -1, 0 and 1">New Slider</button>
</div>
<svg class="tn-pad" width="${PAD}" height="${PAD}" viewBox="0 0 ${PAD} ${PAD}" role="img" aria-label="Controller handle: drag to key it at the current frame"><rect class="tn-pad-frame" x="0.5" y="0.5" width="${PAD - 1}" height="${PAD - 1}"></rect><g class="tn-pad-cells"></g><circle class="tn-pad-handle" r="7" cx="${PAD / 2}" cy="${PAD / 2}"></circle></svg>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="save" title="Save how the selected part or bone is keyed at this frame as the pose nearest the handle">Save Pose Here</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="bake" title="Turn the picked controller into ordinary keys over the timeline, then remove it">Bake</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="remove" title="Remove the picked controller and its poses">Remove</button>
</div>
</div>`;

function sampleLane(lane: Lane | undefined, frame: number): number {
  const keys = lane?.keys ?? [];
  if (!keys.length) return 0;
  if (frame <= keys[0].frame) return keys[0].value;
  for (let i = 1; i < keys.length; i++) {
    if (frame <= keys[i].frame) {
      const a = keys[i - 1];
      const b = keys[i];
      return a.value + ((b.value - a.value) * (frame - a.frame)) / Math.max(1, b.frame - a.frame);
    }
  }
  return keys[keys.length - 1].value;
}

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const list = q<HTMLOListElement>(root, '.tn-controller-list');
  const empty = q(root, '.tn-empty');
  const nameInput = q<HTMLInputElement>(root, '.tn-controller-name');
  const pad = q<SVGSVGElement>(root, '.tn-pad');
  const cellsLayer = q<SVGGElement>(root, '.tn-pad-cells');
  const handle = q<SVGCircleElement>(root, '.tn-pad-handle');
  const rows = new Map<string, HTMLLIElement>();
  const dots: SVGCircleElement[] = [];
  let picked: string | null = null;
  let dragging = false;
  let handleAt: [number, number] = [0, 0];

  const toPad = (u: number, v: number): [number, number] => [((u + 1) / 2) * (PAD - 20) + 10, ((1 - v) / 2) * (PAD - 20) + 10];
  const fromPad = (x: number, y: number): [number, number] => {
    const u = Math.max(-1, Math.min(1, ((x - 10) / (PAD - 20)) * 2 - 1));
    const v = Math.max(-1, Math.min(1, 1 - ((y - 10) / (PAD - 20)) * 2));
    return [Math.round(u * 100) / 100, Math.round(v * 100) / 100];
  };
  const place = (at: [number, number]): void => {
    const [x, y] = toPad(at[0], at[1]);
    if (handle.getAttribute('cx') !== x.toFixed(1)) handle.setAttribute('cx', x.toFixed(1));
    if (handle.getAttribute('cy') !== y.toFixed(1)) handle.setAttribute('cy', y.toFixed(1));
  };

  const paint = (s: ToonityState): void => {
    const all = s.doc?.controllers ?? [];
    if (picked && !all.some((c) => c.name === picked)) picked = null;
    if (!picked && all.length) picked = all[0].name;
    const keep = new Set<string>();
    let before: Element | null = list.firstElementChild;
    for (const c of all) {
      keep.add(c.name);
      let row = rows.get(c.name);
      if (!row) {
        row = el<HTMLLIElement>('<li class="tn-node" role="option" tabindex="-1"><span class="tn-kind"></span><span class="tn-name"></span></li>');
        row.dataset.controller = c.name;
        rows.set(c.name, row);
      }
      if (row !== before) list.insertBefore(row, before);
      before = row.nextElementSibling;
      setText(q(row, '.tn-kind'), c.kind);
      setText(q(row, '.tn-name'), `${c.name} (${c.cells.length} poses)`);
      setAttr(row, 'aria-selected', String(c.name === picked));
    }
    for (const [name, row] of rows) if (!keep.has(name)) { row.remove(); rows.delete(name); }
    empty.toggleAttribute('hidden', all.length > 0);
    const c = all.find((x) => x.name === picked);
    const cells = c?.cells ?? [];
    while (dots.length < cells.length) {
      const d = document.createElementNS(SVG, 'circle');
      d.setAttribute('class', 'tn-pad-cell');
      d.setAttribute('r', '3.5');
      cellsLayer.append(d);
      dots.push(d);
    }
    while (dots.length > cells.length) dots.pop()?.remove();
    cells.forEach((cell, i) => {
      const [x, y] = toPad(cell.at[0], cell.at[1]);
      if (dots[i].getAttribute('cx') !== x.toFixed(1)) dots[i].setAttribute('cx', x.toFixed(1));
      if (dots[i].getAttribute('cy') !== y.toFixed(1)) dots[i].setAttribute('cy', y.toFixed(1));
    });
    if (!dragging && c) {
      const lanes = s.doc?.timeline?.lanes ?? [];
      const id = `ctl:${c.name}`;
      const f = s.frame ?? 0;
      handleAt = [sampleLane(lanes.find((l) => l.node === id && l.channel === 'move_x'), f), sampleLane(lanes.find((l) => l.node === id && l.channel === 'move_y'), f)];
      place(handleAt);
    }
    pad.toggleAttribute('hidden', !c);
    for (const act of ['save', 'bake', 'remove']) setDisabled(q<HTMLButtonElement>(root, `[data-act="${act}"]`), !c);
  };

  const local = (e: PointerEvent): [number, number] => {
    const box = pad.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  pad.addEventListener('pointerdown', (e) => {
    if (!picked) return;
    dragging = true;
    pad.setPointerCapture(e.pointerId);
    handleAt = fromPad(...local(e));
    place(handleAt);
  });
  pad.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    handleAt = fromPad(...local(e));
    place(handleAt);
  });
  pad.addEventListener('pointerup', () => {
    if (!dragging || !picked) return;
    dragging = false;
    void runCommand('toonity.controller_set', { name: picked, at: handleAt, frame: Math.round(current().frame ?? 0) });
  });

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('.tn-node');
    if (row?.dataset.controller) { picked = row.dataset.controller; paint(current()); return; }
    if (t.closest<HTMLElement>('.tn-tool')?.dataset.tool === 'deform') { sharedTools()?.setTool('deform'); return; }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'grid' || act === 'slider') {
      const name = nameInput.value.trim();
      if (!name) { noticeError(new Error('Type a name first.')); return; }
      void runCommand('toonity.controller_add', { name, kind: act }).then((ok) => { if (ok) picked = name; });
      return;
    }
    const c = (current().doc?.controllers ?? []).find((x) => x.name === picked);
    if (!c) return;
    if (act === 'save') {
      const node = selection();
      if (!node) { noticeError(new Error('Select the part or bone the pose moves, key it, then save.')); return; }
      const near = c.cells.reduce((a, b) => (Math.hypot(b.at[0] - handleAt[0], b.at[1] - handleAt[1]) < Math.hypot(a.at[0] - handleAt[0], a.at[1] - handleAt[1]) ? b : a));
      void runCommand('toonity.controller_pose_save', { name: c.name, at: near.at, nodes: [node], frame: Math.round(current().frame ?? 0) });
    }
    if (act === 'bake') void runCommand('toonity.controller_bake', { name: c.name });
    if (act === 'remove') void runCommand('toonity.controller_remove', { name: c.name });
  });

  sharedTools()?.onTool((tool) => {
    for (const b of root.querySelectorAll<HTMLButtonElement>('.tn-tool')) setAttr(b, 'aria-pressed', String(b.dataset.tool === tool));
  });
  listen((s) => paint(s));
  dock.register('controllers', 'Controllers', () => ({ id: 'controllers', title: 'Controllers', el: root, shown: () => void refresh() }));
});
