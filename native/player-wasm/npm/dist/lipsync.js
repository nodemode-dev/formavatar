/**
 * Lip sync from audio the page plays or hears. Web Audio taps the source, and
 * every animation frame hands the puppet the samples rendered since the
 * last, from which it reads the mouth.
 */
/**
 * How far back the tap can reach, in samples: a frame later than this drops
 * the oldest of them. 8192 is 170 ms at 48 kHz.
 */
const REACH = 8192;
const elements = new WeakMap();
function tapElement(element) {
    let tap = elements.get(element);
    if (!tap) {
        const context = new AudioContext();
        const node = context.createMediaElementSource(element);
        node.connect(context.destination);
        tap = { context, node, delaying: 0 };
        elements.set(element, tap);
    }
    return tap;
}
/** Routes the element's sound through a delay of `seconds`; answers how to undo it. */
function delayElement(tap, seconds) {
    if (!tap.delay) {
        tap.delay = tap.context.createDelay(1);
        tap.delay.delayTime.value = seconds;
        tap.node.disconnect(tap.context.destination);
        tap.node.connect(tap.delay).connect(tap.context.destination);
    }
    tap.delaying++;
    return () => {
        if (--tap.delaying > 0 || !tap.delay)
            return;
        tap.node.disconnect(tap.delay);
        tap.delay.disconnect();
        tap.delay = undefined;
        tap.node.connect(tap.context.destination);
    };
}
/**
 * Events that grant user activation, which `resume` needs; on iOS Safari
 * `pointerdown` does not. A refused attempt keeps listening: the context may
 * be resumed only by a later gesture.
 */
const GESTURES = ["pointerup", "touchend", "click", "keydown"];
/** Resumes `context` on gestures until it runs; answers a function that stops listening. */
function unlockOnGesture(context) {
    if (context.state !== "suspended")
        return () => undefined;
    const resume = () => {
        void context.resume().then(() => {
            if (context.state === "running")
                stop();
        }, () => undefined);
    };
    const stop = () => {
        for (const gesture of GESTURES)
            removeEventListener(gesture, resume, true);
    };
    for (const gesture of GESTURES)
        addEventListener(gesture, resume, true);
    resume();
    return stop;
}
/**
 * iOS mutes Web Audio under the ringer's silent switch unless the session is
 * for playback, and an element routed through Web Audio is muted with it. A
 * microphone needs the default session, so only an element's path sets it.
 */
function hearThroughSilentMode() {
    const session = audioSession();
    if (session?.type === "auto")
        session.type = "playback";
}
/** Undoes [`hearThroughSilentMode`]: a playback session cannot record. */
function allowRecording() {
    const session = audioSession();
    if (session?.type === "playback")
        session.type = "auto";
}
function audioSession() {
    return globalThis.navigator?.audioSession;
}
function isElement(source) {
    return typeof HTMLMediaElement !== "undefined" && source instanceof HTMLMediaElement;
}
function isNode(source) {
    return typeof AudioNode !== "undefined" && source instanceof AudioNode;
}
/**
 * Starts the mouth following `source`, or the microphone when there is none,
 * which asks for permission. An element keeps playing through Web Audio after
 * `stop`. A node is heard in its own context, which stays the caller's to
 * resume and close, and its other connections are left as they were.
 */
export async function startLipSync(playback, source, { reader, delaySound = false } = {}) {
    let context;
    let tap;
    let element;
    let opened;
    /** The context made here for a stream, which `stop` closes. */
    let made;
    let unlock = () => undefined;
    const fromElement = source !== undefined && isElement(source);
    if (delaySound && !fromElement) {
        throw new Error("delaySound needs an <audio> or <video> element");
    }
    if (source !== undefined && isNode(source)) {
        tap = source;
        context = source.context;
    }
    else if (fromElement) {
        element = tapElement(source);
        ({ context, node: tap } = element);
        hearThroughSilentMode();
        unlock = unlockOnGesture(element.context);
    }
    else {
        if (!source)
            allowRecording();
        const stream = source ??
            (opened = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            }));
        made = new AudioContext();
        context = made;
        tap = made.createMediaStreamSource(stream);
        unlock = unlockOnGesture(made);
    }
    const undelay = delaySound && element
        ? delayElement(element, playback.voiceLatency(context.sampleRate))
        : undefined;
    const analyser = context.createAnalyser();
    analyser.fftSize = REACH;
    tap.connect(analyser);
    const recent = new Float32Array(REACH);
    const rendered = () => Math.round(context.currentTime * context.sampleRate);
    let heard = rendered();
    let frame = 0;
    let stopped = false;
    const stop = () => {
        if (stopped)
            return;
        stopped = true;
        unlock();
        cancelAnimationFrame(frame);
        tap.disconnect(analyser);
        undelay?.();
        for (const track of opened?.getTracks() ?? [])
            track.stop();
        // An element's context outlives this lip sync, and a node's is the caller's.
        void made?.close().catch(() => undefined);
        playback.clearVoice();
    };
    const listen = () => {
        if (playback.closed) {
            stop();
            return;
        }
        const now = rendered();
        const fresh = Math.min(now - heard, REACH);
        heard = now;
        if (fresh > 0) {
            analyser.getFloatTimeDomainData(recent);
            playback.pushVoice(recent.subarray(REACH - fresh), context.sampleRate, reader);
        }
        frame = requestAnimationFrame(listen);
    };
    frame = requestAnimationFrame(listen);
    return {
        get voice() {
            return stopped ? undefined : playback.voice();
        },
        stop,
    };
}
