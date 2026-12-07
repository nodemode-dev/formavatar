type Sample = [number, number];

let clock: (() => number | undefined) | null = null;
let armed = false;
const lanes = new Map<string, { kind: string; target: string; samples: Sample[] }>();

export function setTakeClock(fn: () => number | undefined): void {
  clock = fn;
}

export function arm(on: boolean): void {
  armed = on;
  if (on) lanes.clear();
}

export function isArmed(): boolean {
  return armed;
}

export function capture(kind: string, target: string, value: number): void {
  if (!armed || !clock) return;
  const t = clock();
  if (t === undefined) return;
  const key = `${kind}:${target}`;
  let lane = lanes.get(key);
  if (!lane) { lane = { kind, target, samples: [] }; lanes.set(key, lane); }
  const last = lane.samples[lane.samples.length - 1];
  if (last && t < last[0]) lane.samples.length = 0;
  lane.samples.push([t, value]);
}

export function takeLanes(): { kind: string; target: string; samples: Sample[] }[] {
  const out = Array.from(lanes.values()).filter((l) => l.samples.length > 1);
  lanes.clear();
  return out;
}
