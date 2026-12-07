import { poseStore } from '../io/pose';
import { api } from '../io/api';
import { live } from '../io/live';
import { onCharacterView } from './character-view';
import { el, q, setClass, setHidden, setText } from './dom';
import { notice, noticeError } from './notice';

interface Shape { name: string; say: string; visemes: string[]; mouth: string }

const m = (inner: string): string => `<svg viewBox="0 0 48 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const SHAPES: Shape[] = [
  { name: 'Closed', say: 'M, B, P', visemes: ['pp'], mouth: m('<path d="M10 16c5-2 23-2 28 0"/>') },
  { name: 'Open', say: 'A, I, H', visemes: ['aa', 'ae', 'ay', 'aw', 'hh'], mouth: m('<path d="M10 12c6-3 22-3 28 0c-2 10-8 15-14 15s-12-5-14-15z"/><path d="M14 13h20"/>') },
  { name: 'Wide', say: 'E, EE', visemes: ['eh', 'iy', 'er'], mouth: m('<path d="M7 14c8-3 26-3 34 0c-3 5-9 8-17 8s-14-3-17-8z"/><path d="M12 15h24"/>') },
  { name: 'Round', say: 'O, OY', visemes: ['ao', 'ow', 'oy'], mouth: m('<ellipse cx="24" cy="17" rx="9" ry="10"/><ellipse cx="24" cy="17" rx="4" ry="5"/>') },
  { name: 'Small round', say: 'U, OO, R', visemes: ['uw', 'rr'], mouth: m('<ellipse cx="24" cy="16" rx="6" ry="6"/><circle cx="24" cy="16" r="2"/>') },
  { name: 'Lip on teeth', say: 'F, V', visemes: ['ff'], mouth: m('<path d="M10 14c6-2 22-2 28 0"/><path d="M13 15h22v3H13z"/><path d="M11 18c6 4 20 4 26 0"/>') },
  { name: 'Tongue', say: 'L, TH, D', visemes: ['ll', 'th', 'dd'], mouth: m('<path d="M10 12c6-3 22-3 28 0c-3 8-8 11-14 11s-11-3-14-11z"/><path d="M17 15c3 4 11 4 14 0"/>') },
  { name: 'Teeth', say: 'S, SH, K', visemes: ['ss', 'sh', 'kk'], mouth: m('<path d="M9 13c7-2 23-2 30 0c-3 5-9 7-15 7s-12-2-15-7z"/><path d="M12 14h24M12 17h24"/>') },
];

onCharacterView(({ voice }) => {
  const box = el(`<details class="ui-mouth-chart ui-disclosure"><summary>Mouth chart</summary><p class="ui-note">The eight mouths to draw for lip sync, after FormMorpheus's chart, and the standard visemes each one covers. A lit viseme is one this character has.</p><div class="ui-mouth-grid"></div><p class="ui-note">To rig a character with its own mouths, draw a mouth sheet in FormVis: nine mouths on white, three by three at one scale (closed neutral, happy and sad; half open neutral, happy and sad; ee, oh and a wide ah), and give it to Rig under Drawn expressions.</p><div class="ui-mouth-add" hidden><p class="ui-note">This character has none of the standard visemes, which Bake writes into.</p><button class="ui-btn" type="button">Add standard visemes</button></div></details>`);
  voice.append(box);
  const grid = q(box, '.ui-mouth-grid');
  for (const s of SHAPES) {
    const card = el(`<div class="ui-mouth"><span class="ui-mouth-pic">${s.mouth}</span><span class="ui-mouth-name"></span><span class="ui-mouth-say"></span><span class="ui-mouth-visemes"></span></div>`);
    setText(q(card, '.ui-mouth-name'), s.name);
    setText(q(card, '.ui-mouth-say'), s.say);
    const tags = q(card, '.ui-mouth-visemes');
    for (const v of s.visemes) { const tag = el('<span class="ui-mouth-tag"></span>'); setText(tag, v); tag.dataset.viseme = v; tags.append(tag); }
    grid.append(card);
  }
  const add = q(box, '.ui-mouth-add');
  q(add, 'button').addEventListener('click', () => {
    void api.run('character.add_standard_visemes').then((r) => {
      const added = (r as { result?: { added?: string[] } }).result?.added?.length ?? 0;
      notice(added ? `Added ${added} standard visemes. Bake can key the mouth now.` : 'The character already has every standard viseme.', added ? 'ok' : 'info');
    }).catch(noticeError);
  });

  const unlit = (): void => { for (const tag of Array.from(grid.querySelectorAll<HTMLElement>('.ui-mouth-tag'))) setClass(tag, 'is-on', false); };

  const paint = async (): Promise<void> => {
    if (!poseStore.current().open) { setHidden(add, true); unlit(); return; }
    const r = (await api.run('character.expressions')) as { result?: { visemes?: string[] } };
    const have = new Set(r.result?.visemes ?? []);
    for (const tag of Array.from(grid.querySelectorAll<HTMLElement>('.ui-mouth-tag'))) setClass(tag, 'is-on', have.has(tag.dataset.viseme ?? ''));
    setHidden(add, have.size > 0);
  };
  live.on('character', (msg) => { if (['opened', 'expression_set', 'expression_removed', 'undone', 'redone'].includes(String(msg.change))) void paint(); });
  poseStore.onChange(() => { void paint(); });
});
