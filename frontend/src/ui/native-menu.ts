import { onShellMounted } from '../app';
import { catalogue } from '../io/catalogue';
import { characterStore } from '../io/character';
import { clipStore } from '../io/clips';
import { commands } from './commands';
import { itemsOf, MENUS } from './menu';
import { notice } from './notice';
import { VERSION } from '../version';

/** The macOS menu bar, after FormVFX's and FormDeck's native-menu.ts (B19): in the desktop app on a Mac the menus live in
 *  the system's global bar, built from the same MENUS as the in-window bar so the two cannot disagree, and the in-window
 *  bar hides. Linux, Windows and the browser keep the in-window bar (FORM-MENU-OVERLAP-FIX). Rebuilt when what is enabled
 *  may have changed (a character opens or closes, a clip changes, the engine's commands arrive). */

export const wantsNativeMenus = (): boolean => '__TAURI_INTERNALS__' in window && /Mac/.test(navigator.platform || navigator.userAgent);

const RESERVED = new Set(['Mod+Z', 'Mod+Shift+Z', 'Mod+C', 'Mod+V', 'Mod+X', 'Mod+A', 'Mod+H', 'Mod+Q', 'Mod+M', 'Mod+W']);
const NAMES: Record<string, string> = { Mod: 'CmdOrCtrl', Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Enter: 'Enter', Escape: 'Escape', Delete: 'Delete', Backspace: 'Backspace', Space: 'Space', '\\': '\\', '=': '=', '-': '-', ',': ',', '.': '.', '/': '/', '[': '[', ']': ']' };

/** A window command's keys as a menu accelerator; null for a plain key (the window handles those) or a reserved one. */
export function accelerator(keys: string | undefined): string | null {
  if (!keys || RESERVED.has(keys)) return null;
  const parts = keys.split('+');
  if (!parts.some((p) => p === 'Mod' || p === 'Ctrl' || p === 'Alt')) return null;
  const out: string[] = [];
  for (const p of parts) {
    if (NAMES[p]) out.push(NAMES[p]);
    else if (/^[A-Za-z0-9]$/.test(p)) out.push(p.toUpperCase());
    else if (/^F([1-9]|1[0-2])$/.test(p)) out.push(p);
    else return null;
  }
  return out.join('+');
}

type Api = typeof import('@tauri-apps/api/menu');

let building = false;
let again = false;
let timer = 0;

async function build(): Promise<void> {
  if (building) { again = true; return; }
  building = true;
  try {
    const api: Api = await import('@tauri-apps/api/menu');
    const sep = (): Promise<unknown> => api.PredefinedMenuItem.new({ item: 'Separator' });
    const predefined = (item: 'Hide' | 'HideOthers' | 'ShowAll' | 'Quit' | 'Undo' | 'Redo' | 'Cut' | 'Copy' | 'Paste' | 'SelectAll' | 'Minimize' | 'Fullscreen' | 'CloseWindow'): Promise<unknown> => api.PredefinedMenuItem.new({ item });
    const entry = async (label: string, keys: string | undefined, enabled: boolean, run: () => void): Promise<unknown> => {
      const acc = accelerator(keys);
      const base = { text: label, enabled, action: () => run() };
      try {
        return await api.MenuItem.new(acc ? { ...base, accelerator: acc } : base);
      } catch {
        return api.MenuItem.new(base);
      }
    };
    const top: unknown[] = [await api.Submenu.new({
      text: 'FormAvatar',
      items: [
        await entry('About FormAvatar', undefined, true, () => notice(`FormAvatar ${VERSION}, a Form family app. Apache-2.0.`, 'info')),
        await sep(),
        await entry('Settings...', 'Mod+,', true, () => commands.run('preferences.open')),
        await sep(),
        await predefined('Hide'), await predefined('HideOthers'), await predefined('ShowAll'),
        await sep(),
        await predefined('Quit'),
      ] as never[],
    })];
    for (const name of Object.keys(MENUS)) {
      if (name === 'Commands') continue;
      const items: unknown[] = [];
      for (const item of itemsOf(name)) {
        if (item.key.startsWith('sep:')) items.push(await sep());
        else items.push(await entry(item.label, item.keys, item.enabled, item.run));
      }
      if (name === 'Edit') items.push(await sep(), await predefined('Cut'), await predefined('Copy'), await predefined('Paste'), await predefined('SelectAll'));
      if (name === 'Window') items.push(await sep(), await predefined('Minimize'), await predefined('Fullscreen'));
      if (items.length) top.push(await api.Submenu.new({ text: name, items: items as never[] }));
    }
    const help = [await entry('Search Commands...', 'Mod+K', true, () => commands.run('palette.open')), await entry('Every Command...', undefined, true, () => commands.run('palette.open'))];
    top.push(await api.Submenu.new({ text: 'Help', items: help as never[] }));
    const menu = await api.Menu.new({ items: top as never[] });
    await menu.setAsAppMenu();
    document.documentElement.classList.add('has-native-menus');
  } catch (err) {
    document.documentElement.classList.remove('has-native-menus');
    console.warn('[formavatar] the macOS menu bar could not be built; the in-window bar stays', err);
  } finally {
    building = false;
    if (again) { again = false; schedule(0); }
  }
}

function schedule(delay: number): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void build(), delay);
}

onShellMounted(() => {
  if (!wantsNativeMenus()) return;
  document.documentElement.classList.add('has-native-menus');
  schedule(0);
  catalogue.onChange(() => schedule(300));
  characterStore.onChange((v) => { if (v.whole) schedule(600); });
  clipStore.onChange(() => schedule(600));
});
