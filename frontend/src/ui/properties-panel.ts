import { api } from '../io/api';
import { characterStore, type CharacterNode } from '../io/character';
import { onCharacterView } from './character-view';
import { el, q, setHidden, setText } from './dom';
import { runCommand } from './run';

const VIEW = `<p class="ui-note ui-props-empty">Pick a layer on the Stage or in Layers.</p>
<dl class="ui-props-list" hidden><dt>Name</dt><dd class="ui-props-name"></dd><dt>Kind</dt><dd class="ui-props-kind"></dd><dt>Draw order</dt><dd class="ui-props-z"></dd></dl>
<label class="ui-check ui-props-shown" hidden><input type="checkbox"><span>Shown on the Stage</span></label>
<section class="ui-props-colour" hidden><h3 class="ui-move-head">Colour</h3>
<div class="ui-look-row"><span class="ui-look-label">Tint</span><input class="ui-look-swatch" type="color" value="#ffffff" aria-label="Tint colour"><input class="ui-range" type="range" min="0" max="100" step="1" value="0" aria-label="Tint strength"><button class="ui-btn ui-btn-ghost ui-props-clear" type="button"><span>Clear</span></button></div></section>
<section class="ui-props-swap" hidden><h3 class="ui-move-head">Swap</h3>
<label class="ui-layer-field"><span>From</span><select class="ui-input ui-props-swap-tab" aria-label="Character to take from"></select></label>
<label class="ui-layer-field"><span>Take</span><select class="ui-input ui-props-swap-source" aria-label="Group or part to take"></select></label>
<div class="ui-props-swap-go"><button class="ui-btn ui-props-swap-run" type="button" disabled><span>Swap in</span></button><span class="ui-note ui-props-swap-said" aria-live="polite"></span></div>
<p class="ui-note">Replaces this layer with a copy from another open character: its parts, pictures and looks, and the bindings whose params this character has too. Undo takes it back.</p></section>`;

const layerSlot = el('<section class="ui-props-layer" hidden><h3 class="ui-move-head">Layer</h3><div class="ui-layer-bar" hidden></div></section>');

/** The place in Properties where Layers' blend mode, opacity and Edit in FormVis live for the picked part. */
export function propsLayerSlot(): HTMLElement {
  return layerSlot;
}

