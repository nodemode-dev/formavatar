import { api } from '../../io/api';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import type { Stage } from '../stage';
import type { ToonityOverlay, ToonityTool } from './overlay';
import { bindings, bones, current, isBone, listen, nodes, select, selection } from './store';
import type { IkChain } from './store';
import { brush, dotsFor, weightInfo } from './weights';

export type Tool = ToonityTool | null;

const SKETCH_STEP = 36;
const SKETCH_MAX = 12;
const WEIGHT_STEP = 6;
const WEIGHT_MAX = 4096;

interface ScreenBone {
  bone: string;
  head: [number, number];
  tail: [number, number];
  worldHead: [number, number];
  worldTail: [number, number];
  reach: number;
}

function segmentDistance(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function freshName(stem: string, taken: Set<string>): string {
  for (let i = 1; ; i++) {
    const name = `${stem}-${i}`;
    if (!taken.has(name) && !taken.has(`${name}-1`)) return name;
  }
}

const PICK_PX = 14;
const TOUCH_PICK_PX = 28;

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
  how: 'move' | 'turn' | 'turn-about' | 'bone' | 'sketch' | 'strength' | 'bone-turn' | 'bone-move' | 'weight' | 'ik' | 'deform';
  erase?: boolean;
  up?: string;
  trail?: Array<[number, number]>;
}

export class ToonityTools {
  private tool: Tool = null;
  private drag: Drag | null = null;
  private visible = false;
  private raf = 0;
  private listeners = new Set<(tool: Tool) => void>();
  private pickPx = PICK_PX;
  private fingers = new Map<number, [number, number]>();
  private spread: { d: number; z: number; mx: number; my: number } | null = null;

