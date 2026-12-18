/* tslint:disable */
/* eslint-disable */

export class Gpu {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Request an adapter and device: WebGPU first, then WebGL2 from a second
     * instance. `canvas` is the first viewport's; WebGL2 needs it because its
     * adapter is that canvas's context.
     */
    static acquire(canvas: HTMLCanvasElement): Promise<Gpu>;
    /**
     * The largest surface this device will configure, in device pixels per
     * axis. A canvas above it goes black with no other symptom.
     */
    maxSize(): number;
    /**
     * `"webgpu"` or `"webgl2"`, for status lines and bug reports; nothing above
     * this crate may branch on it.
     */
    tier(): string;
}

/**
 * Holds the alpha of a player's textures, which is why a page makes one
 * only when it means to ask.
 */
export class HitTester {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Whether the model, as posed now, draws within the radii of `(x, y)` on
     * `viewport`, sampling every `spacing`. All are fractions of the canvas:
     * `(0, 0)` its top-left and `(1, 1)` its bottom-right.
     */
    hit(viewport: Viewport, x: number, y: number, radius_x: number, radius_y: number, spacing_x: number, spacing_y: number): boolean;
    /**
     * Hits nothing until [`Self::prepare`] has been called for each of
     * [`Self::textures`]. `threshold` is the least alpha, 0..=255, that
     * counts; alpha is kept at one texel per `detail` by `detail` of a
     * texture.
     */
    constructor(player: Player, threshold: number, detail: number);
    /**
     * Decodes one texture's alpha. Tens of milliseconds for a large one, so a
     * page spreads the calls over tasks.
     */
    prepare(index: number): void;
    /**
     * How many textures the model has now.
     */
    textures(): number;
    /**
     * What draws at `(x, y)` on `viewport`, fractions of the canvas as
     * [`Self::hit`] takes them, as posed now: JSON
     * `{ parts: [{ id, name, zones }], band }`, the parts front to back.
     * `undefined` where nothing draws. For a press, not every move.
     */
    touch(viewport: Viewport, x: number, y: number): string | undefined;
}

/**
 * A handle: every player made from one scene poses and draws the same puppet.
 */
export class Player {
    free(): void;
    [Symbol.dispose](): void;
    blinking(): boolean;
    /**
     * `[min_x, min_y, max_x, max_y]` in world units, Y-up; `undefined` when
     * nothing is drawn.
     */
    bounds(): Float32Array | undefined;
    clearInputs(): void;
    clearVoice(): void;
    clips(): string[];
    controls(): string[];
    /**
     * Shows expression `name`, eased over `seconds` to `weight` as the one
     * shown before eases out, and out again after `hold` seconds when
     * given; `undefined` eases out whatever is shown. `false` when the model
     * has no such expression.
     */
    express(name: string | null | undefined, weight: number, seconds: number, hold?: number | null): boolean;
    expressions(): string[];
    /**
     * As JSON `{ controls, expressions, visemes }`, each a map of name to
     * value.
     */
    inputs(): string;
    /**
     * The visemes a voice drives; lip sync leaves every other at zero.
     */
    lipSyncVisemes(): string[];
    /**
     * What reading an older file changed to open it.
     */
    loadWarnings(): string[];
    /**
     * Turns the eyes and the head toward a world point; with either
     * coordinate `undefined`, ahead again.
     */
    lookAt(x?: number | null, y?: number | null): void;
    /**
     * Counts source textures at their original dimensions, before GPU cropping.
     */
    modelStats(): string;
    motionPaused(): boolean;
    motionRunning(): boolean;
    /**
     * Plays the model in a `.clm` file's bytes; throws a string when they
     * cannot be read.
     */
    constructor(clm: Uint8Array | number[]);
    paramValue(id: string): number | undefined;
    /**
     * As JSON `[{ id, name, min, max, default }]`.
     */
    params(): string;
    play(name: string): boolean;
    /**
     * As JSON `{ name, time, frame }`; `undefined` when nothing plays.
     */
    playing(): string | undefined;
    /**
     * A mono voice's next samples, which the mouth follows, its shapes
     * read by `"fitted"` (the default) or `"formants"`; any other reader
     * is ignored.
     */
    pushVoice(samples: Float32Array | number[], sample_rate: number, reader?: string | null): void;
    setBlinking(blinking: boolean): void;
    /**
     * `undefined` clears the control's live value.
     */
    setControl(name: string, value?: number | null): void;
    setExpressionWeight(name: string, weight?: number | null): void;
    setMotionPaused(paused: boolean): void;
    setParam(id: string, value: number): boolean;
    setVisemeWeight(name: string, weight?: number | null): void;
    stop(): void;
    visemes(): string[];
    /**
     * How far, in seconds, the mouth runs behind a voice at
     * `sample_rate` Hz.
     */
    voiceLatency(sample_rate: number): number;
    /**
     * As JSON `{ level, visemes }`; `undefined` with no voice.
     */
    voice(): string | undefined;
    /**
     * `[min_x, min_y, max_x, max_y]` in world units, Y-up; `undefined` when
     * the zone is unmarked or draws nothing.
     */
    zoneBounds(zone: string): Float32Array | undefined;
    zones(): string[];
}

