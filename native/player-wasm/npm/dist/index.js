/**
 * `@formavatar/player`: loads and plays a Catchlight character on a canvas,
 * and poses it with Toonity.
 *
 * Modified by FormAvatar from catchlight 0.11.0 (packages/player/src/index.ts):
 * exports WasmToonityStage. Licensed under the Apache License 2.0.
 */
export { Player } from "./player.js";
export { encodeImage } from "./image.js";
export { Playback } from "./playback.js";
export { startLipSync } from "./lipsync.js";
export { clampHeight, DEFAULT_CAMERA, fitCamera, panTo, screenAt, wheelNotches, worldAt, worldPerPixel, zoomAbout, ZOOM_PER_NOTCH } from "./camera.js";
export { READBACK, Viewport, devicePixelSize } from "./viewport.js";
