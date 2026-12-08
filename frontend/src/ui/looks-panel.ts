import { api } from '../io/api';
import { characterStore } from '../io/character';
import { onCharacterView } from './character-view';
import { el, patchList, q, setText } from './dom';
import { icon } from './icons';
import { notice } from './notice';
import { runCommand } from './run';

interface Group { group: string; label: string; parts: number; color: string | null; strength: number }
interface Shape { shape: string; label: string; value: number }
interface Look { groups: Group[]; shapes: Shape[]; presets: string[]; note: string }

const VIEW = `<h3 class="ui-move-head">Looks</h3><div class="ui-look-presets" role="group" aria-label="Looks"></div>
<h3 class="ui-move-head">Colours</h3><ol class="ui-look-colours" aria-label="Colours"></ol>
<h3 class="ui-move-head">Proportions</h3><ol class="ui-look-shapes" aria-label="Proportions"></ol>
<div class="ui-look-save"><input class="ui-input" type="text" maxlength="40" placeholder="Name this look" aria-label="Look name"><button class="ui-btn" type="button">${icon('save')}<span>Save</span></button></div>
<p class="ui-note ui-look-note"></p>`;

const COLOUR = `<li class="ui-look-row"><span class="ui-look-label"></span><input class="ui-look-swatch" type="color" aria-label="Colour"><input class="ui-range" type="range" min="0" max="100" step="5" aria-label="Strength"><button class="ui-icon-btn" type="button" title="As drawn" aria-label="Put back as drawn">${icon('reset')}</button></li>`;
const SHAPE = `<li class="ui-look-row ui-look-shape"><span class="ui-look-label"></span><input class="ui-range" type="range" min="-1" max="1" step="0.05"><button class="ui-icon-btn" type="button" title="As drawn" aria-label="Put back as drawn">${icon('reset')}</button></li>`;

/** The Character workspace's Looks panel: built-in and saved looks, a colour and strength for each part group the
 *  character has, and its proportions. Every change is one engine command, so Undo and agents see the same edits. */
onCharacterView(({ dock }) => {
  const root = el('<div class="ui-group-body ui-move ui-looks" data-body="looks"></div>');
  root.innerHTML = VIEW;
  dock.register('looks', 'Looks', () => ({ id: 'looks', title: 'Looks', el: root, shown: () => void load() }));
  const presets = q(root, '.ui-look-presets');
  const colours = q<HTMLOListElement>(root, '.ui-look-colours');
  const shapes = q<HTMLOListElement>(root, '.ui-look-shapes');
  const name = q<HTMLInputElement>(root, '.ui-look-save input');

  const load = async (): Promise<void> => {
    if (!characterStore.view().state.open) return;
    const look = ((await api.run('look.read').catch(() => null)) as { result?: Look } | null)?.result;
    if (!look) return;
    setText(q(root, '.ui-look-note'), look.note);
    if (presets.dataset.names !== look.presets.join('|')) {
      presets.dataset.names = look.presets.join('|');
      presets.replaceChildren(...look.presets.map((p) => { const b = el<HTMLButtonElement>('<button class="ui-btn ui-move-motion" type="button"></button>'); b.dataset.look = p; setText(b, p); return b; }));
    }
    patchList(colours, look.groups, {
      key: (g) => g.group,
      create: () => el(COLOUR),
      update: (row, g) => {
        setText(q(row, '.ui-look-label'), g.label);
        row.title = `${g.parts} part${g.parts === 1 ? '' : 's'}`;
        const sw = q<HTMLInputElement>(row, '.ui-look-swatch');
        const range = q<HTMLInputElement>(row, '.ui-range');
        if (document.activeElement !== sw && g.color) sw.value = g.color;
        if (document.activeElement !== range) range.value = String(Math.round((g.color ? g.strength : 0.8) * 100));
        row.classList.toggle('is-off', !g.color);
        range.disabled = !g.color;
        sw.title = g.color ? `${g.label}: ${g.color}` : `${g.label}: as drawn. Choose a colour`;
        range.title = g.color ? 'How strongly the colour covers the drawing' : 'Choose a colour first';
      },
    });
    patchList(shapes, look.shapes, {
      key: (s) => s.shape,
      create: () => el(SHAPE),
      update: (row, s) => {
        setText(q(row, '.ui-look-label'), s.label);
        const range = q<HTMLInputElement>(row, '.ui-range');
        if (document.activeElement !== range) range.value = String(s.value);
      },
    });
  };

  const colour = (row: HTMLElement, color: string | null): void => {
    const group = row.dataset.key;
    if (!group) return;
    const strength = Number(q<HTMLInputElement>(row, '.ui-range').value) / 100;
    void runCommand('look.color', { group, ...(color ? { color, strength } : {}) }).then(() => load());
  };
  colours.addEventListener('change', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-look-row');
    if (!row || (row.classList.contains('is-off') && !(e.target as HTMLElement).classList.contains('ui-look-swatch'))) return;
    colour(row, q<HTMLInputElement>(row, '.ui-look-swatch').value);
  });
  colours.addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-look-row');
    if (row && (e.target as HTMLElement).closest('.ui-icon-btn')) colour(row, null);
  });
  shapes.addEventListener('change', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-look-row');
    if (row?.dataset.key) void runCommand('look.shape', { shape: row.dataset.key, value: Number(q<HTMLInputElement>(row, '.ui-range').value) }).then(() => load());
  });
  shapes.addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-look-row');
    if (row?.dataset.key && (e.target as HTMLElement).closest('.ui-icon-btn')) void runCommand('look.shape', { shape: row.dataset.key, value: 0 }).then(() => load());
  });
  presets.addEventListener('click', (e) => {
    const look = (e.target as HTMLElement).closest<HTMLElement>('[data-look]')?.dataset.look;
    if (look) void runCommand('look.apply', { look }).then(() => load());
  });
  q(root, '.ui-look-save button').addEventListener('click', () => {
    const text = name.value.trim();
    if (!text) { name.focus(); return; }
    void runCommand('look.save', { name: text }).then((ok) => { if (ok) { notice(`Look ${text} saved; apply it to any character.`, 'ok'); name.value = ''; void load(); } });
  });
  characterStore.onChange((v) => { if (dock.isVisible('looks') && (v.whole || v.changed.size)) void load(); });
});
