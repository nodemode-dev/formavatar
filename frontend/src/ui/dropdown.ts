import { el, setClass, setHidden, setText } from './dom';
import { icon } from './icons';

const SKIP = 'select:not(.ui-dd-native):not([multiple]):not([size]):not([data-native])';

interface Open { select: HTMLSelectElement; btn: HTMLButtonElement }

let pop: HTMLElement | null = null;
let list: HTMLElement | null = null;
let current: Open | null = null;
let picked = 0;
let typed = '';
let typedTimer = 0;

const items = (): HTMLElement[] => (list ? Array.from(list.querySelectorAll<HTMLElement>('.ui-dd-item')) : []);
const mark = (): void => { items().forEach((item, n) => setClass(item, 'is-picked', n === picked)); };

function close(focus = false): void {
  if (!pop || !current) return;
  const was = current;
  current = null;
  setHidden(pop, true);
  was.btn.setAttribute('aria-expanded', 'false');
  if (focus) was.btn.focus();
}

function choose(v: string): void {
  const was = current;
  close(true);
  if (!was || was.select.value === v) return;
  was.select.value = v;
  was.select.dispatchEvent(new Event('input', { bubbles: true }));
  was.select.dispatchEvent(new Event('change', { bubbles: true }));
}

function popup(): { pop: HTMLElement; list: HTMLElement } {
  if (pop && list) return { pop, list };
  pop = el('<div class="ui-dd-pop" role="listbox" hidden><div class="ui-dd-list"></div></div>');
  list = pop.firstElementChild as HTMLElement;
  (document.getElementById('overlay-root') ?? document.body).append(pop);
  list.addEventListener('click', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLButtonElement>('.ui-dd-item');
    if (item && !item.disabled && item.dataset.value !== undefined) choose(item.dataset.value);
  });
  pop.addEventListener('keydown', (e) => {
    const all = items();
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key === 'Tab') { close(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && all.length) {
      e.preventDefault();
      picked = (picked + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length;
      mark();
      all[picked].focus();
      return;
    }
    if (e.key === 'Enter' || (e.key === ' ' && !typed)) {
      e.preventDefault();
      const v = all[picked]?.dataset.value;
      if (v !== undefined) choose(v);
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && all.length) {
      e.preventDefault();
      window.clearTimeout(typedTimer);
      typed += e.key.toLowerCase();
      typedTimer = window.setTimeout(() => { typed = ''; }, 700);
      const from = typed.length === 1 ? picked + 1 : picked;
      for (let n = 0; n < all.length; n++) {
        const i = (from + n) % all.length;
        if ((all[i].textContent ?? '').trim().toLowerCase().startsWith(typed)) {
          picked = i;
          mark();
          all[i].focus();
          break;
        }
      }
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (current && pop && !pop.contains(e.target as Node) && !current.btn.contains(e.target as Node)) close();
  }, true);
  window.addEventListener('resize', () => close());
  window.addEventListener('blur', () => close());
  return { pop, list };
}

function fill(select: HTMLSelectElement, into: HTMLElement): void {
  const rows: HTMLElement[] = [];
  for (const node of Array.from(select.children)) {
    const group = node instanceof HTMLOptGroupElement ? node : null;
    const options = (group ? Array.from(group.children) : [node]).filter((o): o is HTMLOptionElement => o instanceof HTMLOptionElement);
    if (!options.length) continue;
    if (group) {
      const head = el('<div class="ui-dd-head"></div>');
      head.textContent = group.label;
      rows.push(head);
    }
    for (const o of options) {
      const item = el<HTMLButtonElement>(`<button class="ui-dd-item" type="button" role="option"><span class="ui-dd-text"></span><span class="ui-dd-tick">${icon('check')}</span></button>`);
      (item.firstElementChild as HTMLElement).textContent = o.textContent ?? '';
      item.dataset.value = o.value;
      item.disabled = o.disabled;
      const chosen = o.value === select.value;
      setClass(item, 'is-chosen', chosen);
      item.setAttribute('aria-selected', String(chosen));
      rows.push(item);
    }
  }
  into.replaceChildren(...rows);
}

function open(select: HTMLSelectElement, btn: HTMLButtonElement): void {
  const shared = popup();
  close();
  fill(select, shared.list);
  current = { select, btn };
  picked = Math.max(0, items().findIndex((i) => i.classList.contains('is-chosen')));
  mark();
  const r = btn.getBoundingClientRect();
  shared.pop.style.minWidth = `${Math.round(r.width)}px`;
  shared.pop.style.left = '0px';
  shared.pop.style.top = '0px';
  setHidden(shared.pop, false);
  btn.setAttribute('aria-expanded', 'true');
  const h = shared.pop.offsetHeight;
  const w = shared.pop.offsetWidth;
  shared.pop.style.left = `${Math.round(Math.max(4, Math.min(r.left, window.innerWidth - w - 4)))}px`;
  shared.pop.style.top = `${Math.round(r.bottom + 4 + h <= window.innerHeight - 4 ? r.bottom + 4 : Math.max(4, r.top - 4 - h))}px`;
  const chosen = shared.list.querySelector<HTMLElement>('.is-chosen');
  (chosen ?? items()[0] ?? btn).focus();
  chosen?.scrollIntoView({ block: 'nearest' });
}

/** A native select shown as the family's glass list, after FormVis's dropdown.ts: a button with the chosen label and a
 *  chevron, and one shared list with optgroups as small headings, a tick on the chosen item, arrows, Enter and Escape.
 *  The select stays underneath and stays the truth: a choice sets its value and fires its input and change events, so
 *  the code that owns it is unchanged, and a value or option list set in code shows on the button. */
export function enhanceSelect(select: HTMLSelectElement): void {
  const btn = el<HTMLButtonElement>(`<button class="ui-dd-btn" type="button" aria-haspopup="listbox" aria-expanded="false"><span class="ui-dd-label"></span><span class="ui-dd-chev">${icon('chevronDown')}</span></button>`);
  const labelNode = btn.firstElementChild as HTMLElement;
  btn.setAttribute('aria-label', select.getAttribute('aria-label') ?? '');
  for (const c of Array.from(select.classList)) btn.classList.add(c);
  if (select.title) btn.title = select.title;
  select.classList.add('ui-dd-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.after(btn);

  const label = (): void => {
    setText(labelNode, select.selectedOptions[0]?.textContent ?? '');
    btn.disabled = select.disabled;
  };
  for (const prop of ['value', 'selectedIndex', 'disabled'] as const) {
    const own = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop) as PropertyDescriptor;
    Object.defineProperty(select, prop, { configurable: true, get() { return own.get?.call(select); }, set(v) { own.set?.call(select, v); label(); } });
  }
  new MutationObserver(label).observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
  select.addEventListener('change', label);
  btn.addEventListener('click', () => { if (current?.btn === btn) close(); else open(select, btn); });
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(select, btn); } });
  label();
}

/** Every select in the window, now and as dialogs and panels add theirs. A select can keep the system's menu with
 *  data-native; multiple and list-box selects are left alone. */
export function enhanceAllSelects(root: ParentNode = document): void {
  for (const s of Array.from(root.querySelectorAll<HTMLSelectElement>(SKIP))) enhanceSelect(s);
  new MutationObserver((records) => {
    for (const r of records) for (const node of Array.from(r.addedNodes)) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.matches(SKIP)) enhanceSelect(node as HTMLSelectElement);
      else for (const s of Array.from(node.querySelectorAll<HTMLSelectElement>(SKIP))) enhanceSelect(s);
    }
  }).observe(document.body, { childList: true, subtree: true });
}
