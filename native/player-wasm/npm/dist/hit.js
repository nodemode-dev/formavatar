/** What a pointer finds on a player's canvas. */
/** The longest the page is held up at a time while textures are decoded. */
const SLICE_MS = 8;
/**
 * Answers whether the model draws under a point. Made by
 * [`Player.hitTester`], because it keeps the alpha of every texture the
 * model has, which a page that never asks should not pay for.
 */
export class HitTester {
    #wasm;
    #view;
    #canvas;
    #spacing;
    #released;
    /** @internal */
    constructor(wasm, view, canvas, spacing, released) {
        this.#wasm = wasm;
        this.#view = view;
        this.#canvas = canvas;
        this.#spacing = spacing;
        this.#released = released;
    }
    /**
     * Whether the model, as posed now, draws within `radius` CSS pixels of
     * `(x, y)`, measured from the canvas's top-left as `offsetX` and `offsetY`
     * are. Whatever the background, only the model counts. Computed from the
     * model's meshes and textures rather than read from the picture, so it
     * waits on no frame and is cheap enough to call per pointer move; soft
     * edges may differ from the picture by a pixel or two. False once disposed,
     * and on a canvas with no box.
     */
    hit(x, y, radius = 0) {
        const { clientWidth, clientHeight } = this.#canvas;
        if (!this.#wasm || !(clientWidth > 0 && clientHeight > 0))
            return false;
        const reach = Math.max(0, radius);
        return this.#wasm.hit(this.#view, x / clientWidth, y / clientHeight, reach / clientWidth, reach / clientHeight, this.#spacing / clientWidth, this.#spacing / clientHeight);
    }
    /**
     * What the model, as posed now, draws at `(x, y)`, measured as [`hit`]
     * measures them: every part there, covered or not, and where on the body
     * the model's zones and landmarks put them. `undefined` where [`hit`]
     * with no radius is false. Meant for a press rather than every move: it
     * takes ten times as long as a [`hit`] on the model, though still well
     * under a millisecond.
     */
    touch(x, y) {
        const { clientWidth, clientHeight } = this.#canvas;
        if (!this.#wasm || !(clientWidth > 0 && clientHeight > 0))
            return undefined;
        const touch = this.#wasm.touch(this.#view, x / clientWidth, y / clientHeight);
        return touch === undefined ? undefined : JSON.parse(touch);
    }
    /** Frees the alpha it holds. Disposing the player does this too. */
    dispose() {
        const wasm = this.#wasm;
        if (!wasm)
            return;
        this.#wasm = undefined;
        this.#released(this);
        wasm.free();
    }
}
/**
 * Decodes every texture's alpha, yielding to the page between slices.
 * `abandoned` is asked after each yield; false when it answered true.
 */
export async function prepare(wasm, abandoned) {
    let since = performance.now();
    const textures = wasm.textures();
    for (let index = 0; index < textures; index += 1) {
        wasm.prepare(index);
        if (performance.now() - since < SLICE_MS)
            continue;
        await new Promise((resume) => setTimeout(resume, 0));
        if (abandoned())
            return false;
        since = performance.now();
    }
    return true;
}
export function resolveOptions({ threshold, spacing, detail }) {
    return {
        threshold: finite(threshold) ? Math.min(255, Math.max(1, Math.round(threshold))) : 10,
        spacing: finite(spacing) && spacing > 0 ? spacing : 2,
        detail: detail === 1 || detail === 4 ? detail : 2,
    };
}
function finite(value) {
    return typeof value === "number" && Number.isFinite(value);
}
