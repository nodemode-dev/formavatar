import { VERSION } from '../version';
import { commands } from './commands';
import { Dialog } from './dialogs';
import { el } from './dom';
import { runCommand } from './run';
import { showShortcuts } from './shortcut-editor';

let about: Dialog | null = null;

function showAbout(): void {
  about ??= new Dialog('About FormAvatar', 'about');
  about.body.replaceChildren(el(`<div class="ui-help-about"><img class="ui-help-icon" src="/brand/formavatar-icon.png" width="88" height="88" alt=""><p class="ui-help-name">FormAvatar ${VERSION}</p><p class="ui-note">A local character animator of the Form family: rig a layered character, pose it, give it looks, movement and a voice, and send it to FormCut or FormVFX. It runs on this computer; nothing leaves it unless you download a voice or a runtime.</p><p class="ui-note">Apache-2.0. Third-party notices are in NOTICE.md beside the app.</p></div>`));
  about.open();
}

commands.add(
  { id: 'help.keys', title: 'Keyboard Shortcuts', summary: 'See every keyboard shortcut, find one, and change or clear any of them.', icon: 'key', group: 'Help', keys: 'Mod+/', run: showShortcuts },
  { id: 'help.check', title: 'Check the Character', summary: 'Check the open character for problems the engine can name.', icon: 'check', group: 'Help', run: () => { void runCommand('character.check'); } },
  { id: 'help.about', title: 'About FormAvatar', summary: 'The version, what FormAvatar does and its licence.', icon: 'info', group: 'Help', run: showAbout },
);
