/** What a page does with a puppet on screen, whoever holds its model. */
import type { Bounds } from "./camera.js";
import type { WasmPlayer } from "./wasm.js";
export type Unsubscribe = () => void;
/**
 * Live inputs by name: humanoid controls, and expression and viseme weights.
 * Never written to the model.
 */
export interface LiveInputs {
    controls: Record<string, number>;
    expressions: Record<string, number>;
    visemes: Record<string, number>;
}
/**
 * How a voice's mouth shapes are read: `"fitted"`, the default, by a small
 * network fitted to synthesized speech; `"formants"` by rules on the vowel's
 * formants, with no fitted data.
 */
export type ShapeReader = "fitted" | "formants";
/** What the heard voice gives the mouth. */
export interface Voice {
    /** How loud it is, 0..1, against the room and the speaker. */
    level: number;
    /** The weight lip sync gives each viseme it plays. */
    visemes: Record<string, number>;
}
/** The clip that plays: seconds from its start, and the fractional frame. */
export interface Playing {
    name: string;
    time: number;
    frame: number;
}
export interface ExpressOptions {
    /** How strongly it shows, 0..1. 1 when unset. */
    weight?: number;
    /** Seconds it takes to ease in, and the one before it to ease out. 0.3 when unset. */
    fade?: number;
    /** Seconds it stays before easing out again by itself. It stays when unset. */
    hold?: number;
}
export interface Param {
    id: string;
    name: string;
    min: number;
    max: number;
    default: number;
}
/** Poses and plays one puppet; nothing here changes its model. */
export declare abstract class Playback {
    #private;
    /** Treat as gone once [`closed`]. */
    readonly player: WasmPlayer;
    abstract readonly closed: boolean;
    constructor(player: WasmPlayer);
    /** Repaints; authors nothing. Clears the live controls mapped onto `param`. */
    setParam(param: string, value: number): boolean;
    /** Gives a humanoid control a live value; `undefined` clears it. Authors nothing. */
    setControl(control: string, value: number | undefined): void;
    /** Gives an expression a live `weight` (0..1); `undefined` clears it. */
    setExpressionWeight(expression: string, weight: number | undefined): void;
    /** Gives a viseme a live `weight` (0..1); `undefined` clears it. */
    setVisemeWeight(viseme: string, weight: number | undefined): void;
    clearInputs(): void;
    /**
     * Hears a mono voice's next `samples` at `sampleRate` Hz, in order and
     * without gaps, its shapes read by `reader`. The mouth follows it, its
     * visemes raised over the live ones, until `clearVoice`. A new rate or
     * reader starts it afresh. Never one of `inputs()`; authors nothing.
     */
    pushVoice(samples: Float32Array, sampleRate: number, reader?: ShapeReader): void;
    /** How far, in seconds, the mouth runs behind a voice at `sampleRate` Hz. */
    voiceLatency(sampleRate: number): number;
    /** The visemes a voice drives, in order; lip sync leaves every other at zero. */
    lipSyncVisemes(): readonly string[];
    /** What the voice gives the mouth now; `undefined` with none. */
    voice(): Voice | undefined;
    /** Stops following the voice; the mouth returns at once. */
    clearVoice(): void;
    /**
     * Shows `expression`, easing into it as the one shown before eases out;
     * `undefined` eases back to no expression. It plays over the live
     * expression weights without being one of `inputs()`, and authors
     * nothing. False, with nothing changed, when the model has no expression
     * of that name.
     */
    express(expression: string | undefined, { weight, fade, hold }?: ExpressOptions): boolean;
    /**
     * Whether the eyes blink by themselves, at uneven intervals. Off until
     * asked for. An eye a live control holds is left to it.
     */
    setBlinking(blinking: boolean): void;
    blinking(): boolean;
    /** This tab's live inputs; the same object until they change. */
    inputs(): LiveInputs;
    /** Plays the model's clip named `clip` from its start; false when there is none. */
    play(clip: string): boolean;
    stop(): void;
    /** Where the playing clip is after the last frame; `undefined` when none plays. */
    playing(): Playing | undefined;
    paramValue(param: string): number | undefined;
    /** Pauses the motion responses, such as swaying hair; a clip plays on. */
    setMotionPaused(paused: boolean): void;
    motionPaused(): boolean;
    /** Neither paused nor held by an editor. */
    motionRunning(): boolean;
    /**
     * Posed Y-up world box `[min_x, min_y, max_x, max_y]` from the last tick;
     * `undefined` before the first tick or when nothing draws.
     */
    bounds(): Bounds | undefined;
    /** A zone's box in the last pose; `undefined` when unmarked or undrawn. */
    zoneBounds(zone: string): Bounds | undefined;
    invalidate(): void;
    onInvalidate: (listener: () => void) => Unsubscribe;
    protected clearInvalidate(): void;
}
export declare function boundsOf(box: Float32Array | undefined): Bounds | undefined;