  constructor(private readonly overlay: ToonityOverlay, private readonly stage: Stage) {
    const root = overlay.root;
    root.addEventListener('pointerdown', (e) => this.down(e));
    root.addEventListener('pointermove', (e) => this.move(e));
    root.addEventListener('pointerup', (e) => this.up(e));
    root.addEventListener('pointercancel', () => this.cancel());
    root.addEventListener('pointerup', (e) => this.lift(e));
    root.addEventListener('pointercancel', (e) => this.lift(e));
    listen((s) => {
      overlay.setMode(s.mode ?? 'animate');
      overlay.setAction(s.action ?? null);
      overlay.setFilming(!!s.camera);
      if (this.tool === 'deform') void this.refreshCurves();
    });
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
    } else if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      this.setTool(e.shiftKey ? 'sketch' : 'bone');
    } else if (e.key === 'j' || e.key === 'J') {
      e.preventDefault();
      this.setTool('bind');
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      this.setTool(e.shiftKey ? 'strength' : 'shape');
    } else if ((e.key === 'd' || e.key === 'D') && !e.shiftKey) {
      e.preventDefault();
      this.setTool('deform');
    } else if ((e.key === 'i' || e.key === 'I') && !e.shiftKey) {
      e.preventDefault();
      this.setTool('ik');
    } else if ((e.key === 'n' || e.key === 'N') && !e.shiftKey) {
      const chain = this.chainOf(selection());
      if (!chain) return;
      e.preventDefault();
      void runCommand(chain.nailed ? 'toonity.unnail' : 'toonity.nail', { name: chain.name, frame: Math.round(current().frame ?? 0) });
    } else if ((e.key === 'w' || e.key === 'W') && e.shiftKey) {
      e.preventDefault();
      this.setTool('weight');
    } else if ((e.key === 'd' || e.key === 'D') && e.shiftKey) {
      e.preventDefault();
      this.setTool('intelligent');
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
    void this.refreshCurves();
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

  private bonesOnScreen(): ScreenBone[] {
    const list = bones();
    const posed = this.stage.toonityBones();
    const out: ScreenBone[] = [];
    list.forEach((b, i) => {
      if (posed[i] && !posed[i].live) return;
      const worldHead = posed[i]?.head ?? b.head;
      const worldTail = posed[i]?.tail ?? b.tail;
      const head = this.stage.overlayPoint(worldHead);
      const tail = this.stage.overlayPoint(worldTail);
      if (!head || !tail) return;
      const edge = this.stage.overlayPoint([worldHead[0] + (b.strength ?? 0), worldHead[1]]);
      const reach = edge ? Math.hypot(edge[0] - head[0], edge[1] - head[1]) : 0;
      out.push({ bone: b.bone, head, tail, worldHead, worldTail, reach });
    });
    return out;
  }

  private collidersOnScreen(): Array<{ node: string; center: [number, number]; rx: number; ry: number; angle: number }> {
    const list = nodes();
    const pivots = this.stage.toonityPivots();
    const out: Array<{ node: string; center: [number, number]; rx: number; ry: number; angle: number }> = [];
    for (const c of current().doc?.rig?.colliders ?? []) {
      const i = list.findIndex((n) => n.node === c.node);
      const rest = list[i]?.pivot;
      const now = pivots[i];
      const shift: [number, number] = rest && now ? [now[0] - rest[0], now[1] - rest[1]] : [0, 0];
      const center = this.stage.overlayPoint([c.center[0] + shift[0], c.center[1] + shift[1]]);
      const edgeX = this.stage.overlayPoint([c.center[0] + shift[0] + c.rx, c.center[1] + shift[1]]);
      const edgeY = this.stage.overlayPoint([c.center[0] + shift[0], c.center[1] + shift[1] + c.ry]);
      if (!center || !edgeX || !edgeY) continue;
      const rx = Math.hypot(edgeX[0] - center[0], edgeX[1] - center[1]);
      const ry = Math.hypot(edgeY[0] - center[0], edgeY[1] - center[1]);
      out.push({ node: c.node, center, rx, ry, angle: (-(c.angle ?? 0) * 180) / Math.PI });
    }
    return out;
  }

  private nearestBone(at: [number, number]): ScreenBone | null {
    let best: { b: ScreenBone; d: number } | null = null;
    for (const b of this.bonesOnScreen()) {
      const d = segmentDistance(at, b.head, b.tail);
      if (d <= this.pickPx && (!best || d < best.d)) best = { b, d };
    }
    return best?.b ?? null;
  }

  private layerFor(): string | null {
    const chosen = selection();
    if (chosen && !isBone(chosen)) {
      const n = nodes().find((x) => x.node === chosen);
      if (n && n.kind !== 'part' && n.kind !== 'switch') return n.node;
    }
    return nodes().find((n) => !n.parent && n.kind !== 'part')?.node ?? nodes().find((n) => !n.parent)?.node ?? null;
  }

  private paint(): void {
    this.raf = 0;
    if (!this.visible) return;
    const rig = current().mode === 'rig';
    const chosen = selection();
    const strength = this.tool === 'strength';
    this.overlay.drawColliders(rig ? this.collidersOnScreen() : []);
    this.overlay.drawIkEnds(this.ikEndsOnScreen());
    this.overlay.drawCurves(
      this.tool === 'deform'
        ? this.curves.map((c) => ({ name: c.name, points: c.points.map((p) => this.stage.overlayPoint(p)).filter((p): p is [number, number] => !!p) }))
        : [],
    );
    const painted = rig && weightInfo()?.node === chosen ? dotsFor(brush.bone) : [];
    this.overlay.drawWeights(
      painted.flatMap((d) => {
        const at = this.stage.overlayPoint(d.at);
        return at ? [{ at, v: d.v }] : [];
      }),
    );
    this.overlay.drawBones(
      this.bonesOnScreen().map((b) => ({
        bone: b.bone,
        head: b.head,
        tail: b.tail,
        reach: strength || b.bone === chosen ? b.reach : 0,
        selected: b.bone === chosen,
      })),
    );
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
      if (d <= this.pickPx && (!best || d < best.d)) best = { node: p.node, world: p.world, d };
    }
    return best;
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.fingers.size > 1) {
        this.cancel();
        const m = this.measure();
        this.spread = m && { d: Math.max(1, m.d), z: this.stage.zoomNow(), mx: m.mx, my: m.my };
        return;
      }
    }
    this.pickPx = e.pointerType === 'touch' ? TOUCH_PICK_PX : PICK_PX;
    if (!this.tool || e.button !== 0 || this.overlay.root.dataset.camera === 'true') return;
    const at = this.local(e);
    const world = this.stage.worldPoint(e.clientX, e.clientY);
    if (!world) return;
    if (this.tool === 'intelligent') {
      const hit = this.nearestBone(at);
      if (!hit) return;
      e.preventDefault();
      select(hit.bone);
      void runCommand('toonity.intelligent_bone_make', { bone: hit.bone, from: 0, to: 90 });
      return;
    }
    if (this.tool === 'shape') {
      e.preventDefault();
      this.dropShape(world, e.shiftKey);
      return;
    }
    if (this.tool === 'deform') {
      let best: { name: string; index: number; d: number } | null = null;
      for (const c of this.curves) {
        c.points.forEach((p, index) => {
          const s = this.stage.overlayPoint(p);
          const d = s ? Math.hypot(s[0] - at[0], s[1] - at[1]) : Infinity;
          if (d <= this.pickPx && (!best || d < best.d)) best = { name: c.name, index, d };
        });
      }
      const hit = best as { name: string; index: number; d: number } | null;
      if (!hit) return;
      e.preventDefault();
      this.overlay.root.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, node: hit.name, start: at, startWorld: world, pivotWorld: world, how: 'deform', up: String(hit.index) };
      return;
    }
    if (this.tool === 'ik') {
      const end = this.ikEndsOnScreen().find((x) => Math.hypot(x.at[0] - at[0], x.at[1] - at[1]) <= this.pickPx);
      if (!end) return;
      e.preventDefault();
      const chain = (current().doc?.iks ?? []).find((c) => c.name === end.name);
      if (chain) select(chain.bones[chain.bones.length - 1]);
      this.overlay.root.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, node: end.name, start: at, startWorld: world, pivotWorld: world, how: 'ik' };
      return;
    }
    if (this.tool === 'weight') {
      const node = selection();
      if (current().mode !== 'rig') {
        noticeError(new Error('Paint weights in Rig mode (Tab), where the part is at rest.'));
        return;
      }
      if (!node || !weightInfo() || weightInfo()?.node !== node || !brush.bone) {
        noticeError(new Error('Select a part with painted weights first: Start Painted Weights in the Weights panel.'));
        return;
      }
      e.preventDefault();
      this.overlay.root.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, node, start: at, startWorld: world, pivotWorld: world, how: 'weight', trail: [world], erase: e.shiftKey };
      return;
    }
    if (this.tool === 'bone' || this.tool === 'sketch' || this.tool === 'strength' || this.tool === 'bind') {
      this.downOnBones(e, at, world);
      return;
    }
    const boneHit = this.tool === 'transform' && !this.nearest(at) ? this.nearestBone(at) : null;
    if (boneHit) {
      e.preventDefault();
      if (boneHit.bone !== selection()) select(boneHit.bone);
      this.overlay.root.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, node: boneHit.bone, start: at, startWorld: world, pivotWorld: boneHit.worldHead, how: e.shiftKey ? 'bone-move' : 'bone-turn' };
      return;
    }
    const hit = this.nearest(at);
    if (hit && hit.node !== selection()) select(hit.node);
    const node = selection();
    if (!node || isBone(node)) return;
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

  private curves: Array<{ name: string; points: Array<[number, number]> }> = [];
  private curveTicket = 0;

  private async refreshCurves(): Promise<void> {
    const t = ++this.curveTicket;
    if (this.tool !== 'deform' || !(current().doc?.deformers ?? []).length) {
      this.curves = [];
      return;
    }
    try {
      const reply = (await api.run('toonity.pose_get', { frame: current().frame ?? 0 })) as { result?: { curves?: Array<{ name: string; points: Array<[number, number]> }> } };
      if (t === this.curveTicket) this.curves = reply.result?.curves ?? [];
    } catch {
      if (t === this.curveTicket) this.curves = [];
    }
  }

  private chainOf(bone: string | null): IkChain | undefined {
    return bone ? (current().doc?.iks ?? []).find((c) => c.bones.includes(bone)) : undefined;
  }

  private ikEndsOnScreen(): Array<{ name: string; at: [number, number]; nailed: boolean }> {
    const list = bones();
    const posed = this.stage.toonityBones();
    const out: Array<{ name: string; at: [number, number]; nailed: boolean }> = [];
    for (const c of current().doc?.iks ?? []) {
      const i = list.findIndex((b) => b.bone === c.bones[c.bones.length - 1]);
      const tail = posed[i]?.tail ?? list[i]?.tail;
      const at = tail ? this.stage.overlayPoint(tail) : null;
      if (at) out.push({ name: c.name, at, nailed: !!c.nailed });
    }
    return out;
  }

  private dropShape(world: [number, number], blend: boolean): void {
    const layers = current().doc?.shapes ?? [];
    const chosen = selection();
    const layer = layers.find((l) => l.node === chosen);
    const prim = { kind: 'ellipse', center: world, size: [40, 40], op: blend ? 'blend' : 'union', soft: blend ? 24 : 0 };
    if (layer) {
      const id = freshName('e', new Set(layer.prims.map((p) => p.id)));
      void runCommand('toonity.shape_prim_add', { node: layer.node, prim: { id, ...prim } });
      return;
    }
    const taken = new Set([...nodes().map((n) => n.node), ...bones().map((b) => b.bone)]);
    const node = freshName('shape', taken);
    void runCommand('toonity.shape_add', { node, color: [0.98, 0.45, 0.09], z: 0.97, prims: [{ id: 'e-1', ...prim, op: 'union', soft: 0 }] }).then((ok) => {
      if (ok) select(node);
    });
  }

  private downOnBones(e: PointerEvent, at: [number, number], world: [number, number]): void {
    const hit = this.nearestBone(at);
    e.preventDefault();
    if (this.tool === 'bind') {
      const node = selection();
      if (!hit) return;
      if (!node || isBone(node)) {
        select(hit.bone);
        return;
      }
      const had = bindings().find((b) => b.node === node);
      if (e.shiftKey && had && (had.mode === 'region' || had.mode === 'flexible')) {
        const list = had.bones.includes(hit.bone) ? had.bones.filter((b) => b !== hit.bone) : [...had.bones, hit.bone];
        if (list.length) void runCommand('toonity.bind', { node, mode: had.mode, bones: list });
        else void runCommand('toonity.unbind', { node });
      } else {
        void runCommand('toonity.bind', { node, mode: e.shiftKey ? 'region' : 'layer', bones: [hit.bone] });
      }
      return;
    }
    if (this.tool === 'strength') {
      if (!hit) return;
      select(hit.bone);
      this.overlay.root.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, node: hit.bone, start: at, startWorld: world, pivotWorld: hit.worldHead, how: 'strength' };
      return;
    }
    const chosen = selection();
    const from = isBone(chosen) ? this.bonesOnScreen().find((b) => b.bone === chosen) : undefined;
    const chain = from && Math.hypot(from.tail[0] - at[0], from.tail[1] - at[1]) <= this.pickPx ? from : undefined;
    this.overlay.root.setPointerCapture(e.pointerId);
    this.drag = {
      id: e.pointerId,
      node: chosen ?? '',
      start: chain ? chain.tail : at,
      startWorld: chain ? chain.worldTail : world,
      pivotWorld: world,
      how: this.tool === 'sketch' ? 'sketch' : 'bone',
      up: chain?.bone,
      trail: [chain ? chain.worldTail : world],
    };
  }

  private move(e: PointerEvent): void {
    if (this.fingers.has(e.pointerId)) {
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
      const m = this.spread && this.measure();
      if (this.spread && m) {
        this.stage.panBy(m.mx - this.spread.mx, m.my - this.spread.my);
        this.stage.zoomAt(this.spread.z * (m.d / this.spread.d), m.mx, m.my);
        this.spread.mx = m.mx;
        this.spread.my = m.my;
        return;
      }
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (d.how === 'ik' || d.how === 'deform') {
      this.overlay.drag(d.start, this.local(e));
      return;
    }
    if (d.how === 'weight' && d.trail) {
      const world = this.stage.worldPoint(e.clientX, e.clientY);
      const last = d.trail[d.trail.length - 1];
      if (world && Math.hypot(world[0] - last[0], world[1] - last[1]) >= WEIGHT_STEP && d.trail.length < WEIGHT_MAX) d.trail.push(world);
      this.overlay.sketch(d.trail.map((p) => this.stage.overlayPoint(p)).filter((p): p is [number, number] => !!p));
      return;
    }
    if (d.how === 'sketch' && d.trail) {
      const world = this.stage.worldPoint(e.clientX, e.clientY);
      const last = d.trail[d.trail.length - 1];
      if (world && Math.hypot(world[0] - last[0], world[1] - last[1]) >= SKETCH_STEP && d.trail.length <= SKETCH_MAX) d.trail.push(world);
      this.overlay.sketch(d.trail.map((p) => this.stage.overlayPoint(p)).filter((p): p is [number, number] => !!p));
      return;
    }
    if (d.how === 'bone' || d.how === 'strength' || d.how === 'bone-move') {
      this.overlay.drag(d.how === 'strength' ? this.stage.overlayPoint(d.pivotWorld) : d.start, this.local(e));
      return;
    }
    if (d.how === 'bone-turn') {
      this.overlay.drag(this.stage.overlayPoint(d.pivotWorld), this.local(e));
      return;
    }
    const origin = d.how === 'move' ? d.start : this.stage.overlayPoint(d.how === 'turn' ? d.pivotWorld : d.startWorld);
    this.overlay.drag(origin, this.local(e));
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.cancel();
    const world = this.stage.worldPoint(e.clientX, e.clientY);
    if (!world) return;
    if (this.upOnBones(d, world)) return;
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

  private upOnBones(d: Drag, world: [number, number]): boolean {
    const taken = new Set([...bones().map((b) => b.bone), ...nodes().map((n) => n.node)]);
    if (d.how === 'bone') {
      if (Math.hypot(world[0] - d.startWorld[0], world[1] - d.startWorld[1]) < 2) return true;
      const layer = d.up ? undefined : this.layerFor();
      if (!d.up && !layer) return true;
      const bone = freshName('bone', taken);
      void runCommand('toonity.bone_add', { bone, up: d.up, layer, head: d.startWorld, tail: world }).then(() => select(bone));
      return true;
    }
    if (d.how === 'deform') {
      if (Math.hypot(world[0] - d.startWorld[0], world[1] - d.startWorld[1]) < 0.5) return true;
      void runCommand('toonity.deformer_point_set', { name: d.node, index: Number(d.up), at: world, frame: Math.round(current().frame ?? 0) }).then(() => this.refreshCurves());
      return true;
    }
    if (d.how === 'ik') {
      if (Math.hypot(world[0] - d.startWorld[0], world[1] - d.startWorld[1]) < 0.5) return true;
      void runCommand('toonity.ik_target_set', { name: d.node, at: world, frame: Math.round(current().frame ?? 0) });
      return true;
    }
    if (d.how === 'weight') {
      const trail = d.trail ?? [];
      const mode = d.erase ? 'subtract' : brush.mode;
      void runCommand('toonity.weights_brush', { node: d.node, bone: brush.bone, stroke: trail, radius: brush.radius, strength: brush.strength, mode });
      return true;
    }
    if (d.how === 'sketch') {
      const trail = d.trail ?? [];
      const last = trail[trail.length - 1];
      if (last && Math.hypot(world[0] - last[0], world[1] - last[1]) > 2 && trail.length <= SKETCH_MAX) trail.push(world);
      if (trail.length < 2) return true;
      const layer = d.up ? undefined : this.layerFor();
      if (!d.up && !layer) return true;
      const prefix = freshName('chain', taken);
      void runCommand('toonity.bone_sketch', { prefix, points: trail, up: d.up, layer }).then(() => select(`${prefix}-1`));
      return true;
    }
    if (d.how === 'strength') {
      const b = bones().find((x) => x.bone === d.node);
      if (!b) return true;
      const reach = Math.max(1, segmentDistance(world, b.head, b.tail));
      void runCommand('toonity.strength_set', { bone: d.node, strength: Math.round(reach * 10) / 10 });
      return true;
    }
    if (d.how === 'bone-move') {
      const move: [number, number] = [world[0] - d.startWorld[0], world[1] - d.startWorld[1]];
      if (Math.hypot(move[0], move[1]) >= 1e-3) void runCommand('toonity.pose_bone', { bone: d.node, move });
      return true;
    }
    if (d.how === 'bone-turn') {
      const a0 = Math.atan2(d.startWorld[1] - d.pivotWorld[1], d.startWorld[0] - d.pivotWorld[0]);
      const a1 = Math.atan2(world[1] - d.pivotWorld[1], world[0] - d.pivotWorld[0]);
      let turn = ((a1 - a0) * 180) / Math.PI;
      if (turn > 180) turn -= 360;
      if (turn < -180) turn += 360;
      if (Math.abs(turn) >= 0.01) void runCommand('toonity.pose_bone', { bone: d.node, turn });
      return true;
    }
    return false;
  }

  private measure(): { d: number; mx: number; my: number } | null {
    const [a, b] = Array.from(this.fingers.values());
    if (!a || !b) return null;
    return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 };
  }

  private lift(e: PointerEvent): void {
    this.fingers.delete(e.pointerId);
    if (this.fingers.size < 2) this.spread = null;
  }

  private cancel(): void {
    this.overlay.sketch(null);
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
