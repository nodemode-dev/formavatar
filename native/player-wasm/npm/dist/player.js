/**
 * A `.clm` file playing on a canvas.
 *
 * Modified by FormAvatar from catchlight 0.11.0 (packages/player/src/player.ts):
 * a player made from a module with ToonityStage can take a Toonity pose.
 * Licensed under the Apache License 2.0.
 */
import { fitCamera, placeCamera } from "./camera.js";
import { HitTester, prepare, resolveOptions } from "./hit.js";
import { boundsOf, Playback } from "./playback.js";
import { Viewport } from "./viewport.js";
export class Player extends Playback {
    /** What reading an older file changed to open it, worded for the user. */
    loadWarnings;
    gpuTier;
    #wasm;
    #gpu;
    #viewport;
    /** What a hit tester asks about: the viewport's drawing half and its element. */
    #view;
    #canvas;
    #testers = new Set();
    /** Fits the camera again when the canvas changes shape. */
    #refit;
    #closed = false;
    #stage;
    constructor(wasm, player, gpu, viewport, view, canvas, stage) {
        super(player);
        this.#stage = stage;
        this.#wasm = wasm;
        this.#view = view;
        this.#canvas = canvas;
        this.#gpu = gpu;
        this.gpuTier = gpu.tier();
        this.#viewport = viewport;
        this.loadWarnings = player.loadWarnings();
        this.onInvalidate(() => viewport.invalidate());
        viewport.onResize(() => this.#refit?.());
    }
    /**
     * Draws the model in `clm` on `canvas` and frames all of it. `wasm` is the
     * initialized `@catchlight/player/wasm`, or the editor's module. Rejects
     * when the file cannot be read, or the browser has neither WebGPU nor
     * WebGL2.
     */
    static async create(wasm, canvas, clm, { background } = {}) {
        const Stage = wasm.ToonityStage;
        const stage = Stage ? asError(() => new Stage(new Uint8Array(clm))) : undefined;
        const model = stage ? stage.player() : asError(() => new wasm.Player(new Uint8Array(clm)));
        let gpu;
        try {
            gpu = await wasm.Gpu.acquire(canvas);
            const device = gpu;
            const view = asError(() => new wasm.Viewport(device, model, canvas));
            const viewport = new Viewport(view, canvas, undefined, device.maxSize());
            if (background)
                setBackground(viewport, background);
            const player = new Player(wasm, model, device, viewport, view, canvas, stage);
            viewport.start();
            player.frame();
            return player;
        }
        catch (cause) {
            gpu?.free();
            model.free();
            stage?.free();
            throw cause instanceof Error ? cause : new Error(String(cause));
        }
    }
    /** Whether this player can take a Toonity pose: made from FormAvatar's module. */
    get toonity() {
        return this.#stage !== undefined && !this.#closed;
    }
    /**
     * Solves a Toonity rig and pose at `time` seconds and lays the result over
     * the puppet, in place of the last one. Gives back the nodes the model
     * lacks. Throws when the module has no Toonity or either cannot be read.
     */
    toonityApply(rig, pose, time = 0) {
        const stage = this.#toonityStage();
        const text = (value) => (typeof value === "string" ? value : JSON.stringify(value));
        const missing = asError(() => stage.apply(text(rig), text(pose), time));
        this.invalidate();
        return missing;
    }
    /** Keeps a Toonity document (the rig and timeline a character carries) for toonityShow. */
    toonitySetDoc(doc) {
        const stage = this.#toonityStage();
        asError(() => stage.setDoc(typeof doc === "string" ? doc : JSON.stringify(doc)));
    }
    /** Looks through the kept document's scene camera from the next toonityShow, or shows the rig as posed (the default). */
    toonityCamera(on) {
        this.#toonityStage().setCamera(on);
    }
    /** Shows the kept document at a frame (fractional frames interpolate), an optional pose over it. */
    toonityShow(frame, pose) {
        const stage = this.#toonityStage();
        const text = pose === undefined ? undefined : typeof pose === "string" ? pose : JSON.stringify(pose);
        const missing = asError(() => (text === undefined ? stage.showFrame(frame) : stage.showFrame(frame, text)));
        this.invalidate();
        return missing;
    }
    /** Each rig node's pivot after the last toonityShow, in world units, in rig order. */
    toonityPivots() {
        if (!this.#stage || this.#closed)
            return [];
        const flat = this.#stage.pivots();
        const out = [];
        for (let i = 0; i + 1 < flat.length; i += 2)
            out.push([Number(flat[i]), Number(flat[i + 1])]);
        return out;
    }
    /** Each bone's posed head and tail after the last toonityShow, in world units, and whether its Vitruvian Bones set is showing, in skeleton order. */
    toonityBones() {
        if (!this.#stage || this.#closed)
            return [];
        const flat = this.#stage.bones();
        const out = [];
        for (let i = 0; i + 4 < flat.length; i += 5) {
            out.push({
                head: [Number(flat[i]), Number(flat[i + 1])],
                tail: [Number(flat[i + 2]), Number(flat[i + 3])],
                live: Number(flat[i + 4]) !== 0,
            });
        }
        return out;
    }
    /** The kept document's length in frames and frame rate, or undefined. */
    toonityLength() {
        if (!this.#stage || this.#closed)
            return undefined;
        const got = this.#stage.docLength();
        if (!got)
            return undefined;
        return { frames: Number(got[0] ?? 0), fps: Number(got[1] ?? 24) };
    }
    /** Lets go of the Toonity pose; gives back how many nodes it held. */
    toonityClear() {
        if (!this.#stage || this.#closed)
            return 0;
        const released = this.#stage.clear();
        this.invalidate();
        return released;
    }
    /** The nodes the Toonity pose holds now. */
    toonityPosed() {
        return this.#stage && !this.#closed ? this.#stage.posed() : [];
    }
    /** The `nodemode.toonity` extension's version in the model, or `undefined`. */
    toonityExtension() {
        return this.#stage && !this.#closed ? this.#stage.extensionVersion() : undefined;
    }
    #toonityStage() {
        if (this.#closed)
            throw new Error("this player is disposed");
        if (!this.#stage)
            throw new Error("this player was made without FormAvatar's module, so it has no Toonity");
        return this.#stage;
    }
    /**
     * One picture of the model in `clm` at rest, with straight alpha, drawn
     * without a canvas on the page: a thumbnail for a list of models. Rejects
     * as [`create`] does. Every snapshot of a module draws on one device, kept
     * for the page's life, one after another.
     */
    static snapshot(wasm, clm, options = {}) {
        let device = snapshotDevices.get(wasm);
        if (!device)
            snapshotDevices.set(wasm, (device = { last: Promise.resolve() }));
        const shared = device;
        const picture = shared.last.then(() => takeSnapshot(wasm, shared, clm, options));
        shared.last = picture.then(() => { }, () => { });
        return picture;
    }
    get closed() {
        return this.#closed;
    }
    /** Source node and texture counts, and the total area of the encoded textures in pixels. */
    modelStats() {
        return this.#closed ? { nodes: 0, textures: 0, texels: 0 } : JSON.parse(this.player.modelStats());
    }
    /** The names [`play`] takes. */
    clips() {
        return this.#closed ? [] : this.player.clips();
    }
    /** The names [`setExpressionWeight`] takes. */
    expressions() {
        return this.#closed ? [] : this.player.expressions();
    }
    /** The names [`setVisemeWeight`] takes. */
    visemes() {
        return this.#closed ? [] : this.player.visemes();
    }
    /** The humanoid controls the model maps, which [`setControl`] takes. */
    controls() {
        return this.#closed ? [] : this.player.controls();
    }
    params() {
        return this.#closed ? [] : JSON.parse(this.player.params());
    }
    /** The zones the model marks. */
    zones() {
        return this.#closed ? [] : this.player.zones();
    }
    /**
     * Fits `zone`, or everything drawn, where it is now. The camera does not
     * follow it, but fits that box again, with the same options, when the
     * canvas changes shape. False, with the camera unmoved, when the model does
     * not mark the zone or nothing draws in it.
     */
    frame(zone, { padding, zoom, offset } = {}) {
        const box = zone === undefined ? this.bounds() : this.zoneBounds(zone);
        if (!box)
            return false;
        const refit = () => {
            const camera = fitCamera(box, this.#viewport.size, padding);
            if (camera)
                this.#look(placeCamera(camera, this.#canvas.clientHeight, zoom, offset));
            return camera !== undefined;
        };
        if (!refit())
            return false;
        this.#refit = refit;
        return true;
    }
    setCamera(camera) {
        if (this.#closed)
            return;
        this.#refit = undefined;
        this.#look(camera);
    }
    setBackground(background) {
        if (!this.#closed)
            setBackground(this.#viewport, background);
    }
    /**
     * Turns the eyes, and the head a little after them, toward `(x, y)` in CSS
     * pixels from the canvas's top-left, as `offsetX` and `offsetY` are; the
     * point may lie outside the canvas. With no point the model looks ahead
     * again. Eased, so it can be called on every pointer move, and a control
     * that has a live value is left to it.
     */
    lookAt(x, y) {
        if (this.#closed)
            return;
        if (x === undefined || y === undefined) {
            this.player.lookAt(undefined, undefined);
        }
        else {
            const { clientWidth, clientHeight } = this.#canvas;
            if (!(clientWidth > 0 && clientHeight > 0))
                return;
            // A frame in flight holds the viewport; the next move finds it free.
            const at = this.#view.worldAt(x / clientWidth, y / clientHeight);
            if (!at)
                return;
            this.player.lookAt(at[0], at[1]);
        }
        this.invalidate();
    }
    /**
     * Where a zone is drawn in the last pose, in CSS pixels from the canvas's
     * top-left as `offsetX` and `offsetY` are; it may reach outside the canvas.
     * For what the page lays over the model, such as a speech bubble by the
     * head. `undefined` when the model does not mark the zone, nothing draws in
     * it, the canvas has no box, or a frame is being drawn: keep the last one.
     */
    zoneRect(zone) {
        const box = this.zoneBounds(zone);
        const { clientWidth, clientHeight } = this.#canvas;
        if (!box || !(clientWidth > 0 && clientHeight > 0))
            return undefined;
        const [left, bottom, right, top] = box;
        const from = this.#view.canvasAt(left, top);
        const to = this.#view.canvasAt(right, bottom);
        if (!from || !to)
            return undefined;
        return {
            x: from[0] * clientWidth,
            y: from[1] * clientHeight,
            width: (to[0] - from[0]) * clientWidth,
            height: (to[1] - from[1]) * clientHeight,
        };
    }
    /**
     * Makes what answers whether the model draws under a pointer. It decodes
     * the alpha of every texture first, a fraction of a second spread over
     * tasks, and keeps it until disposed: megabytes for a large model, which
     * `detail` trades against accuracy. Rejects when the player is disposed
     * before it is ready.
     */
    async hitTester(options = {}) {
        if (this.#closed)
            throw new Error("this player is disposed");
        const { threshold, spacing, detail } = resolveOptions(options);
        const wasm = new this.#wasm.HitTester(this.player, threshold, detail);
        let ready = false;
        try {
            ready = await prepare(wasm, () => this.#closed);
        }
        finally {
            if (!ready || this.#closed)
                wasm.free();
        }
        if (!ready || this.#closed)
            throw new Error("this player is disposed");
        const tester = new HitTester(wasm, this.#view, this.#canvas, spacing, (released) => {
            this.#testers.delete(released);
        });
        this.#testers.add(tester);
        return tester;
    }
    /**
     * The picture as last drawn, in device pixels with straight alpha. It is
     * drawn again for this without advancing anything, so it works while
     * paused. Reading the canvas itself gives a blank image outside the task
     * that drew it.
     */
    capture() {
        if (this.#closed)
            return Promise.reject(new Error("this player is disposed"));
        return this.#viewport.capture();
    }
    /** Stops drawing and time; [`resume`] carries on from the same pose. */
    pause() {
        if (!this.#closed)
            this.#viewport.stop();
    }
    resume() {
        if (!this.#closed)
            this.#viewport.start();
    }
    /** Frees the model and the GPU. The canvas cannot be used again on WebGL2. */
    dispose() {
        if (this.#closed)
            return;
        this.#closed = true;
        this.clearInvalidate();
        for (const tester of [...this.#testers])
            tester.dispose();
        this.#viewport.dispose();
        this.player.free();
        this.#stage?.free();
        this.#gpu.free();
    }
    #look({ center: [x, y], height }) {
        this.#viewport.setCamera(x, y, height);
    }
}
const snapshotDevices = new WeakMap();
async function takeSnapshot(wasm, device, clm, { width, height, zone, background = "transparent", padding, zoom, offset }) {
    const model = asError(() => new wasm.Player(new Uint8Array(clm)));
    let view;
    let failed = false;
    try {
        // The device's own canvas every time: on WebGL2 it is the only one the
        // device presents to, and any other is drawn no larger than it.
        device.stage ??= (async () => {
            const canvas = document.createElement("canvas");
            return { gpu: await wasm.Gpu.acquire(canvas), canvas };
        })();
        const { gpu, canvas } = await device.stage;
        const side = (asked) => {
            const pixels = typeof asked === "number" && asked >= 1 ? Math.round(asked) : 512;
            return Math.min(pixels, gpu.maxSize());
        };
        const size = { width: side(width), height: side(height) };
        Object.assign(canvas, size);
        view = asError(() => new wasm.Viewport(gpu, model, canvas));
        view.resize(size.width, size.height);
        if (background === "transparent")
            view.setTransparent();
        else
            view.setBackground(...background);
        const box = (zone === undefined ? undefined : boundsOf(model.zoneBounds(zone))) ??
            boundsOf(model.bounds());
        const fitted = fitCamera(box, size, padding);
        if (fitted) {
            const { center, height: tall } = placeCamera(fitted, size.height, zoom, offset);
            view.setCamera(center[0], center[1], tall);
        }
        const frame = await view.readback();
        return new ImageData(new Uint8ClampedArray(frame.rgba), frame.width, frame.height);
    }
    catch (cause) {
        failed = true;
        throw cause instanceof Error ? cause : new Error(String(cause));
    }
    finally {
        view?.free();
        model.free();
        if (failed) {
            // The device may be lost, which nothing reports: the next snapshot
            // asks for another.
            const stage = device.stage;
            delete device.stage;
            stage?.then(({ gpu }) => gpu.free(), () => { });
        }
    }
}
function setBackground(viewport, background) {
    if (background === "transparent")
        viewport.setTransparent();
    else
        viewport.setBackground(...background);
}
/** The wasm module throws strings. */
function asError(make) {
    try {
        return make();
    }
    catch (cause) {
        throw cause instanceof Error ? cause : new Error(String(cause));
    }
}
