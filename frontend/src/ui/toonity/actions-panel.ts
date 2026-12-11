import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import { bones, current, isBone, listen, nodes, refresh, selection } from './store';
import type { Action, ToonityState } from './store';

type Filter = 'all' | 'regular' | 'intelligent';

const VIEW = `<div class="tn-puppet tn-actions">
<div class="ui-segmented tn-row" role="group" aria-label="Show actions">
<button type="button" data-filter="all" aria-pressed="true">All</button>
<button type="button" data-filter="regular" aria-pressed="false">Regular</button>
<button type="button" data-filter="intelligent" aria-pressed="false">Intelligent Bones</button>
</div>
<p class="tn-bound tn-editing"></p>
<ol class="tn-tree tn-action-list" aria-label="Actions"></ol>
<p class="tn-empty">No actions yet. Name one and make it, or make a dial or lever.</p>
<div class="tn-row">
<label class="tn-field">Name <input class="tn-action-name" type="text" maxlength="128" aria-label="Name for a new action, dial or lever"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="new" title="Make an action with this name">New Action</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="dial" title="Make a 360-degree dial with this name: a control bone, its action and the Intelligent Bone between them">Make Dial</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="lever" title="Make a lever with this name: a control bone that plays its action from 0 to 90 degrees">Make Lever</button>
</div>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="edit" title="Edit the picked action alone; keys go into it">Edit</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="done" title="Go back to the timeline">Done</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="insert" title="Insert the picked action at the current frame, linked: editing it changes every insertion">Insert Linked</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="copy" title="Copy the picked action's keys in at the current frame">Insert Copy</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="relative" title="Make the picked action relative (adds to the pose) or absolute">Relative</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="remove" title="Remove the picked action">Remove</button>
</div>
<section class="tn-restrain" aria-label="Intelligent Bone for the selected bone">
<div class="tn-row">
<label class="tn-field">From <input class="tn-ib" data-end="from" type="number" step="1" value="0" aria-label="Angle where the action starts, in degrees"></label>
<label class="tn-field">To <input class="tn-ib" data-end="to" type="number" step="1" value="90" aria-label="Angle where the action ends, in degrees"></label>
<label class="tn-field"><input class="tn-ib-ring" type="checkbox"> Ring</label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="ib" title="Make the selected bone drive the picked action (or one named after the bone)">Make Intelligent Bone</button>
</div>
</section>
</div>`;

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const list = q<HTMLOListElement>(root, '.tn-action-list');
  const empty = q(root, '.tn-empty');
  const editing = q(root, '.tn-editing');
  const nameInput = q<HTMLInputElement>(root, '.tn-action-name');
  const rows = new Map<string, HTMLLIElement>();
  let filter: Filter = 'all';
  let picked: string | null = null;

  const driven = (s: ToonityState, a: Action): string[] => (s.doc?.drivers ?? []).filter((d) => d.action === a.name).map((d) => d.bone);

  const paint = (s: ToonityState): void => {
    const all = s.doc?.actions ?? [];
    if (picked && !all.some((a) => a.name === picked)) picked = null;
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-filter]')) setAttr(b, 'aria-pressed', String(b.dataset.filter === filter));
    const shown = all.filter((a) => filter === 'all' || (filter === 'intelligent') === driven(s, a).length > 0);
    const keep = new Set<string>();
    let before: Element | null = list.firstElementChild;
    for (const a of shown) {
      keep.add(a.name);
      let row = rows.get(a.name);
      if (!row) {
        row = el<HTMLLIElement>(`<li class="tn-node" role="option" tabindex="-1"><span class="tn-kind"></span><span class="tn-name"></span></li>`);
        row.dataset.action = a.name;
        rows.set(a.name, row);
      }
      if (row !== before) list.insertBefore(row, before);
      before = row.nextElementSibling;
      const by = driven(s, a);
      setText(q(row, '.tn-kind'), by.length ? `by ${by.join(', ')}` : a.relative ? 'relative' : 'action');
      setText(q(row, '.tn-name'), `${a.name} (${a.timeline?.length ?? 24})`);
      setAttr(row, 'aria-selected', String(a.name === picked));
      setAttr(row, 'data-editing', String(a.name === s.action));
    }
    for (const [name, row] of rows) if (!keep.has(name)) { row.remove(); rows.delete(name); }
    empty.toggleAttribute('hidden', shown.length > 0);
    setText(editing, s.action ? `Editing ${s.action}: keys go into it. Done goes back to the timeline.` : '');
    const has = !!picked;
    for (const act of ['edit', 'insert', 'copy', 'relative', 'remove']) setDisabled(q<HTMLButtonElement>(root, `[data-act="${act}"]`), !has);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="done"]'), !s.action);
    const rel = all.find((a) => a.name === picked)?.relative;
    setText(q(root, '[data-act="relative"]'), rel ? 'Absolute' : 'Relative');
    setDisabled(q<HTMLButtonElement>(root, '[data-act="ib"]'), !isBone(selection()));
  };

  const topLayer = (): string | null => nodes().find((n) => !n.parent)?.node ?? null;

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const f = t.closest<HTMLElement>('[data-filter]')?.dataset.filter as Filter | undefined;
    if (f) { filter = f; paint(current()); return; }
    const row = t.closest<HTMLElement>('.tn-node');
    if (row?.dataset.action) { picked = row.dataset.action; paint(current()); return; }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    const name = nameInput.value.trim();
    const frame = Math.round(current().frame ?? 0);
    if (act === 'new' || act === 'dial' || act === 'lever') {
      if (!name) { noticeError(new Error('Type a name first.')); return; }
      if (act === 'new') { void runCommand('toonity.action_new', { name }).then((ok) => { if (ok) picked = name; }); return; }
      const layer = topLayer();
      if (!layer) { noticeError(new Error('Start a puppet first, so the control has a layer to hang from.')); return; }
      const count = bones().filter((b) => (b.strength ?? 1) === 0).length;
      void runCommand('toonity.control_make', { kind: act, name, layer, at: [360 + count * 90, 640] }).then((ok) => { if (ok) picked = name; });
      return;
    }
    if (act === 'done') { void runCommand('toonity.action_edit', {}); return; }
    if (act === 'ib') {
      const bone = selection();
      if (!bone || !isBone(bone)) return;
      const [from, to] = [...root.querySelectorAll<HTMLInputElement>('.tn-ib')].map((i) => Number(i.value));
      const ring = q<HTMLInputElement>(root, '.tn-ib-ring').checked;
      void runCommand('toonity.intelligent_bone_make', { bone, action: picked ?? undefined, from, to, ring });
      return;
    }
    if (!picked) return;
    if (act === 'edit') void runCommand('toonity.action_edit', { name: picked });
    if (act === 'insert') void runCommand('toonity.action_insert', { name: picked, frame, linked: true });
    if (act === 'copy') void runCommand('toonity.action_insert', { name: picked, frame, linked: false });
    if (act === 'remove') void runCommand('toonity.action_remove', { name: picked });
    if (act === 'relative') {
      const rel = current().doc?.actions?.find((a) => a.name === picked)?.relative;
      void runCommand('toonity.action_set', { name: picked, relative: !rel });
    }
  });

  listen((s) => paint(s));
  dock.register('actions', 'Actions', () => ({ id: 'actions', title: 'Actions', el: root, shown: () => void refresh() }));
});
