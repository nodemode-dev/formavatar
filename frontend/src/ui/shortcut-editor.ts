import { catalogue } from '../io/catalogue';
import { comboOf, commands, keyCaps, keyLabel, RESERVED } from './commands';
import { Dialog } from './dialogs';
import { el, q, setClass, setHidden, setHtml, setText } from './dom';
import { icon } from './icons';
import { isCustom, keysFor, onKeys, resetKeys, setKeys } from './keymap';

interface Row { id: string; title: string; group: string; node: HTMLElement; cap: HTMLButtonElement; words: string }

const ROW = `<div class="ui-keys-row"><span class="ui-keys-title"></span><button class="ui-keys-cap" type="button"></button><button class="ui-icon-btn ui-keys-reset" type="button" title="Back to the usual key" aria-label="Back to the usual key">${icon('undo')}</button></div>`;
const HEAD = `<div class="ui-keys-bar"><input class="ui-input ui-keys-find" type="search" placeholder="Find a command or a key" spellcheck="false" aria-label="Find a command or a key"><label class="ui-keys-all"><input type="checkbox"> Every command</label></div><p class="ui-note ui-keys-note" aria-live="polite"></p><div class="ui-keys-list"></div>`;

const engineGroup = (name: string): string => {
  const head = name.split('.')[0];
  return `Engine: ${head[0].toUpperCase()}${head.slice(1)}`;
};

class ShortcutEditor extends Dialog {
  private readonly list: HTMLElement;
  private readonly find: HTMLInputElement;
  private readonly every: HTMLInputElement;
  private readonly note: HTMLElement;
  private readonly rows = new Map<string, Row>();
  private readonly groups = new Map<string, HTMLElement>();
  private listening: Row | null = null;

  constructor() {
    super('Keyboard Shortcuts', 'keys');
    this.body.innerHTML = HEAD;
    this.list = q(this.body, '.ui-keys-list');
    this.find = q<HTMLInputElement>(this.body, '.ui-keys-find');
    this.every = q<HTMLInputElement>(this.body, '.ui-keys-all input');
    this.note = q(this.body, '.ui-keys-note');
    this.foot.innerHTML = '<button class="ui-btn" type="button" data-reset-all>Put every key back</button><button class="ui-btn ui-btn-primary" type="button" data-close>Done</button>';
    q(this.foot, '[data-close]').addEventListener('click', () => this.close());
    q(this.foot, '[data-reset-all]').addEventListener('click', () => { resetKeys(); this.say('Every key is back to the usual one.'); });
    this.find.addEventListener('input', () => this.filter());
    this.every.addEventListener('change', () => this.filter());
    this.list.addEventListener('click', (e) => {
      const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-keys-row');
      const row = node?.dataset.id ? this.rows.get(node.dataset.id) : undefined;
      if (!row) return;
      if ((e.target as HTMLElement).closest('.ui-keys-reset')) { row.cap.focus(); resetKeys(row.id); this.say(`${row.title}: back to the usual key.`); return; }
      if ((e.target as HTMLElement).closest('.ui-keys-cap')) this.listen(row);
    });
    this.list.addEventListener('keydown', (e) => this.take(e), true);
    this.list.addEventListener('focusout', (e) => { if (this.listening && e.target === this.listening.cap) this.stop(); });
    onKeys(() => this.paint());
    this.onClose = () => this.stop();
  }

  show(): void {
    this.sync();
    this.paint();
    this.filter();
    this.say('Click a key to change it, then press the new keys. Backspace leaves the command without a key; Escape keeps it.');
    this.open(this.find);
  }

  private say(text: string): void { setText(this.note, text); }

