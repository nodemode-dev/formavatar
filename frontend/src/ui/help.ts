import { VERSION } from '../version';
import { commands, keyCaps, keyLabel } from './commands';
import { Dialog } from './dialogs';
import { el, setText } from './dom';
import { runCommand } from './run';

let keys: Dialog | null = null;
let about: Dialog | null = null;

function showKeys(): void {
  keys ??= new Dialog('Keyboard Shortcuts', 'keys');
  const groups = new Map<string, HTMLElement>();
  const box = el('<div class="ui-help-keys"></div>');
  for (const c of commands.all()) {
    if (!c.keys) continue;
    const g = c.group ?? 'Other';
    let list = groups.get(g);
    if (!list) {
      const sec = el('<section class="ui-help-group"><h3 class="ui-move-head"></h3><dl class="ui-help-list"></dl></section>');
      setText(sec.querySelector('h3') as HTMLElement, g);
      box.append(sec);
      list = sec.querySelector('dl') as HTMLElement;
      groups.set(g, list);
    }
    const dt = el('<dt></dt>');
    setText(dt, c.title);
    const dd = el(`<dd>${keyCaps(keyLabel(c.keys))}</dd>`);
    list.append(dt, dd);
  }
  keys.body.replaceChildren(box);
  keys.open();
}

function showAbout(): void {
  about ??= new Dialog('About FormAvatar', 'about');
  about.body.replaceChildren(el(`<div class="ui-help-about"><p class="ui-help-name">FormAvatar ${VERSION}</p><p class="ui-note">A local character animator of the Form family: rig a layered character, pose it, give it looks, movement and a voice, and send it to FormCut or FormVFX. It runs on this computer; nothing leaves it unless you download a voice or a runtime.</p><p class="ui-note">Apache-2.0. Third-party notices are in NOTICE.md beside the app.</p></div>`));
  about.open();
}

commands.add(
  { id: 'help.keys', title: 'Keyboard Shortcuts', summary: 'List every keyboard shortcut of the window, by menu.', icon: 'key', group: 'Help', keys: 'Mod+/', run: showKeys },
  { id: 'help.check', title: 'Check the Character', summary: 'Check the open character for problems the engine can name.', icon: 'check', group: 'Help', run: () => { void runCommand('character.check'); } },
  { id: 'help.about', title: 'About FormAvatar', summary: 'The version, what FormAvatar does and its licence.', icon: 'info', group: 'Help', run: showAbout },
);
