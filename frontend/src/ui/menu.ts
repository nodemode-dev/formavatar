import { onShellMounted } from '../app';
import { catalogue, type CatalogueCommand } from '../io/catalogue';
import { commands, keyCaps, keyLabel, type WindowCommand } from './commands';
import { el, patchList, q, setAttr, setHidden, setHtml, setText, setTitle } from './dom';
import { icon } from './icons';
import { keysFor, onKeys } from './keymap';
import { barFloor, menuCap, MORE_PILL, moreHint } from './menu-fit';
import { invoke } from './run';

export interface Item { key: string; label: string; meta: string; icon: string; why: string; enabled: boolean; run: () => void; keys?: string }

const ITEM = '<button class="ui-menu-item" type="button" role="menuitem"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-meta"></span></button>';

function fill(node: HTMLElement, item: Item): void {
  setHtml(q(node, '.ui-menu-icon'), icon(item.icon), item.icon);
  setText(q(node, '.ui-menu-label'), item.label);
  setHtml(q(node, '.ui-menu-meta'), keyCaps(item.meta), item.meta);
  setTitle(node, item.why);
  (node as HTMLButtonElement).disabled = !item.enabled;
}

const ENGINE_ICONS: Record<string, string> = {
  'project.open': 'open', 'character.open': 'open', 'project.save': 'save', 'character.save': 'save', 'take.import': 'folder',
  'character.close': 'close', 'clip.new': 'add', 'clip.duplicate': 'duplicate', 'character.reset': 'reset', 'character.check': 'check',
  'motion.add': 'pose', 'look.apply': 'character', 'character.add_standard_visemes': 'voice', 'rig.again': 'layers', 'rig.open_in_formvis': 'export',
};
const fromEngine = (c: CatalogueCommand): Item => {
  const keys = keysFor(`e:${c.name}`);
  return { key: `engine:${c.name}`, label: c.params.length ? `${c.title}...` : c.title, meta: keyLabel(keys), icon: ENGINE_ICONS[c.name] ?? 'command', why: c.summary, enabled: true, run: () => invoke(c), keys };
};
const fromWindow = (c: WindowCommand): Item => {
  const keys = commands.keysOf(c);
  return { key: `window:${c.id}`, label: c.title, meta: keyLabel(keys), icon: c.icon, why: c.summary, enabled: commands.enabled(c), run: () => { commands.run(c.id); }, keys };
};
const SEP: Item = { key: 'sep', label: '', meta: '', icon: '', why: '', enabled: false, run: () => undefined };

/** The family's menu bar: each name opens its own menu of window commands (w:) and engine commands (e:), in the order
 *  FormVis and FormDeck use; Commands lists every engine command, as the single menu did before 0.12.0. A reference to a
 *  command that is not there (a part not loaded yet) is left out rather than shown dead. */
export const MENUS: Record<string, string[]> = {
  File: ['w:view.home', 'w:view.stage', 'e:project.open', 'e:character.open', '-', 'w:rig.open', 'e:take.import', '-', 'e:project.save', 'e:character.save', '-', 'w:export.open', 'w:export.again', '-', 'e:character.close', '-', 'w:preferences.open'],
  Edit: ['w:edit.undo', 'w:edit.redo', '-', 'e:character.reset', 'e:character.check'],
  View: ['w:view.zoom_in', 'w:view.zoom_out', 'w:view.fit', 'w:view.actual', '-', 'w:stage.pick', 'w:stage.pan', '-', 'w:stage.look', 'w:stage.blink', 'w:stage.motion', 'w:stage.zones', 'w:stage.mesh', '-', 'w:panels.fold', 'w:theme.toggle', '-', 'w:view.ui_zoom_in', 'w:view.ui_zoom_out', 'w:view.ui_actual'],
  Character: ['w:timeline.play', 'w:timeline.start', 'w:timeline.key', 'w:timeline.record', '-', 'w:timeline.ease_in', 'w:timeline.ease_out', 'w:timeline.ease_in_out', 'w:timeline.ease_back', 'w:timeline.ease_clear', '-', 'e:clip.new', 'e:clip.duplicate', '-', 'w:rig.add_arms_window', 'e:motion.add', 'e:look.apply', '-', 'w:voice.line', 'e:character.add_standard_visemes', '-', 'e:rig.again', 'e:rig.open_in_formvis'],
  Commands: ['*'],
  Window: ['w:window.minimize', 'w:window.maximize', '-', 'w:workspace.animate', 'w:workspace.layers_and_mesh', 'w:workspace.character', 'w:workspace.voice', 'w:workspace.toonity', 'w:workspace.reset', '-', 'w:tabs.next', 'w:tabs.previous', '-', 'w:dock.toggle', 'w:dock.terminal', 'w:assistant.show', '-', 'w:palette.open'],
  Help: ['w:help.keys', 'w:palette.open', '-', 'w:help.check', '-', 'w:help.about'],
};

