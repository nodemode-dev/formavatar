import { onShellMounted } from '../app';
import { CommandPalette } from './command-palette';
import { commands, keyLabel } from './commands';
import { el, setHtml, setTitle } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { currentView, onView, showView, type View } from './views';
import { currentTheme, onTheme, type Theme } from './themes';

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
  const title = c ? [c.title, keyLabel(c.keys)].filter(Boolean).join(' · ') : id;
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="${id}">${icon(c?.icon ?? 'info')}</button>`);
  b.title = title;
  b.setAttribute('aria-label', c?.title ?? id);
  return b;
}

onShellMounted(({ hosts }) => {
  const theme = button('theme.toggle');
  theme.dataset.part = 'theme';
  const home = button('view.home');
  hosts.tools.append(home, el('<span class="ui-topbar-gap"></span>'), button('palette.open'), theme);
  const paintHome = (v: View): void => { home.disabled = v === 'home'; };
  paintHome(currentView());
  onView(paintHome);
  const paint = (t: Theme): void => {
    setHtml(theme, icon(t === 'dark' ? 'sun' : 'moon'), t);
    setTitle(theme, t === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme');
  };
  paint(currentTheme());
  onTheme(paint);
});
