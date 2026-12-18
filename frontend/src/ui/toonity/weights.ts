import { api } from '../../io/api';

export type BrushMode = 'add' | 'subtract' | 'smooth';

export interface WeightInfo {
  node: string;
  bones: string[];
  mean: number[];
  vertices: number;
  weights: number[][];
  points: Array<[number, number]>;
}

export const brush: { bone: string; mode: BrushMode; radius: number; strength: number } = { bone: '', mode: 'add', radius: 40, strength: 0.5 };

let info: WeightInfo | null = null;
let ticket = 0;
const listeners = new Set<(w: WeightInfo | null) => void>();

export function weightInfo(): WeightInfo | null {
  return info;
}

export function onWeights(fn: (w: WeightInfo | null) => void): void {
  listeners.add(fn);
}

function set(next: WeightInfo | null): void {
  info = next;
  if (next && !next.bones.includes(brush.bone)) brush.bone = next.bones[0] ?? '';
  for (const fn of listeners) fn(info);
}

export async function loadWeights(node: string | null, painted: boolean): Promise<void> {
  const t = ++ticket;
  if (!node || !painted) {
    if (info) set(null);
    return;
  }
  try {
    const reply = (await api.run('toonity.weights_get', { node, points: true })) as { result?: WeightInfo };
    if (t === ticket) set(reply.result ?? null);
  } catch {
    if (t === ticket) set(null);
  }
}

export function dotsFor(bone: string): Array<{ at: [number, number]; v: number }> {
  if (!info) return [];
  const k = info.bones.indexOf(bone);
  if (k < 0) return [];
  return info.points.map((at, i) => ({ at, v: info?.weights[i]?.[k] ?? 0 }));
}
