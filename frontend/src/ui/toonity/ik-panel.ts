import { onCharacterView } from '../character-view';
import { el, q, setAttr, setDisabled, setText } from '../dom';
import { noticeError } from '../notice';
import { runCommand } from '../run';
import { bones, current, isBone, listen, refresh, selection } from './store';
import type { ToonityState } from './store';
import { sharedTools } from './tools';
import type { Tool } from './tools';

const VIEW = `<div class="tn-puppet tn-ik">
<div class="tn-row">
<button class="ui-btn ui-btn-ghost tn-tool" type="button" data-tool="ik" aria-pressed="false" title="IK tool (I): drag a chain's end ring to move its target; in Animate mode this keys it. N nails or frees the selected bone's chain">IK</button>
</div>
<ol class="tn-tree tn-ik-list" aria-label="IK chains"></ol>
<p class="tn-empty">No IK chains. Select the lower bone of a limb and make one.</p>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="make" title="Make an IK chain from the selected bone and the bone it hangs from">IK from Selected Bone</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="flip" title="Bend the picked chain the other way">Flip Bend</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="nail" title="Nail the picked chain's end where it is now, or free it (N)">Nail</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="remove" title="Remove the picked chain">Remove</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="stretch" title="Let the picked chain stretch to reach a target beyond its length, or not">Stretch</button>
</div>
<div class="tn-row">
<button class="ui-btn ui-btn-ghost" type="button" data-act="level" title="Make the selected bone keep its rest angle whatever it hangs from, or follow again">Independent Angle</button>
</div>
<p class="tn-bound tn-spring-line"></p>
<div class="tn-row">
<label class="tn-field">Stiffness <input class="tn-spring-k" type="number" min="1" max="10000" step="1" value="120" aria-label="Spring stiffness"></label>
<label class="tn-field">Damping <input class="tn-spring-c" type="number" min="0" max="1000" step="0.5" value="8" aria-label="Spring damping"></label>
<button class="ui-btn ui-btn-ghost" type="button" data-act="spring" title="Give the selected bone a spring with these settings, so it swings after what it hangs from">Set Spring</button>
<button class="ui-btn ui-btn-ghost" type="button" data-act="unspring" title="Take the selected bone's spring away">No Spring</button>
</div>
</div>`;

