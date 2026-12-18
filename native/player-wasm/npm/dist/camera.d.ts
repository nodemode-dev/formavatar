/** A world-space box, Y-up: `[min_x, min_y, max_x, max_y]`. */
export type Bounds = [number, number, number, number];
export interface Size {
    width: number;
    height: number;
}
/** Frames `height` world units vertically, centred on `center`. */
export interface Camera {
    center: [number, number];
    height: number;
}
export declare const DEFAULT_CAMERA: Camera;
/**
 * `undefined` for a missing or non-finite box, so the caller keeps its
 * camera. `padding` is a fraction of the box's extent; a box with no extent is
 * centred at the default height.
 */
export declare function fitCamera(bounds: Bounds | undefined, size: Size, padding?: number): Camera | undefined;
/**
 * `camera` with what it frames drawn `zoom` times as large, then moved
 * `offset` CSS pixels right and down on a view `viewHeight` CSS pixels tall.
 * A zoom that is not a positive number, and a view with no height, change
 * nothing.
 */
export declare function placeCamera({ center: [x, y], height }: Camera, viewHeight: number, zoom?: number, [right, down]?: readonly [number, number]): Camera;
export declare function clampHeight(height: number): number;
export type Point = [number, number];
/** World units per CSS pixel. */
export declare function worldPerPixel(camera: Camera, size: Size): number;
export declare function worldAt(camera: Camera, size: Size, screen: Point): Point;
/** World point to canvas CSS pixels, for placing HTML overlays. */
export declare function screenAt(camera: Camera, size: Size, world: Point): Point;
/** Scales by `factor`, keeping the world point under `screen` fixed. */
export declare function zoomAbout(camera: Camera, size: Size, screen: Point, factor: number): Camera;
/** Measured from the gesture's start, not the last move, so skipped cameras cannot drift. */
export declare function panTo(start: Camera, from: Point, size: Size, to: Point): Camera;
/** `deltaMode` is pixels, lines or pages; a trackpad sends many small pixel deltas. */
export declare function wheelNotches(deltaY: number, deltaMode: number): number;
/** Zoom-out factor per notch; `deltaY > 0` shows more world. */
export declare const ZOOM_PER_NOTCH = 1.1;
