import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import { bindings, bones, current, isBone, listen, nodes, refresh, select } from './store';
import type { Bone, ToonityState } from './store';
import { sharedTools } from './tools';
import type { Tool } from './tools';

const VIEW = `<div class="tn-puppet tn-bones">
<div class="tn-row" role="group" aria-label="Bone tools">
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="bone" aria-pressed="false" title="Bone tool (B): drag from head to tail; start on the selected bone's tail to chain">Bone</button>
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="sketch" aria-pressed="false" title="Sketch tool (Shift+B): draw a stroke to lay a chain of bones along it">Sketch</button>
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="bind" aria-pressed="false" title="Bind tool (J): with a part selected, click a bone to bind the part to it; Shift adds or takes a bone from a region binding">Bind</button>
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="strength" aria-pressed="false" title="Strength tool (Shift+S): drag out from a bone to set how far it reaches">Strength</button>
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="intelligent" aria-pressed="false" title="Intelligent Bones tool (Shift+D): tap a bone to make an action that its angle drives, from 0 to 90 degrees">Intelligent</button>
</div>
<ol class="tn-tree tn-bone-list" aria-label="Bones, each under the bone it hangs from"></ol>
<p class="tn-empty">No bones yet. Select a peg or group in the Puppet panel, then drag with the Bone tool, or sketch a chain.</p>
<div class="tn-row tn-bone-edit">
<label class="tn-field">Strength <input class="tn-strength" type="number" min="0" step="1" aria-label="Strength of the selected bone"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="region" title="Give the selected bone an elliptic region, or take it away">Add Region</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="bone-remove" title="Remove the selected bone, its keys and the bindings that name it">Remove Bone</button>
</div>
<section class="tn-restrain" aria-label="Restraints of the selected joint">
<div class="tn-row">
<label class="tn-field">Min <input class="tn-limit" data-end="min" type="number" step="1" aria-label="Lowest angle from rest, in degrees"></label>
<label class="tn-field">Max <input class="tn-limit" data-end="max" type="number" step="1" aria-label="Highest angle from rest, in degrees"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="limit" title="Limit how far the selected node or bone turns from rest">Limit</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="unlimit" title="Take the selected joint's limit away">No Limit</button>
</div>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="tip" title="Mark the picked part's limb tip at the art's farthest point from its pivot, so colliders stop it">Set Tip</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="collider" title="Hang a collider fitted to the picked part's art, such as the head or torso">Add Collider</button>
</div>
</section>
<section class="tn-bind" aria-label="Binding of the part picked in the Puppet panel">
<p class="tn-bound">Pick a part in the Puppet panel, tick bones here, then bind.</p>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-bind="layer" title="The whole part follows the first ticked bone">Layer</button>
<button class="ui-btn ui-btn-ghost" type="button" data-bind="region" title="Each point follows the ticked bones whose regions hold it, blended at joints">Region</button>
<button class="ui-btn ui-btn-ghost" type="button" data-bind="flexible" title="Each point follows nearby ticked bones, weighted by distance and strength">Flexible</button>
<button class="ui-btn ui-btn-ghost" type="button" data-bind="follow" title="The part moves with the first ticked bone's tail without turning">Follow</button>
<button class="ui-btn ui-btn-ghost" type="button" data-bind="patch" title="A joint patch between the two ticked bones">Patch</button>
<button class="ui-btn ui-btn-ghost" type="button" data-bind="unbind" title="Take the part's binding away">Unbind</button>
</div>
</section>
</div>`;

function chainDepth(list: Bone[], b: Bone): number {
  let d = 0;
  let at = b.up;
  while (at && d < 64) {
    d += 1;
    at = list.find((x) => x.bone === at)?.up;
  }
  return d;
}

