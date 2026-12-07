import { onShellMounted } from '../app';
import { catalogue, type CatalogueCommand } from '../io/catalogue';
import { commands, keyCaps, keyLabel, type WindowCommand } from './commands';
import { el, patchList, q, setAttr, setHidden, setHtml, setText, setTitle } from './dom';
import { icon } from './icons';
import { barFloor, menuCap, MORE_PILL, moreHint } from './menu-fit';
import { invoke } from './run';

interface Item { key: string; label: string; meta: string; icon: string; why: string; enabled: boolean; run: () => void }

const ITEM = '<button class="ui-menu-item" type="button" role="menuitem"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-meta"></span></button>';

function fill(node: HTMLElement, item: Item): void {
  setHtml(q(node, '.ui-menu-icon'), icon(item.icon), item.icon);
  setText(q(node, '.ui-menu-label'), item.label);
  setHtml(q(node, '.ui-menu-meta'), keyCaps(item.meta), item.meta);
  setTitle(node, item.why);
  (node as HTMLButtonElement).disabled = !item.enabled;
}

const fromEngine = (c: CatalogueCommand): Item => ({ key: c.name, label: c.params.length ? `${c.title}...` : c.title, meta: '', icon: 'command', why: c.summary, enabled: true, run: () => invoke(c) });
const fromWindow = (c: WindowCommand): Item => ({ key: c.id, label: c.title, meta: keyLabel(c.keys), icon: c.icon, why: c.summary, enabled: commands.enabled(c), run: () => { commands.run(c.id); } });

onShellMounted(({ hosts }) => {
  const { menu, menuButton } = hosts;
  menu.innerHTML = `<div class="ui-menu-list" role="none"><div class="ui-menu-head">Window</div><div class="ui-menu-group" data-group="window"></div><div class="ui-menu-sep"></div><div class="ui-menu-head">Commands</div><div class="ui-menu-group" data-group="engine"></div><p class="ui-menu-empty">The engine has not sent its commands yet.</p></div>${MORE_PILL}`;
  const list = q(menu, '.ui-menu-list');
  list.addEventListener('scroll', () => moreHint(menu, list), { passive: true });
  const engineGroup = q(menu, '[data-group="engine"]');
  const windowGroup = q(menu, '[data-group="window"]');
  const empty = q(menu, '.ui-menu-empty');
  const items = new Map<string, Item>();

  const paint = (): void => {
    const engine = catalogue.all().map(fromEngine);
    const own = commands.all().map(fromWindow);
    items.clear();
    for (const i of engine) items.set(`engine:${i.key}`, i);
    for (const i of own) items.set(`window:${i.key}`, i);
    patchList(engineGroup, engine, { key: (i) => `engine:${i.key}`, create: () => el(ITEM), update: fill });
    patchList(windowGroup, own, { key: (i) => `window:${i.key}`, create: () => el(ITEM), update: fill });
    setHidden(empty, engine.length > 0);
  };

  const buttons = (): HTMLButtonElement[] => Array.from(menu.querySelectorAll<HTMLButtonElement>('.ui-menu-item:not(:disabled)'));

  const close = (refocus: boolean): void => {
    if (menu.hidden) return;
    setHidden(menu, true);
    setAttr(menuButton, 'aria-expanded', 'false');
    if (refocus) menuButton.focus();
  };

  const open = (): void => {
    paint();
    menu.style.visibility = 'hidden';
    setHidden(menu, false);
    const floor = barFloor();
    const holder = menu.offsetParent?.getBoundingClientRect().top ?? 0;
    menu.style.top = `${Math.round(floor - holder)}px`;
    menu.style.maxHeight = `${menuCap(floor)}px`;
    list.scrollTop = 0;
    moreHint(menu, list, true);
    menu.style.visibility = '';
    setAttr(menuButton, 'aria-expanded', 'true');
    buttons()[0]?.focus();
    void catalogue.refresh();
  };

  menuButton.addEventListener('click', () => { if (menu.hidden) open(); else close(true); });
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
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target as Node) && !menuButton.contains(e.target as Node)) close(false);
  });
  catalogue.onChange(() => { if (!menu.hidden) { paint(); moreHint(menu, list); } });
  window.addEventListener('resize', () => close(false));
  paint();
});