export class ToonityStage {
    free(): void;
    [Symbol.dispose](): void;
    apply(rig: string, pose: string, time: number): string[];
    /**
     * Where each bone is after the last showFrame, in world units: head x, head y, tail x, tail y, then 1 when its Vitruvian Bones set is showing and 0 when not, per bone, in skeleton order.
     */
    bones(): Float32Array;
    clear(): number;
    docLength(): Float32Array | undefined;
    extensionVersion(): number | undefined;
    /**
     * Whether the document keys a scene camera.
     */
    hasCamera(): boolean;
    constructor(clm: Uint8Array | number[]);
    /**
     * Where each rig node's pivot is on screen after the last showFrame, in world units: x and y pairs in rig order.
     */
    pivots(): Float32Array;
    player(): Player;
    posed(): string[];
    /**
     * Look through the scene camera (true) or at the rig as posed (false), from the next showFrame.
     */
    setCamera(on: boolean): void;
    setDoc(doc: string): void;
    showFrame(frame: number, pose?: string | null): string[];
}

export class Viewport {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Where the world point `(x, y)`, Y-up, is drawn: `[x, y]` in fractions of
     * the canvas from its top-left, which may lie outside 0..1. `undefined`
     * while a frame holds the viewport.
     */
    canvasAt(x: number, y: number): Float32Array | undefined;
    /**
     * Marks the picture stale; at most one frame follows.
     */
    invalidate(): void;
    /**
     * Draws `player` on `canvas` until [`Viewport::stop`]. The canvas's current
     * `width`/`height` are the initial backing store.
     */
    constructor(gpu: Gpu, player: Player, canvas: HTMLCanvasElement);
    /**
     * Redraws the current frame at the last timestamp and answers it as
     * `{ width, height, rgba }`: sRGB bytes in RGBA order with straight alpha,
     * top row first. It is the frame as rendered, not as the page shows it.
     */
    readback(): Promise<any>;
    /**
     * Reconfigures for a canvas whose backing store is now `width` × `height`
     * **device** pixels. The caller sets `canvas.width`/`canvas.height` to the
     * same two numbers.
     */
    resize(width: number, height: number): void;
    /**
     * Clears to an opaque sRGB colour, each channel 0..1.
     */
    setBackground(red: number, green: number, blue: number): void;
    /**
     * Points the camera at `(center_x, center_y)` in world units, framing
     * `height` world units vertically.
     */
    setCamera(center_x: number, center_y: number, height: number): void;
    /**
     * Clears to nothing, so the page shows wherever the model does not draw,
     * until [`Viewport::set_background`].
     */
    setTransparent(): void;
    /**
     * Starts the frame loop; idempotent.
     */
    start(): void;
    /**
     * Stops the frame loop; idempotent.
     */
    stop(): void;
    /**
     * The world point `[x, y]`, Y-up, drawn at `(x, y)` on the canvas,
     * fractions of it from its top-left, which may lie outside 0..1.
     * `undefined` while a frame holds the viewport.
     */
    worldAt(x: number, y: number): Float32Array | undefined;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_gpu_free: (a: number, b: number) => void;
    readonly __wbg_hittester_free: (a: number, b: number) => void;
    readonly __wbg_player_free: (a: number, b: number) => void;
    readonly __wbg_toonitystage_free: (a: number, b: number) => void;
    readonly __wbg_viewport_free: (a: number, b: number) => void;
    readonly gpu_acquire: (a: any) => any;
    readonly gpu_maxSize: (a: number) => number;
    readonly gpu_tier: (a: number) => [number, number];
    readonly hittester_hit: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly hittester_new: (a: number, b: number, c: number) => number;
    readonly hittester_prepare: (a: number, b: number) => void;
    readonly hittester_textures: (a: number) => number;
    readonly hittester_touch: (a: number, b: number, c: number, d: number) => [number, number];
    readonly player_blinking: (a: number) => number;
    readonly player_bounds: (a: number) => [number, number];
    readonly player_clearInputs: (a: number) => void;
    readonly player_clearVoice: (a: number) => void;
    readonly player_clips: (a: number) => [number, number];
    readonly player_controls: (a: number) => [number, number];
    readonly player_express: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly player_expressions: (a: number) => [number, number];
    readonly player_inputs: (a: number) => [number, number];
    readonly player_lipSyncVisemes: (a: number) => [number, number];
    readonly player_loadWarnings: (a: number) => [number, number];
    readonly player_lookAt: (a: number, b: number, c: number) => void;
    readonly player_modelStats: (a: number) => [number, number];
    readonly player_motionPaused: (a: number) => number;
    readonly player_motionRunning: (a: number) => number;
    readonly player_new: (a: number, b: number) => [number, number, number];
    readonly player_paramValue: (a: number, b: number, c: number) => number;
    readonly player_params: (a: number) => [number, number];
    readonly player_play: (a: number, b: number, c: number) => number;
    readonly player_playing: (a: number) => [number, number];
    readonly player_pushVoice: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly player_setBlinking: (a: number, b: number) => void;
    readonly player_setControl: (a: number, b: number, c: number, d: number) => void;
    readonly player_setExpressionWeight: (a: number, b: number, c: number, d: number) => void;
    readonly player_setMotionPaused: (a: number, b: number) => void;
    readonly player_setParam: (a: number, b: number, c: number, d: number) => number;
    readonly player_setVisemeWeight: (a: number, b: number, c: number, d: number) => void;
    readonly player_stop: (a: number) => void;
    readonly player_visemes: (a: number) => [number, number];
    readonly player_voice: (a: number) => [number, number];
    readonly player_voiceLatency: (a: number, b: number) => number;
    readonly player_zoneBounds: (a: number, b: number, c: number) => [number, number];
    readonly player_zones: (a: number) => [number, number];
    readonly toonitystage_apply: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly toonitystage_bones: (a: number) => [number, number];
    readonly toonitystage_clear: (a: number) => [number, number, number];
    readonly toonitystage_docLength: (a: number) => [number, number];
    readonly toonitystage_extensionVersion: (a: number) => number;
    readonly toonitystage_hasCamera: (a: number) => number;
    readonly toonitystage_new: (a: number, b: number) => [number, number, number];
    readonly toonitystage_pivots: (a: number) => [number, number];
    readonly toonitystage_player: (a: number) => number;
    readonly toonitystage_posed: (a: number) => [number, number];
    readonly toonitystage_setCamera: (a: number, b: number) => void;
    readonly toonitystage_setDoc: (a: number, b: number, c: number) => [number, number];
    readonly toonitystage_showFrame: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly viewport_canvasAt: (a: number, b: number, c: number) => [number, number];
    readonly viewport_invalidate: (a: number) => void;
    readonly viewport_new: (a: number, b: number, c: any) => [number, number, number];
    readonly viewport_readback: (a: number) => [number, number, number];
    readonly viewport_resize: (a: number, b: number, c: number) => void;
    readonly viewport_setBackground: (a: number, b: number, c: number, d: number) => void;
    readonly viewport_setCamera: (a: number, b: number, c: number, d: number) => void;
    readonly viewport_setTransparent: (a: number) => void;
    readonly viewport_start: (a: number) => void;
    readonly viewport_stop: (a: number) => void;
    readonly viewport_worldAt: (a: number, b: number, c: number) => [number, number];
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___f64______true_: (a: number, b: number, c: number) => void;
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___js_sys_e2b05dc4e0fda0f9___Function_fn_wasm_bindgen_1aa851026e2ad2b0___JsValue_____wasm_bindgen_1aa851026e2ad2b0___sys__Undefined___js_sys_e2b05dc4e0fda0f9___Function_fn_wasm_bindgen_1aa851026e2ad2b0___JsValue_____wasm_bindgen_1aa851026e2ad2b0___sys__Undefined_______true_: (a: number, b: number, c: any, d: any) => void;
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___wasm_bindgen_1aa851026e2ad2b0___JsValue__core_6a51abefd5362b2___result__Result_____wasm_bindgen_1aa851026e2ad2b0___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___wasm_bindgen_1aa851026e2ad2b0___sys__JsNullable_wgpu_f33d6657423cb18c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_6a51abefd5362b2___result__Result_____wasm_bindgen_1aa851026e2ad2b0___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___wasm_bindgen_1aa851026e2ad2b0___sys__JsNullable_wgpu_f33d6657423cb18c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_6a51abefd5362b2___result__Result_____wasm_bindgen_1aa851026e2ad2b0___JsError___true__72: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___wasm_bindgen_1aa851026e2ad2b0___sys__JsNullable_wgpu_f33d6657423cb18c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_6a51abefd5362b2___result__Result_____wasm_bindgen_1aa851026e2ad2b0___JsError___true__73: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___wasm_bindgen_1aa851026e2ad2b0___JsValue______true_: (a: number, b: number, c: any) => void;
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___wgpu_f33d6657423cb18c___backend__webgpu__webgpu_sys__gen_GpuDeviceLostInfo__GpuDeviceLostInfo______true_: (a: number, b: number, c: any) => void;
    readonly wasm_bindgen_1aa851026e2ad2b0___convert__closures_____invoke___wgpu_f33d6657423cb18c___backend__webgpu__webgpu_sys__gen_GpuDeviceLostInfo__GpuDeviceLostInfo______true__71: (a: number, b: number, c: any) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_destroy_closure: (a: number, b: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
