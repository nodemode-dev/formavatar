/**
 * A `.clm` file playing on a canvas.
 *
 * Modified by FormAvatar from catchlight 0.11.0 (packages/player/src/player.ts):
 * a player made from a module with ToonityStage can take a Toonity pose.
 * Licensed under the Apache License 2.0.
 */
import { HitTester } from "./hit.js";
import type { HitTesterOptions } from "./hit.js";
import type { Camera } from "./camera.js";
import { Playback } from "./playback.js";
import type { Param } from "./playback.js";
import type { PlayerModule } from "./wasm.js";
/**
 * An opaque sRGB colour, each channel 0..1, or `"transparent"` to show the
 * page wherever the model does not draw.
 */
export type Background = readonly [red: number, green: number, blue: number] | "transparent";
export interface PlayerOptions {
    /** Dark grey when unset. */
    background?: Background;
}
/** A box on the canvas in CSS pixels, from its top-left. */
export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface FrameOptions {
    /** The margin around what is framed, as a fraction of its size. 0.35 when unset. */
    padding?: number;
    /** Draws it this many times as large as the fit. 1 when unset. */
    zoom?: number;
    /** Moves it off the centre by CSS pixels, right and down. */
    offset?: readonly [x: number, y: number];
}
export interface SnapshotOptions extends FrameOptions {
    /** The picture's size in pixels, which `offset` counts in too. 512 each when unset. */
    width?: number;
    height?: number;
    /** The zone to frame: everything drawn when unset, or when the model does not mark it. */
    zone?: string;
    /** Transparent when unset. */
    background?: Background;
}
export declare class Player extends Playback {
    #private;
    /** What reading an older file changed to open it, worded for the user. */
    readonly loadWarnings: readonly string[];
    readonly gpuTier: string;
    private constructor();
    /**
     * Draws the model in `clm` on `canvas` and frames all of it. `wasm` is the
     * initialized `@catchlight/player/wasm`, or the editor's module. Rejects
     * when the file cannot be read, or the browser has neither WebGPU nor
     * WebGL2.
     */
    static create(wasm: PlayerModule, canvas: HTMLCanvasElement, clm: Uint8Array | ArrayBuffer, { background }?: PlayerOptions): Promise<Player>;
    /** Whether this player can take a Toonity pose: made from FormAvatar's module. */
    get toonity(): boolean;
    /**
     * Solves a Toonity rig and pose at `time` seconds and lays the result over
     * the puppet, in place of the last one. Gives back the nodes the model
     * lacks. Throws when the module has no Toonity or either cannot be read.
     */
    toonityApply(rig: object | string, pose: object | string, time?: number): string[];
    /** Keeps a Toonity document (the rig and timeline a character carries) for toonityShow. */
    toonitySetDoc(doc: object | string): void;
    /** Looks through the kept document's scene camera from the next toonityShow, or shows the rig as posed (the default). */
    toonityCamera(on: boolean): void;
    /** Shows the kept document at a frame (fractional frames interpolate), an optional pose over it. */
    toonityShow(frame: number, pose?: object | string): string[];
    /** Each rig node's pivot after the last toonityShow, in world units, in rig order. */
    toonityPivots(): Array<[number, number]>;
    /** Each bone's posed head and tail after the last toonityShow, in world units, and whether its Vitruvian Bones set is showing, in skeleton order. */
    toonityBones(): Array<{
        head: [number, number];
        tail: [number, number];
        live: boolean;
    }>;
    /** The kept document's length in frames and frame rate, or undefined. */
    toonityLength(): {
        frames: number;
        fps: number;
    } | undefined;
    /** Lets go of the Toonity pose; gives back how many nodes it held. */
    toonityClear(): number;
    /** The nodes the Toonity pose holds now. */
    toonityPosed(): string[];
    /** The `nodemode.toonity` extension's version in the model, or `undefined`. */
    toonityExtension(): number | undefined;
    /**
     * One picture of the model in `clm` at rest, with straight alpha, drawn
     * without a canvas on the page: a thumbnail for a list of models. Rejects
     * as [`create`] does. Every snapshot of a module draws on one device, kept
     * for the page's life, one after another.
     */
    static snapshot(wasm: PlayerModule, clm: Uint8Array | ArrayBuffer, options?: SnapshotOptions): Promise<ImageData>;
    get closed(): boolean;
    /** Source node and texture counts, and the total area of the encoded textures in pixels. */
    modelStats(): {
        nodes: number;
        textures: number;
        texels: number;
    };
    /** The names [`play`] takes. */
    clips(): string[];
    /** The names [`setExpressionWeight`] takes. */
    expressions(): string[];
    /** The names [`setVisemeWeight`] takes. */
    visemes(): string[];
    /** The humanoid controls the model maps, which [`setControl`] takes. */
    controls(): string[];
    params(): Param[];
    /** The zones the model marks. */
    zones(): string[];
    /**
     * Fits `zone`, or everything drawn, where it is now. The camera does not
     * follow it, but fits that box again, with the same options, when the
     * canvas changes shape. False, with the camera unmoved, when the model does
     * not mark the zone or nothing draws in it.
     */
    frame(zone?: string, { padding, zoom, offset }?: FrameOptions): boolean;
    setCamera(camera: Camera): void;
    setBackground(background: Background): void;
    /**
     * Turns the eyes, and the head a little after them, toward `(x, y)` in CSS
     * pixels from the canvas's top-left, as `offsetX` and `offsetY` are; the
     * point may lie outside the canvas. With no point the model looks ahead
     * again. Eased, so it can be called on every pointer move, and a control
     * that has a live value is left to it.
     */
    lookAt(x?: number, y?: number): void;
    /**
     * Where a zone is drawn in the last pose, in CSS pixels from the canvas's
     * top-left as `offsetX` and `offsetY` are; it may reach outside the canvas.
     * For what the page lays over the model, such as a speech bubble by the
     * head. `undefined` when the model does not mark the zone, nothing draws in
     * it, the canvas has no box, or a frame is being drawn: keep the last one.
     */
    zoneRect(zone: string): Rect | undefined;
    /**
     * Makes what answers whether the model draws under a pointer. It decodes
     * the alpha of every texture first, a fraction of a second spread over
     * tasks, and keeps it until disposed: megabytes for a large model, which
     * `detail` trades against accuracy. Rejects when the player is disposed
     * before it is ready.
     */
    hitTester(options?: HitTesterOptions): Promise<HitTester>;
    /**
     * The picture as last drawn, in device pixels with straight alpha. It is
     * drawn again for this without advancing anything, so it works while
     * paused. Reading the canvas itself gives a blank image outside the task
     * that drew it.
     */
    capture(): Promise<ImageData>;
    /** Stops drawing and time; [`resume`] carries on from the same pose. */
    pause(): void;
    resume(): void;
    /** Frees the model and the GPU. The canvas cannot be used again on WebGL2. */
    dispose(): void;
}
