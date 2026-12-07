import { el, q, setText } from './dom';
import { icon } from './icons';
import { barFloor, MENU_PAD, menuCap, MORE_PILL, moreHint } from './menu-fit';

export interface PointItem { label: string; icon: string; run: () => void }

const ROW = '<button class="ui-menu-item" type="button" role="menuitem"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-meta"></span></button>';

export class PointMenu {
  private readonly panel: HTMLElement;
  private readonly list: HTMLElement;
  private actions: Array<() => void> = [];
  private opener: HTMLElement | null = null;

  constructor(label: string) {
    this.panel = el(`<div class="ui-menu ui-point-menu" role="menu" aria-label="${label}" hidden><div class="ui-menu-list" role="none"></div>${MORE_PILL}</div>`);
    this.list = q(this.panel, '.ui-menu-list');
    this.list.addEventListener('scroll', () => moreHint(this.panel, this.list), { passive: true });
    this.list.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-menu-item');
      const run = row ? this.actions[Number(row.dataset.index)] : undefined;
      if (!run) return;
      this.close(false);
      run();
    });
    this.panel.addEventListener('keydown', (e) => this.key(e));
    document.addEventListener('pointerdown', (e) => { if (!this.panel.hidden && !this.panel.contains(e.target as Node)) this.close(false); });
    window.addEventListener('resize', () => this.close(false));
    (document.getElementById('overlay-root') ?? document.body).appendChild(this.panel);
  }

  get isOpen(): boolean { return !this.panel.hidden; }

  openAt(x: number, y: number, items: PointItem[], opener: HTMLElement | null = null): void {
    this.opener = opener;
    this.actions = items.map((i) => i.run);
    this.list.replaceChildren(...items.map((item, index) => {
      const row = el(ROW);
      row.dataset.index = String(index);
      q(row, '.ui-menu-icon').innerHTML = icon(item.icon);
      setText(q(row, '.ui-menu-label'), item.label);
      return row;
    }));
    const floor = barFloor();
    this.panel.style.visibility = 'hidden';
    this.panel.hidden = false;
    this.panel.style.maxHeight = `${menuCap(floor)}px`;
    this.list.scrollTop = 0;
    const { width: w, height: h } = this.panel.getBoundingClientRect();
    const fitsRight = x + w <= window.innerWidth - MENU_PAD;
    const fitsBelow = y + h <= window.innerHeight - MENU_PAD;
    const left = Math.max(MENU_PAD, Math.min(fitsRight ? x : x - w, window.innerWidth - w - MENU_PAD));
    const top = Math.max(floor, Math.min(fitsBelow ? y : y - h, window.innerHeight - h - MENU_PAD));
    this.panel.style.left = `${Math.round(left)}px`;
    this.panel.style.top = `${Math.round(top)}px`;
    moreHint(this.panel, this.list, true);
    this.panel.style.visibility = '';
    opener?.setAttribute('aria-expanded', 'true');
    this.rows()[0]?.focus();
  }

  close(refocus: boolean): void {
    if (this.panel.hidden) return;
    this.panel.hidden = true;
    this.opener?.setAttribute('aria-expanded', 'false');
    if (refocus) this.opener?.focus();
    this.opener = null;
  }

  private rows(): HTMLButtonElement[] {
    return Array.from(this.list.querySelectorAll<HTMLButtonElement>('.ui-menu-item'));
  }

  private key(e: KeyboardEvent): void {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(true); return; }
    const rows = this.rows();
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    let to = -1;
    if (e.key === 'ArrowDown') to = (at + 1) % rows.length;
    if (e.key === 'ArrowUp') to = (at - 1 + rows.length) % rows.length;
    if (e.key === 'Home') to = 0;
    if (e.key === 'End') to = rows.length - 1;
    if (to < 0) return;
    e.preventDefault();
    rows[to]?.focus();
  }
}
