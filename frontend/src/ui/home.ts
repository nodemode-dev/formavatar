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
<div class="ui-home-page" data-page="start"></div>
<div class="ui-home-page" data-page="recent" hidden></div>
<div class="ui-home-page" data-page="characters" hidden></div>
<div class="ui-home-page" data-page="trash" hidden></div>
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
