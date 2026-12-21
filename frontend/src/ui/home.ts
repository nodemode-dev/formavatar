import { holdReveal, onShellMounted } from '../app';
import { openOutsideAgents } from '../dock-outside';
import { characterStore, type CharacterSample, type CharacterTab } from '../io/character';
import { libraryStore, type Library, type LibraryEntry } from '../io/library';
import { live } from '../io/live';
import { fetchKept, keepFrom, onThumbnail, thumbnailUrl } from '../io/thumbnails';
import { catalogue } from '../io/catalogue';
import { MENU_PAD } from './menu-fit';
import { PointMenu } from './point-menu';
import { openPreferences } from './preferences';
import { openRig } from './rig-dialog';
import { invoke, runCommand } from './run';
import { showView } from './views';
import { el, patchList, q, setAttr, setClass, setDisabled, setHidden, setText, setTitle, store, stored } from './dom';
import { icon } from './icons';
import { keyLabel } from './commands';

type Page = 'start' | 'recent' | 'characters' | 'trash';

const NAV_ITEM = (page: Page, glyph: string, label: string, count = ''): string =>
  `<button class="ui-home-nav-item" type="button" data-page-to="${page}">${icon(glyph)}<span class="ui-home-nav-label">${label}</span>${count ? `<span class="ui-home-count" data-count="${count}">0</span>` : ''}</button>`;

