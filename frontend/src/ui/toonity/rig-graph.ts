import { api } from '../../io/api';
import { onCharacterView } from '../character-view';
import { el, q } from '../dom';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import { bones, listen, refresh, select, selection } from './store';

interface GraphNode { id: string; kind: string; label: string; column: string; nailed?: boolean; stretch?: boolean }
interface GraphEdge { from: string; to: string; kind: string }
interface Graph { columns: string[]; nodes: GraphNode[]; edges: GraphEdge[] }

const SVG = 'http://www.w3.org/2000/svg';
const COL_W = 190;
const NODE_W = 150;
const NODE_H = 24;
const ROW_H = 32;
const PAD = 16;
const TITLES: Record<string, string> = { part: 'Parts', bone: 'Bones', constraint: 'IK and springs', action: 'Actions', control: 'Controllers and deformers' };

const RIG_WIRES = new Set(['parent', 'layer', 'up', 'binds']);

const VIEW = `<div class="tn-graph" aria-label="Rig graph" tabindex="0">
<div class="tn-row">
<div class="ui-segmented" role="group" aria-label="Wires to show">
<button type="button" data-wires="all" aria-pressed="true">All Wires</button>
<button type="button" data-wires="rig" aria-pressed="false">Hierarchy and Bindings</button>
<button type="button" data-wires="motion" aria-pressed="false">IK, Springs and Drivers</button>
</div>
</div>
<p class="tn-bound tn-graph-hint">Wire a bone to an action to make it an Intelligent Bone, or to the bone that hangs from it to make an IK chain. Click a node to select it; click an IK, spring, driver or binding wire and press Delete to remove it.</p>
<div class="tn-graph-scroll"><svg class="tn-graph-art"><g class="tn-graph-heads"></g><g class="tn-graph-edges"></g><g class="tn-graph-nodes"></g><path class="tn-graph-drag" hidden></path></svg></div>
</div>`;

function attr(e: Element, k: string, v: string): void {
  if (e.getAttribute(k) !== v) e.setAttribute(k, v);
}

