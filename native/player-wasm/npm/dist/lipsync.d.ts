/**
 * Lip sync from audio the page plays or hears. Web Audio taps the source, and
 * every animation frame hands the puppet the samples rendered since the
 * last, from which it reads the mouth.
 */
import type { Playback, ShapeReader, Voice } from "./playback.js";
/**
 * A microphone or call stream, an `<audio>` or `<video>` element, or a node
 * of the page's own audio graph, such as the gain its speech plays through.
 */
export type VoiceSource = MediaStream | HTMLMediaElement | AudioNode;
export interface LipSyncOptions {
    /** How the mouth's shapes are read; the default when unset. */
    reader?: ShapeReader;
    /**
     * Delays an element's sound by the lip sync's latency, so the mouth keeps
     * time with it instead of trailing. Only an element's sound passes through
     * here to be delayed; a stream is played elsewhere, or is a live speaker.
     */
    delaySound?: boolean;
}
export interface LipSync {
    /** What the voice gives the mouth now; `undefined` once stopped. */
    readonly voice: Voice | undefined;
    /** Stops listening. A source passed in stays the caller's and plays on. */
    stop(): void;
}
/**
 * Starts the mouth following `source`, or the microphone when there is none,
 * which asks for permission. An element keeps playing through Web Audio after
 * `stop`. A node is heard in its own context, which stays the caller's to
 * resume and close, and its other connections are left as they were.
 */
export declare function startLipSync(playback: Playback, source?: VoiceSource, { reader, delaySound }?: LipSyncOptions): Promise<LipSync>;