function ordered(list: Bone[]): Bone[] {
  const out: Bone[] = [];
  const visit = (up: string | undefined): void => {
    for (const b of list) {
      if (b.up === up && !out.includes(b)) {
        out.push(b);
        visit(b.bone);
      }
    }
  };
  visit(undefined);
  for (const b of list) if (!out.includes(b)) out.push(b);
  return out;
}

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const list = q<HTMLOListElement>(root, '.tn-bone-list');
  const empty = q(root, '.tn-empty');
  const strength = q<HTMLInputElement>(root, '.tn-strength');
  const regionBtn = q<HTMLButtonElement>(root, '[data-act="region"]');
  const bound = q(root, '.tn-bound');
  const rows = new Map<string, HTMLLIElement>();
  const ticked = new Set<string>();
  let target: string | null = null;
  let chosenBone: string | null = null;

  const paint = (_s: ToonityState, chosen: string | null): void => {
    if (chosen && !isBone(chosen) && nodes().some((n) => n.node === chosen)) target = chosen;
    if (target && !nodes().some((n) => n.node === target)) target = null;
    chosenBone = isBone(chosen) ? chosen : null;
    const all = ordered(bones());
    for (const b of [...ticked]) if (!all.some((x) => x.bone === b)) ticked.delete(b);
    const keep = new Set<string>();
    let before: Element | null = list.firstElementChild;
    for (const b of all) {
      keep.add(b.bone);
      let row = rows.get(b.bone);
      if (!row) {
        row = el<HTMLLIElement>(`<li class="tn-node" role="option" tabindex="-1"><input class="tn-tick-bone" type="checkbox"><span class="tn-kind"></span><span class="tn-name"></span></li>`);
        row.dataset.bone = b.bone;
        q<HTMLInputElement>(row, '.tn-tick-bone').setAttribute('aria-label', `Use ${b.bone} when binding`);
        rows.set(b.bone, row);
      }
      if (row !== before) list.insertBefore(row, before);
      before = row.nextElementSibling;
      setText(q(row, '.tn-kind'), b.pin ? 'pin' : 'bone');
      setText(q(row, '.tn-name'), b.bone);
      const box = q<HTMLInputElement>(row, '.tn-tick-bone');
      if (box.checked !== ticked.has(b.bone)) box.checked = ticked.has(b.bone);
      const pad = `calc(var(--space-2) + ${chainDepth(all, b)} * var(--space-4))`;
      if (row.style.paddingLeft !== pad) row.style.paddingLeft = pad;
      setAttr(row, 'aria-selected', String(b.bone === chosen));
    }
    for (const [bone, row] of rows) if (!keep.has(bone)) { row.remove(); rows.delete(bone); }
    empty.toggleAttribute('hidden', all.length > 0);
    const sel = all.find((b) => b.bone === chosenBone);
    setDisabled(strength, !sel);
    setDisabled(regionBtn, !sel);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="bone-remove"]'), !sel);
    const want = sel ? String(Math.round((sel.strength ?? 0) * 10) / 10) : '';
    if (strength.value !== want && document.activeElement !== strength) strength.value = want;
    setText(regionBtn, sel?.region ? 'Clear Region' : 'Add Region');
    const joint = chosenBone ? all.find((x) => x.bone === chosenBone) : nodes().find((n) => n.node === chosen);
    const deg = (r: number | undefined): string => (r === undefined ? '' : String(Math.round((r * 180) / Math.PI)));
    for (const input of root.querySelectorAll<HTMLInputElement>('.tn-limit')) {
      const want = deg(joint?.limit?.[input.dataset.end === 'min' ? 0 : 1]);
      if (input.value !== want && document.activeElement !== input) input.value = want;
      setDisabled(input, !joint);
    }
    setDisabled(q<HTMLButtonElement>(root, '[data-act="limit"]'), !joint);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="unlimit"]'), !joint?.limit);
    const tipBtn = q<HTMLButtonElement>(root, '[data-act="tip"]');
    const colliderBtn = q<HTMLButtonElement>(root, '[data-act="collider"]');
    const picked = target ? nodes().find((n) => n.node === target) : undefined;
    setDisabled(tipBtn, !picked);
    setText(tipBtn, picked?.tip ? 'Clear Tip' : 'Set Tip');
    setDisabled(colliderBtn, !picked);
    setText(colliderBtn, picked && (_s.doc?.rig?.colliders ?? []).some((c) => c.node === picked.node) ? 'Remove Collider' : 'Add Collider');
    const b = target ? bindings().find((x) => x.node === target) : undefined;
    const kept = b?.mode === 'painted' ? ' Binding it again replaces its painted weights; Undo brings them back.' : '';
    setText(bound, target ? (b ? `${target}: ${b.mode} to ${b.bones.join(', ')}.${kept}` : `${target}: not bound. Tick bones, then bind.`) : 'Pick a part in the Puppet panel, tick bones here, then bind.');
    for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-bind]')) {
      const mode = btn.dataset.bind;
      const need = mode === 'unbind' ? 0 : mode === 'patch' ? 2 : 1;
      setDisabled(btn, !target || ticked.size < need || (mode === 'unbind' && !b));
    }
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const box = t.closest<HTMLInputElement>('.tn-tick-bone');
    const row = t.closest<HTMLElement>('.tn-node');
    if (box && row?.dataset.bone) {
      if (box.checked) ticked.add(row.dataset.bone);
      else ticked.delete(row.dataset.bone);
      paint({}, chosenBone ?? target);
      return;
    }
    if (row?.dataset.bone) { select(row.dataset.bone); return; }
    const tool = t.closest<HTMLElement>('.tn-tool')?.dataset.tool;
    if (tool) { sharedTools()?.setTool(tool as Tool); return; }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'bone-remove' && chosenBone) void runCommand('toonity.bone_remove', { bone: chosenBone });
    if (act === 'region' && chosenBone) {
      const has = bones().find((x) => x.bone === chosenBone)?.region;
      void runCommand('toonity.region_set', has ? { bone: chosenBone, clear: true } : { bone: chosenBone });
    }
    const joint = chosenBone ?? (target && current().doc ? target : null);
    if (act === 'limit' && joint) {
      const [lo, hi] = [...root.querySelectorAll<HTMLInputElement>('.tn-limit')].map((i) => Number(i.value));
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo > hi) { noticeError(new Error('Give a lowest angle no higher than the highest.')); return; }
      void runCommand('toonity.limit_set', { node: joint, min: lo, max: hi });
    }
    if (act === 'unlimit' && joint) void runCommand('toonity.limit_set', { node: joint, clear: true });
    if (act === 'tip' && target) {
      const has = nodes().find((n) => n.node === target)?.tip;
      void runCommand('toonity.tip_set', has ? { node: target, clear: true } : { node: target });
    }
    if (act === 'collider' && target) {
      const has = (current().doc?.rig?.colliders ?? []).some((c) => c.node === target);
      void runCommand(has ? 'toonity.collider_remove' : 'toonity.collider_set', { node: target });
    }
    const mode = t.closest<HTMLElement>('[data-bind]')?.dataset.bind;
    if (!mode) return;
    if (!target) { noticeError(new Error('Pick a part in the Puppet panel first.')); return; }
    const picked = ordered(bones()).map((x) => x.bone).filter((x) => ticked.has(x));
    if (mode === 'unbind') void runCommand('toonity.unbind', { node: target });
    else if (mode === 'follow') void runCommand('toonity.follow_set', { node: target, bone: picked[0] });
    else if (mode === 'patch') void runCommand('toonity.joint_patch', { node: target, bones: picked.slice(0, 2) });
    else void runCommand('toonity.bind', { node: target, mode, bones: mode === 'layer' ? picked.slice(0, 1) : picked });
  });

  strength.addEventListener('change', () => {
    const v = Number(strength.value);
    if (chosenBone && Number.isFinite(v) && v >= 0) void runCommand('toonity.strength_set', { bone: chosenBone, strength: v });
  });
  sharedTools()?.onTool((tool) => {
    for (const b of root.querySelectorAll<HTMLButtonElement>('.tn-tool')) setAttr(b, 'aria-pressed', String(b.dataset.tool === tool));
  });
  listen(paint);
  dock.register('bones', 'Bones', () => ({ id: 'bones', title: 'Bones', el: root, shown: () => void refresh() }));
});
