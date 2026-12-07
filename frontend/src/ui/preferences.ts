import { openOutsideAgents } from '../dock-outside';
import { api } from '../io/api';
import { commands } from './commands';
import { Dialog } from './dialogs';
import { el, q, setText } from './dom';
import { icon } from './icons';
import { noticeError } from './notice';
import { currentTheme, onTheme, setTheme, type Theme } from './themes';

interface Prefs { rendering: string; rendering_choices: string[]; data_folder: string; data_folder_source: string; network: string }

const RENDERING: Record<string, string> = { auto: 'Automatic: WebGPU where this computer has it, else WebGL2', webgpu: 'WebGPU', webgl2: 'WebGL2' };
const SOURCE: Record<string, string> = { default: 'the usual place for app data on this computer', portable: 'beside the app, as a portable install', override: 'set by FORMAVATAR_DATA_DIR' };

const BODY = `<section class="ui-prefs-section"><h3 class="ui-prefs-head">Appearance</h3>
<div class="ui-prefs-choices" role="radiogroup" aria-label="Theme"><label class="ui-prefs-choice"><input type="radio" name="ui-prefs-theme" value="dark"><span>Dark</span></label><label class="ui-prefs-choice"><input type="radio" name="ui-prefs-theme" value="light"><span>Light</span></label></div></section>
<section class="ui-prefs-section"><h3 class="ui-prefs-head">Rendering</h3><p class="ui-note">What the Stage draws the character with, from version 0.5.0.</p>
<select class="ui-input ui-prefs-rendering" aria-label="Renderer"></select></section>
<section class="ui-prefs-section"><h3 class="ui-prefs-head">Voice</h3><p class="ui-note">Voices arrive in version 0.8.0, with FormMorpheus.</p></section>
<section class="ui-prefs-section"><h3 class="ui-prefs-head">Agents</h3><p class="ui-note">Whether agents outside this window may change your character without asking.</p>
<button class="ui-btn ui-prefs-agents" type="button">${icon('agent')}<span>Outside agents...</span></button></section>
<section class="ui-prefs-section"><h3 class="ui-prefs-head">Data folder</h3><p class="ui-prefs-path"></p><p class="ui-note ui-prefs-source"></p></section>
<section class="ui-prefs-section"><h3 class="ui-prefs-head">Network</h3><p class="ui-note ui-prefs-network">FormAvatar sends nothing over the network.</p></section>`;

class Preferences extends Dialog {
  private readonly rendering: HTMLSelectElement;
  private readonly themes: HTMLInputElement[];

  constructor() {
    super('Preferences', 'prefs');
    this.body.append(...Array.from(el(`<div>${BODY}</div>`).children));
    this.rendering = q<HTMLSelectElement>(this.body, '.ui-prefs-rendering');
    for (const [value, label] of Object.entries(RENDERING)) this.rendering.append(new Option(label, value));
    this.themes = Array.from(this.body.querySelectorAll<HTMLInputElement>('input[name="ui-prefs-theme"]'));
    for (const r of this.themes) r.addEventListener('change', () => { if (r.checked) setTheme(r.value as Theme); });
    onTheme((t) => this.paintTheme(t));
    this.rendering.addEventListener('change', () => {
      api.run('prefs.rendering', { choice: this.rendering.value }).catch((err: unknown) => { noticeError(err); void this.load(); });
    });
    q(this.body, '.ui-prefs-agents').addEventListener('click', () => { this.close(); openOutsideAgents(); });
  }

  private paintTheme(t: Theme): void {
    for (const r of this.themes) r.checked = r.value === t;
  }

  private async load(): Promise<void> {
    const reply = (await api.run('prefs.read')) as { result?: Prefs };
    const p = reply.result;
    if (!p) return;
    this.rendering.value = p.rendering;
    setText(q(this.body, '.ui-prefs-path'), p.data_folder);
    setText(q(this.body, '.ui-prefs-source'), `Kept in ${SOURCE[p.data_folder_source] ?? p.data_folder_source}.`);
    setText(q(this.body, '.ui-prefs-network'), p.network);
  }

  async show(): Promise<void> {
    this.paintTheme(currentTheme());
    try { await this.load(); } catch (err) { noticeError(err); }
    this.open(this.themes.find((r) => r.checked));
  }
}

let dialog: Preferences | null = null;

export function openPreferences(): void {
  dialog ??= new Preferences();
  void dialog.show();
}

commands.add({
  id: 'preferences.open',
  title: 'Preferences...',
  summary: 'Open Preferences: the theme, the renderer, outside agents, the data folder and what FormAvatar sends over the network.',
  icon: 'settings',
  group: 'Window',
  keys: 'Mod+,',
  run: openPreferences,
});
