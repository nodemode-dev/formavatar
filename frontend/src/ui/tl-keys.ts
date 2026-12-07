import { api } from '../io/api';
import { clipStore, type ClipLane } from '../io/clips';
import { q, setClass } from './dom';
import { runCommand } from './run';
import { setTime } from './tl-clock';
import { laneKey } from './tl-track';
import { onTimeline } from './timeline';

onTimeline(({ body, root }) => {
  const names = q(body, '.ui-tl-name-list');
  const lanes = q(body, '.ui-tl-lane-list');
  let selected: { lane: string; frame: number } | null = null;

  const lane = (key: string | undefined): ClipLane | undefined => clipStore.view().current?.lanes.find((l) => laneKey(l) === key);

  const mark = (): void => {
    for (const b of Array.from(lanes.querySelectorAll<HTMLElement>('.ui-tl-key'))) {
      const row = b.closest<HTMLElement>('.ui-tl-lane');
      setClass(b, 'is-selected', Boolean(selected && row?.dataset.key === selected.lane && Number(b.dataset.frame) === selected.frame));
    }
  };

  lanes.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.ui-tl-key');
    const c = clipStore.view().current;
    if (!b || !c) return;
    const row = b.closest<HTMLElement>('.ui-tl-lane');
    selected = { lane: row?.dataset.key ?? '', frame: Number(b.dataset.frame) };
    setTime(selected.frame / c.rate);
    b.focus();
    mark();
  });

  lanes.addEventListener('dblclick', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-tl-lane');
    const l = lane(row?.dataset.key);
    const c = clipStore.view().current;
    if (!row || !l || !c || (e.target as HTMLElement).closest('.ui-tl-key')) return;
    const r = row.getBoundingClientRect();
    const frame = Math.round(((e.clientX - r.left) / Math.max(1, r.width)) * c.frames);
    const t = frame / c.rate;
    void api.run('clip.sample', { clip: c.name, time: t }).then((reply) => {
      const s = (reply as { result?: Record<string, Record<string, number>> }).result ?? {};
      const value = s[`${l.kind}s`]?.[l.target] ?? 0;
      void runCommand('clip.set_key', { clip: c.name, kind: l.kind, target: l.target, time: t, value });
    });
  });

  root.addEventListener('keydown', (e) => {
    if ((e.key !== 'Delete' && e.key !== 'Backspace') || !selected) return;
    const c = clipStore.view().current;
    const l = lane(selected.lane);
    if (!c || !l) return;
    e.preventDefault();
    void runCommand('clip.remove_key', { clip: c.name, kind: l.kind, target: l.target, time: selected.frame / c.rate });
    selected = null;
  });

  names.addEventListener('change', (e) => {
    const ease = e.target as HTMLSelectElement;
    const l = lane(ease.closest<HTMLElement>('.ui-tl-name')?.dataset.key);
    const c = clipStore.view().current;
    if (l && c) void runCommand('clip.set_ease', { clip: c.name, kind: l.kind, target: l.target, ease: ease.value });
  });

  names.addEventListener('click', (e) => {
    const drop = (e.target as HTMLElement).closest('.ui-tl-drop');
    const l = lane(drop?.closest<HTMLElement>('.ui-tl-name')?.dataset.key);
    const c = clipStore.view().current;
    if (drop && l && c) void runCommand('clip.remove_lane', { clip: c.name, kind: l.kind, target: l.target });
  });

  clipStore.onChange(() => { selected = null; mark(); });
});
