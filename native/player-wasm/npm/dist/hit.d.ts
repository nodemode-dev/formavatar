/** What a pointer finds on a player's canvas. */
import type { WasmHitTester, WasmViewport } from "./wasm.js";
export interface HitTesterOptions {
    /** The least alpha, 1..255, a point needs to count. 10 when unset. */
    threshold?: number;
    /**
     * The gap, in CSS pixels, between the points a radius is sampled at.
     * Anything narrower can fall between them. 2 when unset.
     */
    spacing?: number;
    /**
     * How much alpha to keep: one value per `detail` by `detail` texels of each
     * texture. 2, the default, takes a quarter of the memory 1 does, and 4 a
     * sixteenth, for edges that are less exact.
     */
    detail?: 1 | 2 | 4;
}
/** A part that draws at a touched point. */
export interface TouchedPart {
    id: string;
    name: string;
    /**
     * The zones it is in: `"head"`, `"full_body"`, and any of the model's own,
     * which have a dot (`"mystudio.tail"`). Without a marked full body every
     * part is in it.
     */
    zones: string[];
}
/** What a touch finds on the model. */
export interface Touch {
    /** The parts that draw at the point, front to back; never empty. */
    parts: TouchedPart[];
    /**
     * Where the point lies by height against the model's chest and waist.
     * Unset unless the model marks both.
     */
    band?: "above_chest" | "chest_to_waist" | "below_waist";
}
/**
 * Answers whether the model draws under a point. Made by
 * [`Player.hitTester`], because it keeps the alpha of every texture the
 * model has, which a page that never asks should not pay for.
 */
export declare class HitTester {
    #private;
    /** @internal */
    constructor(wasm: WasmHitTester, view: WasmViewport, canvas: HTMLCanvasElement, spacing: number, released: (tester: HitTester) => void);
    /**
     * Whether the model, as posed now, draws within `radius` CSS pixels of
     * `(x, y)`, measured from the canvas's top-left as `offsetX` and `offsetY`
     * are. Whatever the background, only the model counts. Computed from the
     * model's meshes and textures rather than read from the picture, so it
     * waits on no frame and is cheap enough to call per pointer move; soft
     * edges may differ from the picture by a pixel or two. False once disposed,
     * and on a canvas with no box.
     */
    hit(x: number, y: number, radius?: number): boolean;
    /**
     * What the model, as posed now, draws at `(x, y)`, measured as [`hit`]
     * measures them: every part there, covered or not, and where on the body
     * the model's zones and landmarks put them. `undefined` where [`hit`]
     * with no radius is false. Meant for a press rather than every move: it
     * takes ten times as long as a [`hit`] on the model, though still well
     * under a millisecond.
     */
    touch(x: number, y: number): Touch | undefined;
    /** Frees the alpha it holds. Disposing the player does this too. */
    dispose(): void;
}
/**
 * Decodes every texture's alpha, yielding to the page between slices.
 * `abandoned` is asked after each yield; false when it answered true.
 */
export declare function prepare(wasm: WasmHitTester, abandoned: () => boolean): Promise<boolean>;
export declare function resolveOptions({ threshold, spacing, detail }: HitTesterOptions): {
    threshold: number;
    spacing: number;
    detail: number;
};