function wire(a: [number, number], b: [number, number]): string {
  const dx = Math.max(40, Math.abs(b[0] - a[0]) / 2);
  return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}C${(a[0] + dx).toFixed(1)} ${a[1].toFixed(1)} ${(b[0] - dx).toFixed(1)} ${b[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
}

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const svg = q<SVGSVGElement>(root, '.tn-graph-art');
  const heads = q<SVGGElement>(root, '.tn-graph-heads');
  const edgeLayer = q<SVGGElement>(root, '.tn-graph-edges');
  const nodeLayer = q<SVGGElement>(root, '.tn-graph-nodes');
  const dragPath = q<SVGPathElement>(root, '.tn-graph-drag');
  const boxes = new Map<string, { g: SVGGElement; rect: SVGRectElement; text: SVGTextElement; port: SVGCircleElement }>();
  const wires = new Map<string, SVGPathElement>();
  const titles = new Map<string, SVGTextElement>();
  const place = new Map<string, [number, number]>();
  let graph: Graph = { columns: [], nodes: [], edges: [] };
  let ticket = 0;
  let sign = '';
  let dragFrom: string | null = null;
  let showing: 'all' | 'rig' | 'motion' = 'all';
  let pickedWire: string | null = null;
  let lastSelected: string | null = null;

  const paint = (): void => {
    const cols = graph.columns;
    const count = new Map<string, number>();
    place.clear();
    for (const n of graph.nodes) {
      const c = Math.max(0, cols.indexOf(n.column));
      const row = count.get(n.column) ?? 0;
      count.set(n.column, row + 1);
      place.set(n.id, [PAD + c * COL_W, PAD + 22 + row * ROW_H]);
    }
    const tallest = Math.max(1, ...[...count.values()]);
    attr(svg, 'width', String(PAD * 2 + cols.length * COL_W));
    attr(svg, 'height', String(PAD * 2 + 22 + tallest * ROW_H));
    cols.forEach((c, i) => {
      let t = titles.get(c);
      if (!t) {
        t = document.createElementNS(SVG, 'text');
        t.setAttribute('class', 'tn-graph-title');
        heads.append(t);
        titles.set(c, t);
      }
      attr(t, 'x', String(PAD + i * COL_W));
      attr(t, 'y', String(PAD + 8));
      if (t.textContent !== TITLES[c]) t.textContent = TITLES[c] ?? c;
    });
    const chosen = selection();
    const keepNodes = new Set<string>();
    for (const n of graph.nodes) {
      keepNodes.add(n.id);
      let b = boxes.get(n.id);
      if (!b) {
        const g = document.createElementNS(SVG, 'g');
        g.setAttribute('class', 'tn-graph-node');
        g.dataset.id = n.id;
        const rect = document.createElementNS(SVG, 'rect');
        rect.setAttribute('width', String(NODE_W));
        rect.setAttribute('height', String(NODE_H));
        rect.setAttribute('rx', '5');
        const text = document.createElementNS(SVG, 'text');
        text.setAttribute('x', '8');
        text.setAttribute('y', '16');
        const port = document.createElementNS(SVG, 'circle');
        port.setAttribute('class', 'tn-graph-port');
        port.setAttribute('cx', String(NODE_W));
        port.setAttribute('cy', String(NODE_H / 2));
        port.setAttribute('r', '5');
        port.dataset.port = n.id;
        g.append(rect, text, port);
        nodeLayer.append(g);
        b = { g, rect, text, port };
        boxes.set(n.id, b);
      }
      const at = place.get(n.id) ?? [0, 0];
      attr(b.g, 'transform', `translate(${at[0]} ${at[1]})`);
      attr(b.g, 'data-kind', n.kind);
      const target = n.id.startsWith('ik:') ? (graph.edges.filter((e) => e.from === n.id).pop()?.to ?? '') : n.id.startsWith('spring:') ? n.id.slice(7) : n.id.startsWith('level:') ? n.id.slice(6) : n.id;
      attr(b.g, 'aria-selected', String(!!chosen && target === chosen));
      const label = `${n.label}${n.nailed ? ' (nailed)' : ''}${n.stretch ? ' (stretch)' : ''}`;
      if (b.text.textContent !== label) b.text.textContent = label;
    }
    for (const [id, b] of boxes) if (!keepNodes.has(id)) { b.g.remove(); boxes.delete(id); }
    const keepWires = new Set<string>();
    for (const e of graph.edges) {
      const key = `${e.from}>${e.to}>${e.kind}`;
      keepWires.add(key);
      let p = wires.get(key);
      if (!p) {
        p = document.createElementNS(SVG, 'path');
        p.setAttribute('class', 'tn-graph-wire');
        p.dataset.kind = e.kind;
        p.dataset.wire = key;
        edgeLayer.append(p);
        wires.set(key, p);
      }
      const a = place.get(e.from);
      const b = place.get(e.to);
      const shown = showing === 'all' || (showing === 'rig') === RIG_WIRES.has(e.kind);
      if (shown === p.hasAttribute('hidden')) p.toggleAttribute('hidden', !shown);
      attr(p, 'data-picked', String(key === pickedWire));
      if (a && b && a[0] === b[0]) {
        const x = a[0];
        const y1 = a[1] + NODE_H / 2;
        const y2 = b[1] + NODE_H / 2;
        const out = Math.min(14, 6 + Math.abs(y2 - y1) / 40);
        attr(p, 'd', `M${x} ${y1}C${x - out} ${y1} ${x - out} ${y2} ${x} ${y2}`);
      } else if (a && b) attr(p, 'd', wire([a[0] + NODE_W, a[1] + NODE_H / 2], [b[0], b[1] + NODE_H / 2]));
    }
    for (const [key, p] of wires) if (!keepWires.has(key)) { p.remove(); wires.delete(key); }
    if (pickedWire && !wires.has(pickedWire)) pickedWire = null;
    if (chosen && chosen !== lastSelected) {
      lastSelected = chosen;
      boxes.get(chosen)?.g.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  };

  const removeWire = (key: string): void => {
    const [from, to, kind] = key.split('>');
    if (kind === 'drives') void runCommand('toonity.intelligent_bone_remove', { bone: from, action: to.slice(7) });
    else if (kind === 'ik') void runCommand('toonity.ik_remove', { name: from.slice(3) });
    else if (kind === 'spring') void runCommand('toonity.spring_set', { bone: to, clear: true });
    else if (kind === 'level') void runCommand('toonity.level_set', { bone: to, on: false });
    else if (kind === 'binds') void runCommand('toonity.unbind', { node: to });
    else noticeError(new Error('Change the hierarchy in the Puppet panel and bones in the Bones panel; the graph removes IK, springs, drivers and bindings.'));
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const w = t.closest<HTMLElement>('[data-wires]')?.dataset.wires as typeof showing | undefined;
    if (w) {
      showing = w;
      for (const b of root.querySelectorAll<HTMLButtonElement>('[data-wires]')) attr(b, 'aria-pressed', String(b.dataset.wires === w));
      paint();
    }
  });
  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && pickedWire) {
      e.preventDefault();
      removeWire(pickedWire);
      pickedWire = null;
      paint();
    }
  });

  const load = async (): Promise<void> => {
    const t = ++ticket;
    try {
      const reply = (await api.run('toonity.graph_get')) as { result?: Graph };
      if (t !== ticket) return;
      graph = reply.result ?? { columns: [], nodes: [], edges: [] };
    } catch {
      if (t !== ticket) return;
      graph = { columns: [], nodes: [], edges: [] };
    }
    paint();
  };

  const local = (e: PointerEvent): [number, number] => {
    const box = svg.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };

  svg.addEventListener('pointerdown', (e) => {
    const t = e.target as Element;
    const port = (t as HTMLElement).dataset?.port;
    if (port) {
      dragFrom = port;
      svg.setPointerCapture(e.pointerId);
      dragPath.removeAttribute('hidden');
      e.preventDefault();
      return;
    }
    const wireKey = (t as HTMLElement).dataset?.wire;
    if (wireKey) {
      pickedWire = wireKey;
      root.focus();
      paint();
      return;
    }
    const id = t.closest<SVGGElement>('.tn-graph-node')?.dataset.id;
    if (!id) return;
    if (id.startsWith('ik:')) {
      const last = graph.edges.filter((x) => x.from === id).pop()?.to;
      if (last) select(last);
    } else if (id.startsWith('spring:')) select(id.slice(7));
    else if (id.startsWith('level:')) select(id.slice(6));
    else if (!id.includes(':')) select(id);
  });
  svg.addEventListener('pointermove', (e) => {
    if (!dragFrom) return;
    const a = place.get(dragFrom);
    if (a) attr(dragPath, 'd', wire([a[0] + NODE_W, a[1] + NODE_H / 2], local(e)));
  });
  svg.addEventListener('pointerup', (e) => {
    if (!dragFrom) return;
    const from = dragFrom;
    dragFrom = null;
    dragPath.setAttribute('hidden', '');
    const [x, y] = local(e);
    const to = graph.nodes.find((n) => {
      const at = place.get(n.id);
      return at && x >= at[0] && x <= at[0] + NODE_W && y >= at[1] && y <= at[1] + NODE_H;
    });
    if (!to || to.id === from) return;
    const src = graph.nodes.find((n) => n.id === from);
    if (src?.kind !== 'bone') { noticeError(new Error('Start a wire from a bone.')); return; }
    if (to.kind === 'action') {
      void runCommand('toonity.intelligent_bone_make', { bone: from, action: to.id.slice(7) });
      return;
    }
    if (to.kind === 'bone' && bones().find((b) => b.bone === to.id)?.up === from) {
      void runCommand('toonity.ik_add', { name: `ik-${to.id}`, bones: [from, to.id] });
      return;
    }
    noticeError(new Error('Wire a bone to an action (an Intelligent Bone) or to the bone that hangs from it (an IK chain).'));
  });

  listen((s) => {
    const d = s.doc;
    const next = d ? JSON.stringify([d.rig?.nodes?.length, d.skeleton?.bones, d.bindings?.length, d.iks, d.springs, d.levels, d.actions?.map((a) => a.name), d.drivers, d.controllers, d.deformers]) : '';
    if (next !== sign) { sign = next; void load(); } else paint();
  });
  dock.register('graph', 'Rig Graph', () => ({ id: 'graph', title: 'Rig Graph', el: root, shown: () => { void refresh(); void load(); } }));
});
