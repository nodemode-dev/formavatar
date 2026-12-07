import { characterStore, type CharacterTab } from '../io/character';
import { onCharacterView } from './character-view';
import { commands } from './commands';
import { Dialog } from './dialogs';
import { el, patchList, q, setAttr, setClass, setText, setTitle } from './dom';
import { icon } from './icons';
import { runCommand } from './run';

const step = (by: number): void => {
  const tabs = characterStore.view().state.tabs ?? [];
  const at = tabs.findIndex((t) => t.active);
  if (tabs.length < 2 || at < 0) return;
  void runCommand('character.switch', { tab: tabs[(at + by + tabs.length) % tabs.length].id });
};
const many = (): boolean => (characterStore.view().state.tabs ?? []).length > 1;

commands.add(
  { id: 'tabs.next', title: 'Next Character', summary: 'Switch to the open character in the next tab.', icon: 'chevronRight', group: 'Window', keys: 'Mod+Alt+ArrowRight', enabled: many, run: () => step(1) },
  { id: 'tabs.previous', title: 'Previous Character', summary: 'Switch to the open character in the previous tab.', icon: 'chevronLeft', group: 'Window', keys: 'Mod+Alt+ArrowLeft', enabled: many, run: () => step(-1) },
);

/** The open characters as document tabs in the character's head, after FormVis's: rounded top corners, the active tab
 *  raised. A tab switches which character every command acts on; its cross closes that character (unsaved edits are
 *  named in the cross's title). Patched by id, so switching moves one class and nothing is rebuilt. */
onCharacterView(({ work }) => {
  const view = work.parentElement as HTMLElement;
  const head = q(view, '.ui-char-head');
  const strip = el('<div class="ui-doc-tabs" role="tablist" aria-label="Open characters"></div>');
  head.prepend(strip);
  setClass(head, 'has-tabs', true);

  strip.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const tab = target.closest<HTMLElement>('.ui-doc-tab');
    const id = tab?.dataset.key;
    if (!id) return;
    if (target.closest('.ui-doc-tab-close')) {
      if (tab.classList.contains('is-unsaved')) ask(id, q(tab, '.ui-doc-tab-label').textContent ?? 'This character');
      else void runCommand('character.close', { tab: id });
      return;
    }
    if (!tab.classList.contains('is-active')) void runCommand('character.switch', { tab: id });
  });
  strip.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const names = Array.from(strip.querySelectorAll<HTMLElement>('.ui-doc-tab-name'));
    const at = names.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    names[(at + (e.key === 'ArrowRight' ? 1 : names.length - 1)) % names.length].focus();
  });

  let asking = '';
  const confirm = new Dialog('Close without saving?', 'confirm');
  const said = el('<p class="ui-note"></p>');
  confirm.body.append(said);
  const keep = el<HTMLButtonElement>('<button class="ui-btn ui-btn-ghost" type="button">Keep it open</button>');
  const drop = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button">Close without saving</button>');
  confirm.foot.append(keep, drop);
  keep.addEventListener('click', () => confirm.close());
  drop.addEventListener('click', () => { confirm.close(); if (asking) void runCommand('character.close', { tab: asking }); });
  const ask = (id: string, name: string): void => {
    asking = id;
    setText(said, `${name} has edits that are not saved. Closing it drops them and its undo history.`);
    confirm.open(keep);
  };

  const paint = (tabs: CharacterTab[]): void => {
    patchList(strip, tabs, {
      key: (t) => t.id,
      create: () => el(`<div class="ui-doc-tab"><button class="ui-doc-tab-name" type="button" role="tab"><span class="ui-doc-tab-label"></span><span class="ui-doc-tab-dot" aria-hidden="true"></span></button><button class="ui-doc-tab-close" type="button">${icon('close')}</button></div>`),
      update: (node, t) => {
        const name = t.project ? t.project.split(/[\\/]/).pop() ?? t.name : t.name;
        setText(q(node, '.ui-doc-tab-label'), name);
        setClass(node, 'is-active', t.active);
        setClass(node, 'is-unsaved', t.unsaved);
        const button = q(node, '.ui-doc-tab-name');
        setAttr(button, 'aria-selected', String(t.active));
        setAttr(button, 'tabindex', t.active ? '0' : '-1');
        setTitle(button, t.unsaved ? `${name}, with unsaved edits` : name);
        const close = q(node, '.ui-doc-tab-close');
        setAttr(close, 'aria-label', `Close ${name}`);
        setTitle(close, t.unsaved ? `Close ${name} without saving its edits` : `Close ${name}`);
      },
    });
  };
  characterStore.onChange(({ state }) => paint(state.tabs ?? []));
  paint(characterStore.view().state.tabs ?? []);
});
