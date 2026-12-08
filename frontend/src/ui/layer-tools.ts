import { api } from '../io/api';
import { characterStore, type CharacterNode } from '../io/character';
import { live } from '../io/live';
import { onCharacterView } from './character-view';
import { el, q, setAttr, setClass, setHidden } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { propsLayerSlot } from './properties-panel';
import { runCommand } from './run';

const BAR = `<label class="ui-layer-field"><span>Blend</span><select class="ui-input ui-layer-blend" aria-label="Blend mode"></select></label><label class="ui-layer-field ui-layer-opacity"><span>Opacity</span><input class="ui-range" type="range" min="0" max="100" step="1" aria-label="Opacity"><input class="ui-num" type="number" min="0" max="100" step="1" aria-label="Opacity in percent"></label><button class="ui-icon-btn ui-layer-formvis" type="button" title="Edit this part's layer in FormVis, then Rig Again" aria-label="Edit this part's layer in FormVis" hidden>${icon('layers')}</button>`;

function label(mode: string): string {
  return mode.replace(/([a-z])([A-Z])/g, '$1 $2');
}

onCharacterView(({ tree }) => {
  const bar = q(propsLayerSlot(), '.ui-layer-bar');
  bar.innerHTML = BAR;
  const blend = q<HTMLSelectElement>(bar, '.ui-layer-blend');
  const range = q<HTMLInputElement>(bar, '.ui-range');
  const num = q<HTMLInputElement>(bar, '.ui-num');
  const formvis = q<HTMLButtonElement>(bar, '.ui-layer-formvis');
  formvis.addEventListener('click', () => {
    if (!selected) return;
    void api.run('rig.open_in_formvis', { node: selected }).then((r) => {
      const next = (r as { result?: { next?: string } }).result?.next;
      if (next) notice(next, 'info');
    }).catch(noticeError);
  });
  let selected: string | null = null;
  let locks = new Set<string>();
  let dragging = false;

  const node = (): CharacterNode | undefined => characterStore.view().nodes.find((n) => n.id === selected);

  const paintBar = (): void => {
    const n = node();
    const part = n && typeof n.opacity === 'number';
    setHidden(bar, !part);
    if (!n || !part) return;
    const source = characterStore.view().state.source;
    setHidden(formvis, !(typeof source === 'string' && /\.(fvd|fmv|formvis)$/i.test(source)));
    const locked = locks.has(n.id);
    blend.disabled = locked;
    range.disabled = locked;
    num.disabled = locked;
    if (blend.value !== n.blend) blend.value = n.blend ?? 'Normal';
    if (dragging) return;
    const pct = String(Math.round((n.opacity ?? 1) * 100));
    if (range.value !== pct) range.value = pct;
    if (num.value !== pct) num.value = pct;
    range.style.setProperty('--fill', `${pct}%`);
  };

  const paintLocks = (): void => {
    for (const row of Array.from(tree.children) as HTMLElement[]) {
      const id = row.dataset.key ?? '';
      const on = locks.has(id);
      const b = row.querySelector<HTMLButtonElement>('.ui-char-lock');
      if (!b) continue;
      setClass(row, 'is-locked', on);
      const glyph = on ? 'lock' : 'unlock';
      if (b.dataset.glyph !== glyph) { b.dataset.glyph = glyph; b.innerHTML = icon(glyph); }
      const text = on ? 'Unlock' : 'Lock';
      b.title = text;
      setAttr(b, 'aria-label', text);
      setAttr(b, 'aria-pressed', String(on));
      if (row.draggable === on) row.draggable = !on;
    }
  };

  const loadLocks = async (): Promise<void> => {
    if (!characterStore.view().state.open) { locks = new Set(); paintLocks(); return; }
    const reply = (await api.run('character.locks')) as { result?: { locks?: string[] } };
    locks = new Set(reply.result?.locks ?? []);
    paintLocks();
    paintBar();
  };

  void api.run('character.blend_modes').then((r) => {
    for (const m of (r as { result?: { modes?: string[] } }).result?.modes ?? []) blend.append(new Option(label(m), m));
    paintBar();
  }).catch(() => undefined);

  blend.addEventListener('change', () => { if (selected) void runCommand('character.set_blend', { node: selected, blend: blend.value }); });
  range.addEventListener('pointerdown', () => { dragging = true; });
  range.addEventListener('input', () => { num.value = range.value; range.style.setProperty('--fill', `${range.value}%`); });
  range.addEventListener('change', () => { dragging = false; if (selected) void runCommand('character.set_opacity', { node: selected, opacity: Number(range.value) / 100 }); });
  num.addEventListener('change', () => {
    const v = Math.min(100, Math.max(0, Number(num.value)));
    if (selected && Number.isFinite(v)) void runCommand('character.set_opacity', { node: selected, opacity: v / 100 });
  });

  tree.addEventListener('layer-select', (e) => { selected = (e as CustomEvent<string | null>).detail; paintBar(); });
  tree.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.ui-char-lock');
    const id = b?.closest<HTMLElement>('.ui-char-row')?.dataset.key;
    if (b && id) void runCommand('character.lock_node', { node: id, locked: !locks.has(id) });
  });

  let dragged: string | null = null;
  const marker = el('<li class="ui-layer-drop" aria-hidden="true"></li>');
  tree.addEventListener('dragstart', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-char-row');
    if (!row?.dataset.key) return;
    dragged = row.dataset.key;
    e.dataTransfer?.setData('text/plain', dragged);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    setClass(row, 'is-dragging', true);
  });
  const siblingsOf = (id: string): CharacterNode[] => {
    const nodes = characterStore.view().nodes;
    const parent = nodes.find((n) => n.id === id)?.parent ?? null;
    return nodes.filter((n) => n.parent === parent);
  };
  tree.addEventListener('dragover', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-char-row');
    if (!dragged || !row?.dataset.key || !siblingsOf(dragged).some((n) => n.id === row.dataset.key)) { marker.remove(); return; }
    e.preventDefault();
    const box = row.getBoundingClientRect();
    const after = e.clientY > box.top + box.height / 2;
    marker.dataset.after = String(after);
    marker.dataset.target = row.dataset.key;
    if (after) row.after(marker); else row.before(marker);
  });
  const end = (): void => {
    marker.remove();
    for (const r of Array.from(tree.querySelectorAll('.is-dragging'))) r.classList.remove('is-dragging');
    dragged = null;
  };
  tree.addEventListener('drop', (e) => {
    e.preventDefault();
    const target = marker.dataset.target;
    const after = marker.dataset.after === 'true';
    const moving = dragged;
    end();
    if (!moving || !target || moving === target) return;
    const order = siblingsOf(moving).map((n) => n.id).filter((id) => id !== moving);
    const at = order.indexOf(target);
    if (at < 0) return;
    void runCommand('character.move_node', { node: moving, index: after ? at + 1 : at });
  });
  tree.addEventListener('dragend', end);

  characterStore.onChange((v) => {
    if (v.whole) void loadLocks();
    else paintLocks();
    if (!v.state.open) { selected = null; }
    paintBar();
  });
  live.on('character', (msg) => { if (msg.change === 'locked' || msg.change === 'unlocked') void loadLocks(); });
});
