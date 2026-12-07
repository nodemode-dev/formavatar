import { Player, fitCamera, startLipSync, type HitTester, type LipSync, type ShapeReader, type VoiceSource } from '@catchlight/player';
import { api, binary } from '../io/api';
import { live } from '../io/live';
import { playerRuntime } from '../io/runtime';
import { el, q, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { onTools, tools } from './stage-tools';

const ZOOM_MIN = 0.1;
const ZOOM_MAX = 16;
const ZOOM_STEP = 1.25;
const RELOAD = new Set(['opened', 'shown', 'hidden', 'moved', 'undone', 'redone', 'param_default', 'reset', 'mapped', 'unmapped', 'expression_set', 'expression_removed', 'look', 'reordered', 'motion', 'clip_set', 'clip_removed']);

const VIEW = `<div class="ui-stage" aria-label="Stage"><div class="ui-stage-canvases"></div><div class="ui-stage-zones" aria-hidden="true" hidden></div><svg class="ui-stage-mesh" aria-hidden="true" hidden><path class="ui-stage-mesh-edges"/><path class="ui-stage-mesh-points"/></svg>
<div class="ui-stage-tools" role="toolbar" aria-label="Stage"><div class="ui-segmented" role="group" aria-label="Framing"><button type="button" data-zone="">Whole</button><button type="button" data-zone="head">Head</button></div><span class="ui-stage-gap"></span><button class="ui-icon-btn" type="button" data-zoom="-1" title="Zoom out" aria-label="Zoom out">${icon('zoomOut')}</button><button class="ui-stage-zoom" type="button" data-zoom-readout title="Zoom to 100% (Mod+1); at 100%, fit again (Mod+0)">100%</button><button class="ui-icon-btn" type="button" data-zoom="1" title="Zoom in" aria-label="Zoom in">${icon('zoomIn')}</button><button class="ui-icon-btn" type="button" data-fit title="Fit the framing again" aria-label="Fit">${icon('fit')}</button><button class="ui-icon-btn" type="button" data-still title="Save a PNG still of the pose, with alpha, in the exports folder" aria-label="Save a still of the pose">${icon('image')}</button></div>
<p class="ui-stage-note" role="status" hidden></p></div>`;

interface ParamRow { id: string; default: number; value: number }
interface Camera { center: [number, number]; height: number }
interface Wire { points: [number, number][]; triangles: [number, number, number][] }

const FIT_PADDING = 0.35;
const MESH_CHANGES = new Set(['posed', 'posed_many', ...RELOAD]);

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
  private scrub: { id: number; y: number; z0: number; x0: number; y0: number } | null = null;
  private space = false;
  private ticket = 0;
  private camera: Camera | null = null;
  private readonly mesh: SVGSVGElement;
  private meshNode: string | null = null;
  private wire: Wire | null = null;
  private wireTicket = 0;
  private clipPlaying = false;

  constructor() {
    this.root = el(VIEW);
    this.host = q(this.root, '.ui-stage-canvases');
    this.note = q(this.root, '.ui-stage-note');
    this.zoomText = q(this.root, '.ui-stage-zoom');
    this.zones = q(this.root, '.ui-stage-zones');
    this.mesh = q<SVGSVGElement>(this.root, '.ui-stage-mesh');
    this.root.addEventListener('click', (e) => {
      const z = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom]');
      if (z) { this.zoomStep(z.dataset.zoom === '1'); return; }
      if ((e.target as HTMLElement).closest('[data-zoom-readout]')) { if (this.zoom === 1) this.fitView(); else this.zoomAt(1); return; }
      if ((e.target as HTMLElement).closest('[data-fit]')) { this.fitView(); return; }
      const still = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-still]');
      if (still) { void this.still(still); return; }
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
    this.host.addEventListener('dblclick', () => { if (tools().tool === 'pan') this.fitView(); });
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
    const paintTool = (): void => {
      setClass(this.root, 'is-pan-tool', tools().tool === 'pan');
      this.live(this.player);
      if (tools().mesh && !this.wire) void this.loadWire();
      else this.paintMesh();
    };
    onTools(paintTool);
    paintTool();
    this.host.addEventListener('pointermove', (e) => {
      if (!tools().look || this.drag || !this.player || !this.canvas) return;
      const box = this.canvas.getBoundingClientRect();
      this.player.lookAt(e.clientX - box.left, e.clientY - box.top);
    });
    this.host.addEventListener('pointerleave', () => { if (tools().look) this.player?.lookAt(); });
    this.bindNavigation();
    new ResizeObserver(() => this.fit(this.player)).observe(this.root);
    live.on('character', (msg) => this.receive(msg));
  }

  /** Zoom to `next` keeping the point under (x, y) (client pixels) where it is, as FormVis's zoomTo does; with no point,
   *  about the Stage's centre. The offset is in screen pixels from the fitted centre, so a point at p from that centre
   *  sits at off + zoom * q, and keeping p fixed gives off' = p - (next / zoom) * (p - off). */
  zoomAt(next: number, x?: number, y?: number): void {
    const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
    if (!Number.isFinite(z) || z === this.zoom) return;
    const box = this.host.getBoundingClientRect();
    const px = x === undefined ? 0 : x - (box.left + box.width / 2);
    const py = y === undefined ? 0 : y - (box.top + box.height / 2);
    const k = z / this.zoom;
    this.offset = [px - k * (px - this.offset[0]), py - k * (py - this.offset[1])];
    this.zoom = z;
    this.fit(this.player);
  }

  /** FormVis's navigation, on the Stage: the wheel and a two-finger scroll pan (Shift turns a vertical wheel sideways);
   *  Ctrl or Cmd with the wheel, a trackpad pinch (Ctrl+wheel with fractional steps in Chromium, gesture events in
   *  WebKit, the desktop app's engine) and Alt with the wheel zoom about the pointer; two fingers on a touch screen
   *  zoom about their midpoint and pan with it; Ctrl or Cmd with Space, dragged up or down, zooms about where it began. */
  private bindNavigation(): void {
    const host = this.host;
    let wheelZooms = false;
    const readWheel = (): void => {
      void api.run('prefs.read').then((r) => { wheelZooms = (r as { result?: { wheel?: string } }).result?.wheel === 'zoom'; }, () => undefined);
    };
    readWheel();
    live.on('preferences', readWheel);
    host.addEventListener('wheel', (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? host.clientHeight : 1;
      const pinched = e.ctrlKey && !Number.isInteger(e.deltaY);
      if (e.ctrlKey || e.metaKey || e.altKey || (wheelZooms && !e.shiftKey && !pinched && !e.deltaX)) {
        this.zoomAt(this.zoom * Math.exp(-(e.deltaY || e.deltaX) * unit * (pinched ? 0.01 : 0.0025)), e.clientX, e.clientY);
        return;
      }
      const sideways = e.shiftKey && !e.deltaX && !wheelZooms;
      this.panBy(-(sideways ? e.deltaY : e.deltaX) * unit, -(sideways ? 0 : e.deltaY) * unit);
    }, { passive: false });
    let pinch: { z0: number } | null = null;
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    host.addEventListener('gesturestart', (e) => { e.preventDefault(); pinch = { z0: this.zoom }; });
    host.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      const g = e as Gesture;
      if (pinch && g.scale > 0) this.zoomAt(pinch.z0 * g.scale, g.clientX, g.clientY);
    });
    host.addEventListener('gestureend', (e) => { e.preventDefault(); pinch = null; });
    const fingers = new Map<number, { x: number; y: number }>();
    let spread: { d: number; z: number; mx: number; my: number } | null = null;
    const measure = (): { d: number; mx: number; my: number } => {
      const [a, b] = Array.from(fingers.values());
      return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };
    host.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.size === 2) { const m = measure(); spread = { d: Math.max(1, m.d), z: this.zoom, mx: m.mx, my: m.my }; this.drag = null; }
        return;
      }
      if (this.space && (e.ctrlKey || e.metaKey) && e.button === 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        host.setPointerCapture(e.pointerId);
        this.scrub = { id: e.pointerId, y: e.clientY, z0: this.zoom, x0: e.clientX, y0: e.clientY };
      }
    }, { capture: true });
    host.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' && fingers.has(e.pointerId)) {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (spread && fingers.size === 2) {
          const m = measure();
          this.panBy(m.mx - spread.mx, m.my - spread.my);
          this.zoomAt(spread.z * (m.d / spread.d), m.mx, m.my);
          spread.mx = m.mx;
          spread.my = m.my;
        }
        return;
      }
      const s = this.scrub;
      if (s && s.id === e.pointerId) { this.dragged = true; this.zoomAt(s.z0 * Math.exp((s.y - e.clientY) * 0.01), s.x0, s.y0); }
    });
    const lift = (e: PointerEvent): void => {
      fingers.delete(e.pointerId);
      if (fingers.size < 2) spread = null;
      if (this.scrub?.id === e.pointerId) this.scrub = null;
    };
    host.addEventListener('pointerup', lift);
    host.addEventListener('pointercancel', lift);
  }

  zoomStep(inward: boolean): void { this.zoomAt(this.zoom * (inward ? ZOOM_STEP : 1 / ZOOM_STEP)); }

  fitView(): void { this.zoom = 1; this.offset = [0, 0]; this.fit(this.player); }

  panBy(dx: number, dy: number): void { this.offset = [this.offset[0] + dx, this.offset[1] + dy]; this.fit(this.player); }

  private fit(player: Player | null): void {
    player?.frame(this.zone || undefined, { zoom: this.zoom, offset: this.offset });
    this.camera = player ? this.framing(player) : null;
    setText(this.zoomText, `${Math.round(this.zoom * 100)}%`);
    this.paintMesh();
  }

  private framing(player: Player): Camera | null {
    const canvas = this.canvas ?? this.host.querySelector<HTMLCanvasElement>('canvas');
    const box = this.zone ? player.zoneBounds(this.zone) : player.bounds();
    const w = canvas?.clientWidth ?? 0;
    const h = canvas?.clientHeight ?? 0;
    const fitted = fitCamera(box, { width: w, height: h }, FIT_PADDING);
    if (!fitted || h <= 0) return null;
    const height = fitted.height / this.zoom;
    const perPixel = height / h;
    return { center: [fitted.center[0] - this.offset[0] * perPixel, fitted.center[1] + this.offset[1] * perPixel], height };
  }

  private async still(button: HTMLButtonElement): Promise<void> {
    if (!this.player) return;
    button.disabled = true;
    try {
      const reply = (await api.run('export.still', { preset: 'portrait' })) as { result?: { path?: string } };
      if (reply.result?.path) notice(`Saved a still of the pose: ${reply.result.path}`, 'ok');
    } catch (err) {
      noticeError(err);
    } finally {
      button.disabled = false;
    }
  }

  showMesh(node: string | null): void {
    this.meshNode = node;
    this.wire = null;
    void this.loadWire();
  }

  private async loadWire(): Promise<void> {
    const ticket = ++this.wireTicket;
    const node = this.meshNode;
    if (!node || !tools().mesh) { this.paintMesh(); return; }
    try {
      const reply = (await api.run('character.mesh', { node })) as { result?: Wire };
      if (ticket !== this.wireTicket) return;
      this.wire = reply.result ?? null;
    } catch {
      if (ticket === this.wireTicket) this.wire = null;
    }
    this.paintMesh();
  }

  private paintMesh(): void {
    const canvas = this.canvas;
    const cam = this.camera;
    const wire = this.wire;
    const show = Boolean(tools().mesh && wire && cam && canvas && !this.clipPlaying);
    if (this.mesh.hasAttribute('hidden') === show) this.mesh.toggleAttribute('hidden', !show);
    if (!show || !wire || !cam || !canvas) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const scale = h / cam.height;
    const at = ([x, y]: [number, number]): string => `${(w / 2 + (x - cam.center[0]) * scale).toFixed(1)} ${(h / 2 - (y - cam.center[1]) * scale).toFixed(1)}`;
    const seen = new Set<string>();
    let edges = '';
    for (const [a, b, c] of wire.triangles) {
      for (const [p, r] of [[a, b], [b, c], [c, a]]) {
        const key = p < r ? `${p}-${r}` : `${r}-${p}`;
        if (seen.has(key) || !wire.points[p] || !wire.points[r]) continue;
        seen.add(key);
        edges += `M${at(wire.points[p])}L${at(wire.points[r])}`;
      }
    }
    let points = '';
    for (const pt of wire.points) points += `M${at(pt)}h0`;
    this.mesh.setAttribute('viewBox', `0 0 ${w} ${h}`);
    q(this.mesh, '.ui-stage-mesh-edges').setAttribute('d', edges);
    q(this.mesh, '.ui-stage-mesh-points').setAttribute('d', points);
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
    const prefs = (await api.run('prefs.read').catch(() => null)) as { result?: { lip_sync?: string } } | null;
    const reader: ShapeReader = prefs?.result?.lip_sync === 'formants' ? 'formants' : 'fitted';
    if (player !== this.player) return null;
    return startLipSync(player, source, { delaySound: source instanceof HTMLMediaElement, reader });
  }

  playClip(name: string): boolean {
    this.clipPlaying = this.player?.play(name) ?? false;
    this.paintMesh();
    return this.clipPlaying;
  }

  stopClip(): void {
    this.player?.stop();
    this.clipPlaying = false;
    this.paintMesh();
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
    if (change === 'closed') { this.drop(); this.showMesh(null); return; }
    if (MESH_CHANGES.has(change) && tools().mesh && this.meshNode) void this.loadWire();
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
        this.camera = this.framing(player);
        this.paintMesh();
        this.root.dispatchEvent(new CustomEvent('stage-loaded'));
      });
      this.say(player.loadWarnings.length ? `Drawn with ${player.loadWarnings.length} warning(s): ${player.loadWarnings[0]}` : '');
    } catch (err) {
      if (ticket === this.ticket) this.say(`The Stage could not draw this character: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