  private sync(): void {
    const wanted: Array<{ id: string; title: string; group: string }> = [
      ...commands.all().map((c) => ({ id: `w:${c.id}`, title: c.title, group: c.group || 'Other' })),
      ...catalogue.all().map((c) => ({ id: `e:${c.name}`, title: c.title, group: engineGroup(c.name) })),
    ];
    for (const w of wanted) {
      if (this.rows.has(w.id)) continue;
      let box = this.groups.get(w.group);
      if (!box) {
        const sec = el('<section class="ui-keys-group"><h3 class="ui-move-head"></h3><div class="ui-keys-rows"></div></section>');
        setText(q(sec, 'h3'), w.group);
        this.list.append(sec);
        box = q(sec, '.ui-keys-rows');
        this.groups.set(w.group, box);
      }
      const node = el(ROW);
      node.dataset.id = w.id;
      setText(q(node, '.ui-keys-title'), w.title);
      box.append(node);
      this.rows.set(w.id, { ...w, node, cap: q<HTMLButtonElement>(node, '.ui-keys-cap'), words: `${w.title} ${w.id}`.toLowerCase() });
    }
  }

  private keysOf(id: string): string | undefined {
    if (id.startsWith('w:')) { const c = commands.get(id.slice(2)); return c ? commands.keysOf(c) : undefined; }
    return keysFor(id);
  }

  private paint(): void {
    for (const row of this.rows.values()) {
      if (row === this.listening) continue;
      const keys = this.keysOf(row.id);
      setHtml(row.cap, keys ? keyCaps(keyLabel(keys)) : '<span class="ui-keys-none">None</span>', keys ?? '');
      row.cap.setAttribute('aria-label', `${row.title}: ${keys ? keyLabel(keys) : 'no key'}. Change`);
      setHidden(q(row.node, '.ui-keys-reset'), !isCustom(row.id));
      row.node.dataset.keyed = keys ? '1' : '';
    }
    this.filter();
  }

  private filter(): void {
    const words = this.find.value.trim().toLowerCase();
    const all = this.every.checked || words.length > 0;
    for (const row of this.rows.values()) {
      const keys = this.keysOf(row.id);
      const hit = !words || row.words.includes(words) || (keys ? keyLabel(keys).toLowerCase().includes(words) : false);
      setHidden(row.node, !(hit && (all || keys || row === this.listening)));
    }
    for (const box of this.groups.values()) {
      const sec = box.parentElement as HTMLElement;
      setHidden(sec, !Array.from(box.children).some((n) => !(n as HTMLElement).hidden));
    }
  }

  private listen(row: Row): void {
    this.stop();
    this.listening = row;
    setClass(row.node, 'is-listening', true);
    delete row.cap.dataset.htmlKey;
    setText(row.cap, 'Press keys');
    row.cap.focus();
  }

  private stop(): void {
    const row = this.listening;
    if (!row) return;
    this.listening = null;
    setClass(row.node, 'is-listening', false);
    this.paint();
  }

  private take(e: KeyboardEvent): void {
    const row = this.listening;
    if (!row || e.target !== row.cap) return;
    if (e.key === 'Tab') { this.stop(); return; }
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') { this.stop(); return; }
    if ((e.key === 'Backspace' || e.key === 'Delete') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      setKeys(row.id, '');
      this.say(`${row.title} has no key now.`);
      this.stop();
      return;
    }
    const combo = comboOf(e);
    if (!combo || ['Meta', 'Control', 'Alt', 'Shift', 'OS'].some((k) => combo.endsWith(`+${k}`) || combo === k)) return;
    if (RESERVED.has(combo)) { this.say(`${keyLabel(combo)} belongs to the system or to text editing; choose another.`); return; }
    const taken = [...this.rows.values()].filter((r) => r.id !== row.id && this.keysOf(r.id) === combo);
    setKeys(row.id, combo, taken.map((r) => r.id));
    this.say(taken.length ? `${row.title}: ${keyLabel(combo)}. Taken from ${taken.map((r) => r.title).join(', ')}, which now has no key.` : `${row.title}: ${keyLabel(combo)}.`);
    this.stop();
  }
}

let editor: ShortcutEditor | null = null;

export function showShortcuts(): void {
  editor ??= new ShortcutEditor();
  editor.show();
}
