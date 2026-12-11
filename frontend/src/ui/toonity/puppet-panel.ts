import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import { current, listen, nodes, refresh, select, selection, setFrameLocally } from './store';
import type { RigNode, ToonityState } from './store';
import { sharedTools } from './tools';

const VIEW = `<div class="tn-puppet">
<div class="tn-row tn-modes" role="group" aria-label="Toonity mode">
<button class="ui-btn ui-btn-ghost tn-mode" type="button" data-mode="rig" aria-pressed="false" title="Rig mode (Tab): transforms change the rest pose and are never keyed">Rig</button>
<button class="ui-btn ui-btn-ghost tn-mode" type="button" data-mode="animate" aria-pressed="true" title="Animate mode (Tab): transforms are keyed at the current frame">Animate</button>
<span class="tn-gap"></span>
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="transform" aria-pressed="false" title="Transform tool (T): drag to move, Shift to turn about the pivot, Ctrl or Cmd to turn about where you press">Transform</button>
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="pivot" aria-pressed="false" title="Pivot tool (P): click to put the selected node's pivot there">Pivot</button>
</div>
<div class="tn-row tn-transport">
<button class="ui-btn ui-btn-ghost" type="button" data-act="back" title="Previous frame" aria-label="Previous frame">&lt;</button>
<button class="ui-btn ui-btn-ghost tn-play" type="button" data-act="play" aria-pressed="false">Play</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="next" title="Next frame" aria-label="Next frame">&gt;</button>
<input class="tn-scrub" type="range" min="0" max="23" step="1" value="0" aria-label="Frame">
<span class="tn-frame">0 / 24</span>
</div>
<ol class="tn-tree" aria-label="Puppet, parents above children"></ol>
<p class="tn-empty">No puppet yet. Add the layer selected in Layers, start from the character's tree, or add a peg to hang parts from.</p>
<div class="tn-row tn-build">
<button class="ui-btn ui-btn-ghost" type="button" data-act="add-layer" title="Add the layer selected in Layers to the puppet, under the selected puppet node">Add Layer</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="add-peg" title="Add a peg (a transform-only node) under the selected puppet node">Add Peg</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="from-tree" title="Add every node of the character, parented as it is">From Tree</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="remove" title="Take the selected node out of the puppet">Remove</button>
</div>
<section class="tn-lanes" aria-label="Lanes of the selected node">
<div class="tn-lane"><span class="tn-lane-name">Transforms</span><div class="tn-ticks" data-lane="moves"></div></div>
<div class="tn-lane"><span class="tn-lane-name">Exposures</span><div class="tn-ticks" data-lane="swaps"></div></div>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="key" title="Key every channel of the selected node at this frame">Key</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="unkey" title="Remove the selected node's keys at this frame">Remove Key</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="swap-back" title="Show the switch's previous drawing">Previous Drawing</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="swap" title="Show the switch's next drawing">Next Drawing</button>
</div>
<p class="tn-drawing"></p>
</section>
</div>`;

function depth(list: RigNode[], node: RigNode): number {
  let d = 0;
  let at = node.parent;
  while (at && d < 64) {
    d += 1;
    at = list.find((n) => n.node === at)?.parent;
  }
  return d;
}

function ordered(list: RigNode[]): RigNode[] {
  const out: RigNode[] = [];
  const visit = (parent: string | undefined): void => {
    for (const n of list) {
      if (n.parent === parent && !out.includes(n)) {
        out.push(n);
        visit(n.node);
      }
    }
  };
  visit(undefined);
  for (const n of list) if (!out.includes(n)) out.push(n);
  return out;
}

