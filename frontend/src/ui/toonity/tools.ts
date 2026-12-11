import { runCommand } from '../run';
import type { Stage } from '../stage';
import type { ToonityOverlay } from './overlay';
import { current, listen, nodes, select, selection } from './store';

export type Tool = 'transform' | 'pivot' | null;

const PICK_PX = 14;

let shared: ToonityTools | null = null;

export function sharedTools(): ToonityTools | null {
  return shared;
}

export function shareTools(tools: ToonityTools): void {
  shared = tools;
}

interface Drag {
  id: number;
  node: string;
  start: [number, number];
  startWorld: [number, number];
  pivotWorld: [number, number];
  how: 'move' | 'turn' | 'turn-about';
}

export class ToonityTools {
  private tool: Tool = null;
  private drag: Drag | null = null;
  private visible = false;
  private raf = 0;
  private listeners = new Set<(tool: Tool) => void>();

  constructor(private readonly overlay: ToonityOverlay, private readonly stage: Stage) {
    const root = overlay.root;
    root.addEventListener('pointerdown', (e) => this.down(e));
    root.addEventListener('pointermove', (e) => this.move(e));
    root.addEventListener('pointerup', (e) => this.up(e));
    root.addEventListener('pointercancel', () => this.cancel());
    listen((s) => overlay.setMode(s.mode ?? 'animate'));
    document.addEventListener('keydown', (e) => this.key(e));
  }

  private key(e: KeyboardEvent): void {
    if (!this.visible || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      void runCommand('toonity.mode_set', { mode: current().mode === 'rig' ? 'animate' : 'rig' });
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      this.setTool('transform');
    } else if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      this.setTool('pivot');
    } else if (e.key === 'Escape' && this.tool) {
      this.setTool(this.tool);
    }
  }

  onTool(fn: (tool: Tool) => void): void {
    this.listeners.add(fn);
  }

  get active(): Tool {
    return this.tool;
  }

  setTool(tool: Tool): void {
    this.tool = this.tool === tool ? null : tool;
    this.overlay.setTool(this.tool);
    this.cancel();
    for (const fn of this.listeners) fn(this.tool);
  }

  show(on: boolean): void {
    this.visible = on;
    this.overlay.show(on);
    if (on && !this.raf) this.raf = requestAnimationFrame(() => this.paint());
    if (!on) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private pivotsOnScreen(): Array<{ node: string; at: [number, number]; world: [number, number] }> {
    const list = nodes();
    const pivots = this.stage.toonityPivots();
    const out: Array<{ node: string; at: [number, number]; world: [number, number] }> = [];
    list.forEach((n, i) => {
      const world = pivots[i] ?? n.pivot;
      if (!world) return;
      const at = this.stage.overlayPoint(world);
      if (at) out.push({ node: n.node, at, world });
    });
    return out;
  }

  private paint(): void {
    this.raf = 0;
    if (!this.visible) return;
    const rig = current().mode === 'rig';
    const chosen = selection();
    this.overlay.drawHandles(
      this.pivotsOnScreen()
        .filter((p) => rig || p.node === chosen)
        .map((p) => ({ node: p.node, at: p.at, selected: p.node === chosen })),
    );
    this.raf = requestAnimationFrame(() => this.paint());
  }

  private local(e: PointerEvent): [number, number] {
    const box = this.overlay.root.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }

  private nearest(at: [number, number]): { node: string; world: [number, number] } | null {
    let best: { node: string; world: [number, number]; d: number } | null = null;
    for (const p of this.pivotsOnScreen()) {
      const d = Math.hypot(p.at[0] - at[0], p.at[1] - at[1]);
      if (d <= PICK_PX && (!best || d < best.d)) best = { node: p.node, world: p.world, d };
    }
    return best;
  }

  private down(e: PointerEvent): void {
    if (!this.tool || e.button !== 0) return;
    const at = this.local(e);
    const world = this.stage.worldPoint(e.clientX, e.clientY);
    if (!world) return;
    const hit = this.nearest(at);
    if (hit && hit.node !== selection()) select(hit.node);
    const node = selection();
    if (!node) return;
    e.preventDefault();
    if (this.tool === 'pivot') {
      void runCommand('toonity.pivot_set', { node, at: world });
      return;
    }
    const pivot = this.pivotsOnScreen().find((p) => p.node === node)?.world ?? world;
    this.overlay.root.setPointerCapture(e.pointerId);
    this.drag = {
      id: e.pointerId,
      node,
      start: at,
      startWorld: world,
      pivotWorld: pivot,
      how: e.ctrlKey || e.metaKey ? 'turn-about' : e.shiftKey ? 'turn' : 'move',
    };
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const origin = d.how === 'move' ? d.start : this.stage.overlayPoint(d.how === 'turn' ? d.pivotWorld : d.startWorld);
    this.overlay.drag(origin, this.local(e));
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.cancel();
    const world = this.stage.worldPoint(e.clientX, e.clientY);
    if (!world) return;
    if (d.how === 'move') {
      const delta: [number, number] = [world[0] - d.startWorld[0], world[1] - d.startWorld[1]];
      if (Math.hypot(delta[0], delta[1]) < 1e-3) return;
      void runCommand('toonity.transform_set', { node: d.node, move: delta });
      return;
    }
    const about = d.how === 'turn' ? d.pivotWorld : d.startWorld;
    const grab = d.how === 'turn' ? d.startWorld : [d.startWorld[0] + 1, d.startWorld[1]];
    const a0 = Math.atan2(grab[1] - about[1], grab[0] - about[0]);
    const a1 = Math.atan2(world[1] - about[1], world[0] - about[0]);
    let turn = ((a1 - a0) * 180) / Math.PI;
    if (turn > 180) turn -= 360;
    if (turn < -180) turn += 360;
    if (Math.abs(turn) < 0.01) return;
    const args: Record<string, unknown> = { node: d.node, turn };
    if (d.how === 'turn-about') args.about = about;
    void runCommand('toonity.transform_set', args);
  }

  private cancel(): void {
    if (this.drag) {
      try {
        this.overlay.root.releasePointerCapture(this.drag.id);
      } catch {
        this.drag = null;
      }
    }
    this.drag = null;
    this.overlay.drag(null, null);
  }
}
