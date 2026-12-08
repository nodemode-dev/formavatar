import { api } from '../io/api';
import { clipStore } from '../io/clips';
import { commands } from './commands';
import { Dialog } from './dialogs';
import { el, q, setAttr, setClass, setDisabled, setHidden, setText, setTitle, store, stored } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { runCommand } from './run';

interface Family { id: string; title: string; what: string; running: boolean; ready: boolean }
interface Format { id: string; title: string; alpha: boolean | null; ready: boolean; why: string | null }
interface Formats { family: Family[]; formats: Format[]; folder: string; gpu: { ok: boolean; name?: string; backend?: string; why?: string }; ffmpeg: { found: boolean; version?: string; why?: string } }

const GLYPH: Record<string, string> = { formvfx: 'film', formcut: 'film', mp4: 'film', webm: 'film', mov: 'film', gif: 'image', frames: 'layers', still: 'image', clm: 'file', web: 'globe' };
const USES: Record<string, { clip: boolean; size: boolean; background: boolean; voice: boolean }> = {
  family: { clip: true, size: true, background: true, voice: true },
  video: { clip: true, size: true, background: true, voice: true },
  gif: { clip: true, size: true, background: true, voice: false },
  still: { clip: false, size: true, background: true, voice: false },
  clm: { clip: false, size: false, background: false, voice: false },
  web: { clip: true, size: false, background: false, voice: true },
};
const LINES: Record<string, string> = { frames: 'Numbered stills with alpha, and voice.wav', still: 'The pose as it is now, with alpha', clm: 'For catchlight\'s player and other apps', web: 'A folder to host: the character plays on a page' };
const PRESETS: Record<string, [number, number]> = { portrait: [1080, 1920], square: [1080, 1080], landscape: [1920, 1080] };
const KEY = 'formavatar.export';
const OPTIONS = 'formavatar.exportOptions';
const FAMILY_EVERY_MS = 4000;

const BODY = `<section class="ui-export-family"><h3 class="ui-export-head">Send to a Form app</h3>
<div class="ui-export-cards" role="radiogroup" aria-label="Form apps"></div></section>
<section class="ui-export-files"><h3 class="ui-export-head">Or export a file</h3>
<div class="ui-export-list" role="radiogroup" aria-label="File formats"></div></section>
<section class="ui-export-options">
<label class="ui-export-opt" data-opt="clip"><span>Clip</span><select class="ui-input ui-export-clip" aria-label="Clip"></select></label>
<div class="ui-export-opt" data-opt="clip"><span>Range</span><div class="ui-segmented ui-export-range" role="radiogroup" aria-label="Range"><button type="button" data-range="whole" class="is-active">Whole clip</button><button type="button" data-range="loop">Loop range</button></div></div>
<div class="ui-export-opt" data-opt="size"><span>Size</span><div class="ui-export-size"><div class="ui-segmented ui-export-preset" role="radiogroup" aria-label="Size"><button type="button" data-preset="portrait" class="is-active">Portrait</button><button type="button" data-preset="square">Square</button><button type="button" data-preset="landscape">Landscape</button></div><input class="ui-num ui-export-w" type="number" min="16" max="8192" step="2" value="1080" aria-label="Width in pixels"><span class="ui-export-by">by</span><input class="ui-num ui-export-h" type="number" min="16" max="8192" step="2" value="1920" aria-label="Height in pixels"></div></div>
<div class="ui-export-opt" data-opt="background"><span>Background</span><div class="ui-export-bg"><div class="ui-segmented ui-export-bgmode" role="radiogroup" aria-label="Background"><button type="button" data-bg="transparent" class="is-active">Transparent</button><button type="button" data-bg="colour">Colour</button></div><input class="ui-export-colour" type="color" value="#ffffff" aria-label="Background colour"></div></div>
<label class="ui-export-opt ui-check" data-opt="voice"><input class="ui-export-voice" type="checkbox" checked><span>The voice placed on the clip</span></label>
</section>`;

const FOOT = `<button class="ui-btn ui-btn-ghost ui-export-folder" type="button">${icon('folder')}<span>Exports folder</span></button><span class="ui-note ui-export-where"></span><button class="ui-btn" type="button" data-close>Cancel</button><button class="ui-btn ui-btn-primary ui-export-go" type="button">${icon('export')}<span class="ui-export-go-label">Send to FormVFX</span></button>`;