export function itemsOf(name: string): Item[] {
  if (MENUS[name]?.[0] === '*') return catalogue.all().map(fromEngine);
  const out: Item[] = [];
  for (const ref of MENUS[name] ?? []) {
    if (ref === '-') { if (out.length && out[out.length - 1] !== SEP) out.push(SEP); continue; }
    const id = ref.slice(2);
    const w = ref.startsWith('w:') ? commands.get(id) : undefined;
    const e = ref.startsWith('e:') ? catalogue.find(id) : undefined;
    if (w) out.push(fromWindow(w));
    else if (e) out.push(fromEngine(e));
  }
  while (out[out.length - 1] === SEP) out.pop();
  return out.map((item, i) => (item === SEP ? { ...SEP, key: `sep:${i}` } : item));
}

onShellMounted(({ hosts }) => {
  const { menu, menuButton } = hosts;
  const bar = menuButton.parentElement as HTMLElement;
  menuButton.remove();
  const tops = Object.keys(MENUS).map((name) => {
    const b = el<HTMLButtonElement>('<button class="ui-menubar-item" type="button" aria-haspopup="menu" aria-expanded="false"></button>');
    b.textContent = name;
    b.dataset.menu = name;
    bar.insertBefore(b, menu);
    return b;
  });
  setAttr(bar, 'role', 'menubar');
  menu.innerHTML = `<div class="ui-menu-list" role="none"><div class="ui-menu-group" data-group="items"></div><p class="ui-menu-empty">The engine has not sent its commands yet.</p></div>${MORE_PILL}`;
  const list = q(menu, '.ui-menu-list');
  list.addEventListener('scroll', () => moreHint(menu, list), { passive: true });
  const group = q(menu, '[data-group="items"]');
  const empty = q(menu, '.ui-menu-empty');
  const items = new Map<string, Item>();
  let current: HTMLButtonElement = tops[0];

  const paint = (): void => {
    const shown = itemsOf(current.dataset.menu ?? '');
    items.clear();
    for (const i of shown) items.set(i.key, i);
    patchList(group, shown, {
      key: (i) => i.key,
      create: (i) => el(i.key.startsWith('sep:') ? '<div class="ui-menu-sep" role="separator"></div>' : ITEM),
      update: (node, i) => { if (!i.key.startsWith('sep:')) fill(node, i); },
    });
    setHidden(empty, shown.length > 0);
  };

  const buttons = (): HTMLButtonElement[] => Array.from(menu.querySelectorAll<HTMLButtonElement>('.ui-menu-item:not(:disabled)'));

  const close = (refocus: boolean): void => {
    if (menu.hidden) return;
    setHidden(menu, true);
    for (const t of tops) setAttr(t, 'aria-expanded', 'false');
    if (refocus) current.focus();
  };

  const open = (top: HTMLButtonElement, focusFirst = true): void => {
    current = top;
    paint();
    menu.style.visibility = 'hidden';
    setHidden(menu, false);
    const floor = barFloor();
    const holder = menu.offsetParent?.getBoundingClientRect() ?? new DOMRect();
    menu.style.top = `${Math.round(floor - holder.top)}px`;
    menu.style.left = `${Math.round(Math.min(top.getBoundingClientRect().left, window.innerWidth - menu.offsetWidth - 8) - holder.left)}px`;
    menu.style.maxHeight = `${menuCap(floor)}px`;
    list.scrollTop = 0;
    moreHint(menu, list, true);
    menu.style.visibility = '';
    for (const t of tops) setAttr(t, 'aria-expanded', String(t === top));
    if (focusFirst) buttons()[0]?.focus();
    void catalogue.refresh();
  };

  for (const top of tops) {
    top.addEventListener('click', () => { if (!menu.hidden && current === top) close(true); else open(top); });
    top.addEventListener('pointerenter', () => { if (!menu.hidden && current !== top) open(top, false); });
    top.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); open(top); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tops[(tops.indexOf(top) + (e.key === 'ArrowRight' ? 1 : tops.length - 1)) % tops.length].focus(); }
    });
  }
  menu.addEventListener('click', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-menu-item');
    const item = node?.dataset.key ? items.get(node.dataset.key) : undefined;
    if (!item?.enabled) return;
    close(false);
    item.run();
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    const rows = buttons();
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); rows[e.key === 'Home' ? 0 : rows.length - 1]?.focus(); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); open(tops[(tops.indexOf(current) + (e.key === 'ArrowRight' ? 1 : tops.length - 1)) % tops.length]); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target as Node) && !bar.contains(e.target as Node)) close(false);
  });
  catalogue.onChange(() => { if (!menu.hidden) { paint(); moreHint(menu, list); } });
  onKeys(() => { if (!menu.hidden) paint(); });
  window.addEventListener('resize', () => close(false));
  paint();
});
