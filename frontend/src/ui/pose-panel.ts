import { poseStore, type ControlRow, type ParamRow, type PoseView } from '../io/pose';
import { onCharacterView } from './character-view';
import { el, patchList, q, setAttr, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import type { Stage } from './stage';
import { capture, isArmed } from './take';

const GROUPS: [string, RegExp][] = [
  ['Head', /^head_/],
  ['Body', /^(body_|leg_)/],
  ['Eyes', /^eye_/],
  ['Brows', /^brow_/],
  ['Mouth', /^(mouth_|lip_|teeth_|tongue_|cheek_)/],
  ['Other', /.*/],
];

const VIEW = `<div class="ui-group-bar"><div class="ui-segmented" role="group" aria-label="Pose by"><button type="button" data-mode="controls" class="is-active">Controls</button><button type="button" data-mode="params">Params</button></div><span class="ui-grow"></span><button class="ui-icon-btn" type="button" data-act="reset" title="Reset the pose to rest" aria-label="Reset pose">${icon('reset')}</button></div>
<div class="ui-pose-list" data-list="controls"></div><div class="ui-pose-list" data-list="params" hidden></div>
<div class="ui-group-empty" data-empty="closed">Open a character to pose it.</div>
<div class="ui-group-empty" data-empty="unmapped" hidden><p>This character maps no standard controls yet.</p><button class="ui-btn" type="button" data-act="map">Map standard controls</button></div>`;

const SLIDER = `<div class="ui-pose-row"><label class="ui-pose-name"></label><input class="ui-range" type="range" step="any"><input class="ui-num" type="number" step="0.01"></div>`;

interface Item { key: string; head?: string; control?: ControlRow; param?: ParamRow }

function groupOf(name: string): string {
  return (GROUPS.find(([, re]) => re.test(name)) ?? GROUPS[GROUPS.length - 1])[0];
}

function controlItems(rows: ControlRow[]): Item[] {
  const out: Item[] = [];
  for (const [group] of GROUPS) {
    const inGroup = rows.filter((r) => groupOf(r.control) === group);
    if (!inGroup.length) continue;
    out.push({ key: `h:${group}`, head: group });
    for (const r of inGroup) out.push({ key: `c:${r.control}`, control: r });
  }
  return out;
}

function oneSided(row: ControlRow): boolean {
  return row.stops[0] === row.stops[1];
}

function label(name: string): string {
  return name.replace(/_/g, ' ');
}

function paintRange(range: HTMLInputElement): void {
  const min = Number(range.min);
  const max = Number(range.max);
  const pct = max > min ? ((Number(range.value) - min) / (max - min)) * 100 : 0;
  range.style.setProperty('--fill', `${pct}%`);
}

export function mountPose(body: HTMLElement, stage: Stage): void {
  body.innerHTML = VIEW;
  const lists = { controls: q(body, '[data-list="controls"]'), params: q(body, '[data-list="params"]') };
  const closed = q(body, '[data-empty="closed"]');
  const unmapped = q(body, '[data-empty="unmapped"]');
  let mode: 'controls' | 'params' = 'controls';
  let view: PoseView = poseStore.current();
  let dragging: string | null = null;

  const make = (item: Item): HTMLElement => {
    if (item.head) return el(`<h4 class="ui-group-sub"></h4>`);
    const row = el(SLIDER);
    const range = q<HTMLInputElement>(row, '.ui-range');
    const num = q<HTMLInputElement>(row, '.ui-num');
    const id = item.control ? item.control.control : (item.param as ParamRow).id;
    const isControl = Boolean(item.control);
    range.id = `pose-${isControl ? 'c' : 'p'}-${id}`;
    q(row, '.ui-pose-name').setAttribute('for', range.id);
    const live = (v: number): void => {
      if (isControl) stage.liveControl(id, v);
      else stage.liveParam(id, v);
      capture(isControl ? 'control' : 'param', id, v);
    };
    const commit = (v: number): void => {
      dragging = null;
      if (isArmed()) return;
      void runCommand(isControl ? 'character.pose_controls' : 'character.pose_params', { values: { [id]: v } });
    };
    range.addEventListener('pointerdown', () => { dragging = range.id; });
    range.addEventListener('input', () => {
      dragging = range.id;
      const v = Number(range.value);
      if (num.value !== range.value) num.value = String(Math.round(v * 100) / 100);
      paintRange(range);
      live(v);
    });
    range.addEventListener('change', () => commit(Number(range.value)));
    num.addEventListener('change', () => {
      const v = Math.min(Number(range.max), Math.max(Number(range.min), Number(num.value)));
      if (!Number.isFinite(v)) return;
      range.value = String(v);
      paintRange(range);
      live(v);
      commit(v);
    });
    return row;
  };

  const fill = (node: HTMLElement, item: Item): void => {
    if (item.head) { setText(node, item.head); return; }
    const range = q<HTMLInputElement>(node, '.ui-range');
    const num = q<HTMLInputElement>(node, '.ui-num');
    let min: number; let max: number; let value: number; let name: string;
    if (item.control) {
      const c = item.control;
      min = oneSided(c) ? 0 : -1; max = 1; value = view.values[c.control] ?? 0; name = label(c.control);
      setAttr(node, 'title', `${c.control} drives ${c.param}`);
    } else {
      const p = item.param as ParamRow;
      min = p.min; max = p.max; value = p.value; name = p.name === p.id ? label(p.id) : p.name;
      setAttr(node, 'title', p.id);
    }
    setText(q(node, '.ui-pose-name'), name);
    if (range.min !== String(min)) range.min = String(min);
    if (range.max !== String(max)) range.max = String(max);
    if (dragging === range.id) return;
    const shown = String(Math.round(value * 1000) / 1000);
    if (range.value !== shown) range.value = shown;
    const rounded = String(Math.round(value * 100) / 100);
    if (num.value !== rounded) num.value = rounded;
    paintRange(range);
  };

  const paint = (v: PoseView): void => {
    view = v;
    setHidden(closed, v.open);
    setHidden(unmapped, !(v.open && mode === 'controls' && !v.controls.length));
    setHidden(lists.controls, !(v.open && mode === 'controls'));
    setHidden(lists.params, !(v.open && mode === 'params'));
    if (!v.open) return;
    if (mode === 'controls') patchList(lists.controls, controlItems(v.controls), { key: (i) => i.key, create: make, update: fill });
    else patchList(lists.params, v.params.map((p) => ({ key: `p:${p.id}`, param: p })), { key: (i) => i.key, create: make, update: fill });
  };

  body.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const m = t.closest<HTMLElement>('[data-mode]');
    if (m) {
      mode = m.dataset.mode === 'params' ? 'params' : 'controls';
      for (const b of Array.from(body.querySelectorAll<HTMLElement>('[data-mode]'))) setClass(b, 'is-active', b === m);
      paint(view);
      return;
    }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'reset') void runCommand('character.reset');
    if (act === 'map') void runCommand('character.map_standard');
  });

  poseStore.onChange(paint);
  paint(view);
  poseStore.start();
}

onCharacterView(({ pose, stage }) => mountPose(pose, stage));