const HOME = `<section class="ui-home" aria-label="Home">
<nav class="ui-home-nav" aria-label="Home">
<div class="ui-home-nav-brand"><img class="ui-home-nav-mark" src="/brand/formavatar-icon.png" width="26" height="26" alt="" decoding="async">FormAvatar <span translate="no">by nodemode.ai</span></div>
${NAV_ITEM('start', 'home', 'Start')}
${NAV_ITEM('recent', 'recent', 'Recent avatars', 'recent')}
${NAV_ITEM('characters', 'character', 'Characters', 'characters')}
${NAV_ITEM('trash', 'trash', 'Trash', 'trash')}
<div class="ui-home-nav-sep"></div>
<div class="ui-home-nav-title">Agents</div>
<button class="ui-home-nav-item" type="button" data-home-act="agents" title="Which agents outside this window may change your character">${icon('agent')}<span class="ui-home-nav-label">Claude Code, Codex, OpenCode, Grok Build, Cursor, Antigravity</span></button>
<div class="ui-home-nav-foot">
<div class="ui-home-nav-item is-static" title="Your characters and projects stay on this computer">${icon('offline')}<span class="ui-home-nav-label">Local only</span></div>
<button class="ui-home-nav-item" type="button" data-home-act="prefs" data-prefs-open aria-haspopup="dialog" aria-expanded="false">${icon('settings')}<span class="ui-home-nav-label">Preferences</span></button>
</div>
</nav>
<div class="ui-home-resizer" role="separator" aria-orientation="vertical" aria-label="Resize the side panel" tabindex="0" aria-valuemin="180" aria-valuemax="420" title="Drag to resize, double-click to reset"></div>
<button class="ui-home-nav-hide" type="button" title="Hide the side panel" aria-label="Hide the side panel">${icon('chevronLeft')}</button>
<button class="ui-home-nav-show" type="button" title="Show the side panel" aria-label="Show the side panel">${icon('chevronRight')}</button>
<div class="ui-home-main">
<div class="ui-home-back"><button class="ui-btn" type="button" data-home-act="back" disabled>${icon('chevronLeft')}<span class="ui-home-back-label">Back to the Stage</span></button><span class="ui-home-open" aria-label="Also open"><span class="ui-note ui-home-open-label">Also open</span></span></div>
<div class="ui-home-page" data-page="start">
<div class="ui-home-head ui-home-brand"><img class="ui-home-mark" src="/brand/formavatar-icon.png" width="56" height="56" alt=""><div><h1 class="ui-home-title">FormAvatar</h1><p class="ui-home-sub">2.5D characters made layer by layer in FormVis, rigged, animated and given a voice here.</p></div>
<div class="ui-home-actions"><button class="ui-btn" type="button" data-home-act="open">${icon('folder')}<span>Open project...</span></button></div></div>
<div class="ui-home-hero"><span class="ui-home-hero-icon">${icon('layers')}</span>
<div class="ui-home-hero-text"><div class="ui-home-hero-title">Start from FormVis</div><div class="ui-home-hero-sub">Make your character in FormVis, one layer for each part that moves, then rig the FormVis document here. A layered PSD or a folder of layers works too, under Other ways in.</div></div>
<div class="ui-home-hero-actions"><button class="ui-btn ui-btn-primary" type="button" data-home-act="formvis">${icon('layers')}<span>Rig a FormVis document</span></button><button class="ui-btn" type="button" data-page-to="characters">${icon('character')}<span>Demo characters</span></button></div></div>
<section class="ui-home-section"><div class="ui-home-section-head"><h2 class="ui-home-section-title">Recent avatars</h2><button class="ui-btn ui-btn-ghost" type="button" data-page-to="recent">See all</button></div><div class="ui-card-grid" data-grid="recent-start"></div><p class="ui-note ui-home-none" data-none="recent-start">No projects yet. Save a character as a project (.fav) and it shows here.</p></section>
<section class="ui-home-section"><div class="ui-home-section-head"><h2 class="ui-home-section-title">Characters</h2><span class="ui-note">Demo characters, free to use and change (CC0)</span></div><div class="ui-card-grid" data-grid="characters-start"></div></section>
</div>
<div class="ui-home-page" data-page="recent" hidden><div class="ui-home-head"><div><h1 class="ui-home-title">Recent avatars</h1><p class="ui-home-sub">The projects you opened or saved, pinned ones first, then newest. Each is a .fav file wherever you keep it.</p></div><div class="ui-home-actions"><button class="ui-btn" type="button" data-home-act="open">${icon('folder')}<span>Open project...</span></button></div></div><div class="ui-card-grid" data-grid="recent"></div><p class="ui-note ui-home-none" data-none="recent">No projects yet.</p></div>
<div class="ui-home-page" data-page="characters" hidden><div class="ui-home-head"><div><h1 class="ui-home-title">Characters</h1><p class="ui-home-sub">Demo characters that come with FormAvatar, dedicated to the public domain (CC0). Open one, edit it, and save it as your own project.</p></div></div><div class="ui-card-grid" data-grid="characters"></div></div>
<div class="ui-home-page" data-page="trash" hidden><div class="ui-home-head"><div><h1 class="ui-home-title">Trash</h1><p class="ui-home-sub">Projects taken off Recent. Their files are not touched: restoring one puts it back on Recent, and emptying Trash only forgets them.</p></div><div class="ui-home-actions"><button class="ui-btn" type="button" data-home-act="empty" disabled>${icon('trash')}<span>Empty Trash</span></button></div></div><ul class="ui-home-trash" aria-label="Trash"></ul><p class="ui-note ui-home-none" data-none="trash">Trash is empty.</p></div>
</div>
</section>`;

const CARD = `<div class="ui-card"><button class="ui-card-open" type="button"><span class="ui-card-mark" aria-hidden="true"><span class="ui-card-letter"></span><img class="ui-card-thumb" alt="" draggable="false" hidden></span><span class="ui-card-body"><span class="ui-card-name"></span><span class="ui-card-meta"></span></span></button><button class="ui-icon-btn ui-card-more" type="button" aria-haspopup="menu">${icon('more')}</button></div>`;

const folderOf = (path: string): string => path.replace(/[\\/][^\\/]*$/, '') || path;

function showThumb(card: HTMLElement, key: string): void {
  card.dataset.thumb = key;
  const url = thumbnailUrl(key);
  const img = q<HTMLImageElement>(card, '.ui-card-thumb');
  if (url && img.getAttribute('src') !== url) img.src = url;
  setHidden(img, !url);
  setHidden(q(card, '.ui-card-letter'), Boolean(url));
}