class ExportDialog extends Dialog {
  private dest = stored(KEY) ?? 'formvfx';
  private info: Formats | null = null;
  private range: 'whole' | 'loop' = 'whole';
  private bg: 'transparent' | 'colour' = 'transparent';
  private poll = 0;
  private asking = false;
  private readonly cards: HTMLElement;
  private readonly list: HTMLElement;
  private readonly clip: HTMLSelectElement;
  private readonly where: HTMLElement;
  private readonly go: HTMLButtonElement;

  constructor() {
    super('Export', 'export');
    this.body.append(...Array.from(el(`<div>${BODY}</div>`).children));
    this.foot.append(...Array.from(el(`<div>${FOOT}</div>`).childNodes));
    this.cards = q(this.body, '.ui-export-cards');
    this.list = q(this.body, '.ui-export-list');
    this.clip = q<HTMLSelectElement>(this.body, '.ui-export-clip');
    this.where = q(this.foot, '.ui-export-where');
    this.go = q<HTMLButtonElement>(this.foot, '.ui-export-go');
    q(this.foot, '[data-close]').addEventListener('click', () => this.close());
    q(this.foot, '.ui-export-folder').addEventListener('click', () => { void runCommand('export.show'); });
    this.go.addEventListener('click', () => { void this.start(); });
    this.frame.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || this.go.disabled) return;
      e.preventDefault();
      void this.start();
    });
    setTitle(this.go, 'Export (Ctrl or Cmd and Enter)');
    this.body.addEventListener('click', (e) => this.click(e.target as HTMLElement));
    this.body.addEventListener('input', (e) => {
      const t = e.target as HTMLElement;
      if (t.classList.contains('ui-export-w') || t.classList.contains('ui-export-h')) this.markPreset(null);
    });
    this.recall();
  }

  private row(id: string, title: string, line: string, card: boolean): HTMLElement {
    const node = el(`<button type="button" role="radio" class="${card ? 'ui-export-card' : 'ui-export-row'}" data-dest="${id}">${icon(GLYPH[id] ?? 'export')}<span class="ui-export-title"></span><span class="ui-export-line"></span></button>`);
    setText(q(node, '.ui-export-title'), title);
    setText(q(node, '.ui-export-line'), line);
    return node;
  }

  private build(f: Formats): void {
    if (!this.cards.childElementCount) {
      for (const a of f.family) this.cards.append(this.row(a.id, a.title, '', true));
      for (const x of f.formats) this.list.append(this.row(x.id, x.title, '', false));
    }
    for (const a of f.family) {
      const node = q(this.cards, `[data-dest="${a.id}"]`);
      setText(q(node, '.ui-export-line'), `${a.what[0].toUpperCase()}${a.what.slice(1)}. ${a.running ? `${a.title} is running and asks you to allow it.` : `${a.title} is not running; the files wait in the exports folder.`}`);
      setClass(node, 'is-running', a.running);
      setDisabled(node as HTMLButtonElement, !a.ready);
    }
    for (const x of f.formats) {
      const node = q<HTMLButtonElement>(this.list, `[data-dest="${x.id}"]`);
      setText(q(node, '.ui-export-line'), x.ready ? (LINES[x.id] ?? (x.alpha ? 'Keeps the alpha' : 'On a background colour')) : (x.why ?? 'Not available here'));
      setDisabled(node, !x.ready);
    }
    const gpu = f.gpu.ok ? `Rendered on ${f.gpu.name ?? 'the GPU'}` : (f.gpu.why ?? 'No GPU answered');
    setText(this.where, gpu);
    setTitle(q(this.foot, '.ui-export-folder'), `Files go to ${f.folder}`);
  }

  private kind(): keyof typeof USES {
    if (this.dest === 'formvfx' || this.dest === 'formcut') return 'family';
    if (this.dest === 'gif' || this.dest === 'still' || this.dest === 'clm' || this.dest === 'web') return this.dest;
    return 'video';
  }

  private paint(): void {
    for (const node of Array.from(this.body.querySelectorAll<HTMLElement>('[data-dest]'))) {
      const on = node.dataset.dest === this.dest;
      setClass(node, 'is-on', on);
      setAttr(node, 'aria-checked', on ? 'true' : 'false');
    }
    const uses = USES[this.kind()];
    for (const opt of Array.from(this.body.querySelectorAll<HTMLElement>('[data-opt]'))) setHidden(opt, !uses[opt.dataset.opt as keyof typeof uses]);
    const opaque = this.dest === 'mp4';
    const transparent = q<HTMLButtonElement>(this.body, '[data-bg="transparent"]');
    setDisabled(transparent, opaque);
    setTitle(transparent, opaque ? 'MP4 has no alpha, so it needs a background colour' : 'No background: the alpha is kept');
    if (opaque && this.bg === 'transparent') this.setBg('colour');
    const family = this.info?.family.find((a) => a.id === this.dest);
    const format = this.info?.formats.find((x) => x.id === this.dest);
    setText(q(this.go, '.ui-export-go-label'), family ? `Send to ${family.title}` : 'Export');
    setDisabled(this.go, !(family?.ready ?? format?.ready ?? false) || (uses.clip && !this.clip.value));
  }

  private setBg(mode: 'transparent' | 'colour'): void {
    this.bg = mode;
    for (const b of Array.from(this.body.querySelectorAll<HTMLElement>('[data-bg]'))) setClass(b, 'is-active', b.dataset.bg === mode);
    setHidden(q(this.body, '.ui-export-colour'), mode !== 'colour');
  }

  private markPreset(name: string | null): void {
    for (const b of Array.from(this.body.querySelectorAll<HTMLElement>('[data-preset]'))) setClass(b, 'is-active', b.dataset.preset === name);
  }

  private click(t: HTMLElement): void {
    const dest = t.closest<HTMLElement>('[data-dest]');
    if (dest?.dataset.dest && !(dest as HTMLButtonElement).disabled) {
      this.dest = dest.dataset.dest;
      store(KEY, this.dest);
      this.paint();
      return;
    }
    const range = t.closest<HTMLElement>('[data-range]')?.dataset.range;
    if (range === 'whole' || range === 'loop') {
      this.range = range;
      for (const b of Array.from(this.body.querySelectorAll<HTMLElement>('[data-range]'))) setClass(b, 'is-active', b.dataset.range === range);
      return;
    }
    const preset = t.closest<HTMLElement>('[data-preset]')?.dataset.preset;
    if (preset && PRESETS[preset]) {
      this.markPreset(preset);
      q<HTMLInputElement>(this.body, '.ui-export-w').value = String(PRESETS[preset][0]);
      q<HTMLInputElement>(this.body, '.ui-export-h').value = String(PRESETS[preset][1]);
      return;
    }
    const bg = t.closest<HTMLButtonElement>('[data-bg]');
    if (bg && !bg.disabled && (bg.dataset.bg === 'transparent' || bg.dataset.bg === 'colour')) this.setBg(bg.dataset.bg);
  }

  private params(): Record<string, unknown> {
    const uses = USES[this.kind()];
    const out: Record<string, unknown> = {};
    if (uses.clip) {
      out.clip = this.clip.value;
      const current = clipStore.view().current;
      if (this.range === 'loop' && current?.name === this.clip.value) { out.first = current.loop[0]; out.last = current.loop[1]; }
    }
    if (uses.size) {
      out.width = Number(q<HTMLInputElement>(this.body, '.ui-export-w').value);
      out.height = Number(q<HTMLInputElement>(this.body, '.ui-export-h').value);
    }
    if (uses.background) out.background = this.bg === 'transparent' ? 'transparent' : q<HTMLInputElement>(this.body, '.ui-export-colour').value;
    if (uses.voice) out.voice = q<HTMLInputElement>(this.body, '.ui-export-voice').checked;
    return out;
  }

  private remember(): void {
    const preset = this.body.querySelector<HTMLElement>('[data-preset].is-active')?.dataset.preset ?? null;
    store(OPTIONS, JSON.stringify({
      range: this.range,
      bg: this.bg,
      colour: q<HTMLInputElement>(this.body, '.ui-export-colour').value,
      width: q<HTMLInputElement>(this.body, '.ui-export-w').value,
      height: q<HTMLInputElement>(this.body, '.ui-export-h').value,
      preset,
      voice: q<HTMLInputElement>(this.body, '.ui-export-voice').checked,
    }));
  }

  private recall(): void {
    let saved: { range?: string; bg?: string; colour?: string; width?: string; height?: string; preset?: string | null; voice?: boolean } = {};
    try { saved = JSON.parse(stored(OPTIONS) ?? '{}') as typeof saved; } catch { saved = {}; }
    if (saved.range === 'whole' || saved.range === 'loop') {
      this.range = saved.range;
      for (const b of Array.from(this.body.querySelectorAll<HTMLElement>('[data-range]'))) setClass(b, 'is-active', b.dataset.range === this.range);
    }
    if (saved.bg === 'transparent' || saved.bg === 'colour') this.bg = saved.bg;
    if (saved.colour && /^#[0-9a-f]{6}$/i.test(saved.colour)) q<HTMLInputElement>(this.body, '.ui-export-colour').value = saved.colour;
    if (saved.width && saved.height) {
      q<HTMLInputElement>(this.body, '.ui-export-w').value = saved.width;
      q<HTMLInputElement>(this.body, '.ui-export-h').value = saved.height;
      this.markPreset(saved.preset ?? null);
    }
    if (typeof saved.voice === 'boolean') q<HTMLInputElement>(this.body, '.ui-export-voice').checked = saved.voice;
  }

  private async start(): Promise<void> {
    const p = this.params();
    const kind = this.kind();
    const name = kind === 'family' ? 'export.send' : kind === 'video' || kind === 'gif' ? (this.dest === 'frames' ? 'export.frames' : 'export.video') : `export.${this.dest}`;
    if (kind === 'family') p.app = this.dest;
    if (name === 'export.video') p.format = this.dest;
    this.remember();
    setDisabled(this.go, true);
    try {
      const reply = (await api.run(name, p)) as { result?: { path?: string; state?: string } };
      const r = reply.result;
      if (r && !r.state && r.path) notice(`Exported to ${r.path}`, 'ok');
      this.close();
    } catch (err) {
      noticeError(err);
    } finally {
      this.paint();
    }
  }

  again(): void {
    if (!this.info || this.isOpen || this.asking) { void this.show(); return; }
    const current = clipStore.view().current?.name;
    if (current && this.clip.value !== current && Array.from(this.clip.options).some((o) => o.value === current)) this.clip.value = current;
    notice(`Exporting again, as before: ${this.dest}.`, 'info');
    void this.start();
  }

  async show(): Promise<void> {
    if (this.isOpen || this.asking) return;
    const view = clipStore.view();
    this.clip.replaceChildren(...view.names.map((n) => new Option(n, n)));
    if (view.current) this.clip.value = view.current.name;
    this.asking = true;
    try {
      this.info = ((await api.run('export.formats')) as { result?: Formats }).result ?? null;
    } catch (err) {
      noticeError(err);
      return;
    } finally {
      this.asking = false;
    }
    if (!this.info) return;
    this.build(this.info);
    const known = [...this.info.family, ...this.info.formats].some((x) => x.id === this.dest);
    if (!known) this.dest = 'formvfx';
    this.setBg(this.bg);
    this.paint();
    this.open(this.body.querySelector<HTMLElement>(`[data-dest="${this.dest}"]`) ?? undefined);
    window.clearInterval(this.poll);
    this.poll = window.setInterval(() => { void this.watchFamily(); }, FAMILY_EVERY_MS);
  }

  private async watchFamily(): Promise<void> {
    if (!this.isOpen || !this.info) return;
    try {
      const running = ((await api.run('export.family')) as { result?: Record<string, boolean> }).result ?? {};
      if (!this.info) return;
      let changed = false;
      for (const a of this.info.family) if (typeof running[a.id] === 'boolean' && running[a.id] !== a.running) { a.running = running[a.id]; changed = true; }
      if (changed) this.build(this.info);
    } catch {
      window.clearInterval(this.poll);
    }
  }

  override close(): void {
    window.clearInterval(this.poll);
    this.poll = 0;
    super.close();
  }
}

let dialog: ExportDialog | null = null;

export function openExport(): void {
  if (!clipStore.view().open) { notice('Open a character first, then export it.', 'info'); return; }
  dialog ??= new ExportDialog();
  void dialog.show();
}

function exportAgain(): void {
  if (!clipStore.view().open) { notice('Open a character first, then export it.', 'info'); return; }
  dialog ??= new ExportDialog();
  dialog.again();
}

commands.add({
  id: 'export.open',
  title: 'Export...',
  summary: 'Send the character to FormVFX or FormCut (the default), or export a video, PNG frames, a still, a .clm file or a web page.',
  icon: 'export',
  group: 'Window',
  keys: 'Mod+E',
  run: openExport,
}, {
  id: 'export.again',
  title: 'Export Again',
  summary: 'Export the current clip once more with the last destination and settings, without the dialog; the first time this run, it opens Export.',
  icon: 'export',
  group: 'Window',
  keys: 'Mod+Shift+E',
  run: exportAgain,
});
