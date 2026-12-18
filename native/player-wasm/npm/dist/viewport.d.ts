/**
 * The canvas half of the viewport: sizing and lifecycle. The renderer owns the
 * frame loop; this side owns the element. The backing store comes from
 * `device-pixel-content-box`, because multiplying a CSS size by
 * `devicePixelRatio` rounds twice and blurs. A viewport runs only while
 * started, on screen, and the page is visible.
 */
import type { Playback, Unsubscribe } from "./playback.js";
import type { Size } from "./camera.js";
import type { WasmFrame, WasmViewport } from "./wasm.js";
/**
 * Canvas property resolving to the current frame, for test drivers that run in
 * the page and cannot import this bundle.
 */
export declare const READBACK = "__catchlightReadback";
export declare class Viewport {
    #private;
    constructor(wasm: WasmViewport, canvas: HTMLCanvasElement, playback?: Playback, maxSize?: number);
    /** Device pixels, RGBA. For tests; redraws once and advances nothing. */
    readback(): Promise<WasmFrame>;
    /**
     * The picture as last drawn, in device pixels with straight alpha. It is
     * drawn again for this without advancing anything, so it works while
     * stopped. Reading the canvas itself gives a blank image outside the task
     * that drew it.
     */
    capture(): Promise<ImageData>;
    /** Idempotent, and restartable after `stop` (React StrictMode remounts). */
    start(): void;
    /** The canvas and GPU state stay, so `start` resumes. */
    stop(): void;
    /** Cheap enough to call per pointer move. */
    invalidate(): void;
    /** Frames `height` world units vertically, centred on `(x, y)`. */
    setCamera(x: number, y: number, height: number): void;
    /** An opaque sRGB colour, each channel 0..1. */
    setBackground(red: number, green: number, blue: number): void;
    /** Shows the page wherever the model does not draw, until `setBackground`. */
    setTransparent(): void;
    /** Device pixels; zero until the canvas is first measured. */
    get size(): Readonly<Size>;
    onResize(listener: (size: Size) => void): Unsubscribe;
    dispose(): void;
}
/** Prefers the browser-measured device pixels over `devicePixelRatio` math. */
export declare function devicePixelSize(entry: ResizeObserverEntry, ratio: number): {
    width: number;
    height: number;
};
