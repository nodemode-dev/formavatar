import { el, q, setAttr, setHidden } from '../dom';

export const TOONITY_WORKSPACE = 'Toonity';
export const DOCK_WORKSPACE = 'dock-workspace';

export type ToonityMode = 'rig' | 'animate';

const VIEW = `<div class="tn-overlay" aria-hidden="true" data-mode="animate" hidden><svg class="tn-overlay-art"><g class="tn-overlay-weights"></g><g class="tn-overlay-bones"></g><g class="tn-overlay-handles"></g><line class="tn-drag" hidden></line><polyline class="tn-sketch" hidden></polyline></svg></div>`;

const SVG = 'http://www.w3.org/2000/svg';

export type ToonityTool = 'transform' | 'pivot' | 'bone' | 'sketch' | 'bind' | 'strength' | 'intelligent' | 'shape' | 'weight' | 'ik' | 'deform';

export interface BoneMark {
  bone: string;
  head: [number, number];
  tail: [number, number];
  reach: number;
  selected: boolean;
}

function wedge(h: [number, number], t: [number, number]): string {
  const dx = t[0] - h[0];
  const dy = t[1] - h[1];
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const w = Math.min(10, len * 0.16);
  const nx = (-dy / len) * w;
  const ny = (dx / len) * w;
  const mx = h[0] + dx * 0.2;
  const my = h[1] + dy * 0.2;
  const f = (v: number) => v.toFixed(1);
  return `M${f(h[0])} ${f(h[1])}L${f(mx + nx)} ${f(my + ny)}L${f(t[0])} ${f(t[1])}L${f(mx - nx)} ${f(my - ny)}Z`;
}

export class ToonityOverlay {
  readonly root: HTMLElement;
  readonly handles: SVGGElement;
  readonly bonesLayer: SVGGElement;
  private bones = new Map<string, { group: SVGGElement; body: SVGPathElement; reach: SVGPathElement }>();

  constructor(stageRoot: HTMLElement) {
    this.root = el(VIEW);
    this.handles = q<SVGGElement>(this.root, '.tn-overlay-handles');
    this.bonesLayer = q<SVGGElement>(this.root, '.tn-overlay-bones');
    stageRoot.insertBefore(this.root, q(stageRoot, '.ui-stage-tools'));
  }

  show(on: boolean): void {
    setHidden(this.root, !on);
  }

  setMode(mode: ToonityMode): void {
    setAttr(this.root, 'data-mode', mode);
  }

  setFilming(on: boolean): void {
    setAttr(this.root, 'data-camera', String(on));
  }

  setAction(action: string | null): void {
    if (action) setAttr(this.root, 'data-action', action);
    else if (this.root.hasAttribute('data-action')) this.root.removeAttribute('data-action');
  }

  drawBones(marks: BoneMark[]): void {
    const keep = new Set<string>();
    for (const m of marks) {
      keep.add(m.bone);
      let b = this.bones.get(m.bone);
      if (!b) {
        const group = document.createElementNS(SVG, 'g');
        group.setAttribute('class', 'tn-bone');
        group.setAttribute('data-bone', m.bone);
        const reach = document.createElementNS(SVG, 'path');
        reach.setAttribute('class', 'tn-bone-reach');
        const body = document.createElementNS(SVG, 'path');
        body.setAttribute('class', 'tn-bone-body');
        group.append(reach, body);
        this.bonesLayer.append(group);
        b = { group, body, reach };
        this.bones.set(m.bone, b);
      }
      const d = wedge(m.head, m.tail);
      if (b.body.getAttribute('d') !== d) b.body.setAttribute('d', d);
      const r = m.reach.toFixed(1);
      const cap = `M${m.head[0].toFixed(1)} ${m.head[1].toFixed(1)}L${m.tail[0].toFixed(1)} ${m.tail[1].toFixed(1)}`;
      if (b.reach.getAttribute('d') !== cap) b.reach.setAttribute('d', cap);
      if (b.reach.getAttribute('stroke-width') !== String(Number(r) * 2)) b.reach.setAttribute('stroke-width', String(Number(r) * 2));
      if (b.group.hasAttribute('data-selected') !== m.selected) b.group.toggleAttribute('data-selected', m.selected);
    }
    for (const [bone, b] of this.bones) {
      if (!keep.has(bone)) {
        b.group.remove();
        this.bones.delete(bone);
      }
    }
  }

  private colliders = new Map<string, SVGEllipseElement>();

  drawColliders(shapes: Array<{ node: string; center: [number, number]; rx: number; ry: number; angle: number }>): void {
    const keep = new Set<string>();
    for (const s of shapes) {
      keep.add(s.node);
      let e = this.colliders.get(s.node);
      if (!e) {
        e = document.createElementNS(SVG, 'ellipse');
        e.setAttribute('class', 'tn-collider');
        this.bonesLayer.before(e);
        this.colliders.set(s.node, e);
      }
      const vals: Array<[string, string]> = [
        ['cx', s.center[0].toFixed(1)],
        ['cy', s.center[1].toFixed(1)],
        ['rx', s.rx.toFixed(1)],
        ['ry', s.ry.toFixed(1)],
        ['transform', `rotate(${s.angle.toFixed(1)} ${s.center[0].toFixed(1)} ${s.center[1].toFixed(1)})`],
      ];
      for (const [k, v] of vals) if (e.getAttribute(k) !== v) e.setAttribute(k, v);
    }
    for (const [node, e] of this.colliders) {
      if (!keep.has(node)) {
        e.remove();
        this.colliders.delete(node);
      }
    }
  }

  private curveMarks = new Map<string, { line: SVGPolylineElement; dots: SVGRectElement[] }>();

