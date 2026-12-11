import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import { current, listen, nodes, refresh, selection } from './store';
import type { ToonityState } from './store';

const VIEW = `<div class="tn-puppet tn-sets">
<p class="tn-bound">A Vitruvian Bones group holds alternative sets, such as front and back. One set is live at a time; bones, bindings and drawings tagged with a set count only while it is live.</p>
<ol class="tn-tree tn-set-list" aria-label="Vitruvian Bones sets"></ol>
<p class="tn-empty">No Vitruvian Bones groups yet.</p>
<div class="tn-row">
<label class="tn-field">Group <input class="tn-group-name" type="text" maxlength="128" aria-label="Group name"></label>
<label class="tn-field">Sets <input class="tn-set-names" type="text" maxlength="512" placeholder="front, back" aria-label="Set names, separated by commas"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="make" title="Make a group with these sets; the first is live">Make Group</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="add" title="Add the first named set to the picked group">Add Set</button>
</div>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="key" title="Make the picked set live from the current frame on">Key Set</button>
<label class="tn-field">Drawing <select class="tn-set-drawing" aria-label="The selected switch's drawing for the picked set"></select></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="show" title="While the picked set is live, the selected switch shows this drawing">Show in Set</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="remove" title="Remove the picked group">Remove Group</button>
</div>
</div>`;

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const list = q<HTMLOListElement>(root, '.tn-set-list');
  const empty = q(root, '.tn-empty');
  const groupInput = q<HTMLInputElement>(root, '.tn-group-name');
  const setsInput = q<HTMLInputElement>(root, '.tn-set-names');
  const drawing = q<HTMLSelectElement>(root, '.tn-set-drawing');
  const rows = new Map<string, HTMLLIElement>();
  let picked: { group: string; set: string } | null = null;

  const paint = (s: ToonityState): void => {
    const groups = s.doc?.vgroups ?? [];
    if (picked && !groups.some((g) => g.name === picked?.group && g.sets.some((v) => v.name === picked?.set))) picked = null;
    const keep = new Set<string>();
    let before: Element | null = list.firstElementChild;
    for (const g of groups) {
      for (const v of g.sets) {
        const key = `${g.name}/${v.name}`;
        keep.add(key);
        let row = rows.get(key);
        if (!row) {
          row = el<HTMLLIElement>(`<li class="tn-node" role="option" tabindex="-1"><span class="tn-kind"></span><span class="tn-name"></span></li>`);
          row.dataset.group = g.name;
          row.dataset.set = v.name;
          rows.set(key, row);
        }
        if (row !== before) list.insertBefore(row, before);
        before = row.nextElementSibling;
        setText(q(row, '.tn-kind'), g.name);
        const shows = (v.shows ?? []).map((w) => `${w.node}: ${w.drawing}`).join(', ');
        setText(q(row, '.tn-name'), shows ? `${v.name} (${shows})` : v.name);
        setAttr(row, 'aria-selected', String(picked?.group === g.name && picked?.set === v.name));
      }
    }
    for (const [key, row] of rows) if (!keep.has(key)) { row.remove(); rows.delete(key); }
    empty.toggleAttribute('hidden', groups.length > 0);
    const sw = nodes().find((n) => n.node === selection() && n.kind === 'switch');
    const want = sw?.drawings ?? [];
    const have = [...drawing.options].map((o) => o.value);
    if (want.join('\n') !== have.join('\n')) {
      drawing.replaceChildren(...want.map((d) => { const o = document.createElement('option'); o.value = d; o.textContent = d; return o; }));
    }
    for (const act of ['add', 'key', 'remove']) setDisabled(q<HTMLButtonElement>(root, `[data-act="${act}"]`), !picked);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="show"]'), !picked || !sw);
    if (drawing.disabled !== !sw) drawing.disabled = !sw;
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('.tn-node');
    if (row?.dataset.group && row.dataset.set) { picked = { group: row.dataset.group, set: row.dataset.set }; paint(current()); return; }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    const names = setsInput.value.split(',').map((n) => n.trim()).filter(Boolean);
    if (act === 'make') {
      const group = groupInput.value.trim();
      if (!group || !names.length) { noticeError(new Error('Name the group and at least one set.')); return; }
      void runCommand('toonity.vitruvian_make', { group, sets: names });
      return;
    }
    if (!picked) return;
    const frame = Math.round(current().frame ?? 0);
    if (act === 'add') {
      if (!names.length) { noticeError(new Error('Type the new set\'s name under Sets.')); return; }
      void runCommand('toonity.vitruvian_add', { group: picked.group, set: names[0] });
    }
    if (act === 'key') void runCommand('toonity.key_vitruvian', { group: picked.group, set: picked.set, frame });
    if (act === 'show') {
      const node = selection();
      if (node && drawing.value) void runCommand('toonity.vitruvian_show', { group: picked.group, set: picked.set, node, shown: drawing.value });
    }
    if (act === 'remove') void runCommand('toonity.vitruvian_remove', { group: picked.group });
  });

  listen((s) => paint(s));
  dock.register('vitruvian', 'Vitruvian Bones', () => ({ id: 'vitruvian', title: 'Vitruvian Bones', el: root, shown: () => void refresh() }));
});