function hex(c: number[]): string {
  return `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Properties: the picked layer's name, kind and draw order, whether it is shown, and for a part its colour, which
 *  recolours that one part keeping its shading (the same tint the Looks panel puts on a whole group). */
onCharacterView(({ dock, tree }) => {
  const root = el('<div class="ui-group-body ui-move ui-props" data-body="properties"></div>');
  root.innerHTML = VIEW;
  dock.register('properties', 'Properties', () => ({ id: 'properties', title: 'Properties', el: root, shown: () => void paint(true) }));
  const empty = q(root, '.ui-props-empty');
  const list = q(root, '.ui-props-list');
  const shownRow = q(root, '.ui-props-shown');
  const shown = q<HTMLInputElement>(shownRow, 'input');
  const colour = q(root, '.ui-props-colour');
  shownRow.after(layerSlot);
  const swatch = q<HTMLInputElement>(colour, 'input[type="color"]');
  const strength = q<HTMLInputElement>(colour, 'input[type="range"]');
  let selected: string | null = null;
  let tintOf: string | null = null;

  const node = (): CharacterNode | undefined => characterStore.view().nodes.find((n) => n.id === selected);

  const swap = q(root, '.ui-props-swap');
  const swapTab = q<HTMLSelectElement>(swap, '.ui-props-swap-tab');
  const swapSource = q<HTMLSelectElement>(swap, '.ui-props-swap-source');
  const swapRun = q<HTMLButtonElement>(swap, '.ui-props-swap-run');
  const swapSaid = q(swap, '.ui-props-swap-said');
  let sourcesOf = '';
  const others = () => (characterStore.view().state.tabs ?? []).filter((t) => !t.active);
  const fillTabs = (): void => {
    const list = others();
    const key = list.map((t) => `${t.id}:${t.name}`).join('|');
    if (swapTab.dataset.key === key) return;
    swapTab.dataset.key = key;
    const keep = swapTab.value;
    swapTab.replaceChildren(...list.map((t) => new Option(t.name, t.id)));
    if (list.some((t) => t.id === keep)) swapTab.value = keep;
    sourcesOf = '';
  };
  const pickSame = (): void => {
    if (selected && [...swapSource.options].some((o) => o.value === selected)) swapSource.value = selected;
  };
  const loadSources = async (): Promise<void> => {
    const tab = swapTab.value;
    if (!tab || sourcesOf === tab) { pickSame(); return; }
    sourcesOf = tab;
    swapRun.disabled = true;
    const r = (await api.run('character.tree', { tab }).catch(() => null)) as { result?: { nodes?: CharacterNode[] } } | null;
    if (sourcesOf !== tab) return;
    const nodes = (r?.result?.nodes ?? []).filter((n) => n.parent && n.kind !== 'motion_response');
    swapSource.replaceChildren(...nodes.map((n) => new Option(n.name, n.id)));
    pickSame();
    swapRun.disabled = nodes.length === 0;
  };
  swapTab.addEventListener('change', () => void loadSources());
  swapRun.addEventListener('click', () => {
    const target = selected;
    if (!target || !swapTab.value || !swapSource.value) return;
    swapRun.disabled = true;
    void api.run('character.swap_group', { tab: swapTab.value, source: swapSource.value, target })
      .then((r) => {
        const done = (r as { result?: { nodes?: number; bindings?: number; skipped_bindings?: number } }).result;
        setText(swapSaid, `${done?.nodes ?? 0} layers in, ${done?.bindings ?? 0} bindings kept${done?.skipped_bindings ? `, ${done.skipped_bindings} left out` : ''}.`);
      })
      .catch((err) => setText(swapSaid, err instanceof Error ? err.message : String(err)))
      .finally(() => { swapRun.disabled = false; });
  });

  const readTint = async (id: string): Promise<void> => {
    const r = (await api.run('character.tint', { node: id }).catch(() => null)) as { result?: { tint?: number[]; screen?: number[] } } | null;
    if (id !== selected || !r?.result?.tint) return;
    const t = r.result.tint;
    const s = 1 - Math.min(...t);
    if (document.activeElement !== strength) strength.value = String(Math.round(s * 100));
    strength.style.setProperty('--fill', `${strength.value}%`);
    if (s > 0.001 && document.activeElement !== swatch) swatch.value = hex(t.map((c) => 1 - (1 - c) / s));
  };

  const paint = (fresh = false): void => {
    const n = node();
    setHidden(empty, Boolean(n));
    setHidden(list, !n);
    setHidden(shownRow, !n);
    const part = n?.kind === 'part';
    setHidden(colour, !part);
    setHidden(layerSlot, !part);
    const canSwap = Boolean(n?.parent) && others().length > 0;
    setHidden(swap, !canSwap);
    if (canSwap) { fillTabs(); void loadSources(); }
    if (!n) return;
    setText(q(root, '.ui-props-name'), n.name);
    setText(q(root, '.ui-props-kind'), n.kind === 'part' ? 'Part' : 'Group');
    setText(q(root, '.ui-props-z'), String(n.z));
    if (shown.checked !== n.enabled) shown.checked = n.enabled;
    if (part && (fresh || tintOf !== n.id)) { tintOf = n.id; void readTint(n.id); }
  };

  shown.addEventListener('change', () => { if (selected) void runCommand('character.show_node', { node: selected, shown: shown.checked }); });
  const tint = (): void => { if (selected) void runCommand('character.set_tint', { node: selected, color: swatch.value, strength: Number(strength.value) / 100 }); };
  swatch.addEventListener('change', () => { if (Number(strength.value) === 0) strength.value = '60'; tint(); });
  strength.addEventListener('input', () => strength.style.setProperty('--fill', `${strength.value}%`));
  strength.addEventListener('change', () => { if (Number(strength.value) === 0) void runCommand('character.set_tint', { node: selected, color: '' }); else tint(); });
  q(root, '.ui-props-clear').addEventListener('click', () => { if (selected) void runCommand('character.set_tint', { node: selected, color: '' }).then(() => { strength.value = '0'; strength.style.setProperty('--fill', '0%'); }); });

  tree.addEventListener('layer-select', (e) => { selected = (e as CustomEvent<string | null>).detail; tintOf = null; setText(swapSaid, ''); paint(); });
  characterStore.onChange(() => { paint(); if (selected && node()?.kind === 'part' && dock.isVisible('properties')) void readTint(selected); });
  paint();
});