function fillProject(card: HTMLElement, e: LibraryEntry): void {
  setText(q(card, '.ui-card-letter'), (e.name.trim()[0] ?? '?').toUpperCase());
  showThumb(card, e.thumb);
  if (e.exists) void fetchKept(e.thumb).catch(() => undefined);
  setText(q(card, '.ui-card-name'), e.name);
  setText(q(card, '.ui-card-meta'), e.exists ? folderOf(e.path) : 'File not found where it was');
  setTitle(q(card, '.ui-card-open'), e.exists ? `Open ${e.path}` : `${e.path} is not there any more`);
  setClass(card, 'is-missing', !e.exists);
  setClass(card, 'is-pinned', e.pinned);
  const more = q(card, '.ui-card-more');
  setAttr(more, 'aria-label', `More for ${e.name}`);
  setTitle(more, `More for ${e.name}`);
}

function fillSample(card: HTMLElement, s: CharacterSample): void {
  setText(q(card, '.ui-card-letter'), (s.name[0] ?? '?').toUpperCase());
  showThumb(card, `sample-${s.name}`);
  void fetchKept(`sample-${s.name}`, `/api/character/sample/${encodeURIComponent(s.name)}`).catch(() => undefined);
  setText(q(card, '.ui-card-name'), s.name);
  setText(q(card, '.ui-card-meta'), `Demo character · ${(s.bytes / 1048576).toFixed(1)} MB`);
  setTitle(q(card, '.ui-card-open'), `Open the demo character ${s.name}`);
  setHidden(q(card, '.ui-card-more'), true);
}

const TRASH_ROW = '<li class="ui-home-trash-row"><span class="ui-home-trash-text"><span class="ui-card-name"></span><span class="ui-card-meta"></span></span><button class="ui-btn" type="button" data-home-act="restore">Restore</button></li>';

function fillTrash(row: HTMLElement, e: LibraryEntry): void {
  setText(q(row, '.ui-card-name'), e.name);
  setText(q(row, '.ui-card-meta'), e.exists ? e.path : `${e.path} (not there any more)`);
}

const NAV_W = 'formavatar.homeNav';
const NAV_HIDDEN = 'formavatar.homeNavHidden';
const NAV_MIN = 180;
const NAV_MAX = 420;
const NAV_DEFAULT = 232;

function sidePanel(home: HTMLElement): void {
  const w = stored(NAV_W);
  if (w && /^\d+px$/.test(w)) home.style.setProperty('--home-nav-w', w);
  if (stored(NAV_HIDDEN) === '1') home.classList.add('is-nav-hidden');
  const save = (): void => {
    store(NAV_W, home.style.getPropertyValue('--home-nav-w'));
    store(NAV_HIDDEN, home.classList.contains('is-nav-hidden') ? '1' : '0');
  };
  const hide = (on: boolean): void => { setClass(home, 'is-nav-hidden', on); save(); };
  q(home, '.ui-home-nav-hide').addEventListener('click', () => hide(true));
  q(home, '.ui-home-nav-show').addEventListener('click', () => hide(false));
  const bar = q(home, '.ui-home-resizer');
  bar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const x0 = e.clientX;
    const start = q(home, '.ui-home-nav').getBoundingClientRect().width;
    setClass(bar, 'is-dragging', true);
    const move = (ev: PointerEvent): void => {
      const raw = start + ev.clientX - x0;
      const collapse = raw < 120;
      setClass(home, 'is-nav-hidden', collapse);
      if (!collapse) home.style.setProperty('--home-nav-w', `${Math.round(Math.max(180, Math.min(420, raw)))}px`);
    };
    const up = (): void => {
      setClass(bar, 'is-dragging', false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      save();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
  const width = (): number => parseFloat(home.style.getPropertyValue('--home-nav-w')) || NAV_DEFAULT;
  const size = (to: number): void => {
    home.style.setProperty('--home-nav-w', `${Math.round(Math.max(NAV_MIN, Math.min(NAV_MAX, to)))}px`);
    setAttr(bar, 'aria-valuenow', String(width()));
    save();
  };
  setAttr(bar, 'aria-valuenow', String(width()));
  bar.addEventListener('dblclick', () => size(NAV_DEFAULT));
  bar.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 32 : 8;
    const to = e.key === 'ArrowRight' ? width() + step : e.key === 'ArrowLeft' ? width() - step : e.key === 'Home' ? NAV_MIN : e.key === 'End' ? NAV_MAX : e.key === 'Enter' ? NAV_DEFAULT : NaN;
    if (Number.isNaN(to)) return;
    e.preventDefault();
    size(to);
  });
}

