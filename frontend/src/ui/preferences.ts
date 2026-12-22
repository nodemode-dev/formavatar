import { openOutsideAgents } from '../dock-outside';
import { api } from '../io/api';
import { live } from '../io/live';
import { onAndroid } from './android';
import { commands } from './commands';
import { onEntry, setEntry } from './desktop-entry';
import { Dialog } from './dialogs';
import { el, q, setAttr, setClass, setHidden, setText, setTitle, store, stored } from './dom';
import { icon } from './icons';
import { noticeError } from './notice';
import { PROVIDERS_BODY, mountProviders } from './providers-prefs';
import { runCommand } from './run';
import { showShortcuts } from './shortcut-editor';
import { linuxSetting, useDesktopTitlebar, watchTitlebar } from './titlebar';
import { FAMILY_THEMES, MORE_LOOKS, THEMES, currentChoice, onTheme, setAccent, setIntensity, setProfile } from './themes';
import { UI_SCALE_EVENT, UI_SCALE_PRESETS, readScale, setScale } from './ui-scale';

interface Prefs { rendering: string; lip_sync: string; wheel?: string; data_folder: string; data_folder_source: string; network: string }
interface Section { name: string; glyph: string; body: string }

const RENDERING: Record<string, string> = { auto: 'Automatic (WebGPU, else WebGL2)', webgpu: 'WebGPU', webgl2: 'WebGL2' };
export const PANELS_RESET = 'formavatar-panels-reset';
const LIP_SYNC: Record<string, string> = { fitted: 'Fitted (the default)', formants: 'Formants (by rule)' };
const SOURCE: Record<string, string> = { default: 'The usual place for app data on this computer.', portable: 'Beside the app, as a portable install keeps it.', override: 'Chosen by the FORMAVATAR_DATA_DIR setting.' };
const RAIL_KEY = 'formavatar.prefsRailCollapsed';
const SPOT_KEY = 'formavatar.dialogSpots';
const ACCENTS: [string, string][] = [['#ff52a8', 'FormAvatar pink'], ['#f97316', 'Form orange'], ['#f59e0b', 'Amber'], ['#22c55e', 'Green'], ['#14b8a6', 'Teal'], ['#3b82f6', 'Blue'], ['#8b5cf6', 'Violet'], ['#ec4899', 'Pink'], ['#ef4444', 'Red']];

const group = (label: string, inner: string): string => `<section class="ui-prefs-group"><h3 class="ui-prefs-label">${label}</h3>${inner}</section>`;

