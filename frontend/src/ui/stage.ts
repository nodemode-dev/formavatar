import { Player, type HitTester } from '@catchlight/player';
import { api, binary } from '../io/api';
import { live } from '../io/live';
import { playerRuntime } from '../io/runtime';
import { el, q, setClass, setHidden, setText } from './dom';
import { icon } from './icons';

const RELOAD = new Set(['opened', 'shown', 'hidden', 'moved', 'undone', 'redone', 'param_default', 'reset']);

const VIEW = `<div class="ui-stage" aria-label="Stage"><div class="ui-stage-canvases"></div>
<div class="ui-stage-tools" role="toolbar" aria-label="Stage"><div class="ui-segmented" role="group" aria-label="Framing"><button type="button" data-zone="">Whole</button><button type="button" data-zone="head">Head</button></div><span class="ui-stage-gap"></span><button class="ui-icon-btn" type="button" data-zoom="-1" title="Zoom out" aria-label="Zoom out">${icon('zoomOut')}</button><span class="ui-stage-zoom">100%</span><button class="ui-icon-btn" type="button" data-zoom="1" title="Zoom in" aria-label="Zoom in">${icon('zoomIn')}</button><button class="ui-icon-btn" type="button" data-fit title="Fit the framing again" aria-label="Fit">${icon('fit')}</button><span class="ui-stage-gap ui-stage-gap-live"></span></div>
<p class="ui-stage-note" role="status" hidden></p></div>`;

interface ParamRow { id: string; default: number; value: number }

export class Stage {
  readonly root: HTMLElement;
  private readonly host: HTMLElement;
  private canvas: HTMLCanvasElement | null = null;
  private readonly note: HTMLElement;
  private readonly zoomText: HTMLElement;
  private player: Player | null = null;
  private tester: Promise<HitTester> | null = null;
  private testerOf: Player | null = null;
  private zone = '';
  private zoom = 1;
  private ticket = 0;

  constructor() {
    this.root = el(VIEW);
    this.host = q(this.root, '.ui-stage-canvases');
    this.note = q(this.root, '.ui-stage-note');
    this.zoomText = q(this.root, '.ui-stage-zoom');
    this.root.addEventListener('click', (e) => {
      const z = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom]');
      if (z) { this.zoom = Math.max(0.5, Math.min(4, this.zoom * (z.dataset.zoom === '1' ? 1.25 : 0.8))); this.fit(this.player); return; }
      if ((e.target as HTMLElement).closest('[data-fit]')) { this.zoom = 1; this.fit(this.player); return; }
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-zone]');
      if (!b) return;
      this.zone = b.dataset.zone ?? '';
      this.zoom = 1;
      this.fit(this.player);
      for (const t of Array.from(this.root.querySelectorAll<HTMLElement>('[data-zone]'))) setClass(t, 'is-active', t === b);
    });
    setClass(q(this.root, '[data-zone=""]'), 'is-active', true);
    q(this.root, '.ui-stage-canvases').addEventListener('click', (e) => { void this.pick(e); });
    new ResizeObserver(() => this.fit(this.player)).observe(this.root);
    live.on('character', (msg) => this.receive(msg));
  }

  private fit(player: Player | null): void {
    player?.frame(this.zone || undefined, { zoom: this.zoom });
    setText(this.zoomText, `${Math.round(this.zoom * 100)}%`);
  }

  private async pick(e: MouseEvent): Promise<void> {
    const player = this.player;
    if (!player) return;
    if (!this.canvas) return;
    const box = this.canvas.getBoundingClientRect();
    if (this.testerOf !== player) { this.testerOf = player; this.tester = player.hitTester(); }
    let tester: HitTester;
    try { tester = await (this.tester as Promise<HitTester>); } catch { return; }
    if (player !== this.player) return;
    const touch = tester.touch(e.clientX - box.left, e.clientY - box.top);
    const part = touch?.parts[0];
    this.root.dispatchEvent(new CustomEvent('stage-pick', { detail: part ? part.id : null, bubbles: true }));
  }

  private say(text: string): void {
    setText(this.note, text);
    setHidden(this.note, !text);
  }

  private receive(msg: Record<string, unknown>): void {
    const change = typeof msg.change === 'string' ? msg.change : '';
    if (change === 'closed') { this.drop(); return; }
    if (change === 'posed' && typeof msg.param === 'string' && typeof msg.value === 'number') { this.player?.setParam(msg.param, msg.value); return; }
    if (RELOAD.has(change)) void this.load();
  }

  private drop(): void {
    this.ticket++;
    this.player?.dispose();
    this.player = null;
    this.canvas?.remove();
    this.canvas = null;
  }

  async load(): Promise<void> {
    const ticket = ++this.ticket;
    try {
      const [wasm, bytes] = await Promise.all([playerRuntime(), binary('GET', '/api/character/clm')]);
      if (ticket !== this.ticket || !bytes) return;
      const back = el<HTMLCanvasElement>('<canvas class="ui-stage-canvas is-back"></canvas>');
      this.host.append(back);
      let player: Player;
      try {
        player = await Player.create(wasm, back, bytes, { background: 'transparent' });
      } catch (err) {
        back.remove();
        throw err;
      }
      if (ticket !== this.ticket) { player.dispose(); back.remove(); return; }
      const reply = (await api.run('character.params')) as { result?: { params?: ParamRow[] } };
      for (const p of reply.result?.params ?? []) if (p.value !== p.default) player.setParam(p.id, p.value);
      this.fit(player);
      requestAnimationFrame(() => {
        if (ticket !== this.ticket) { player.dispose(); back.remove(); return; }
        setClass(back, 'is-back', false);
        const old = this.canvas;
        this.player?.dispose();
        old?.remove();
        this.player = player;
        this.canvas = back;
      });
      this.say(player.loadWarnings.length ? `Drawn with ${player.loadWarnings.length} warning(s): ${player.loadWarnings[0]}` : '');
    } catch (err) {
      if (ticket === this.ticket) this.say(`The Stage could not draw this character: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
