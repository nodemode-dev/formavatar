/** Pictures a player gives, encoded for a page to keep or send. */
/**
 * Encodes a picture, as `capture()` and `Player.snapshot()` give one, as a PNG
 * or any other type the browser can write. `quality` is 0..1, for the types
 * that take one.
 */
export declare function encodeImage(image: ImageData, type?: string, quality?: number): Promise<Blob>;