const SECTIONS: Section[] = [
  { name: 'Appearance', glyph: 'sun', body: group('Appearance', '<div class="ui-prefs-swatches" role="radiogroup" aria-label="Appearance"></div><p class="ui-note">The Form family\'s 26 appearances, the same in every Form app, then more looks. Kept on this computer for the next start.</p>') + group('Accent', '<div class="ui-prefs-accents" role="radiogroup" aria-label="Accent colour"></div><label class="ui-prefs-row"><span>Accent strength</span><input class="ui-range ui-prefs-intensity" type="range" min="0" max="150" step="5" aria-label="Accent strength"></label>') + group('Interface size', `<div class="ui-segmented ui-prefs-scale" role="radiogroup" aria-label="Interface size">${UI_SCALE_PRESETS.map((v) => `<button type="button" role="radio" aria-checked="false" data-scale="${v}">${Math.round(v * 100)}%</button>`).join('')}</div><label class="ui-prefs-row"><span>Custom size, 50 to 200%</span><input class="ui-num ui-prefs-scale-num" type="number" min="50" max="200" step="5" aria-label="Custom interface size in percent"></label><p class="ui-note">The size of every panel, menu and word in the window, kept on this computer. View has Interface Zoom In, Zoom Out and Actual Size; Ctrl or Cmd with = - 0 stay with the Stage's own zoom.</p>`) + group('Panels', '<div class="ui-prefs-row"><span>The side column\'s order, folding and sizes</span><button class="ui-btn ui-prefs-panels" type="button">Put the panels back</button></div><p class="ui-note">Pose above Layers, the tabs in their first order, the column unfolded and split as it first was.</p>') + '<section class="ui-prefs-group ui-prefs-titlebar-group" hidden><h3 class="ui-prefs-label">Titlebar</h3><label class="ui-prefs-row"><span>Use the desktop\'s titlebar</span><input class="ui-prefs-check ui-prefs-titlebar" type="checkbox"></label><p class="ui-note">Off, FormAvatar draws its own titlebar with the menus in it, the same on every Linux desktop. On, your desktop draws the titlebar and its buttons, and the menus sit in a row of their own under it. Kept on this computer; the window is built this way at the next start too.</p></section>' + '<section class="ui-prefs-group ui-prefs-entry-group" hidden><h3 class="ui-prefs-label">Applications menu</h3><label class="ui-prefs-row"><span>Add to the applications menu (AppImage)</span><input class="ui-prefs-check ui-prefs-entry" type="checkbox"></label><p class="ui-note">The AppImage puts FormAvatar, with its icon, in your desktop\'s applications menu and keeps the entry pointing at the file when it moves. Off removes the entry.</p></section>' },
  { name: 'Rendering', glyph: 'layers', body: group('Renderer', '<label class="ui-prefs-row"><span>Draw the character with</span><select class="ui-input ui-prefs-rendering" aria-label="Renderer"></select></label><p class="ui-note">The Stage chooses for itself today: WebGPU where this computer has it, else WebGL2. Your choice is kept and will apply once the character runtime lets FormAvatar choose.</p>') },
  { name: 'Navigation', glyph: 'hand', body: group('The Stage', '<label class="ui-prefs-row"><span>The mouse wheel</span><select class="ui-input ui-prefs-wheel" aria-label="The mouse wheel"><option value="pan">Pans (Ctrl or Cmd with it zooms)</option><option value="zoom">Zooms (Shift with it pans)</option></select></label><p class="ui-note">As in FormVis. On a trackpad two fingers always pan and a pinch always zooms. Space or the middle button, dragged, pans; Ctrl or Cmd with Space, dragged up or down, zooms. Mod+= and Mod+- zoom, Mod+0 fits, Mod+1 is 100%.</p>') },
  { name: 'Keyboard', glyph: 'key', body: group('Shortcuts', '<div class="ui-prefs-row"><span>Every command\'s keys, window and engine alike</span><button class="ui-btn ui-prefs-keys" type="button">Change shortcuts</button></div><p class="ui-note">Find a command, press its new keys, or clear them. Kept on this computer; the menus and the macOS menu bar show what you choose.</p>') },
  { name: 'Voice', glyph: 'voice', body: group('Speak with', '<label class="ui-prefs-row"><span>Voice</span><select class="ui-input ui-prefs-voice-engine" aria-label="Speak with"><option value="local">The local voice (Kokoro on this computer)</option><option value="server">A voice server on this computer</option></select></label>') + group('Local voice', '<div class="ui-prefs-row"><span class="ui-prefs-local-state">Asking...</span><button class="ui-btn ui-prefs-local-install" type="button" hidden>Install</button></div><div class="ui-prefs-local-bar" hidden><span class="ui-prefs-local-fill"></span></div><div class="ui-prefs-row"><span>Its files, in the data folder</span><button class="ui-btn ui-btn-ghost ui-prefs-local-remove" type="button" disabled>Remove</button></div><p class="ui-note">Kokoro-82M, the same voice FormCut uses, runs on this computer with no server and no account. Installing downloads its two model files once (about 350 MB from GitHub, each checked against its pinned checksum) and kokoro-onnx into a voice runtime beside your data, made from a Python 3.10 to 3.13 on this computer, or from a standalone Python 3.12 it fetches when there is none. Its phonemizer, eSpeak NG, is GPL-3.0, so it stays in that runtime and is never part of the app.</p>') + group('Voice server', '<label class="ui-prefs-row"><span>Server on this computer</span><input class="ui-input ui-prefs-voice" data-voice="server" type="text" spellcheck="false" aria-label="Voice server address"></label><label class="ui-prefs-row"><span>Model</span><input class="ui-input ui-prefs-voice" data-voice="model" type="text" spellcheck="false" aria-label="Voice model"></label><label class="ui-prefs-row"><span>Voice</span><input class="ui-input ui-prefs-voice" data-voice="voice" type="text" spellcheck="false" aria-label="Voice name"></label><div class="ui-prefs-row"><button class="ui-btn ui-btn-ghost ui-prefs-voice-test" type="button">Test the server</button><span class="ui-note ui-prefs-voice-said" aria-live="polite"></span></div><p class="ui-note">With A voice server chosen above, Speak asks an OpenAI-compatible speech server on this computer, such as FormMorpheus\'s voice or Kokoro-FastAPI, for each line. Takes from FormMorpheus or any recorder come in as WAV under Voice, Import.</p>') + group('Lip sync', '<label class="ui-prefs-row"><span>Read the voice with</span><select class="ui-input ui-prefs-lipsync" aria-label="Lip-sync reader"></select></label><p class="ui-note">How a voice becomes mouth shapes, in Bake and on the Stage. Fitted is catchlight\'s default, a small network fitted to synthesized speech. Formants reads the vowels by rule, with no fitted data. Bake again after changing it.</p>') },
  { name: 'Export', glyph: 'export', body: group('Export', '<div class="ui-prefs-row"><span>Renders on</span><span class="ui-note ui-prefs-gpu">Asking...</span></div><div class="ui-prefs-row"><span>Encodes video with</span><span class="ui-note ui-prefs-ffmpeg">Asking...</span></div><div class="ui-prefs-row"><span>Exports folder</span><button class="ui-btn ui-btn-ghost ui-prefs-exports" type="button">Show</button></div><p class="ui-note">Frames are drawn by the GPU on this computer. Video uses an FFmpeg already installed (or FORMAVATAR_FFMPEG); FormAvatar never downloads one. FormVFX and FormCut come first in Export.</p>') },
  { name: 'Agents', glyph: 'agent', body: group('Outside agents', '<p class="ui-note">Whether agents outside this window, such as Claude Code, Codex, OpenCode, Grok Build, Cursor or Antigravity in a terminal, may change your character without asking.</p><button class="ui-btn ui-prefs-agents" type="button">Outside agents...</button>') + '<section class="ui-prefs-group ui-prefs-tour-group"><h3 class="ui-prefs-label">Agent dock</h3><div class="ui-prefs-row"><span>Agent dock tour</span><button class="ui-btn ui-prefs-tour" type="button">Show agent dock tour again</button></div><p class="ui-note ui-prefs-tour-note" role="status"></p></section>' },
  { name: 'Providers', glyph: 'globe', body: `<div class="ui-prefs-providers">${PROVIDERS_BODY}</div>` },
  { name: 'Data folder', glyph: 'folder', body: group('Where FormAvatar keeps its data', '<p class="ui-prefs-path"></p><p class="ui-note ui-prefs-source"></p>') },
  { name: 'Network', glyph: 'offline', body: group('What FormAvatar sends', '<p class="ui-note ui-prefs-network">FormAvatar sends nothing over the network.</p>') },
];