  drawCurves(curves: Array<{ name: string; points: Array<[number, number]> }>): void {
    const keep = new Set<string>();
    for (const c of curves) {
      keep.add(c.name);
      let m = this.curveMarks.get(c.name);
      if (!m) {
        const line = document.createElementNS(SVG, 'polyline');
        line.setAttribute('class', 'tn-curve');
        this.handles.before(line);
        m = { line, dots: [] };
        this.curveMarks.set(c.name, m);
      }
      const pts = c.points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      if (m.line.getAttribute('points') !== pts) m.line.setAttribute('points', pts);
      while (m.dots.length < c.points.length) {
        const d = document.createElementNS(SVG, 'rect');
        d.setAttribute('class', 'tn-curve-point');
        d.setAttribute('width', '9');
        d.setAttribute('height', '9');
        this.handles.before(d);
        m.dots.push(d);
      }
      while (m.dots.length > c.points.length) m.dots.pop()?.remove();
      c.points.forEach((p, i) => {
        const x = (p[0] - 4.5).toFixed(1);
        const y = (p[1] - 4.5).toFixed(1);
        if (m.dots[i].getAttribute('x') !== x) m.dots[i].setAttribute('x', x);
        if (m.dots[i].getAttribute('y') !== y) m.dots[i].setAttribute('y', y);
      });
    }
    for (const [name, m] of this.curveMarks) {
      if (!keep.has(name)) {
        m.line.remove();
        m.dots.forEach((d) => d.remove());
        this.curveMarks.delete(name);
      }
    }
  }

  private ikEnds = new Map<string, SVGCircleElement>();

  drawIkEnds(ends: Array<{ name: string; at: [number, number]; nailed: boolean }>): void {
    const keep = new Set<string>();
    for (const e of ends) {
      keep.add(e.name);
      let c = this.ikEnds.get(e.name);
      if (!c) {
        c = document.createElementNS(SVG, 'circle');
        c.setAttribute('class', 'tn-ik-end');
        c.setAttribute('r', '7');
        this.handles.before(c);
        this.ikEnds.set(e.name, c);
      }
      const vals: Array<[string, string]> = [
        ['cx', e.at[0].toFixed(1)],
        ['cy', e.at[1].toFixed(1)],
        ['data-nailed', String(e.nailed)],
      ];
      for (const [k, v] of vals) if (c.getAttribute(k) !== v) c.setAttribute(k, v);
    }
    for (const [name, c] of this.ikEnds) {
      if (!keep.has(name)) {
        c.remove();
        this.ikEnds.delete(name);
      }
    }
  }

  private weightDots: SVGCircleElement[] = [];

  drawWeights(dots: Array<{ at: [number, number]; v: number }>): void {
    const layer = q<SVGGElement>(this.root, '.tn-overlay-weights');
    while (this.weightDots.length < dots.length) {
      const c = document.createElementNS(SVG, 'circle');
      c.setAttribute('class', 'tn-weight-dot');
      c.setAttribute('r', '2.5');
      layer.append(c);
      this.weightDots.push(c);
    }
    while (this.weightDots.length > dots.length) this.weightDots.pop()?.remove();
    dots.forEach((d, i) => {
      const c = this.weightDots[i];
      const vals: Array<[string, string]> = [
        ['cx', d.at[0].toFixed(1)],
        ['cy', d.at[1].toFixed(1)],
        ['fill-opacity', Math.max(0.06, d.v).toFixed(2)],
      ];
      for (const [k, v] of vals) if (c.getAttribute(k) !== v) c.setAttribute(k, v);
    });
  }

  sketch(points: Array<[number, number]> | null): void {
    const line = q<SVGPolylineElement>(this.root, '.tn-sketch');
    if (!points || points.length < 2) {
      if (!line.hasAttribute('hidden')) line.setAttribute('hidden', '');
      return;
    }
    line.setAttribute('points', points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '));
    if (line.hasAttribute('hidden')) line.removeAttribute('hidden');
  }

  setTool(tool: ToonityTool | null): void {
    if (tool) setAttr(this.root, 'data-tool', tool);
    else this.root.removeAttribute('data-tool');
  }

  drag(from: [number, number] | null, to: [number, number] | null): void {
    const line = q<SVGLineElement>(this.root, '.tn-drag');
    if (!from || !to) {
      if (!line.hasAttribute('hidden')) line.setAttribute('hidden', '');
      return;
    }
    line.setAttribute('x1', from[0].toFixed(1));
    line.setAttribute('y1', from[1].toFixed(1));
    line.setAttribute('x2', to[0].toFixed(1));
    line.setAttribute('y2', to[1].toFixed(1));
    if (line.hasAttribute('hidden')) line.removeAttribute('hidden');
  }

  private marks = new Map<string, SVGGElement>();

  drawHandles(points: Array<{ node: string; at: [number, number]; selected: boolean }>): void {
    const keep = new Set<string>();
    for (const p of points) {
      keep.add(p.node);
      let mark = this.marks.get(p.node);
      if (!mark) {
        mark = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        mark.setAttribute('class', 'tn-pivot');
        const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        ring.setAttribute('r', '5');
        const across = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        across.setAttribute('d', 'M-9 0H9M0 -9V9');
        mark.append(ring, across);
        this.handles.append(mark);
        this.marks.set(p.node, mark);
      }
      const t = `translate(${p.at[0].toFixed(1)} ${p.at[1].toFixed(1)})`;
      if (mark.getAttribute('transform') !== t) mark.setAttribute('transform', t);
      if (mark.hasAttribute('data-selected') !== p.selected) mark.toggleAttribute('data-selected', p.selected);
    }
    for (const [node, mark] of this.marks) {
      if (!keep.has(node)) {
        mark.remove();
        this.marks.delete(node);
      }
    }
  }
}
