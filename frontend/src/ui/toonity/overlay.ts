import { el, q, setAttr, setHidden } from '../dom';

export const TOONITY_WORKSPACE = 'Toonity';
export const DOCK_WORKSPACE = 'dock-workspace';

export type ToonityMode = 'rig' | 'animate';

const VIEW = `<div class="tn-overlay" aria-hidden="true" data-mode="animate" hidden><svg class="tn-overlay-art"><g class="tn-overlay-handles"></g><line class="tn-drag" hidden></line></svg></div>`;

export class ToonityOverlay {
  readonly root: HTMLElement;
  readonly handles: SVGGElement;

  constructor(stageRoot: HTMLElement) {
    this.root = el(VIEW);
    this.handles = q<SVGGElement>(this.root, '.tn-overlay-handles');
    stageRoot.insertBefore(this.root, q(stageRoot, '.ui-stage-tools'));
  }

  show(on: boolean): void {
    setHidden(this.root, !on);
  }

  setMode(mode: ToonityMode): void {
    setAttr(this.root, 'data-mode', mode);
  }

  setTool(tool: 'transform' | 'pivot' | null): void {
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