class Preferences extends Dialog {
  private readonly nav = el('<div class="ui-prefs-nav" role="tablist" aria-label="Preferences sections" aria-orientation="vertical"></div>');
  private readonly pages = el('<div class="ui-prefs-pages"></div>');
  private readonly rail = el('<div class="ui-prefs-rail"></div>');
  private readonly port = el('<span class="ui-prefs-port" aria-hidden="true"></span>');
  private readonly shade: SVGPathElement;
  private readonly line: SVGPathElement;
  private readonly sections = new Map<string, HTMLElement>();
  private readonly rendering: HTMLSelectElement;
  private readonly lipSync: HTMLSelectElement;
  private readonly swatches: HTMLButtonElement[] = [];
  private readonly accents: HTMLButtonElement[] = [];
  private readonly intensity: HTMLInputElement;
  private current = '';
  private wireRaf = 0;
  private spyRaf = 0;
  private spyMuted = 0;
  private wireD = '';
  private portY = -1;
  private offset = { x: 0, y: 0 };

  constructor() {
    super('Preferences', 'prefs');
    q(this.frame, '.ui-dialog-head').prepend(el(`<span class="ui-prefs-headicon">${icon('settings')}</span>`));
    for (const s of SECTIONS) this.add(s);
    this.body.append(this.pages);
    const fold = el<HTMLButtonElement>(`<button class="ui-prefs-fold" type="button">${icon('chevronLeft')}</button>`);
    let collapsed = stored(RAIL_KEY) === '1';
    const paintRail = (): void => {
      setClass(this.frame, 'is-rail-collapsed', collapsed);
      fold.title = collapsed ? 'Show the section names' : 'Show icons only';
      setAttr(fold, 'aria-label', fold.title);
      setAttr(fold, 'aria-expanded', String(!collapsed));
    };
    fold.addEventListener('click', () => { collapsed = !collapsed; store(RAIL_KEY, collapsed ? '1' : '0'); paintRail(); this.queueWire(); });
    paintRail();
    this.rail.append(this.nav, fold);
    const wire = el(`<svg class="ui-prefs-wire" aria-hidden="true"><path class="ui-prefs-wire-shade"></path><path class="ui-prefs-wire-line"></path></svg>`);
    this.shade = q<SVGPathElement>(wire, '.ui-prefs-wire-shade');
    this.line = q<SVGPathElement>(wire, '.ui-prefs-wire-line');
    this.frame.append(this.rail, wire, this.port);

    this.rendering = q<HTMLSelectElement>(this.pages, '.ui-prefs-rendering');
    for (const [value, label] of Object.entries(RENDERING)) this.rendering.append(new Option(label, value));
    this.rendering.addEventListener('change', () => {
      api.run('prefs.rendering', { choice: this.rendering.value }).catch((err: unknown) => { noticeError(err); void this.load(); });
    });
    q(this.pages, '.ui-prefs-panels').addEventListener('click', () => { window.dispatchEvent(new CustomEvent(PANELS_RESET)); });
    q(this.pages, '.ui-prefs-keys').addEventListener('click', () => { this.close(); showShortcuts(); });
    this.lipSync = q<HTMLSelectElement>(this.pages, '.ui-prefs-lipsync');
    for (const [value, label] of Object.entries(LIP_SYNC)) this.lipSync.append(new Option(label, value));
    this.lipSync.addEventListener('change', () => {
      api.run('prefs.lip_sync', { reader: this.lipSync.value }).catch((err: unknown) => { noticeError(err); void this.load(); });
    });
    const swatches = q(this.pages, '.ui-prefs-swatches');
    for (const id of [...FAMILY_THEMES, ...MORE_LOOKS]) {
      const profile = THEMES[id];
      if (!profile) continue;
      if (id === MORE_LOOKS[0]) swatches.append(el('<h4 class="ui-prefs-more">More looks</h4>'));
      const b = el<HTMLButtonElement>('<button class="ui-prefs-swatch" type="button" role="radio" aria-checked="false"><span class="ui-prefs-swatch-chip"></span><span class="ui-prefs-swatch-name"></span></button>');
      b.dataset.profile = id;
      b.style.setProperty('--sw-bg', profile.vars['--bg-secondary'] ?? '');
      b.style.setProperty('--sw-line', profile.vars['--border-light'] ?? '');
      b.style.setProperty('--sw-ink', profile.vars['--text-primary'] ?? '');
      setText(q(b, '.ui-prefs-swatch-name'), profile.label);
      b.addEventListener('click', () => setProfile(id));
      swatches.append(b);
      this.swatches.push(b);
    }
    const accents = q(this.pages, '.ui-prefs-accents');
    for (const [hex, label] of ACCENTS) {
      const b = el<HTMLButtonElement>('<button class="ui-prefs-accent" type="button" role="radio" aria-checked="false"></button>');
      b.dataset.accent = hex;
      b.title = label;
      setAttr(b, 'aria-label', label);
      b.style.setProperty('--sw-accent', hex);
      b.addEventListener('click', () => setAccent(hex));
      accents.append(b);
      this.accents.push(b);
    }
    this.intensity = q<HTMLInputElement>(this.pages, '.ui-prefs-intensity');
    this.intensity.addEventListener('input', () => setIntensity(Number(this.intensity.value) / 100));
    onTheme(() => this.paintTheme());
    q(this.pages, '.ui-prefs-agents').addEventListener('click', () => { this.close(); openOutsideAgents(); });
    setHidden(q(this.pages, '.ui-prefs-tour-group'), onAndroid());
    q(this.pages, '.ui-prefs-tour').addEventListener('click', () => {
      const open = document.documentElement.getAttribute('data-ft-dock') === 'open';
      if (open) this.close();
      commands.run('dock.tour');
      if (!open) setText(q(this.pages, '.ui-prefs-tour-note'), 'The tour starts the next time you open the agent dock.');
    });
    const done = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button">Done</button>');
    done.addEventListener('click', () => this.close());
    this.foot.append(done);
    this.bindMove();
    this.nav.addEventListener('keydown', (e) => this.railKey(e));
    this.scrim.addEventListener('keydown', (e) => this.keepInside(e));
    this.onClose = () => this.openers(false);
    mountProviders(q(this.pages, '.ui-prefs-providers'));
    const desktopBar = q<HTMLInputElement>(this.pages, '.ui-prefs-titlebar');
    watchTitlebar((mode) => {
      setHidden(q(this.pages, '.ui-prefs-titlebar-group'), !linuxSetting());
      if (desktopBar.checked !== (mode === 'desktop')) desktopBar.checked = mode === 'desktop';
    });
    desktopBar.addEventListener('change', () => { useDesktopTitlebar(desktopBar.checked).catch(noticeError); });
    const scaleNum = q<HTMLInputElement>(this.pages, '.ui-prefs-scale-num');
    const scaleButtons = Array.from(this.pages.querySelectorAll<HTMLButtonElement>('.ui-prefs-scale > button'));
    const paintScale = (scale: number): void => {
      for (const b of scaleButtons) {
        const on = Number(b.dataset.scale) === scale;
        setClass(b, 'is-active', on);
        setAttr(b, 'aria-checked', String(on));
      }
      const pct = String(Math.round(scale * 100));
      if (document.activeElement !== scaleNum && scaleNum.value !== pct) scaleNum.value = pct;
    };
    for (const b of scaleButtons) b.addEventListener('click', () => { setScale(Number(b.dataset.scale)).catch(noticeError); });
    scaleNum.addEventListener('change', () => {
      const n = Number(scaleNum.value);
      if (Number.isFinite(n) && scaleNum.value !== '') setScale(n / 100).catch(noticeError);
      else paintScale(readScale());
    });
    document.addEventListener(UI_SCALE_EVENT, () => paintScale(readScale()));
    paintScale(readScale());
    const entry = q<HTMLInputElement>(this.pages, '.ui-prefs-entry');
    entry.addEventListener('change', () => { void setEntry(entry.checked); });
    onEntry((s) => {
      setHidden(q(this.pages, '.ui-prefs-entry-group'), !s.appimage);
      if (entry.checked !== s.enabled) entry.checked = s.enabled;
    });

    this.pages.addEventListener('scroll', () => this.queueSpy(), { passive: true });
    new ResizeObserver(() => this.queueWire()).observe(this.frame);
    window.addEventListener('resize', () => this.queueWire());
    this.mark(SECTIONS[0]?.name ?? '');
  }