export function mountHome(app: HTMLElement): HTMLElement {
  const home = el(HOME);
  sidePanel(home);
  app.append(home);
  const pages = Array.from(home.querySelectorAll<HTMLElement>('[data-page]'));
  const items = Array.from(home.querySelectorAll<HTMLElement>('.ui-home-nav [data-page-to]'));

  const show = (page: Page): void => {
    for (const p of pages) setHidden(p, p.dataset.page !== page);
    for (const i of items) {
      const on = i.dataset.pageTo === page;
      setClass(i, 'is-active', on);
      if (on) setAttr(i, 'aria-current', 'page'); else i.removeAttribute('aria-current');
    }
    q(home, '.ui-home-main').scrollTop = 0;
  };

  const menu = new PointMenu('Project');
  const cardMenu = (card: HTMLElement | null, x: number, y: number, opener: HTMLElement | null): void => {
    const path = card?.dataset.key;
    const entry = libraryStore.value.recent.find((e) => e.path === path);
    if (!path || !entry) return;
    menu.openAt(x, y, [
      { label: 'Open', icon: 'folder', run: () => { void runCommand('project.open', { path }); } },
      { label: entry.pinned ? 'Unpin' : 'Pin to the top', icon: 'pin', run: () => { void runCommand('library.pin', { path, pinned: !entry.pinned }); } },
      { label: 'Remove from Recent', icon: 'trash', run: () => { void runCommand('library.remove', { path }); } },
    ], opener);
  };
  q(home, '.ui-home-nav').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = Array.from(home.querySelectorAll<HTMLButtonElement>('.ui-home-nav button.ui-home-nav-item'));
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  });

  home.addEventListener('contextmenu', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.ui-card');
    if (!card?.dataset.key || card.dataset.key.startsWith('sample:')) return;
    e.preventDefault();
    cardMenu(card, e.clientX, e.clientY, q(card, '.ui-card-more'));
  });

  home.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const to = t.closest<HTMLElement>('[data-page-to]')?.dataset.pageTo as Page | undefined;
    if (to) { show(to); return; }
    const more = t.closest<HTMLElement>('.ui-card-more');
    if (more) {
      const r = more.getBoundingClientRect();
      cardMenu(more.closest<HTMLElement>('.ui-card'), r.left, r.bottom + MENU_PAD, more);
      return;
    }
    const open = t.closest<HTMLElement>('.ui-card-open');
    const key = open?.closest<HTMLElement>('.ui-card')?.dataset.key;
    if (key) {
      if (key.startsWith('sample:')) void runCommand('character.open_sample', { name: key.slice(7) });
      else void runCommand('project.open', { path: key });
      return;
    }
    const tab = t.closest<HTMLElement>('[data-home-tab]')?.dataset.homeTab;
    if (tab) { void runCommand('character.switch', { tab }).then(() => showView('character')); return; }
    const act = t.closest<HTMLElement>('[data-home-act]')?.dataset.homeAct;
    if (act === 'agents') openOutsideAgents();
    if (act === 'prefs') openPreferences();
    if (act === 'open') { const cmd = catalogue.find('project.open'); if (cmd) invoke(cmd); }
    if (act === 'back') showView('character');
    if (act === 'formvis') openRig();
    if (act === 'empty') void runCommand('library.empty_trash');
    if (act === 'restore') {
      const path = t.closest<HTMLElement>('.ui-home-trash-row')?.dataset.key;
      if (path) void runCommand('library.restore', { path });
    }
  });
  const grid = (name: string): HTMLElement => q(home, `[data-grid="${name}"]`);
  const none = (name: string): HTMLElement => q(home, `[data-none="${name}"]`);
  const count = (name: string, n: number): void => setText(q(home, `[data-count="${name}"]`), String(n));

  const paintLibrary = (lib: Library): void => {
    for (const [name, list] of [['recent', lib.recent], ['recent-start', lib.recent.slice(0, 8)]] as const) {
      patchList<LibraryEntry>(grid(name), list, { key: (e) => e.path, create: () => el(CARD), update: fillProject });
      setHidden(none(name), !lib.loaded || list.length > 0);
    }
    patchList<LibraryEntry>(q(home, '.ui-home-trash'), lib.trash, { key: (e) => e.path, create: () => el(TRASH_ROW), update: fillTrash });
    setHidden(none('trash'), !lib.loaded || lib.trash.length > 0);
    setDisabled(q<HTMLButtonElement>(home, '[data-home-act="empty"]'), lib.trash.length === 0);
    count('recent', lib.recent.length);
    count('trash', lib.trash.length);
  };

  const paintSamples = (list: CharacterSample[]): void => {
    for (const name of ['characters', 'characters-start']) patchList<CharacterSample>(grid(name), list, { key: (s) => `sample:${s.name}`, create: () => el(CARD), update: fillSample });
    count('characters', list.length);
  };

  let wasOpen = false;
  characterStore.onChange(({ state }) => {
    const back = q<HTMLButtonElement>(home, '[data-home-act="back"]');
    back.disabled = !state.open;
    setText(q(home, '.ui-home-back-label'), state.open ? `Back to ${state.name ?? 'the character'}` : 'Back to the Stage');
    setTitle(back, state.open ? `Back to ${state.name ?? 'the character'} on the Stage (${keyLabel('Alt+ArrowLeft')})` : 'Nothing to go back to: open a project, a demo character or rig one first');
    patchList<CharacterTab>(q(home, '.ui-home-open'), (state.tabs ?? []).filter((t) => !t.active), {
      key: (t) => t.id,
      create: () => el('<button class="ui-btn ui-btn-ghost" type="button" data-home-tab=""></button>'),
      update: (node, t) => { setText(node, t.name); setAttr(node, 'data-home-tab', t.id); setTitle(node, `Switch to ${t.name}${t.unsaved ? ', with unsaved edits' : ''}`); },
    });
    if (state.open !== wasOpen) showView(state.open ? 'character' : 'home');
    wasOpen = state.open;
    const title = state.open ? `${state.name ?? 'Character'}${state.unsaved ? ' (unsaved)' : ''} · FormAvatar` : 'FormAvatar';
    if (document.title !== title) document.title = title;
  });

  onThumbnail((key) => {
    for (const card of Array.from(home.querySelectorAll<HTMLElement>(`.ui-card[data-thumb="${key}"]`))) showThumb(card, key);
  });
  let pendingThumb: string | null = null;
  live.on('character', (m) => { if (m.change === 'saved' && typeof m.project === 'string') pendingThumb = m.project; });
  libraryStore.onChange((lib) => {
    const entry = pendingThumb ? lib.recent.find((e) => e.path === pendingThumb) : undefined;
    if (!entry) return;
    pendingThumb = null;
    void keepFrom(entry.thumb, '/api/character/clm').catch(() => undefined);
  });

  libraryStore.onChange(paintLibrary);
  paintLibrary(libraryStore.value);
  libraryStore.start();
  let samplesIn: () => void = () => undefined;
  holdReveal(new Promise<void>((resolve) => { samplesIn = resolve; }));
  holdReveal(libraryStore.ready);
  holdReveal(characterStore.ready);
  live.onState((s) => { if (s === 'open') characterStore.samples().then(paintSamples).catch(() => undefined).finally(() => samplesIn()); });

  show('start');
  return home;
}

onShellMounted(({ hosts }) => { mountHome(hosts.root); });
