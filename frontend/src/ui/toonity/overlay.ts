import { el, q, setAttr, setHidden } from '../dom';

export const TOONITY_WORKSPACE = 'Toonity';
export const DOCK_WORKSPACE = 'dock-workspace';

export type ToonityMode = 'rig' | 'animate';

const VIEW = `<div class="tn-overlay" aria-hidden="true" data-mode="animate" hidden><svg class="tn-overlay-art"><g class="tn-overlay-handles"></g></svg></div>`;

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
}
