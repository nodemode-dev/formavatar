import { Player, startLipSync, type HitTester, type LipSync, type VoiceSource } from '@catchlight/player';
import { api, binary } from '../io/api';
import { live } from '../io/live';
import { playerRuntime } from '../io/runtime';
import { el, q, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { onTools, tools } from './stage-tools';

const RELOAD = new Set(['opened', 'shown', 'hidden', 'moved', 'undone', 'redone', 'param_default', 'reset', 'mapped', 'unmapped', 'expression_set', 'expression_removed', 'look', 'reordered', 'motion', 'clip_set', 'clip_removed']);

const VIEW = `<div class="ui-stage" aria-label="Stage"><div class="ui-stage-canvases"></div><div class="ui-stage-zones" aria-hidden="true" hidden></div>
<div class="ui-stage-tools" role="toolbar" aria-label="Stage"><div class="ui-segmented" role="group" aria-label="Framing"><button type="button" data-zone="">Whole</button><button type="button" data-zone="head">Head</button></div><span class="ui-stage-gap"></span><button class="ui-icon-btn" type="button" data-zoom="-1" title="Zoom out" aria-label="Zoom out">${icon('zoomOut')}</button><span class="ui-stage-zoom">100%</span><button class="ui-icon-btn" type="button" data-zoom="1" title="Zoom in" aria-label="Zoom in">${icon('zoomIn')}</button><button class="ui-icon-btn" type="button" data-fit title="Fit the framing again" aria-label="Fit">${icon('fit')}</button></div>
<p class="ui-stage-note" role="status" hidden></p></div>`;

interface ParamRow { id: string; default: number; value: number }

export class Stage {
  readonly root: HTMLElement;
  private readonly host: HTMLElement;
  private canvas: HTMLCanvasElement | null = null;
  private readonly note: HTMLElement;
  private readonly zoomText: HTMLElement;
  private readonly zones: HTMLElement;
  private readonly zoneBoxes = new Map<string, HTMLElement>();
  private zoneRaf = 0;
  private player: Player | null = null;
  private tester: Promise<HitTester> | null = null;
  private testerOf: Player | null = null;
  private zone = '';
  private zoom = 1;
  private offset: [number, number] = [0, 0];
  private drag: { id: number; x: number; y: number; from: [number, number] } | null = null;
  private dragged = false;
  private space = false;
  private ticket = 0;

  constructor() {
    this.root = el(VIEW);
    this.host = q(this.root, '.ui-stage-canvases');
    this.note = q(this.root, '.ui-stage-note');
    this.zoomText = q(this.root, '.ui-stage-zoom');
    this.zones = q(this.root, '.ui-stage-zones');
    this.root.addEventListener('click', (e) => {
      const z = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom]');
      if (z) { this.zoom = Math.max(0.5, Math.min(4, this.zoom * (z.dataset.zoom === '1' ? 1.25 : 0.8))); this.fit(this.player); return; }
      if ((e.target as HTMLElement).closest('[data-fit]')) { this.zoom = 1; this.offset = [0, 0]; this.fit(this.player); return; }
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-zone]');
      if (!b) return;
      this.zone = b.dataset.zone ?? '';
      this.zoom = 1;
      this.offset = [0, 0];
      this.fit(this.player);
      for (const t of Array.from(this.root.querySelectorAll<HTMLElement>('[data-zone]'))) setClass(t, 'is-active', t === b);
    });
    setClass(q(this.root, '[data-zone=""]'), 'is-active', true);
    this.host.addEventListener('click', (e) => { if (this.dragged) { this.dragged = false; return; } if (tools().tool === 'pick') void this.pick(e); });
    this.host.addEventListener('pointerdown', (e) => {
      if (!(tools().tool === 'pan' || this.space || e.button === 1)) return;
      e.preventDefault();
      this.host.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: this.offset };
      setClass(this.root, 'is-panning', true);
    });
    this.host.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.dragged = true;
      this.offset = [d.from[0] + dx, d.from[1] + dy];
      this.fit(this.player);
    });
    const end = (e: PointerEvent): void => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      this.drag = null;
      setClass(this.root, 'is-panning', false);
    };
    this.host.addEventListener('pointerup', end);
    this.host.addEventListener('pointercancel', end);
    window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat && !(e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName))) { this.space = true; setClass(this.root, 'is-pan-ready', true); } });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') { this.space = false; setClass(this.root, 'is-pan-ready', false); } });
    const paintTool = (): void => { setClass(this.root, 'is-pan-tool', tools().tool === 'pan'); this.live(this.player); };
    onTools(paintTool);
    paintTool();
    this.host.addEventListener('pointermove', (e) => {
      if (!tools().look || this.drag || !this.player || !this.canvas) return;
      const box = this.canvas.getBoundingClientRect();
      this.player.lookAt(e.clientX - box.left, e.clientY - box.top);
    });
    this.host.addEventListener('pointerleave', () => { if (tools().look) this.player?.lookAt(); });
    new ResizeObserver(() => this.fit(this.player)).observe(this.root);
    live.on('character', (msg) => this.receive(msg));
  }

  private fit(player: Player | null): void {
    player?.frame(this.zone || undefined, { zoom: this.zoom, offset: this.offset });
    setText(this.zoomText, `${Math.round(this.zoom * 100)}%`);
  }

  private zonesFrame(): void {
    this.zoneRaf = 0;
    const player = this.player;
    if (!tools().zones || !player) { setHidden(this.zones, true); return; }
    setHidden(this.zones, false);
    const seen = new Set<string>();
    for (const name of player.zones()) {
      const r = player.zoneRect(name);
      if (!r) continue;
      seen.add(name);
      let box = this.zoneBoxes.get(name);
      if (!box) {
        box = el('<div class="ui-stage-zone"><span class="ui-stage-zone-name"></span></div>');
        setText(q(box, '.ui-stage-zone-name'), name.replace(/_/g, ' '));
        box.dataset.zone = name;
        this.zoneBoxes.set(name, box);
        this.zones.append(box);
      }
      box.style.transform = `translate(${r.x}px, ${r.y}px)`;
      box.style.width = `${r.width}px`;
      box.style.height = `${r.height}px`;
    }
    for (const [name, box] of this.zoneBoxes) setHidden(box, !seen.has(name));
    this.zoneRaf = requestAnimationFrame(() => this.zonesFrame());
  }

  private async holdControls(player: Player | null): Promise<void> {
    if (!player) return;
    const reply = (await api.run('character.control_values')) as { result?: { values?: Record<string, number> } };
    if (player !== this.player && player.closed) return;
    for (const [control, value] of Object.entries(reply.result?.values ?? {})) player.setControl(control, Math.abs(value) < 1e-4 ? undefined : value);
  }

  async listen(source?: VoiceSource): Promise<LipSync | null> {
    const player = this.player;
    if (!player) return null;
    return startLipSync(player, source, { delaySound: source instanceof HTMLMediaElement });
  }

  playClip(name: string): boolean {
    return this.player?.play(name) ?? false;
  }

  stopClip(): void {
    this.player?.stop();
  }

  clipTime(): number | undefined {
    return this.player?.playing()?.time;
  }

  applySample(sample: { params?: Record<string, number>; controls?: Record<string, number>; expressions?: Record<string, number> }): void {
    const player = this.player;
    if (!player) return;
    for (const [p, v] of Object.entries(sample.params ?? {})) player.setParam(p, v);
    for (const [c, v] of Object.entries(sample.controls ?? {})) player.setControl(c, v);
    for (const [x, v] of Object.entries(sample.expressions ?? {})) player.setExpressionWeight(x, v);
  }

  releaseSample(sample: { controls?: Record<string, number>; expressions?: Record<string, number> }): void {
    const player = this.player;
    if (!player) return;
    for (const c of Object.keys(sample.controls ?? {})) player.setControl(c, undefined);
    for (const x of Object.keys(sample.expressions ?? {})) player.setExpressionWeight(x, undefined);
    void this.holdControls(player);
  }

  liveControl(control: string, value: number | undefined): void {
    this.player?.setControl(control, value);
  }

  liveParam(param: string, value: number): void {
    this.player?.setParam(param, value);
  }

  express(name: string | undefined, fade: number): boolean {
    return this.player?.express(name, { weight: 1, fade }) ?? false;
  }

  private live(player: Player | null): void {
    if (tools().zones && !this.zoneRaf) this.zoneRaf = requestAnimationFrame(() => this.zonesFrame());
    if (!player) return;
    const s = tools();
    player.setBlinking(s.blink);
    player.setMotionPaused(!s.motion);
    if (!s.look) player.lookAt();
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
    if (change === 'posed_many' && msg.values && typeof msg.values === 'object') {
      for (const [param, value] of Object.entries(msg.values as Record<string, unknown>)) if (typeof value === 'number') this.player?.setParam(param, value);
      void this.holdControls(this.player);
      return;
    }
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
      await this.holdControls(player);
      this.fit(player);
      this.live(player);
      requestAnimationFrame(() => {
        if (ticket !== this.ticket) { player.dispose(); back.remove(); return; }
        setClass(back, 'is-back', false);
        const old = this.canvas;
        this.player?.dispose();
        old?.remove();
        this.player = player;
        this.canvas = back;
        this.root.dispatchEvent(new CustomEvent('stage-loaded'));
      });
      this.say(player.loadWarnings.length ? `Drawn with ${player.loadWarnings.length} warning(s): ${player.loadWarnings[0]}` : '');
    } catch (err) {
      if (ticket === this.ticket) this.say(`The Stage could not draw this character: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