onCharacterView(({ dock, stage, tree }) => {
  const root = el(VIEW);
  const list = q<HTMLOListElement>(root, '.tn-tree');
  const empty = q(root, '.tn-empty');
  const scrub = q<HTMLInputElement>(root, '.tn-scrub');
  const frameText = q(root, '.tn-frame');
  const play = q<HTMLButtonElement>(root, '.tn-play');
  const moves = q(root, '[data-lane="moves"]');
  const swaps = q(root, '[data-lane="swaps"]');
  const drawingText = q(root, '.tn-drawing');
  const rows = new Map<string, HTMLLIElement>();
  const ticks = new Map<HTMLElement, Map<number, HTMLElement>>([[moves, new Map()], [swaps, new Map()]]);
  let layer: string | null = null;
  let playing = 0;
  let shown = 0;

  const length = (): number => {
    const s = current();
    const editing = s.action ? s.doc?.actions?.find((a) => a.name === s.action) : undefined;
    return Math.max(1, (editing ? editing.timeline?.length : s.doc?.timeline?.length) ?? 24);
  };
  const fps = (): number => current().doc?.timeline?.fps ?? 24;

  const paintTicks = (lane: HTMLElement, frames: number[]): void => {
    const have = ticks.get(lane);
    if (!have) return;
    const want = new Set(frames);
    for (const [f, tick] of have) if (!want.has(f)) { tick.remove(); have.delete(f); }
    for (const f of want) {
      let tick = have.get(f);
      if (!tick) {
        tick = el(`<span class="tn-tick" title="Frame ${f}"></span>`);
        lane.append(tick);
        have.set(f, tick);
      }
      const left = `${((f + 0.5) / length()) * 100}%`;
      if (tick.style.left !== left) tick.style.left = left;
    }
  };

  const paintFrame = (frame: number): void => {
    shown = frame;
    const n = length();
    if (scrub.max !== String(n - 1)) scrub.max = String(n - 1);
    const at = String(Math.round(frame));
    if (scrub.value !== at && document.activeElement !== scrub) scrub.value = at;
    setText(frameText, `${Math.round(frame)} / ${n}`);
  };

  const paint = (s: ToonityState, chosen: string | null): void => {
    const all = ordered(nodes());
    for (const b of root.querySelectorAll<HTMLButtonElement>('.tn-mode')) setAttr(b, 'aria-pressed', String(b.dataset.mode === (s.mode ?? 'animate')));
    const keep = new Set<string>();
    let before: Element | null = list.firstElementChild;
    for (const n of all) {
      keep.add(n.node);
      let row = rows.get(n.node);
      if (!row) {
        row = el<HTMLLIElement>(`<li class="tn-node" role="option" tabindex="-1"><span class="tn-kind"></span><span class="tn-name"></span></li>`);
        row.dataset.node = n.node;
        rows.set(n.node, row);
      }
      if (row !== before) list.insertBefore(row, before);
      before = row.nextElementSibling;
      setText(q(row, '.tn-kind'), n.kind ?? 'part');
      setText(q(row, '.tn-name'), n.node);
      const pad = `calc(var(--space-2) + ${depth(nodes(), n)} * var(--space-4))`;
      if (row.style.paddingLeft !== pad) row.style.paddingLeft = pad;
      setAttr(row, 'aria-selected', String(n.node === chosen));
    }
    for (const [node, row] of rows) if (!keep.has(node)) { row.remove(); rows.delete(node); }
    empty.toggleAttribute('hidden', all.length > 0);
    if (!playing) paintFrame(s.frame ?? 0);
    const editing = s.action ? s.doc?.actions?.find((a) => a.name === s.action) : undefined;
    const shownTimeline = editing ? editing.timeline : s.doc?.timeline;
    const lanes = shownTimeline?.lanes ?? [];
    const exposures = shownTimeline?.exposures ?? [];
    paintTicks(moves, chosen ? [...new Set(lanes.filter((l) => l.node === chosen).flatMap((l) => l.keys.map((k) => k.frame)))] : []);
    paintTicks(swaps, chosen ? exposures.filter((x) => x.node === chosen).flatMap((x) => x.keys.map((k) => k.frame)) : []);
    const node = all.find((n) => n.node === chosen);
    const isSwitch = node?.kind === 'switch';
    for (const act of ['swap', 'swap-back']) setDisabled(q<HTMLButtonElement>(root, `[data-act="${act}"]`), !isSwitch);
    for (const act of ['key', 'unkey', 'remove']) setDisabled(q<HTMLButtonElement>(root, `[data-act="${act}"]`), !chosen);
    setText(drawingText, isSwitch ? `Drawings: ${(node?.drawings ?? []).join(', ')}` : '');
  };

  const stop = (): void => {
    if (!playing) return;
    cancelAnimationFrame(playing);
    playing = 0;
    setAttr(play, 'aria-pressed', 'false');
    setText(play, 'Play');
    void runCommand('toonity.frame_set', { frame: Math.round(shown) % length() });
  };

  const start = (): void => {
    if (playing) return;
    const begin = performance.now();
    const from = shown;
    setAttr(play, 'aria-pressed', 'true');
    setText(play, 'Pause');
    const tick = (now: number): void => {
      const frame = (from + ((now - begin) / 1000) * fps()) % length();
      if (!stage.toonityFrame(frame)) { stop(); return; }
      paintFrame(frame);
      playing = requestAnimationFrame(tick);
    };
    playing = requestAnimationFrame(tick);
  };

  const go = (frame: number): void => {
    const f = ((Math.round(frame) % length()) + length()) % length();
    setFrameLocally(f);
    stage.toonityFrame(f);
    void runCommand('toonity.frame_set', { frame: f });
  };

  root.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const row = target.closest<HTMLElement>('.tn-node');
    if (row?.dataset.node) { select(row.dataset.node); return; }
    const mode = target.closest<HTMLElement>('.tn-mode')?.dataset.mode;
    if (mode) { void runCommand('toonity.mode_set', { mode }); return; }
    const tool = target.closest<HTMLElement>('.tn-tool')?.dataset.tool;
    if (tool) { sharedTools()?.setTool(tool as 'transform' | 'pivot'); return; }
    const act = target.closest<HTMLElement>('[data-act]')?.dataset.act;
    const chosen = selection();
    if (act === 'play') { if (playing) stop(); else start(); }
    if (act === 'back') { stop(); go(shown - 1); }
    if (act === 'next') { stop(); go(shown + 1); }
    if (act === 'add-layer') {
      if (!layer) { noticeError(new Error('Select a layer in Layers first.')); return; }
      void runCommand('toonity.node_add', chosen ? { node: layer, parent: chosen } : { node: layer });
    }
    if (act === 'add-peg') {
      let k = 1;
      while (nodes().some((n) => n.node === `peg-${k}`)) k += 1;
      void runCommand('toonity.node_add', chosen ? { node: `peg-${k}`, kind: 'peg', parent: chosen } : { node: `peg-${k}`, kind: 'peg' });
    }
    if (act === 'from-tree') void runCommand('toonity.rig_from_tree', chosen ? { parent: chosen } : {});
    if (act === 'remove' && chosen) void runCommand('toonity.node_remove', { node: chosen });
    if (act === 'key' && chosen) void runCommand('toonity.key_transform', { node: chosen });
    if (act === 'unkey' && chosen) void runCommand('toonity.key_remove', { node: chosen });
    if (act === 'swap' && chosen) void runCommand('toonity.swap_drawing', { node: chosen, step: 1 });
    if (act === 'swap-back' && chosen) void runCommand('toonity.swap_drawing', { node: chosen, step: -1 });
  });

  scrub.addEventListener('input', () => { stop(); const f = Number(scrub.value); stage.toonityFrame(f); paintFrame(f); });
  scrub.addEventListener('change', () => go(Number(scrub.value)));
  tree.addEventListener('layer-select', (e) => { layer = (e as CustomEvent<string | null>).detail; });
  sharedTools()?.onTool((tool) => {
    for (const b of root.querySelectorAll<HTMLButtonElement>('.tn-tool')) setAttr(b, 'aria-pressed', String(b.dataset.tool === tool));
  });
  listen(paint);
  dock.register('puppet', 'Puppet', () => ({ id: 'puppet', title: 'Puppet', el: root, shown: () => void refresh() }));
});
