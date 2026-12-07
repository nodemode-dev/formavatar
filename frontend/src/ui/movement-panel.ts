import { api } from '../io/api';
import { characterStore } from '../io/character';
import { clipStore } from '../io/clips';
import { onCharacterView } from './character-view';
import { commands } from './commands';
import { el, patchList, q, setHidden, setText } from './dom';
import { icon } from './icons';
import { notice } from './notice';
import { runCommand } from './run';
import { time } from './tl-clock';

interface ParamRow { id: string; min: number; max: number; value: number }
interface Motion { name: string; summary: string }

const VIEW = `<section class="ui-move-arms"><h3 class="ui-move-head">Arms</h3>
<div class="ui-move-add"><p class="ui-note">This character was rigged without arm movement. Add a raise and a swing to each arm, turning about the shoulder.</p><button class="ui-btn ui-btn-primary ui-move-add-arms" type="button">${icon('add')}<span>Add arm movement</span></button></div>
<ol class="ui-move-sliders" aria-label="Arms"></ol></section>
<section class="ui-move-motions"><h3 class="ui-move-head">Motions</h3>
<p class="ui-note ui-move-where"></p>
<label class="ui-move-strength"><span>Strength</span><input class="ui-range" type="range" min="10" max="150" step="5" value="100" aria-label="Strength"></label>
<div class="ui-move-grid" role="group" aria-label="Motions"></div></section>`;

const SLIDER = `<li class="ui-move-row"><span class="ui-move-label"></span><input class="ui-range" type="range" min="-1" max="1" step="0.01"></li>`;
const ARMS = ['arm_left_raise', 'arm_left_swing', 'arm_right_raise', 'arm_right_swing'];
const GLYPH: Record<string, string> = { idle: 'refresh', nod: 'chevronDown', shake: 'chevronRight', look_around: 'eye', wave: 'hand', arms_up: 'maximize', shrug: 'more', talk: 'voice', jump: 'chevronUp' };

/** Movement: the arms' raise and swing as sliders (or the one button that adds them), and the motions as buttons that
 *  write a nod, a wave or an idle into the clip at the playhead, making the clip first when there is none. */
onCharacterView(({ dock, stage }) => {
  const root = el('<div class="ui-group-body ui-move" data-body="movement"></div>');
  root.innerHTML = VIEW;
  dock.register('movement', 'Movement', () => ({ id: 'movement', title: 'Movement', el: root, shown: () => void load() }));
  const add = q(root, '.ui-move-add');
  const sliders = q<HTMLOListElement>(root, '.ui-move-sliders');
  const grid = q(root, '.ui-move-grid');
  const where = q(root, '.ui-move-where');
  const strength = q<HTMLInputElement>(root, '.ui-move-strength input');
  let arms: ParamRow[] = [];

  const load = async (): Promise<void> => {
    if (!characterStore.view().state.open) return;
    const reply = (await api.run('character.params').catch(() => null)) as { result?: { params: ParamRow[] } } | null;
    arms = (reply?.result?.params ?? []).filter((p) => ARMS.includes(p.id)).sort((a, b) => ARMS.indexOf(a.id) - ARMS.indexOf(b.id));
    setHidden(add, arms.length >= ARMS.length);
    patchList(sliders, arms, {
      key: (p) => p.id,
      create: () => el(SLIDER),
      update: (row, p) => {
        setText(q(row, '.ui-move-label'), p.id.replace(/^arm_/, '').replace(/_/g, ' '));
        const input = q<HTMLInputElement>(row, 'input');
        input.min = String(p.min);
        input.max = String(p.max);
        if (document.activeElement !== input) input.value = String(p.value);
        input.setAttribute('aria-label', p.id.replace(/_/g, ' '));
      },
    });
  };

  sliders.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    const id = input.closest<HTMLElement>('.ui-move-row')?.dataset.key;
    if (id) stage.liveParam(id, Number(input.value));
  });
  sliders.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const id = input.closest<HTMLElement>('.ui-move-row')?.dataset.key;
    if (id) void runCommand('character.pose_params', { values: { [id]: Number(input.value) } });
  });
  q(root, '.ui-move-add-arms').addEventListener('click', () => { void runCommand('rig.add_arms').then(() => load()); });

  void api.run('motion.list').then((r) => {
    const motions = (r as { result?: { motions: Motion[] } }).result?.motions ?? [];
    grid.replaceChildren(...motions.map((m) => {
      const b = el<HTMLButtonElement>(`<button class="ui-btn ui-move-motion" type="button">${icon(GLYPH[m.name] ?? 'play')}<span class="ui-move-motion-name"></span></button>`);
      b.dataset.motion = m.name;
      b.title = m.summary;
      setText(q(b, '.ui-move-motion-name'), m.name.replace(/_/g, ' '));
      return b;
    }));
  }).catch(() => undefined);

  const write = async (name: string): Promise<void> => {
    let clip = clipStore.view().current;
    if (!clip) {
      const made = await runCommand('clip.new', { name: 'Motion', seconds: 12, rate: 30 });
      if (!made) return;
      clipStore.choose('Motion');
      await new Promise((done) => setTimeout(done, 250));
      clip = clipStore.view().current;
      if (!clip) return;
    }
    const at = Math.round(time() * clip.rate) / clip.rate;
    const ok = await runCommand('motion.add', { clip: clip.name, motion: name, start: at, intensity: Number(strength.value) / 100 });
    if (ok) notice(`${name.replace(/_/g, ' ')} written into ${clip.name} from ${at.toFixed(2)} s; press Play to see it.`, 'ok');
  };
  grid.addEventListener('click', (e) => {
    const name = (e.target as HTMLElement).closest<HTMLElement>('[data-motion]')?.dataset.motion;
    if (name) void write(name);
  });

  const paintWhere = (): void => {
    const c = clipStore.view().current;
    setText(where, c ? `Written into ${c.name} at the playhead.` : 'Written into a new clip, Motion, made on the first press.');
  };
  clipStore.onChange(paintWhere);
  paintWhere();
  characterStore.onChange(() => { if (dock.isVisible('movement')) void load(); });
  commands.add({ id: 'rig.add_arms_window', title: 'Add Arm Movement', summary: 'Give the open character a raise and a swing on each arm.', icon: 'add', group: 'Character', enabled: () => characterStore.view().state.open, run: () => { void runCommand('rig.add_arms').then(() => load()); } });
});