  private openers(on: boolean): void {
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-prefs-open]'))) setAttr(b, 'aria-expanded', String(on));
  }

  private bindMove(): void {
    const head = q(this.frame, '.ui-dialog-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button, input, label'))) return;
      const at = { ...this.offset };
      head.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent): void => this.moveTo(at.x + ev.clientX - e.clientX, at.y + ev.clientY - e.clientY);
      const up = (): void => {
        head.removeEventListener('pointermove', move);
        head.removeEventListener('pointerup', up);
        head.removeEventListener('pointercancel', up);
        store(SPOT_KEY, JSON.stringify(this.offset));
      };
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
      head.addEventListener('pointercancel', up);
    });
  }

  private moveTo(x: number, y: number): void {
    const r = this.frame.getBoundingClientRect();
    if (!r.width) return;
    const left = r.left - this.offset.x;
    const top = r.top - this.offset.y;
    const nx = Math.min(Math.max(x, 48 - r.width - left), window.innerWidth - 48 - left);
    const ny = Math.min(Math.max(y, -top), window.innerHeight - 44 - top);
    this.offset = { x: nx, y: ny };
    this.frame.style.translate = nx || ny ? `${nx}px ${ny}px` : '';
  }

  private toSpot(): void {
    let kept: { x?: unknown; y?: unknown } = {};
    try { kept = JSON.parse(stored(SPOT_KEY) ?? '{}') as typeof kept; } catch { kept = {}; }
    this.offset = { x: 0, y: 0 };
    this.frame.style.translate = '';
    if (typeof kept.x === 'number' && typeof kept.y === 'number') this.moveTo(kept.x, kept.y);
  }

  private railKey(e: KeyboardEvent): void {
    const names = Array.from(this.sections.keys());
    const at = names.indexOf(this.current);
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? names.length - 1 : null;
    if (to === null || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    this.go(names[(to + names.length) % names.length] ?? '');
    this.nav.querySelector<HTMLElement>('.ui-prefs-railtab.is-active')?.focus({ preventScroll: true });
  }

  private keepInside(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === ',') { e.preventDefault(); this.close(); return; }
    if (e.key !== 'Tab') return;
    const stops = Array.from(this.frame.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'))
      .filter((n) => n.tabIndex >= 0 && !(n as HTMLButtonElement).disabled && n.offsetParent !== null);
    const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
    if (!edge || (document.activeElement !== edge && document.activeElement !== this.frame)) return;
    e.preventDefault();
    (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  }

  private add(s: Section): void {
    const tab = el<HTMLButtonElement>(`<button class="ui-prefs-railtab" type="button" role="tab" aria-selected="false"><span class="ui-prefs-tabicon">${icon(s.glyph)}</span><span class="ui-prefs-tablabel"></span></button>`);
    tab.dataset.section = s.name;
    tab.title = s.name;
    setText(q(tab, '.ui-prefs-tablabel'), s.name);
    tab.addEventListener('click', () => this.go(s.name));
    this.nav.append(tab);
    const page = el(`<section class="ui-prefs-sec" role="tabpanel" aria-label="${s.name}"><button class="ui-prefs-sechead" type="button" aria-expanded="true"><span class="ui-prefs-secicon">${icon(s.glyph)}</span><span class="ui-prefs-seclabel"></span><span class="ui-prefs-chev">${icon('chevronDown')}</span></button><div class="ui-prefs-secbody">${s.body}</div></section>`);
    page.dataset.section = s.name;
    setText(q(page, '.ui-prefs-seclabel'), s.name);
    q(page, '.ui-prefs-sechead').addEventListener('click', () => this.fold(s.name));
    this.pages.append(page);
    this.sections.set(s.name, page);
  }

  go(name: string): void {
    const sec = this.sections.get(name);
    if (!sec) return;
    if (sec.classList.contains('is-folded')) this.fold(name);
    this.mark(name);
    const top = sec.getBoundingClientRect().top - this.pages.getBoundingClientRect().top + this.pages.scrollTop - 12;
    this.spyMuted = performance.now() + 700;
    this.pages.scrollTo({ top, behavior: 'smooth' });
  }

  private mark(name: string): void {
    if (this.current === name) return;
    this.current = name;
    for (const [n, page] of this.sections) setClass(page, 'is-current', n === name);
    for (const tab of Array.from(this.nav.children) as HTMLElement[]) {
      const on = tab.dataset.section === name;
      setClass(tab, 'is-active', on);
      setAttr(tab, 'aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    this.queueWire();
  }

  private fold(name: string): void {
    const sec = this.sections.get(name);
    if (!sec) return;
    const folded = !sec.classList.contains('is-folded');
    setClass(sec, 'is-folded', folded);
    setHidden(q(sec, '.ui-prefs-secbody'), folded);
    setAttr(q(sec, '.ui-prefs-sechead'), 'aria-expanded', String(!folded));
    this.queueWire();
    this.queueSpy();
  }

  private queueSpy(): void {
    if (this.spyRaf) return;
    this.spyRaf = requestAnimationFrame(() => {
      this.spyRaf = 0;
      const pages = this.pages;
      if (!pages.clientHeight || performance.now() < this.spyMuted) return;
      const edge = pages.getBoundingClientRect().top + 24;
      const names = Array.from(this.sections.keys());
      let best = '';
      let bestD = Infinity;
      if (pages.scrollHeight > pages.clientHeight + 4 && pages.scrollTop + pages.clientHeight >= pages.scrollHeight - 2) best = names[names.length - 1] ?? '';
      else for (const [n, sec] of this.sections) {
        const top = sec.getBoundingClientRect().top;
        const d = top <= edge ? edge - top : top - edge + 100000;
        if (d < bestD) { bestD = d; best = n; }
      }
      if (best) this.mark(best);
    });
  }

  private queueWire(): void {
    if (this.wireRaf) return;
    this.wireRaf = requestAnimationFrame(() => { this.wireRaf = 0; this.drawWire(); });
  }

  private drawWire(): void {
    if (!this.isOpen) return;
    const F = this.frame.getBoundingClientRect();
    const tab = this.nav.querySelector<HTMLElement>('.ui-prefs-railtab.is-active');
    const head = this.frame.querySelector<HTMLElement>('.ui-dialog-head');
    if (!F.width || !tab || !head) return;
    const N = this.nav.getBoundingClientRect();
    let T = tab.getBoundingClientRect();
    if (T.top < N.top || T.bottom > N.bottom) {
      this.nav.scrollTop += T.top < N.top ? T.top - N.top - 6 : T.bottom - N.bottom + 6;
      T = tab.getBoundingClientRect();
    }
    const R = this.rail.getBoundingClientRect();
    const H = head.getBoundingClientRect();
    const portY = Math.round(H.bottom - F.top);
    const sx = Math.round(T.right - F.left);
    const ty = Math.round(T.top - F.top + T.height / 2);
    const rr = R.right - F.left;
    const trunk = Math.round(rr - rr * 0.45);
    const dy = portY - ty;
    const r = 10;
    const dir = dy > 0 ? 1 : -1;
    const d = Math.abs(dy) < 2 * r
      ? `M ${sx} ${ty} H ${trunk} V ${portY} H -7`
      : `M ${sx} ${ty} H ${trunk - r} a ${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${r} ${dir * r} V ${portY - dir * r} a ${r} ${r} 0 0 ${dir > 0 ? 0 : 1} ${r} ${dir * r} H -7`;
    if (d !== this.wireD) { this.wireD = d; this.shade.setAttribute('d', d); this.line.setAttribute('d', d); }
    if (portY !== this.portY) { this.portY = portY; this.port.style.transform = `translateY(${portY}px)`; }
  }

  private paintTheme(): void {
    const choice = currentChoice();
    for (const b of this.swatches) {
      const on = b.dataset.profile === choice.theme;
      setClass(b, 'is-active', on);
      setAttr(b, 'aria-checked', String(on));
    }
    for (const b of this.accents) {
      const on = b.dataset.accent?.toLowerCase() === choice.accentColor.toLowerCase();
      setClass(b, 'is-active', on);
      setAttr(b, 'aria-checked', String(on));
    }
    const value = String(Math.round((choice.intensity ?? 1) * 100));
    if (this.intensity.value !== value) this.intensity.value = value;
    this.intensity.style.setProperty('--fill', `${(Number(value) / 150) * 100}%`);
  }

  private async load(): Promise<void> {
    const reply = (await api.run('prefs.read')) as { result?: Prefs };
    const p = reply.result;
    if (!p) return;
    this.rendering.value = p.rendering;
    this.lipSync.value = p.lip_sync;
    const wheel = q<HTMLSelectElement>(this.pages, '.ui-prefs-wheel');
    wheel.value = p.wheel === 'zoom' ? 'zoom' : 'pan';
    if (!wheel.dataset.bound) {
      wheel.dataset.bound = '1';
      wheel.addEventListener('change', () => { api.run('prefs.wheel', { wheel: wheel.value }).catch((err: unknown) => { noticeError(err); void this.load(); }); });
    }
    setText(q(this.pages, '.ui-prefs-path'), p.data_folder);
    setText(q(this.pages, '.ui-prefs-source'), SOURCE[p.data_folder_source] ?? '');
    setText(q(this.pages, '.ui-prefs-network'), p.network);
    const voice = p as unknown as Record<string, string>;
    for (const input of Array.from(this.pages.querySelectorAll<HTMLInputElement>('.ui-prefs-voice'))) {
      const key = input.dataset.voice === 'server' ? 'voice_server' : input.dataset.voice === 'model' ? 'voice_model' : 'voice';
      if (document.activeElement !== input) input.value = voice[key] ?? '';
      if (!input.dataset.bound) {
        input.dataset.bound = '1';
        input.addEventListener('change', () => {
          api.run('prefs.voice', { [input.dataset.voice ?? 'voice']: input.value }).catch((err: unknown) => { noticeError(err); void this.load(); });
        });
      }
    }
    void api.run('export.formats').then((r) => {
      const f = (r as { result?: { gpu?: { ok: boolean; name?: string; backend?: string; why?: string }; ffmpeg?: { found: boolean; version?: string; path?: string; why?: string }; folder?: string } }).result;
      if (!f) return;
      setText(q(this.pages, '.ui-prefs-gpu'), f.gpu?.ok ? `${f.gpu.name ?? 'a GPU'} (${f.gpu.backend ?? ''})` : (f.gpu?.why ?? 'No GPU answered'));
      setText(q(this.pages, '.ui-prefs-ffmpeg'), f.ffmpeg?.found ? `FFmpeg ${f.ffmpeg.version ?? ''}` : (f.ffmpeg?.why ?? 'No FFmpeg found'));
      setTitle(q(this.pages, '.ui-prefs-exports'), f.folder ?? '');
    }, () => undefined);
    const exportsButton = q<HTMLButtonElement>(this.pages, '.ui-prefs-exports');
    if (!exportsButton.dataset.bound) {
      exportsButton.dataset.bound = '1';
      exportsButton.addEventListener('click', () => { void runCommand('export.show'); });
    }
    const engine = q<HTMLSelectElement>(this.pages, '.ui-prefs-voice-engine');
    engine.value = (p as unknown as { voice_engine?: string }).voice_engine === 'server' ? 'server' : 'local';
    const install = q<HTMLButtonElement>(this.pages, '.ui-prefs-local-install');
    if (!install.dataset.bound) {
      install.dataset.bound = '1';
      engine.addEventListener('change', () => { api.run('prefs.voice', { engine: engine.value }).catch((err: unknown) => { noticeError(err); void this.load(); }); });
      install.addEventListener('click', () => { install.disabled = true; void runCommand('voice.install_local'); });
      const remove = q<HTMLButtonElement>(this.pages, '.ui-prefs-local-remove');
      let armed = 0;
      remove.addEventListener('click', () => {
        if (!armed) {
          setText(remove, 'Remove, sure?');
          armed = window.setTimeout(() => { armed = 0; setText(remove, 'Remove'); }, 4000);
          return;
        }
        window.clearTimeout(armed);
        armed = 0;
        setText(remove, 'Remove');
        remove.disabled = true;
        void runCommand('voice.remove_local');
      });
      live.on('voice_install', (m) => paintLocalVoice(this.pages, m as LocalVoice));
    }
    api.run('voice.local').then((r) => paintLocalVoice(this.pages, (r as { result?: LocalVoice }).result ?? null), () => undefined);
    const test = q<HTMLButtonElement>(this.pages, '.ui-prefs-voice-test');
    if (!test.dataset.bound) {
      test.dataset.bound = '1';
      test.addEventListener('click', () => {
        const said = q(this.pages, '.ui-prefs-voice-said');
        test.disabled = true;
        setText(said, 'Asking...');
        api.run('voice.voices')
          .then((r) => {
            const v = (r as { result?: { voices: string[]; server?: string; listed: boolean; engine?: string } }).result;
            if (v?.engine === 'local') setText(said, 'Speak uses the local voice; choose A voice server above to test one.');
            else setText(said, v?.listed ? `Answered with ${v.voices.length} voices.` : `No answer from ${v?.server ?? 'the server'}.`);
          })
          .catch(() => setText(said, 'The server could not be asked.'))
          .finally(() => { test.disabled = false; });
      });
    }
  }

  async show(): Promise<void> {
    this.paintTheme();
    try { await this.load(); } catch (err) { noticeError(err); }
    this.open(this.nav.querySelector<HTMLElement>('.ui-prefs-railtab.is-active') ?? undefined);
    this.toSpot();
    this.openers(true);
    setText(q(this.pages, '.ui-prefs-tour-note'), '');
    this.queueWire();
  }
}

interface LocalVoice { available?: boolean; why?: string; ready?: boolean; model?: boolean; runtime?: boolean; runs_in?: string | null; running?: boolean; phase?: string; done?: number; error?: string | null; installing?: { running: boolean; phase: string; done: number; error: string | null } }

function paintLocalVoice(pages: HTMLElement, v: LocalVoice | null): void {
  if (!v) return;
  const job = v.installing ?? { running: v.running === true, phase: v.phase ?? '', done: v.done ?? 0, error: v.error ?? null };
  const state = q(pages, '.ui-prefs-local-state');
  const install = q<HTMLButtonElement>(pages, '.ui-prefs-local-install');
  const bar = q(pages, '.ui-prefs-local-bar');
  const ready = v.ready ?? (job.phase === 'Ready' && !job.error);
  let text = ready ? 'Ready: Kokoro runs on this computer.' : 'Not installed.';
  if (job.running) text = `${job.phase || 'Installing'}...`;
  else if (job.error) text = job.error;
  if (v.available === false) text = v.why ?? 'The local voice is not available here.';
  setText(state, text);
  setClass(state, 'is-error', !job.running && !!job.error);
  setHidden(install, ready || job.running || v.available === false);
  install.disabled = job.running;
  setText(install, job.error ? 'Try again' : 'Install');
  const remove = q<HTMLButtonElement>(pages, '.ui-prefs-local-remove');
  const kept = v.model === true || v.runtime === true;
  remove.disabled = job.running || !kept;
  remove.title = job.running ? 'Wait for the install to finish.' : kept ? 'Delete the model files and the voice runtime (about 350 MB); Install brings them back.' : 'Nothing of the local voice is on this computer.';
  setHidden(bar, !job.running);
  bar.style.setProperty('--done', String(Math.max(0, Math.min(1, job.done))));
}

let dialog: Preferences | null = null;

export function openPreferences(section?: string): void {
  dialog ??= new Preferences();
  const shown = dialog;
  void shown.show().then(() => { if (section) shown.go(section); });
}

commands.add({
  id: 'preferences.open',
  title: 'Preferences...',
  summary: 'Open Preferences: the theme, the renderer, outside agents, language model providers and the Assistant, the data folder and what FormAvatar sends over the network.',
  icon: 'settings',
  group: 'Window',
  keys: 'Mod+,',
  run: () => openPreferences(),
});
