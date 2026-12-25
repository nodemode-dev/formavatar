import { api } from '../io/api';
import { clipStore, type ClipLane } from '../io/clips';
import { commands } from './commands';
import { el, q, setClass, stored } from './dom';
import { notice } from './notice';
import { runCommand } from './run';
import { time } from './tl-clock';
import { laneKey } from './tl-track';
import { onTimeline } from './timeline';

onTimeline(({ body, root }) => {
  const names = q(body, '.ui-tl-name-list');
  const lanes = q(body, '.ui-tl-lane-list');
  const track = q(body, '.ui-tl-track');
  /** The selected keys, as `kind:target@frame`, after FormVFX's timeline: click, Shift-click and a box drawn across
   *  lanes choose them; dragging any of them moves all of them; Delete, Mod+C and Mod+V act on them. */
  const sel = new Set<string>();
  const at = (laneId: string, frame: number): string => `${laneId}@${frame}`;
  let clipboard: Array<{ kind: string; target: string; frame: number; value: number }> = [];

  const lane = (key: string | undefined): ClipLane | undefined => clipStore.view().current?.lanes.find((l) => laneKey(l) === key);

  const mark = (): void => {
    for (const b of Array.from(lanes.querySelectorAll<HTMLElement>('.ui-tl-key, .ui-tl-run'))) {
      const id = b.closest<HTMLElement>('.ui-tl-lane')?.dataset.key ?? '';
      const from = Number(b.dataset.frame);
      const to = b.classList.contains('ui-tl-run') ? Number(b.dataset.end) : from;
      const l = lane(id);
      setClass(b, 'is-selected', Boolean(l?.keys.some(([f]) => f >= from && f <= to && sel.has(at(id, f)))));
    }
  };

  const picked = (): Array<{ kind: string; target: string; frame: number }> => {
    const out = [];
    for (const l of clipStore.view().current?.lanes ?? []) for (const [f] of l.keys) if (sel.has(at(laneKey(l), f))) out.push({ kind: l.kind, target: l.target, frame: f });
    return out;
  };

  const seek = (t: number): void => { track.dispatchEvent(new CustomEvent('tl-seek', { detail: t })); };

  const ease = (shape: string): void => {
    const c = clipStore.view().current;
    if (c && sel.size) void runCommand('clip.ease_keys', { clip: c.name, keys: picked(), shape });
  };
  const hasKeys = (): boolean => sel.size > 0 && clipStore.view().current !== null;
  const EASE_SUMMARY = 'the span after each selected key, to its lane\'s next key or between two selected keys on a lane, whatever the lane\'s own ease.';
  commands.add(
    { id: 'timeline.ease_in', title: 'Ease Keys In', summary: `Start slow and speed up over ${EASE_SUMMARY}`, icon: 'curve', group: 'Timeline', enabled: hasKeys, run: () => ease('in') },
    { id: 'timeline.ease_out', title: 'Ease Keys Out', summary: `Start fast and settle over ${EASE_SUMMARY}`, icon: 'curve', group: 'Timeline', enabled: hasKeys, run: () => ease('out') },
    { id: 'timeline.ease_in_out', title: 'Ease Keys In and Out', summary: `Speed up, then settle, over ${EASE_SUMMARY}`, icon: 'curve', group: 'Timeline', enabled: hasKeys, run: () => ease('in_out') },
    { id: 'timeline.ease_back', title: 'Ease Keys with Overshoot', summary: `Overshoot the next key a little, then settle, over ${EASE_SUMMARY}`, icon: 'curve', group: 'Timeline', enabled: hasKeys, run: () => ease('back') },
    { id: 'timeline.ease_clear', title: 'Clear Key Ease', summary: `Take the keys out of ${EASE_SUMMARY}`, icon: 'curve', group: 'Timeline', enabled: hasKeys, run: () => ease('none') },
  );

  lanes.addEventListener('pointerdown', (e) => {
    const c = clipStore.view().current;
    if (!c || e.button !== 0) return;
    const target = e.target as HTMLElement;
    const row = target.closest<HTMLElement>('.ui-tl-lane');
    const hit = target.closest<HTMLElement>('.ui-tl-key, .ui-tl-run');
    const id = row?.dataset.key ?? '';
    const r = track.getBoundingClientRect();
    const perFrame = r.width / Math.max(1, c.frames);
    requestAnimationFrame(() => root.focus({ preventScroll: true }));
    lanes.setPointerCapture(e.pointerId);
    if (hit) {
      const from = Number(hit.dataset.frame);
      const to = hit.classList.contains('ui-tl-run') ? Number(hit.dataset.end) : from;
      const inRange = (lane(id)?.keys ?? []).map(([f]) => f).filter((f) => f >= from && f <= to);
      const already = inRange.every((f) => sel.has(at(id, f)));
      if (e.shiftKey) for (const f of inRange) { if (already) sel.delete(at(id, f)); else sel.add(at(id, f)); }
      else if (!already) { sel.clear(); for (const f of inRange) sel.add(at(id, f)); }
      mark();
      let by = 0;
      const snapTo = stored('formavatar.tlSnap') === '0' ? [] : [
        Math.round(time() * c.rate),
        ...c.lanes.flatMap((l) => l.keys.map(([f]) => f).filter((f) => !sel.has(at(laneKey(l), f)))),
      ];
      const move = (m: PointerEvent): void => {
        by = Math.round((m.clientX - e.clientX) / perFrame);
        if (!m.altKey && snapTo.length) {
          const want = from + by;
          let best = 6 / Math.max(0.01, perFrame);
          for (const f of snapTo) if (Math.abs(f - want) <= best) { best = Math.abs(f - want); by = f - from; }
        }
        for (const b of Array.from(lanes.querySelectorAll<HTMLElement>('.is-selected'))) b.style.translate = `${by * perFrame}px 0`;
      };
      const up = (): void => {
        lanes.removeEventListener('pointermove', move);
        for (const b of Array.from(lanes.querySelectorAll<HTMLElement>('.is-selected'))) b.style.translate = '';
        if (by) {
          const keys = picked();
          void runCommand('clip.move_keys', { clip: c.name, keys, by }).then((ok) => {
            if (!ok) return;
            const moved = keys.map((k) => at(`${k.kind}:${k.target}`, Math.max(0, Math.min(c.frames - 1, k.frame + by))));
            sel.clear();
            for (const k of moved) sel.add(k);
            mark();
          });
        } else if (!e.shiftKey) seek(from / c.rate);
      };
      lanes.addEventListener('pointermove', move);
      lanes.addEventListener('pointerup', up, { once: true });
      return;
    }
    const box = el('<div class="ui-tl-box" aria-hidden="true"></div>');
    track.append(box);
    const x0 = e.clientX - r.left;
    const y0 = e.clientY - r.top;
    let moved = false;
    const move = (m: PointerEvent): void => {
      const x1 = m.clientX - r.left;
      const y1 = m.clientY - r.top;
      if (!moved && Math.hypot(x1 - x0, y1 - y0) < 4) return;
      moved = true;
      const left = Math.min(x0, x1);
      const top = Math.min(y0, y1);
      box.style.transform = `translate(${left}px, ${top}px)`;
      box.style.width = `${Math.abs(x1 - x0)}px`;
      box.style.height = `${Math.abs(y1 - y0)}px`;
      if (!m.shiftKey) sel.clear();
      const f0 = Math.min(x0, x1) / perFrame;
      const f1 = Math.max(x0, x1) / perFrame;
      for (const li of Array.from(lanes.children) as HTMLElement[]) {
        const lr = li.getBoundingClientRect();
        if (lr.bottom - r.top < Math.min(y0, y1) || lr.top - r.top > Math.max(y0, y1)) continue;
        const l = lane(li.dataset.key);
        for (const [f] of l?.keys ?? []) if (f >= f0 && f <= f1) sel.add(at(li.dataset.key ?? '', f));
      }
      mark();
    };
    const up = (u: PointerEvent): void => {
      lanes.removeEventListener('pointermove', move);
      box.remove();
      if (!moved) {
        if (!u.shiftKey) { sel.clear(); mark(); }
        seek(Math.round((x0 / perFrame)) / c.rate);
      }
    };
    lanes.addEventListener('pointermove', move);
    lanes.addEventListener('pointerup', up, { once: true });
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
    const c = clipStore.view().current;
    if (!c || (e.target as HTMLElement).closest('input, select, textarea')) return;
    const mod = e.metaKey || e.ctrlKey;
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) {
      e.preventDefault();
      void runCommand('clip.remove_keys', { clip: c.name, keys: picked() });
      sel.clear();
    } else if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      for (const l of c.lanes) for (const [f] of l.keys) sel.add(at(laneKey(l), f));
      mark();
    } else if (mod && e.key.toLowerCase() === 'c' && sel.size) {
      e.preventDefault();
      clipboard = [];
      for (const l of c.lanes) for (const [f, v] of l.keys) if (sel.has(at(laneKey(l), f))) clipboard.push({ kind: l.kind, target: l.target, frame: f, value: v });
      notice(`${clipboard.length} key${clipboard.length === 1 ? '' : 's'} copied.`, 'info');
    } else if (mod && e.key.toLowerCase() === 'v' && clipboard.length) {
      e.preventDefault();
      void runCommand('clip.paste_keys', { clip: c.name, keys: clipboard, at: Math.round(time() * c.rate) });
    } else if (e.key === 'Escape' && sel.size) {
      sel.clear();
      mark();
    }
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

  let shown = '';
  clipStore.onChange((s) => {
    if ((s.current?.name ?? '') !== shown) { shown = s.current?.name ?? ''; sel.clear(); }
    requestAnimationFrame(mark);
  });
});
