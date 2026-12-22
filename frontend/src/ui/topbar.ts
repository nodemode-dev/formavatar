import { onShellMounted } from '../app';
import { characterStore } from '../io/character';
import { CommandPalette } from './command-palette';
import { commands, keyLabel } from './commands';
import { el, q, setAttr } from './dom';
import { icon } from './icons';
import { onKeys } from './keymap';
import { runCommand } from './run';
import { currentView, onView, showView, type View } from './views';

let palette: CommandPalette | null = null;

commands.add(
  {
    id: 'view.home',
    title: 'Home',
    summary: 'Go to Home: recent projects, the demo characters, Trash, agents and Preferences. The open character stays open.',
    icon: 'home',
    group: 'Window',
    keys: 'Mod+Shift+H',
    run: () => showView('home'),
  },
  {
    id: 'view.stage',
    title: 'Back to the Stage',
    summary: 'Leave Home and go back to the open character on the Stage.',
    icon: 'chevronLeft',
    group: 'Window',
    keys: 'Alt+ArrowLeft',
    enabled: () => currentView() === 'home' && characterStore.view().state.open,
    run: () => showView('character'),
  },
  {
    id: 'palette.open',
    title: 'Search Commands',
    summary: 'Open the command palette to find and run any command by name.',
    icon: 'search',
    group: 'Window',
    keys: 'Mod+K',
    run: () => { palette ??= new CommandPalette(); palette.show(); },
  },
  {
    id: 'edit.undo',
    title: 'Undo',
    summary: 'Undo the last edit to the open character.',
    icon: 'undo',
    group: 'Edit',
    keys: 'Mod+Z',
    run: () => { void runCommand('character.undo'); },
  },
  {
    id: 'edit.redo',
    title: 'Redo',
    summary: 'Redo the character edit that was last undone.',
    icon: 'redo',
    group: 'Edit',
    keys: 'Mod+Shift+Z',
    run: () => { void runCommand('character.redo'); },
  },
);

function button(id: string): HTMLButtonElement {
  const c = commands.get(id);
  const title = (): string => (c ? [c.title, keyLabel(commands.keysOf(c))].filter(Boolean).join(' · ') : id);
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="${id}">${icon(c?.icon ?? 'info')}</button>`);
  b.title = title();
  b.setAttribute('aria-label', c?.title ?? id);
  onKeys(() => { b.title = title(); });
  return b;
}

onShellMounted(({ hosts }) => {
  const prefs = button('preferences.open');
  prefs.classList.add('ui-topbar-prefs');
  setAttr(prefs, 'data-prefs-open', '');
  setAttr(prefs, 'aria-haspopup', 'dialog');
  setAttr(prefs, 'aria-expanded', 'false');
  hosts.tools.append(button('palette.open'), prefs);
  const brand = q<HTMLButtonElement>(hosts.topbar, '.ui-brand');
  const paintHome = (v: View): void => { setAttr(brand, 'aria-current', v === 'home' ? 'page' : 'false'); };
  paintHome(currentView());
  onView(paintHome);
  const title = q(hosts.topbar, '.ui-topbar-title');
  const paintTitle = (): void => {
    const s = characterStore.view().state;
    const text = currentView() === 'home' || !s.open ? 'FormAvatar' : String(s.name ?? 'Character').replace(/\.(clm|fav)$/i, '');
    if (title.textContent !== text) title.textContent = text;
  };
  paintTitle();
  onView(paintTitle);
  characterStore.onChange(paintTitle);
});
