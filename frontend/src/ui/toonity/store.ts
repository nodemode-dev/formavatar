import { api } from '../../io/api';
import { live } from '../../io/live';

export type Mode = 'rig' | 'animate';

export interface RigNode {
  node: string;
  kind?: 'part' | 'group' | 'peg' | 'switch';
  parent?: string;
  pivot?: [number, number];
  drawings?: string[];
  drawing?: string;
  limit?: [number, number];
  tip?: [number, number];
}

export interface Collider { node: string; center: [number, number]; rx: number; ry: number; angle?: number }

export interface FrameKey { frame: number; value: number }
export interface Lane { node: string; channel: string; keys: FrameKey[]; every?: number; muted?: boolean }
export interface ExposureKey { frame: number; drawing: string }
export interface Exposure { node: string; keys: ExposureKey[] }

export interface Region { center: [number, number]; rx: number; ry: number; angle?: number; fade?: number }
export interface Bone {
  bone: string;
  layer: string;
  up?: string;
  head: [number, number];
  tail: [number, number];
  pin?: boolean;
  strength?: number;
  region?: Region;
  limit?: [number, number];
}
export interface Binding { node: string; mode: string; bones: string[]; points?: number[]; at?: number; smooth?: boolean; weights?: number[] }
export interface Action { name: string; relative?: boolean; timeline?: { length?: number; lanes?: Lane[]; exposures?: Exposure[] } }
export interface Driver { bone: string; action: string; source?: string; lo: number; hi: number; ring?: boolean }
export interface Insert { action: string; at: number }

export interface Shown { node: string; drawing: string }
export interface VSet { name: string; shows?: Shown[] }
export interface VGroup { name: string; sets: VSet[] }
export type PrimKind = 'ellipse' | 'rect' | 'polygon';
export type PrimOp = 'union' | 'subtract' | 'intersect' | 'blend';
export interface Prim { id: string; kind: PrimKind; center: [number, number]; size: [number, number]; angle?: number; points?: Array<[number, number]>; op?: PrimOp; soft?: number }
export interface ShapeLayer { node: string; color: [number, number, number, number]; prims: Prim[] }

export interface IkChain { name: string; bones: string[]; target: [number, number]; bend?: number; nailed?: boolean; keep?: string; stretch?: boolean }
export interface BoneSpring { bone: string; stiffness: number; damping: number }

export interface ControlCell { at: [number, number]; action: string }
export interface PoseController { name: string; kind: 'slider' | 'grid' | 'points'; cells: ControlCell[] }
export interface CurveDeformer { name: string; node: string; points: Array<[number, number]> }

export interface Doc {
  controllers?: PoseController[];
  deformers?: CurveDeformer[];
  iks?: IkChain[];
  springs?: BoneSpring[];
  levels?: string[];
  vgroups?: VGroup[];
  shapes?: ShapeLayer[];
  rig?: { nodes?: RigNode[]; colliders?: Collider[] };
  timeline?: { fps?: number; length?: number; lanes?: Lane[]; exposures?: Exposure[] };
  skeleton?: { bones?: Bone[] };
  bindings?: Binding[];
  actions?: Action[];
  drivers?: Driver[];
  inserts?: Insert[];
}

export interface ToonityState {
  extension?: number | null;
  posed?: string[];
  doc?: Doc | null;
  mode?: Mode;
  frame?: number;
  action?: string | null;
  camera?: boolean;
  rig?: object | null;
  pose?: object | null;
}

type Listener = (s: ToonityState, selected: string | null) => void;

let state: ToonityState | null = null;
let selected: string | null = null;
let ticket = 0;
const listeners = new Set<Listener>();

function emit(): void {
  for (const fn of listeners) fn(state ?? {}, selected);
}

export function current(): ToonityState {
  return state ?? {};
}

export function selection(): string | null {
  return selected;
}

export function nodes(): RigNode[] {
  return state?.doc?.rig?.nodes ?? [];
}

export function bones(): Bone[] {
  return state?.doc?.skeleton?.bones ?? [];
}

export function bindings(): Binding[] {
  return state?.doc?.bindings ?? [];
}

export function isBone(id: string | null): boolean {
  return !!id && bones().some((b) => b.bone === id);
}

export function select(node: string | null): void {
  if (node === selected) return;
  selected = node;
  emit();
}

export function listen(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function take(next: ToonityState): void {
  state = next;
  if (selected && !nodes().some((n) => n.node === selected) && !isBone(selected)) selected = null;
  emit();
}

export async function refresh(): Promise<void> {
  const t = ++ticket;
  try {
    const reply = (await api.run('toonity.state')) as { result?: ToonityState };
    if (t === ticket) take(reply.result ?? {});
  } catch {
    if (t === ticket) take({});
  }
}

export function setFrameLocally(frame: number): void {
  if (!state) return;
  state = { ...state, frame };
  emit();
}

live.on('toonity', (msg) => { ticket++; take(msg as ToonityState); });
live.on('character', (msg) => {
  const change = (msg as { change?: string }).change;
  if (change === 'opened' || change === 'closed' || change === 'undone' || change === 'redone' || change === 'switched') void refresh();
});
