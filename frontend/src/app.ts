import { catalogue } from './io/catalogue';
import { live } from './io/live';
import { comboOf, commands } from './ui/commands';
import { announceEntry } from './ui/desktop-entry';
import { anyDialogOpen } from './ui/dialogs';
import { enhanceAllSelects } from './ui/dropdown';
import { q, revealApp } from './ui/dom';
import { keysFor } from './ui/keymap';
import { invoke } from './ui/run';
import { heldForTake } from './ui/take';
import { bindViews } from './ui/views';

const SHELL = `<div class="ui-app" data-view="home">
<header class="ui-topbar">
<button class="ui-brand" type="button" data-cmd="view.home" title="Home" aria-label="FormAvatar, Home"><span class="ui-brand-mark" aria-hidden="true"><img src="/brand/formavatar-mark.png" alt="" width="18" height="18" decoding="async"></span>FormAvatar</button>
<nav class="ui-menu-wrap" aria-label="Main menu"><button class="ui-icon-btn ui-menu-btn" type="button" hidden></button><div class="ui-menu" role="menu" aria-label="Menu" hidden></div></nav>
<div class="ui-topbar-tools"></div>
<p class="ui-topbar-title" aria-live="polite">FormAvatar</p>
<div class="ui-caption" role="group" aria-label="Window"><button type="button" data-caption="min"></button><button type="button" data-caption="max"></button><button type="button" data-caption="close"></button></div>
</header>
<aside class="ui-panel ui-rail" aria-label="Stage tools"></aside>
<main class="ui-main" aria-label="Character"></main>
<footer class="ui-status"></footer>
<div class="ui-edges" aria-hidden="true"><div class="ui-edge" data-edge="North"></div><div class="ui-edge" data-edge="South"></div><div class="ui-edge" data-edge="East"></div><div class="ui-edge" data-edge="West"></div><div class="ui-edge" data-edge="NorthEast"></div><div class="ui-edge" data-edge="NorthWest"></div><div class="ui-edge" data-edge="SouthEast"></div><div class="ui-edge" data-edge="SouthWest"></div></div>
</div>`;

export interface ShellHosts {
  root: HTMLElement;
  topbar: HTMLElement;
  menuButton: HTMLButtonElement;
  menu: HTMLElement;
  tools: HTMLElement;
  panel: HTMLElement;
  main: HTMLElement;
  status: HTMLElement;
}

export interface AppContext { hosts: ShellHosts }

let context: AppContext | null = null;
const mountHooks: Array<(ctx: AppContext) => void> = [];

export const appContext = (): AppContext | null => context;

export function onShellMounted(fn: (ctx: AppContext) => void): void {
  if (context) fn(context);
  else mountHooks.push(fn);
}

function mountShell(appHost: HTMLElement): ShellHosts {
  if (appHost.childElementCount > 0) throw new Error('the shell is already mounted');
  appHost.innerHTML = SHELL;
  const root = q(appHost, '.ui-app');
  if (document.documentElement.dataset.shell === 'mac') for (const part of ['.ui-topbar', '.ui-brand']) q(root, part).setAttribute('data-tauri-drag-region', '');
  return {
    root,
    topbar: q(root, '.ui-topbar'),
    menuButton: q<HTMLButtonElement>(root, '.ui-menu-btn'),
    menu: q(root, '.ui-menu'),
    tools: q(root, '.ui-topbar-tools'),
    panel: q(root, '.ui-panel'),
    main: q(root, '.ui-main'),
    status: q(root, '.ui-status'),
  };
}

function bindCommandButtons(root: HTMLElement): void {
  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-cmd]') : null;
    if (target?.dataset.cmd) commands.run(target.dataset.cmd);
  });
}

let spaceFor = '';

function bindShortcuts(): void {
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Space' || !spaceFor) return;
    const id = spaceFor;
    spaceFor = '';
    if (document.documentElement.dataset.spaceUsed === '1' || anyDialogOpen()) return;
    commands.run(id);
  });
  window.addEventListener('keydown', (e) => {
    if (anyDialogOpen() || (e.defaultPrevented && !heldForTake(e))) return;
    const t = e.target;
    const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const combo = comboOf(e);
    if (!combo || (typing && !combo.startsWith('Mod+'))) return;
    if (typing && /^Mod\+(Shift\+)?Z$/.test(combo)) return;
    if (combo === 'Space' && t instanceof HTMLElement && t.closest('button, a, summary, [role="button"], [role="tab"], [role="menuitem"], [role="option"]')) return;
    const cmd = commands.forCombo(combo);
    if (cmd && combo === 'Space') {
      e.preventDefault();
      if (!e.repeat) { spaceFor = cmd.id; delete document.documentElement.dataset.spaceUsed; }
      return;
    }
    if (cmd) { if (commands.run(cmd.id)) e.preventDefault(); return; }
    const engine = catalogue.all().find((c) => keysFor(`e:${c.name}`) === combo);
    if (!engine) return;
    e.preventDefault();
    invoke(engine);
  });
}

const holds: Array<Promise<unknown>> = [];

export function holdReveal(until: Promise<unknown>): void {
  holds.push(until.catch(() => undefined));
}

function reveal(): void {
  const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
  const both = Promise.all([fonts ? fonts.ready : Promise.resolve(), ...holds]);
  const settled = Promise.race([both, new Promise((r) => setTimeout(r, 2500))]);
  void settled.then(revealApp);
}

export function startApp(): void {
  const appHost = document.getElementById('app');
  if (!appHost) return;
  const hosts = mountShell(appHost);
  bindViews(hosts.root);
  context = { hosts };
  bindCommandButtons(hosts.root);
  bindShortcuts();
  for (const fn of mountHooks.splice(0)) fn(context);
  enhanceAllSelects();
  void catalogue.refresh();
  live.onState((s) => { if (s === 'open') void catalogue.refresh(); });
  live.connect();
  reveal();
  void announceEntry();
}
