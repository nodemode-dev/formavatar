import type { Player } from '@catchlight/player';
import mark from '../../../frontend/public/brand/formavatar-icon.png';
import { icon } from '../../../frontend/src/ui/icons';
import { openPlayer, sampleCharacter } from './packs';
import './demo.css';

export type Page = 'perform' | 'animate' | 'voice';

const FRAME = { padding: 0.12 };

const PAGES: Array<{ id: Page; title: string; fromDemo: string; fromDemos: string }> = [
  { id: 'perform', title: 'Perform', fromDemo: 'index.html', fromDemos: '../../demo/index.html' },
  { id: 'animate', title: 'Animate', fromDemo: '../demos/animate/index.html', fromDemos: '../animate/index.html' },
  { id: 'voice', title: 'Voice', fromDemo: '../demos/voice/index.html', fromDemos: '../voice/index.html' },
];

export interface ShellOptions { page: Page; side: string; bottom?: string; zone?: 'head' }

export interface Shell {
  side: HTMLElement;
  bottom: HTMLElement | null;
  canvas: HTMLCanvasElement;
  player(): Player | null;
  onPlayer(fn: (p: Player) => void): void;
  say(text: string): void;
}

function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as T;
}

export function q<T extends Element = HTMLElement>(root: ParentNode, sel: string): T {
  const found = root.querySelector<T>(sel);
  if (!found) throw new Error(`missing ${sel}`);
  return found;
}

export function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export function setClass(node: Element, name: string, on: boolean): void {
  if (node.classList.contains(name) !== on) node.classList.toggle(name, on);
}

export function label(id: string): string {
  const s = id.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The page: FormAvatar's top bar, a Stage with the character, a side panel, an optional bottom panel and the status
 *  bar, all drawn with the window's own tokens and controls. The character opens before the page shows. */
export function startShell(opts: ShellOptions): Shell {
  const inDemos = opts.page !== 'perform';
  const links = PAGES.map((p) => `<a class="demo-link${p.id === opts.page ? ' is-active' : ''}" href="${inDemos ? p.fromDemos : p.fromDemo}">${p.title}</a>`).join('');
  const app = el(`<div class="demo-app${opts.bottom ? ' has-bottom' : ''}">
<header class="demo-top"><img class="demo-mark" src="${mark}" alt="" width="22" height="22"><span class="demo-brand">FormAvatar</span><span class="demo-tag">demo</span>
<nav class="demo-links" aria-label="Demos">${links}</nav>
<span class="demo-file" title="The open character"></span>
<label class="ui-btn demo-open">${icon('open')}<span>Open your character</span><input type="file" accept=".clm" hidden></label></header>
<main class="demo-stage"><canvas class="demo-canvas"></canvas>
<div class="demo-stage-bar"><div class="ui-segmented demo-zone"><button type="button"${opts.zone ? '' : ' class="is-active"'} data-zone="">Whole</button><button type="button"${opts.zone ? ' class="is-active"' : ''} data-zone="head">Head</button></div>
<span class="demo-sep"></span>
<button class="ui-icon-btn demo-tool is-on" type="button" data-tool="look" title="Eyes follow the pointer" aria-pressed="true">${icon('eye')}</button>
<button class="ui-icon-btn demo-tool is-on" type="button" data-tool="blink" title="Blinking" aria-pressed="true">${icon('blink')}</button>
<button class="ui-icon-btn demo-tool is-on" type="button" data-tool="motion" title="Moving parts: hair and cloth sway" aria-pressed="true">${icon('wind')}</button></div>
<div class="demo-drop" hidden><span>Drop a .clm character to open it</span></div></main>
<aside class="demo-side">${opts.side}</aside>
${opts.bottom ? `<section class="demo-bottom">${opts.bottom}</section>` : ''}
<footer class="demo-status"><span class="demo-dot"></span><span class="demo-said" aria-live="polite">Opening the character</span><span class="demo-gpu"></span><span class="demo-version">FormAvatar demo</span></footer></div>`);
  document.getElementById('app')?.append(app);

  const canvas = q<HTMLCanvasElement>(app, '.demo-canvas');
  const stage = q(app, '.demo-stage');
  const said = q(app, '.demo-said');
  const listeners: Array<(p: Player) => void> = [];
  let player: Player | null = null;
  let zone: string = opts.zone ?? '';
  const tools = { look: true, blink: true, motion: true };

  const say = (text: string): void => setText(said, text);
  const reveal = (): void => { delete document.documentElement.dataset.demo; document.body.classList.add('app-ready'); };

  const apply = (p: Player): void => {
    p.setBlinking(tools.blink);
    p.setMotionPaused(!tools.motion);
    if (!tools.look) p.lookAt();
    p.frame(zone || undefined, FRAME);
  };

  const open = async (clm: Uint8Array, name: string): Promise<void> => {
    say(`Opening ${name}`);
    try {
      const next = await openPlayer(canvas, clm);
      player?.dispose();
      player = next;
      apply(next);
      setText(q(app, '.demo-file'), name);
      setText(q(app, '.demo-gpu'), `${next.controls().length} controls · ${next.expressions().length} expressions · ${next.clips().length} clips`);
      say(next.loadWarnings.length ? `${name} opened with ${next.loadWarnings.length} warnings` : `${name} is open`);
      for (const fn of listeners) fn(next);
    } catch (err) {
      say(err instanceof Error ? err.message : String(err));
    }
    reveal();
  };

  for (const b of Array.from(app.querySelectorAll<HTMLButtonElement>('.demo-zone button'))) {
    b.addEventListener('click', () => {
      zone = b.dataset.zone ?? '';
      for (const o of Array.from(app.querySelectorAll('.demo-zone button'))) setClass(o, 'is-active', o === b);
      if (player && !player.frame(zone || undefined, FRAME)) say('This character marks no head zone.');
    });
  }
  for (const b of Array.from(app.querySelectorAll<HTMLButtonElement>('.demo-tool'))) {
    b.addEventListener('click', () => {
      const key = b.dataset.tool as keyof typeof tools;
      tools[key] = !tools[key];
      setClass(b, 'is-on', tools[key]);
      b.setAttribute('aria-pressed', String(tools[key]));
      if (player) apply(player);
    });
  }
  stage.addEventListener('pointermove', (e) => {
    if (!player || !tools.look) return;
    const box = canvas.getBoundingClientRect();
    player.lookAt(e.clientX - box.left, e.clientY - box.top);
  });
  stage.addEventListener('pointerleave', () => { if (tools.look) player?.lookAt(); });

  const input = q<HTMLInputElement>(app, '.demo-open input');
  const take = (file: File | undefined): void => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.clm')) { say(`${file.name} is not a .clm character.`); return; }
    void file.arrayBuffer().then((b) => open(new Uint8Array(b), file.name));
  };
  input.addEventListener('change', () => { take(input.files?.[0]); input.value = ''; });
  const drop = q(app, '.demo-drop');
  window.addEventListener('dragover', (e) => { e.preventDefault(); drop.hidden = false; });
  window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) drop.hidden = true; });
  window.addEventListener('drop', (e) => { e.preventDefault(); drop.hidden = true; take(e.dataTransfer?.files[0]); });

  void sampleCharacter().then((clm) => open(clm, 'han-chuan.clm')).catch((err: unknown) => { say(err instanceof Error ? err.message : String(err)); reveal(); });

  return {
    side: q(app, '.demo-side'),
    bottom: app.querySelector<HTMLElement>('.demo-bottom'),
    canvas,
    player: () => player,
    onPlayer: (fn) => { listeners.push(fn); if (player) fn(player); },
    say,
  };
}