onCharacterView(({ dock }) => {
  const root = el(VIEW);
  const list = q<HTMLOListElement>(root, '.tn-ik-list');
  const empty = q(root, '.tn-empty');
  const springLine = q(root, '.tn-spring-line');
  const stiffness = q<HTMLInputElement>(root, '.tn-spring-k');
  const damping = q<HTMLInputElement>(root, '.tn-spring-c');
  const rows = new Map<string, HTMLLIElement>();
  let picked: string | null = null;

  const paint = (s: ToonityState): void => {
    const chains = s.doc?.iks ?? [];
    const sel = selection();
    const mine = chains.find((c) => sel && c.bones.includes(sel));
    if (mine) picked = mine.name;
    if (picked && !chains.some((c) => c.name === picked)) picked = null;
    const keep = new Set<string>();
    let before: Element | null = list.firstElementChild;
    for (const c of chains) {
      keep.add(c.name);
      let row = rows.get(c.name);
      if (!row) {
        row = el<HTMLLIElement>('<li class="tn-node" role="option" tabindex="-1"><span class="tn-kind"></span><span class="tn-name"></span></li>');
        row.dataset.ik = c.name;
        rows.set(c.name, row);
      }
      if (row !== before) list.insertBefore(row, before);
      before = row.nextElementSibling;
      setText(q(row, '.tn-kind'), c.nailed ? 'nailed' : (c.bend ?? 1) < 0 ? 'bends -' : 'bends +');
      setText(q(row, '.tn-name'), `${c.name} (${c.bones.join(', ')}${c.keep ? `, keeps ${c.keep} level` : ''})`);
      setAttr(row, 'aria-selected', String(c.name === picked));
    }
    for (const [name, row] of rows) if (!keep.has(name)) { row.remove(); rows.delete(name); }
    empty.toggleAttribute('hidden', chains.length > 0);
    const chain = chains.find((c) => c.name === picked);
    for (const act of ['flip', 'nail', 'remove', 'stretch']) setDisabled(q<HTMLButtonElement>(root, `[data-act="${act}"]`), !chain);
    setText(q(root, '[data-act="nail"]'), chain?.nailed ? 'Free' : 'Nail');
    setText(q(root, '[data-act="stretch"]'), chain?.stretch ? 'No Stretch' : 'Stretch');
    const level = !!sel && (s.doc?.levels ?? []).includes(sel);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="level"]'), !isBone(sel));
    setText(q(root, '[data-act="level"]'), level ? 'Follow Parent' : 'Independent Angle');
    const boneSel = isBone(sel) ? sel : null;
    const up = boneSel ? s.doc?.skeleton?.bones?.find((b) => b.bone === boneSel)?.up : undefined;
    setDisabled(q<HTMLButtonElement>(root, '[data-act="make"]'), !boneSel || !up);
    const spring = (s.doc?.springs ?? []).find((x) => x.bone === boneSel);
    setText(springLine, !boneSel ? 'Select a bone to give it a spring.' : spring ? `${boneSel} springs: stiffness ${spring.stiffness}, damping ${spring.damping}.` : `${boneSel} has no spring.`);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="spring"]'), !boneSel);
    setDisabled(q<HTMLButtonElement>(root, '[data-act="unspring"]'), !spring);
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const tool = t.closest<HTMLElement>('.tn-tool')?.dataset.tool;
    if (tool) { sharedTools()?.setTool(tool as Tool); return; }
    const row = t.closest<HTMLElement>('.tn-node');
    if (row?.dataset.ik) { picked = row.dataset.ik; paint(current()); return; }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    const sel = selection();
    const chain = (current().doc?.iks ?? []).find((c) => c.name === picked);
    if (act === 'make') {
      const bone = bones().find((b) => b.bone === sel);
      if (!bone?.up) { noticeError(new Error('Select a bone that hangs from another, such as a shin.')); return; }
      const name = `ik-${bone.bone}`;
      void runCommand('toonity.ik_add', { name, bones: [bone.up, bone.bone] }).then((ok) => { if (ok) picked = name; });
      return;
    }
    if (act === 'spring' && sel) {
      void runCommand('toonity.spring_set', { bone: sel, stiffness: Number(stiffness.value) || 120, damping: Number(damping.value) || 0 });
      return;
    }
    if (act === 'unspring' && sel) { void runCommand('toonity.spring_set', { bone: sel, clear: true }); return; }
    if (act === 'level' && sel) { void runCommand('toonity.level_set', { bone: sel, on: !(current().doc?.levels ?? []).includes(sel) }); return; }
    if (!chain) return;
    if (act === 'flip') void runCommand('toonity.ik_set', { name: chain.name, bend: (chain.bend ?? 1) < 0 ? 1 : -1 });
    if (act === 'nail') void runCommand(chain.nailed ? 'toonity.unnail' : 'toonity.nail', { name: chain.name, frame: Math.round(current().frame ?? 0) });
    if (act === 'remove') void runCommand('toonity.ik_remove', { name: chain.name });
    if (act === 'stretch') void runCommand('toonity.ik_set', { name: chain.name, stretch: !chain.stretch });
  });

  listen((s) => paint(s));
  sharedTools()?.onTool((tool) => {
    for (const b of root.querySelectorAll<HTMLButtonElement>('.tn-tool')) setAttr(b, 'aria-pressed', String(b.dataset.tool === tool));
  });
  dock.register('ik', 'IK and Springs', () => ({ id: 'ik', title: 'IK and Springs', el: root, shown: () => void refresh() }));
});
