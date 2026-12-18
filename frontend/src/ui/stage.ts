import { Player, fitCamera, startLipSync, type HitTester, type LipSync, type ShapeReader, type VoiceSource } from '@formavatar/player';
import { api, binary } from '../io/api';
import { live } from '../io/live';
import { playerRuntime } from '../io/runtime';
import { el, q, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { onTools, tools } from './stage-tools';

const ZOOM_MIN = 0.1;
const ZOOM_MAX = 16;
/** Said on window with the Stage's zoom (1 is 100%) whenever it changes; the status bar shows it. */
export const STAGE_ZOOM = 'formavatar:stage-zoom';
/** Sent on window with a zoom (1 is 100%) to zoom the Stage to it about its centre. */
export const STAGE_ZOOM_TO = 'formavatar:stage-zoom-to';
const ZOOM_STEP = 1.25;
const RELOAD = new Set(['opened', 'shown', 'hidden', 'moved', 'undone', 'redone', 'param_default', 'reset', 'mapped', 'unmapped', 'expression_set', 'expression_removed', 'look', 'reordered', 'swapped', 'motion', 'shaped']);

const VIEW = `<div class="ui-stage" aria-label="Stage"><div class="ui-stage-canvases"></div><div class="ui-stage-zones" aria-hidden="true" hidden></div><svg class="ui-stage-mesh" aria-hidden="true" hidden><path class="ui-stage-mesh-edges"/><path class="ui-stage-mesh-points"/></svg><svg class="ui-stage-draft" aria-hidden="true" hidden><image class="ui-stage-draft-tex" width="1" height="1" preserveAspectRatio="none" visibility="hidden"/><path class="ui-stage-draft-tris"/><path class="ui-stage-draft-edges"/><path class="ui-stage-draft-points"/><path class="ui-stage-draft-picked"/><rect class="ui-stage-draft-box" width="0" height="0"/><path class="ui-stage-draft-lasso"/></svg>
<div class="ui-stage-tools" role="toolbar" aria-label="Stage"><div class="ui-segmented" role="group" aria-label="Framing"><button type="button" data-zone="">Whole</button><button type="button" data-zone="head">Head</button></div><span class="ui-stage-gap"></span><button class="ui-icon-btn" type="button" data-zoom="-1" title="Zoom out" aria-label="Zoom out">${icon('zoomOut')}</button><button class="ui-stage-zoom" type="button" data-zoom-readout title="Zoom to 100% (Mod+1); at 100%, fit again (Mod+0)">100%</button><button class="ui-icon-btn" type="button" data-zoom="1" title="Zoom in" aria-label="Zoom in">${icon('zoomIn')}</button><button class="ui-icon-btn" type="button" data-fit title="Fit the framing again" aria-label="Fit">${icon('fit')}</button><button class="ui-icon-btn" type="button" data-still title="Save a PNG still of the pose, with alpha, in the exports folder" aria-label="Save a still of the pose">${icon('image')}</button></div>
<p class="ui-stage-note" role="status" hidden></p></div>`;

interface ParamRow { id: string; default: number; value: number }
interface ToonityAction { name: string; relative?: boolean; timeline?: { length?: number; fps?: number } }
interface ToonityDoc { rig?: { nodes?: unknown[] }; timeline?: { fps?: number; lanes?: unknown[]; exposures?: unknown[] }; actions?: ToonityAction[]; inserts?: unknown[] }
interface ToonityState { rig?: object | null; pose?: object | null; time?: number | null; doc?: ToonityDoc | null; frame?: number | null; action?: string | null; camera?: boolean }

function previewing(doc: ToonityDoc, action: string | null | undefined): ToonityDoc {
  const found = action ? doc.actions?.find((a) => a.name === action) : undefined;
  if (!found) return doc;
  return {
    ...doc,
    timeline: { fps: doc.timeline?.fps ?? 24, lanes: [], exposures: [], length: Math.max(1, found.timeline?.length ?? 24) } as ToonityDoc['timeline'],
    actions: doc.actions?.map((a) => (a.name === action ? { ...a, relative: false } : a)),
    inserts: [{ action, at: 0 }],
  };
}
interface Camera { center: [number, number]; height: number }
interface Wire { points: [number, number][]; triangles: [number, number, number][] }
export interface Draft { vertices: [number, number][]; triangles: [number, number, number][]; edges: [number, number][] }
const HIT_PX = 8;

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
  private readonly draftSvg: SVGSVGElement;
  private draft: Draft | null = null;
  private texture: { url: string; corners: [number, number][] } | null = null;
  private zoomSaid = Number.NaN;
  private readonly picked = new Set<number>();
  private grab: { id: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null = null;
  private lasso: { id: number; x: number; y: number; x1: number; y1: number; add: boolean; path: number[] | null } | null = null;

  constructor() {
    this.root = el(VIEW);
    this.host = q(this.root, '.ui-stage-canvases');
    this.note = q(this.root, '.ui-stage-note');
    this.zoomText = q(this.root, '.ui-stage-zoom');
    this.zones = q(this.root, '.ui-stage-zones');
    this.mesh = q<SVGSVGElement>(this.root, '.ui-stage-mesh');
    this.draftSvg = q<SVGSVGElement>(this.root, '.ui-stage-draft');
    this.bindDraft();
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
    this.host.addEventListener('click', (e) => { if (this.dragged) { this.dragged = false; return; } if (!this.draft && tools().tool === 'pick') void this.pick(e); });
    this.host.addEventListener('dblclick', (e) => {
      if (this.draft) {
        const [cx, cy] = this.onEdge(e.clientX, e.clientY) ?? [e.clientX, e.clientY];
        const w = this.toWorld(cx, cy);
        if (w) this.root.dispatchEvent(new CustomEvent('draft-add', { detail: w, bubbles: true }));
        return;
      }
      if (tools().tool === 'pan') this.fitView();
    });
    this.host.addEventListener('pointerdown', (e) => {
      if (!(tools().tool === 'pan' || this.space || e.button === 1)) return;
      if (this.space) document.documentElement.dataset.spaceUsed = '1';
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
    window.addEventListener(STAGE_ZOOM_TO, (e) => { const z = Number((e as CustomEvent<number>).detail); if (Number.isFinite(z) && z > 0) this.zoomAt(z); });
    live.on('character', (msg) => this.receive(msg));
    live.on('toonity', (msg) => { if (this.player) this.toonity(this.player, msg as ToonityState); });
  }

  private toonityDoc = '';

  private toonity(player: Player, state: ToonityState): void {
    if (!player.toonity) return;
    try {
      const doc = state.doc;
      if (doc && (doc.rig?.nodes?.length ?? 0) > 0) {
        const text = JSON.stringify(previewing(doc, state.action));
        if (text !== this.toonityDoc) {
          player.toonitySetDoc(text);
          this.toonityDoc = text;
        }
        player.toonityCamera(!!state.camera);
        player.toonityShow(state.frame ?? 0, state.pose ?? undefined);
      } else if (state.rig && state.pose) {
        this.toonityDoc = '';
        player.toonityApply(state.rig, state.pose, state.time ?? 0);
      } else {
        this.toonityDoc = '';
        player.toonityClear();
      }
    } catch (err) {
      this.say(`The Stage could not show the Toonity pose: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** A point under the pointer in world units (Y up), for the Toonity tools. */
  worldPoint(clientX: number, clientY: number): [number, number] | null {
    return this.toWorld(clientX, clientY);
  }

  /** Where a world point is drawn, in pixels from the Stage's top left, for the Toonity overlay. */
  overlayPoint(world: [number, number]): [number, number] | null {
    const s = this.scale();
    if (!s) return null;
    const root = this.root.getBoundingClientRect();
    return [s.box.left - root.left + s.w / 2 + (world[0] - s.cam.center[0]) * s.k, s.box.top - root.top + s.h / 2 - (world[1] - s.cam.center[1]) * s.k];
  }

  /** Each Toonity rig node's pivot after the last frame shown, in world units, in rig order. */
  toonityPivots(): Array<[number, number]> {
    return this.player?.toonity && this.toonityDoc ? this.player.toonityPivots() : [];
  }

  toonityBones(): Array<{ head: [number, number]; tail: [number, number]; live: boolean }> {
    return this.player?.toonity && this.toonityDoc ? this.player.toonityBones() : [];
  }

  /** Toonity playback in the page: show the kept document at a frame with no round trip to the engine. */
  toonityFrame(frame: number): boolean {
    const player = this.player;
    if (!player?.toonity || !this.toonityDoc) return false;
    try {
      player.toonityShow(frame);
      return true;
    } catch {
      return false;
    }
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
        document.documentElement.dataset.spaceUsed = '1';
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

  zoomNow(): number { return this.zoom; }

  fitView(): void { this.zoom = 1; this.offset = [0, 0]; this.fit(this.player); }

  panBy(dx: number, dy: number): void { this.offset = [this.offset[0] + dx, this.offset[1] + dy]; this.fit(this.player); }

  private fit(player: Player | null): void {
    player?.frame(this.zone || undefined, { zoom: this.zoom, offset: this.offset });
    this.camera = player ? this.framing(player) : null;
    setText(this.zoomText, `${Math.round(this.zoom * 100)}%`);
    if (this.zoomSaid !== this.zoom) { this.zoomSaid = this.zoom; window.dispatchEvent(new CustomEvent(STAGE_ZOOM, { detail: this.zoom })); }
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
    this.paintDraft();
    const show = Boolean(tools().mesh && wire && cam && canvas && !this.clipPlaying && !this.draft);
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

  /** Show a mesh draft over the Stage (null ends it): its vertices in world units at the rest pose, which the Stage
   *  draws the character in while the draft is open. Vertices picked before stay picked while they still exist. */
  editDraft(draft: Draft | null): void {
    const opening = Boolean(draft) && !this.draft;
    const closing = !draft && Boolean(this.draft);
    this.draft = draft;
    if (draft) {
      for (const i of Array.from(this.picked)) if (i >= draft.vertices.length) this.picked.delete(i);
    } else {
      this.picked.clear();
      this.texture = null;
    }
    setClass(this.root, 'is-drafting', Boolean(draft));
    setClass(this.root, 'is-textured', Boolean(draft && this.texture));
    if (opening) void this.restPose();
    if (closing) void this.load();
    this.paintMesh();
    this.tellPicked();
  }

  /** The draft part's own picture laid under the draft at its corners in world units (top-left, top-right,
   *  bottom-left), or null to take it away; shown only while `shown` is true. */
  draftTexture(texture: { url: string; corners: [number, number][] } | null, shown = true): void {
    this.texture = texture && shown ? texture : null;
    const img = this.root.querySelector<SVGImageElement>('.ui-stage-draft-tex');
    if (img && texture && img.getAttribute('href') !== texture.url) img.setAttribute('href', texture.url);
    setClass(this.root, 'is-textured', Boolean(this.texture && this.draft));
    this.paintMesh();
  }

  /** Zoom and pan so the draft's part fills about two thirds of the Stage. */
  frameDraft(): void {
    const d = this.draft;
    const s = this.scale();
    if (!d || !s || !d.vertices.length) return;
    const xs = d.vertices.map((v) => v[0]);
    const ys = d.vertices.map((v) => v[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const fill = Math.min(s.w * 0.66 / Math.max(1e-6, (x1 - x0) * s.k), s.h * 0.66 / Math.max(1e-6, (y1 - y0) * s.k));
    const cx = s.box.left + s.w / 2 + ((x0 + x1) / 2 - s.cam.center[0]) * s.k;
    const cy = s.box.top + s.h / 2 - ((y0 + y1) / 2 - s.cam.center[1]) * s.k;
    this.zoomAt(this.zoom * fill, cx, cy);
    this.panBy(s.box.left + s.w / 2 - cx, s.box.top + s.h / 2 - cy);
  }

  draftPicked(): number[] { return Array.from(this.picked).sort((a, b) => a - b); }

  pickDraft(indices: number[]): void {
    this.picked.clear();
    for (const i of indices) if (this.draft && i < this.draft.vertices.length) this.picked.add(i);
    this.paintDraft();
    this.tellPicked();
  }

  private tellPicked(): void { this.root.dispatchEvent(new CustomEvent('draft-picked', { detail: this.draftPicked(), bubbles: true })); }

  private async restPose(): Promise<void> {
    const player = this.player;
    if (!player) return;
    const [params, controls] = await Promise.all([api.run('character.params'), api.run('character.control_values')]) as [{ result?: { params?: ParamRow[] } }, { result?: { values?: Record<string, number> } }];
    if (player !== this.player || !this.draft) return;
    for (const p of params.result?.params ?? []) player.setParam(p.id, p.default);
    for (const c of Object.keys(controls.result?.values ?? {})) player.setControl(c, undefined);
  }

  private scale(): { w: number; h: number; k: number; cam: Camera; box: DOMRect } | null {
    const canvas = this.canvas;
    const cam = this.camera;
    if (!canvas || !cam || canvas.clientHeight <= 0) return null;
    return { w: canvas.clientWidth, h: canvas.clientHeight, k: canvas.clientHeight / cam.height, cam, box: canvas.getBoundingClientRect() };
  }

  private toWorld(x: number, y: number): [number, number] | null {
    const s = this.scale();
    if (!s) return null;
    return [s.cam.center[0] + (x - s.box.left - s.w / 2) / s.k, s.cam.center[1] - (y - s.box.top - s.h / 2) / s.k];
  }

  private screenOf(i: number): [number, number] | null {
    const s = this.scale();
    const v = this.draft?.vertices[i];
    if (!s || !v) return null;
    const g = this.grab && this.grab.moved && this.picked.has(i) ? this.grab : null;
    const x = v[0] + (g ? g.dx : 0);
    const y = v[1] + (g ? g.dy : 0);
    return [s.w / 2 + (x - s.cam.center[0]) * s.k, s.h / 2 - (y - s.cam.center[1]) * s.k];
  }

  private nearest(x: number, y: number): number {
    const s = this.scale();
    if (!s || !this.draft) return -1;
    const px = x - s.box.left;
    const py = y - s.box.top;
    let best = -1;
    let d = HIT_PX * HIT_PX;
    for (let i = 0; i < this.draft.vertices.length; i++) {
      const p = this.screenOf(i);
      if (!p) continue;
      const e = (p[0] - px) ** 2 + (p[1] - py) ** 2;
      if (e <= d) { d = e; best = i; }
    }
    return best;
  }

  /** The point on the nearest triangle edge within 6 px of the pointer, in client coordinates, so a vertex added there
   *  splits that edge rather than landing beside it; null when no edge is that close. */
  private onEdge(clientX: number, clientY: number): [number, number] | null {
    const d = this.draft;
    const s = this.scale();
    if (!d || !s) return null;
    const px = clientX - s.box.left;
    const py = clientY - s.box.top;
    let best = 36;
    let out: [number, number] | null = null;
    for (const [a, b, c] of d.triangles) {
      for (const [i, j] of [[a, b], [b, c], [c, a]]) {
        const p = this.screenOf(i);
        const r = this.screenOf(j);
        if (!p || !r) continue;
        const vx = r[0] - p[0];
        const vy = r[1] - p[1];
        const len = vx * vx + vy * vy;
        if (len < 1) continue;
        const t = Math.max(0.1, Math.min(0.9, ((px - p[0]) * vx + (py - p[1]) * vy) / len));
        const qx = p[0] + t * vx;
        const qy = p[1] + t * vy;
        const dist = (qx - px) ** 2 + (qy - py) ** 2;
        if (dist < best) { best = dist; out = [qx + s.box.left, qy + s.box.top]; }
      }
    }
    return out;
  }

  /** Mesh draft pointer work: press a vertex to pick it (Shift adds or takes it away) and drag the picked vertices;
   *  press empty Stage and drag a box to pick what it holds, or with Alt draw a lasso round them; the pan tool, Space
   *  and the middle button still pan. */
  private bindDraft(): void {
    const host = this.host;
    host.addEventListener('pointerdown', (e) => {
      if (!this.draft || e.button !== 0 || this.space || tools().tool === 'pan') return;
      const hit = this.nearest(e.clientX, e.clientY);
      host.setPointerCapture(e.pointerId);
      if (hit >= 0) {
        if (e.shiftKey) { if (this.picked.has(hit)) this.picked.delete(hit); else this.picked.add(hit); }
        else if (!this.picked.has(hit)) { this.picked.clear(); this.picked.add(hit); }
        if (this.picked.has(hit)) this.grab = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
        this.paintDraft();
        this.tellPicked();
        return;
      }
      const s = this.scale();
      if (!s) return;
      const x = e.clientX - s.box.left;
      const y = e.clientY - s.box.top;
      this.lasso = { id: e.pointerId, x, y, x1: x, y1: y, add: e.shiftKey, path: e.altKey ? [x, y] : null };
    });
    host.addEventListener('pointermove', (e) => {
      const s = this.scale();
      if (!s) return;
      const g = this.grab;
      if (g && g.id === e.pointerId) {
        const sx = e.clientX - g.x;
        const sy = e.clientY - g.y;
        if (!g.moved && Math.abs(sx) + Math.abs(sy) < 3) return;
        g.moved = true;
        g.dx = sx / s.k;
        g.dy = -sy / s.k;
        this.dragged = true;
        this.paintDraft();
        return;
      }
      const l = this.lasso;
      if (l && l.id === e.pointerId) {
        l.x1 = e.clientX - s.box.left;
        l.y1 = e.clientY - s.box.top;
        if (l.path) l.path.push(l.x1, l.y1);
        if (Math.abs(l.x1 - l.x) + Math.abs(l.y1 - l.y) > 3) this.dragged = true;
        this.paintDraft();
      }
    });
    const up = (e: PointerEvent): void => {
      const g = this.grab;
      if (g && g.id === e.pointerId) {
        this.grab = null;
        if (g.moved) this.root.dispatchEvent(new CustomEvent('draft-move', { detail: { vertices: this.draftPicked(), dx: g.dx, dy: g.dy }, bubbles: true }));
        return;
      }
      const l = this.lasso;
      if (!l || l.id !== e.pointerId) return;
      this.lasso = null;
      if (!l.add) this.picked.clear();
      const [x0, x1] = [Math.min(l.x, l.x1), Math.max(l.x, l.x1)];
      const [y0, y1] = [Math.min(l.y, l.y1), Math.max(l.y, l.y1)];
      const ring = l.path;
      if (ring && ring.length >= 6) {
        const inside = (px: number, py: number): boolean => {
          let hit = false;
          for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
            const [xi, yi, xj, yj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
            if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
          }
          return hit;
        };
        for (let i = 0; i < (this.draft?.vertices.length ?? 0); i++) {
          const p = this.screenOf(i);
          if (p && inside(p[0], p[1])) this.picked.add(i);
        }
      } else if (!ring && x1 - x0 + (y1 - y0) > 3) {
        for (let i = 0; i < (this.draft?.vertices.length ?? 0); i++) {
          const p = this.screenOf(i);
          if (p && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) this.picked.add(i);
        }
      }
      this.paintDraft();
      this.tellPicked();
    };
    host.addEventListener('pointerup', up);
    host.addEventListener('pointercancel', up);
  }

  private paintDraft(): void {
    const svg = this.draftSvg;
    const d = this.draft;
    const s = this.scale();
    const show = Boolean(d && s && !this.clipPlaying);
    if (svg.hasAttribute('hidden') === show) svg.toggleAttribute('hidden', !show);
    if (!show || !d || !s) return;
    const tex = q<SVGImageElement>(svg, '.ui-stage-draft-tex');
    const t = this.texture;
    if (t && t.corners.length === 3) {
      const [tl, tr, bl] = t.corners.map(([x, y]) => [s.w / 2 + (x - s.cam.center[0]) * s.k, s.h / 2 - (y - s.cam.center[1]) * s.k]);
      const m = `matrix(${[tr[0] - tl[0], tr[1] - tl[1], bl[0] - tl[0], bl[1] - tl[1], tl[0], tl[1]].map((v) => v.toFixed(2)).join(' ')})`;
      if (tex.getAttribute('transform') !== m) tex.setAttribute('transform', m);
    }
    if (tex.getAttribute('visibility') !== (t ? 'visible' : 'hidden')) tex.setAttribute('visibility', t ? 'visible' : 'hidden');
    const at = (i: number): string => { const p = this.screenOf(i); return p ? `${p[0].toFixed(1)} ${p[1].toFixed(1)}` : '0 0'; };
    const seen = new Set<string>();
    let tris = '';
    for (const [a, b, c] of d.triangles) {
      for (const [p, r] of [[a, b], [b, c], [c, a]]) {
        const key = p < r ? `${p}-${r}` : `${r}-${p}`;
        if (seen.has(key)) continue;
        seen.add(key);
        tris += `M${at(p)}L${at(r)}`;
      }
    }
    let edges = '';
    for (const [a, b] of d.edges) edges += `M${at(a)}L${at(b)}`;
    let sum = 0;
    let count = 0;
    for (const [a, b] of d.triangles.slice(0, 200)) {
      const p = this.screenOf(a);
      const r = this.screenOf(b);
      if (p && r) { sum += Math.hypot(p[0] - r[0], p[1] - r[1]); count++; }
    }
    const mark = Math.max(3, Math.min(7, count ? (sum / count) * 0.4 : 6));
    if (svg.style.getPropertyValue('--mark') !== `${mark.toFixed(1)}px`) svg.style.setProperty('--mark', `${mark.toFixed(1)}px`);
    let points = '';
    let picked = '';
    for (let i = 0; i < d.vertices.length; i++) {
      if (this.picked.has(i)) picked += `M${at(i)}h0`;
      else points += `M${at(i)}h0`;
    }
    svg.setAttribute('viewBox', `0 0 ${s.w} ${s.h}`);
    q(svg, '.ui-stage-draft-tris').setAttribute('d', tris);
    q(svg, '.ui-stage-draft-edges').setAttribute('d', edges);
    q(svg, '.ui-stage-draft-points').setAttribute('d', points);
    q(svg, '.ui-stage-draft-picked').setAttribute('d', picked);
    const box = q(svg, '.ui-stage-draft-box');
    const l = this.lasso;
    const square = l && !l.path ? l : null;
    box.setAttribute('x', String(square ? Math.min(square.x, square.x1) : 0));
    box.setAttribute('y', String(square ? Math.min(square.y, square.y1) : 0));
    box.setAttribute('width', String(square ? Math.abs(square.x1 - square.x) : 0));
    box.setAttribute('height', String(square ? Math.abs(square.y1 - square.y) : 0));
    const ring = l?.path;
    let loop = '';
    if (ring && ring.length >= 4) {
      loop = `M${ring[0].toFixed(1)} ${ring[1].toFixed(1)}`;
      for (let i = 2; i < ring.length; i += 2) loop += `L${ring[i].toFixed(1)} ${ring[i + 1].toFixed(1)}`;
      loop += 'Z';
    }
    q(svg, '.ui-stage-draft-lasso').setAttribute('d', loop);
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

  showPlaying(on: boolean): boolean {
    if (!this.player) return false;
    if (on === this.clipPlaying) return true;
    this.clipPlaying = on;
    this.paintMesh();
    return true;
  }

  applySample(sample: { params?: Record<string, number>; controls?: Record<string, number>; expressions?: Record<string, number>; visemes?: Record<string, number> }): void {
    const player = this.player;
    if (!player) return;
    for (const [p, v] of Object.entries(sample.params ?? {})) player.setParam(p, v);
    for (const [c, v] of Object.entries(sample.controls ?? {})) player.setControl(c, v);
    for (const [x, v] of Object.entries(sample.expressions ?? {})) player.setExpressionWeight(x, v);
    for (const [m, v] of Object.entries(sample.visemes ?? {})) player.setVisemeWeight(m, v);
  }

  releaseSample(sample: { controls?: Record<string, number>; expressions?: Record<string, number>; visemes?: Record<string, number> }): void {
    const player = this.player;
    if (!player) return;
    for (const c of Object.keys(sample.controls ?? {})) player.setControl(c, undefined);
    for (const x of Object.keys(sample.expressions ?? {})) player.setExpressionWeight(x, undefined);
    for (const m of Object.keys(sample.visemes ?? {})) player.setVisemeWeight(m, undefined);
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
    if (RELOAD.has(change)) void this.load(change === 'shaped');
  }

  private drop(): void {
    this.ticket++;
    this.player?.dispose();
    this.player = null;
    this.canvas?.remove();
    this.canvas = null;
  }

  async load(keepFraming = false): Promise<void> {
    const ticket = ++this.ticket;
    const kept = keepFraming ? this.camera : null;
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
      const posed = (await api.run('toonity.state')) as { result?: ToonityState };
      this.toonityDoc = '';
      if (posed.result?.rig || (posed.result?.doc?.rig?.nodes?.length ?? 0) > 0) this.toonity(player, posed.result ?? {});
      this.fit(player);
      if (kept) player.setCamera(kept);
      this.live(player);
      requestAnimationFrame(() => {
        if (ticket !== this.ticket) { player.dispose(); back.remove(); return; }
        setClass(back, 'is-back', false);
        const old = this.canvas;
        this.player?.dispose();
        old?.remove();
        this.player = player;
        this.canvas = back;
        this.camera = kept ?? this.framing(player);
        this.paintMesh();
        if (this.draft) void this.restPose();
        this.root.dispatchEvent(new CustomEvent('stage-loaded'));
      });
      this.say(player.loadWarnings.length ? `Drawn with ${player.loadWarnings.length} warning(s): ${player.loadWarnings[0]}` : '');
    } catch (err) {
      if (ticket === this.ticket) this.say(`The Stage could not draw this character: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
