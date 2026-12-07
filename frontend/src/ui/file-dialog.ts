import { call } from '../io/api';
import { Dialog } from './dialogs';
import { el, patchList, q, setClass, setText } from './dom';
import { icon } from './icons';

/** Choosing files, after FormVFX's file-dialog.ts (B19): the system's own Open, Save and folder dialogs in the
 *  desktop app, and in a browser an in-window browser over the engine's /api/fs listing, with places on the left, the
 *  folder's files, Up, a typed path and a name for Save. Every place that took a typed path now asks through this. */

export interface PickOptions {
  title: string;
  mode: 'open' | 'save' | 'folder';
  multiple?: boolean;
  extensions?: string[];
  kind?: string;
  defaultName?: string;
}

interface Entry { name: string; path: string; dir: boolean; size: number; mtime: number }

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
let lastFolder = '';

async function nativePick(o: PickOptions): Promise<string[] | null> {
  const dlg = await import('@tauri-apps/plugin-dialog');
  const filters = o.extensions?.length ? [{ name: o.kind ?? o.extensions.join(', '), extensions: o.extensions }] : undefined;
  if (o.mode === 'save') {
    const p = await dlg.save({ title: o.title, defaultPath: o.defaultName, filters });
    return p ? [p] : null;
  }
  const p = await dlg.open({ title: o.title, multiple: !!o.multiple, directory: o.mode === 'folder', filters });
  if (!p) return null;
  return Array.isArray(p) ? p : [p];
}

export async function pickFiles(o: PickOptions): Promise<string[] | null> {
  if (isTauri()) {
    try {
      return await nativePick(o);
    } catch (e) {
      console.warn('[formavatar] the system dialog failed; using the built-in one', e);
    }
  }
  return browse(o);
}

export async function pickFile(o: PickOptions): Promise<string | null> {
  return (await pickFiles(o))?.[0] ?? null;
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

let dialog: Dialog | null = null;

async function browse(o: PickOptions): Promise<string[] | null> {
  const roots = await call<{ places: Array<{ name: string; path: string }>; home: string; sep: string }>('GET', '/api/fs/roots');
  dialog ??= new Dialog('Choose', 'files');
  const d = dialog;
  d.setTitle(o.title);
  d.body.replaceChildren(el(`<div class="ui-files">
    <nav class="ui-files-places" aria-label="Places"></nav>
    <div class="ui-files-main">
      <div class="ui-files-bar"><button class="ui-icon-btn" type="button" data-up title="Up one folder" aria-label="Up one folder">${icon('chevronUp')}</button><input class="ui-input ui-files-path" spellcheck="false" aria-label="Folder"></div>
      <div class="ui-files-list" role="listbox" aria-label="Files"></div>
      <div class="ui-files-foot"><input class="ui-input ui-files-name" placeholder="File name" spellcheck="false" aria-label="File name"></div>
    </div>
  </div>`));
  const body = d.body;
  const places = q(body, '.ui-files-places');
  const list = q(body, '.ui-files-list');
  const pathInput = q<HTMLInputElement>(body, '.ui-files-path');
  const nameInput = q<HTMLInputElement>(body, '.ui-files-name');
  q(body, '.ui-files-foot').hidden = o.mode !== 'save';
  nameInput.value = o.defaultName || '';
  for (const p of roots.places) {
    const b = el<HTMLButtonElement>(`<button class="ui-files-place" type="button">${icon('folder')}<span class="ui-files-place-name"></span></button>`);
    setText(q(b, '.ui-files-place-name'), p.name);
    b.title = p.path;
    b.addEventListener('click', () => void go(p.path));
    places.appendChild(b);
  }
  let current = '';
  let parent: string | null = null;
  const selected = new Set<string>();
  const exts = (o.extensions || []).map((e) => e.toLowerCase());
  const accepts = (e: Entry): boolean => e.dir || !exts.length || exts.some((x) => e.name.toLowerCase().endsWith('.' + x));

  async function go(path: string): Promise<void> {
    try {
      const r = await call<{ path: string; parent: string | null; entries: Entry[] }>('GET', `/api/fs/list?path=${encodeURIComponent(path)}`);
      current = r.path;
      lastFolder = current;
      parent = r.parent;
      pathInput.value = current;
      selected.clear();
      const entries = r.entries.filter(accepts).filter((e) => o.mode !== 'folder' || e.dir);
      patchList(list, entries, {
        key: (e) => e.path,
        create: (e) => {
          const row = el(`<div class="ui-files-row" role="option"><span class="ui-files-ic"></span><span class="ui-files-n"></span><span class="ui-files-s"></span></div>`);
          row.addEventListener('click', (ev) => pick(e, row, ev.shiftKey || ev.metaKey || ev.ctrlKey));
          row.addEventListener('dblclick', () => (e.dir ? void go(e.path) : finishWith([e.path])));
          return row;
        },
        update: (row, e) => {
          const glyph = e.dir ? 'folder' : 'file';
          const ic = q(row, '.ui-files-ic');
          if (ic.dataset.glyph !== glyph) { ic.dataset.glyph = glyph; ic.innerHTML = icon(glyph); }
          setText(q(row, '.ui-files-n'), e.name);
          setText(q(row, '.ui-files-s'), e.dir ? '' : fmtSize(e.size));
          setClass(row, 'is-dir', e.dir);
          setClass(row, 'is-selected', false);
        },
      });
    } catch (e) {
      list.replaceChildren(el(`<p class="ui-note"></p>`));
      setText(list.firstElementChild, `Cannot open ${path}: ${(e as Error).message}`);
    }
  }

  function pick(e: Entry, row: HTMLElement, add: boolean): void {
    if (!add || !o.multiple) {
      selected.clear();
      for (const r of Array.from(list.children)) setClass(r, 'is-selected', false);
    }
    if (e.dir && o.mode !== 'folder') {
      setClass(row, 'is-selected', true);
      return;
    }
    selected.add(e.path);
    setClass(row, 'is-selected', true);
    if (o.mode === 'save' && !e.dir) nameInput.value = e.name;
  }

  let resolveFn: ((v: string[] | null) => void) | null = null;
  function finishWith(v: string[] | null): void {
    const r = resolveFn;
    resolveFn = null;
    if (d.isOpen) d.close();
    r?.(v);
  }
  q(body, '[data-up]').addEventListener('click', () => { if (parent) void go(parent); });
  pathInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') void go(pathInput.value); });
  d.onClose = () => finishWith(null);
  const cancel = el<HTMLButtonElement>('<button class="ui-btn ui-btn-ghost" type="button">Cancel</button>');
  const ok = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${o.mode === 'save' ? 'Save' : o.mode === 'folder' ? 'Choose' : 'Open'}</button>`);
  d.foot.replaceChildren(cancel, ok);
  cancel.addEventListener('click', () => finishWith(null));
  ok.addEventListener('click', () => {
    if (o.mode === 'save') {
      let name = nameInput.value.trim();
      if (!name) { nameInput.focus(); return; }
      if (exts.length && !exts.some((x) => name.toLowerCase().endsWith('.' + x))) name += '.' + exts[0];
      finishWith([`${current}${roots.sep}${name}`.replace(/[\\/]+/g, roots.sep)]);
    } else if (o.mode === 'folder') finishWith([selected.size ? [...selected][0] : current]);
    else if (selected.size) finishWith([...selected]);
  });
  await go(lastFolder || roots.places.find((p) => p.name === 'Documents')?.path || roots.home);
  return new Promise((resolve) => {
    resolveFn = resolve;
    d.open(o.mode === 'save' ? nameInput : undefined);
  });
}
