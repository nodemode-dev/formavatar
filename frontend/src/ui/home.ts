import { onShellMounted } from '../app';
import { openOutsideAgents } from '../dock-outside';
import { openPreferences } from './preferences';
import { el, q, setAttr, setClass, setHidden } from './dom';
import { icon } from './icons';

type Page = 'start' | 'recent' | 'characters' | 'trash';

const NAV_ITEM = (page: Page, glyph: string, label: string, count = ''): string =>
  `<button class="ui-home-nav-item" type="button" data-page-to="${page}">${icon(glyph)}<span class="ui-home-nav-label">${label}</span>${count ? `<span class="ui-home-count" data-count="${count}">0</span>` : ''}</button>`;

const HOME = `<section class="ui-home" aria-label="Home">
<nav class="ui-home-nav" aria-label="Home">
${NAV_ITEM('start', 'home', 'Start')}
${NAV_ITEM('recent', 'recent', 'Recent avatars', 'recent')}
${NAV_ITEM('characters', 'character', 'Characters', 'characters')}
${NAV_ITEM('trash', 'trash', 'Trash', 'trash')}
<div class="ui-home-nav-sep"></div>
<div class="ui-home-nav-title">Agents</div>
<button class="ui-home-nav-item" type="button" data-home-act="agents">${icon('agent')}<span class="ui-home-nav-label">Claude Code, Codex, Cursor, Antigravity</span></button>
<div class="ui-home-nav-foot">
<div class="ui-home-nav-item is-static" title="Your characters and projects stay on this computer">${icon('offline')}<span class="ui-home-nav-label">Local only</span></div>
<button class="ui-home-nav-item" type="button" data-home-act="prefs" aria-haspopup="dialog">${icon('settings')}<span class="ui-home-nav-label">Preferences</span></button>
</div>
</nav>
<div class="ui-home-main">
<div class="ui-home-page" data-page="start">
<div class="ui-home-back" hidden><button class="ui-btn" type="button" data-home-act="back">${icon('chevronLeft')}<span class="ui-home-back-label">Back to the character</span></button></div>
<div class="ui-home-head"><div><h1 class="ui-home-title">FormAvatar</h1><p class="ui-home-sub">2.5D characters made layer by layer in FormVis, rigged, animated and given a voice here.</p></div>
<div class="ui-home-actions"><button class="ui-btn" type="button" data-home-act="open">${icon('folder')}<span>Open project...</span></button></div></div>
<div class="ui-home-hero"><span class="ui-home-hero-icon">${icon('layers')}</span>
<div class="ui-home-hero-text"><div class="ui-home-hero-title">Start from FormVis</div><div class="ui-home-hero-sub">Make your character in FormVis, one layer for each part that moves, then bring the FormVis document here to be rigged. Rigging from FormVis arrives in version 0.5.0; until then, open a demo character to try editing.</div></div>
<div class="ui-home-hero-actions"><button class="ui-btn" type="button" aria-disabled="true" title="Arrives in version 0.5.0" data-home-act="formvis">${icon('layers')}<span>Rig a FormVis document</span></button><button class="ui-btn ui-btn-primary" type="button" data-page-to="characters">${icon('character')}<span>Demo characters</span></button></div></div>
<section class="ui-home-section"><div class="ui-home-section-head"><h2 class="ui-home-section-title">Recent avatars</h2><button class="ui-btn ui-btn-ghost" type="button" data-page-to="recent">See all</button></div><div class="ui-card-grid" data-grid="recent-start"></div><p class="ui-note ui-home-none" data-none="recent-start">No projects yet. Save a character as a project (.fav) and it shows here.</p></section>
<section class="ui-home-section"><div class="ui-home-section-head"><h2 class="ui-home-section-title">Characters</h2><span class="ui-note">Demo characters, free to use and change (CC0)</span></div><div class="ui-card-grid" data-grid="characters-start"></div></section>
</div>
<div class="ui-home-page" data-page="recent" hidden><div class="ui-home-head"><div><h1 class="ui-home-title">Recent avatars</h1><p class="ui-home-sub">The projects you opened or saved, pinned ones first, then newest. Each is a .fav file wherever you keep it.</p></div><div class="ui-home-actions"><button class="ui-btn" type="button" data-home-act="open">${icon('folder')}<span>Open project...</span></button></div></div><div class="ui-card-grid" data-grid="recent"></div><p class="ui-note ui-home-none" data-none="recent">No projects yet.</p></div>
<div class="ui-home-page" data-page="characters" hidden><div class="ui-home-head"><div><h1 class="ui-home-title">Characters</h1><p class="ui-home-sub">Demo characters that come with FormAvatar, dedicated to the public domain (CC0). Open one, edit it, and save it as your own project.</p></div></div><div class="ui-card-grid" data-grid="characters"></div></div>
<div class="ui-home-page" data-page="trash" hidden><div class="ui-home-head"><div><h1 class="ui-home-title">Trash</h1><p class="ui-home-sub">Projects taken off Recent. Their files are not touched: restoring one puts it back on Recent, and emptying Trash only forgets them.</p></div><div class="ui-home-actions"><button class="ui-btn" type="button" data-home-act="empty" disabled>${icon('trash')}<span>Empty Trash</span></button></div></div><ul class="ui-home-trash" aria-label="Trash"></ul><p class="ui-note ui-home-none" data-none="trash">Trash is empty.</p></div>
</div>
</section>`;

export function mountHome(app: HTMLElement): HTMLElement {
  const home = el(HOME);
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

  home.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const to = t.closest<HTMLElement>('[data-page-to]')?.dataset.pageTo as Page | undefined;
    if (to) { show(to); return; }
    const act = t.closest<HTMLElement>('[data-home-act]')?.dataset.homeAct;
    if (act === 'agents') openOutsideAgents();
    if (act === 'prefs') openPreferences();
  });
  show('start');
  return home;
}

onShellMounted(({ hosts }) => { mountHome(hosts.root); });
