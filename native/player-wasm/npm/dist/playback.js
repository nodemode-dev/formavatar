/** What a page does with a puppet on screen, whoever holds its model. */
/** Poses and plays one puppet; nothing here changes its model. */
export class Playback {
    /** Treat as gone once [`closed`]. */
    player;
    #redraw = new Set();
    #inputs;
    #voiced = false;
    constructor(player) {
        this.player = player;
    }
    /** Repaints; authors nothing. Clears the live controls mapped onto `param`. */
    setParam(param, value) {
        if (this.closed)
            return false;
        const moved = this.player.setParam(param, value);
        this.#inputs = undefined;
        this.invalidate();
        return moved;
    }
    /** Gives a humanoid control a live value; `undefined` clears it. Authors nothing. */
    setControl(control, value) {
        if (this.closed)
            return;
        this.player.setControl(control, value);
        this.#inputsChanged();
    }
    /** Gives an expression a live `weight` (0..1); `undefined` clears it. */
    setExpressionWeight(expression, weight) {
        if (this.closed)
            return;
        this.player.setExpressionWeight(expression, weight);
        this.#inputsChanged();
    }
    /** Gives a viseme a live `weight` (0..1); `undefined` clears it. */
    setVisemeWeight(viseme, weight) {
        if (this.closed)
            return;
        this.player.setVisemeWeight(viseme, weight);
        this.#inputsChanged();
    }
    clearInputs() {
        if (this.closed)
            return;
        this.player.clearInputs();
        this.#inputsChanged();
    }
    /**
     * Hears a mono voice's next `samples` at `sampleRate` Hz, in order and
     * without gaps, its shapes read by `reader`. The mouth follows it, its
     * visemes raised over the live ones, until `clearVoice`. A new rate or
     * reader starts it afresh. Never one of `inputs()`; authors nothing.
     */
    pushVoice(samples, sampleRate, reader) {
        if (this.closed)
            return;
        this.player.pushVoice(samples, sampleRate, reader);
        // While it hears a voice the puppet keeps the views moving on its own,
        // so only the voice's start repaints.
        if (!this.#voiced) {
            this.#voiced = true;
            this.invalidate();
        }
    }
    /** How far, in seconds, the mouth runs behind a voice at `sampleRate` Hz. */
    voiceLatency(sampleRate) {
        return this.closed ? 0 : this.player.voiceLatency(sampleRate);
    }
    /** The visemes a voice drives, in order; lip sync leaves every other at zero. */
    lipSyncVisemes() {
        return this.closed ? [] : this.player.lipSyncVisemes();
    }
    /** What the voice gives the mouth now; `undefined` with none. */
    voice() {
        if (this.closed)
            return undefined;
        const voice = this.player.voice();
        return voice === undefined ? undefined : JSON.parse(voice);
    }
    /** Stops following the voice; the mouth returns at once. */
    clearVoice() {
        if (this.closed)
            return;
        this.player.clearVoice();
        this.#voiced = false;
        this.invalidate();
    }
    /**
     * Shows `expression`, easing into it as the one shown before eases out;
     * `undefined` eases back to no expression. It plays over the live
     * expression weights without being one of `inputs()`, and authors
     * nothing. False, with nothing changed, when the model has no expression
     * of that name.
     */
    express(expression, { weight = 1, fade = 0.3, hold } = {}) {
        if (this.closed)
            return false;
        const shown = this.player.express(expression, weight, fade, hold);
        // The puppet keeps the views moving until the ease has arrived.
        this.invalidate();
        return shown;
    }
    /**
     * Whether the eyes blink by themselves, at uneven intervals. Off until
     * asked for. An eye a live control holds is left to it.
     */
    setBlinking(blinking) {
        if (this.closed)
            return;
        this.player.setBlinking(blinking);
        this.invalidate();
    }
    blinking() {
        return !this.closed && this.player.blinking();
    }
    /** This tab's live inputs; the same object until they change. */
    inputs() {
        if (this.closed)
            return NO_INPUTS;
        this.#inputs ??= JSON.parse(this.player.inputs());
        return this.#inputs;
    }
    /** Plays the model's clip named `clip` from its start; false when there is none. */
    play(clip) {
        if (this.closed)
            return false;
        const started = this.player.play(clip);
        this.invalidate();
        return started;
    }
    stop() {
        if (this.closed)
            return;
        this.player.stop();
        this.invalidate();
    }
    /** Where the playing clip is after the last frame; `undefined` when none plays. */
    playing() {
        if (this.closed)
            return undefined;
        const playing = this.player.playing();
        return playing === undefined ? undefined : JSON.parse(playing);
    }
    #inputsChanged() {
        this.#inputs = undefined;
        this.invalidate();
    }
    paramValue(param) {
        return this.closed ? undefined : this.player.paramValue(param);
    }
    /** Pauses the motion responses, such as swaying hair; a clip plays on. */
    setMotionPaused(paused) {
        if (this.closed)
            return;
        this.player.setMotionPaused(paused);
        this.invalidate();
    }
    motionPaused() {
        return !this.closed && this.player.motionPaused();
    }
    /** Neither paused nor held by an editor. */
    motionRunning() {
        return !this.closed && this.player.motionRunning();
    }
    /**
     * Posed Y-up world box `[min_x, min_y, max_x, max_y]` from the last tick;
     * `undefined` before the first tick or when nothing draws.
     */
    bounds() {
        return this.closed ? undefined : boundsOf(this.player.bounds());
    }
    /** A zone's box in the last pose; `undefined` when unmarked or undrawn. */
    zoneBounds(zone) {
        return this.closed ? undefined : boundsOf(this.player.zoneBounds(zone));
    }
    invalidate() {
        for (const listener of [...this.#redraw])
            listener();
    }
    onInvalidate = (listener) => {
        this.#redraw.add(listener);
        return () => {
            this.#redraw.delete(listener);
        };
    };
    clearInvalidate() {
        this.#redraw.clear();
    }
}
export function boundsOf(box) {
    if (!box)
        return undefined;
    const [minX, minY, maxX, maxY] = box;
    if (minX === undefined || minY === undefined)
        return undefined;
    if (maxX === undefined || maxY === undefined)
        return undefined;
    return [minX, minY, maxX, maxY];
}
const NO_INPUTS = { controls: {}, expressions: {}, visemes: {} };
