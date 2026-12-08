import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WASM_URL = "new URL('catchlight_bg.wasm', import.meta.url)";

/** The runtime's WASM travels in demo/assets/media/runtime.js and is handed to init as bytes, so the glue's own URL
 *  for it is never used; without this Vite would copy a second 5 MB file next to every page. */
const noWasmUrl = {
  name: 'formavatar-demo-no-wasm-url',
  transform(code, id) {
    if (!id.replace(/\\/g, '/').endsWith('@catchlight/player/dist/wasm/catchlight.js') || !code.includes(WASM_URL)) return null;
    return { code: code.split(WASM_URL).join('undefined'), map: null };
  },
};

/** One classic script and one stylesheet per page, fonts and the mark inlined, so the page opens from file://. */
export function demoConfig(here, name, port) {
  return {
    root: here,
    base: './',
    publicDir: false,
    plugins: [noWasmUrl],
    resolve: {
      alias: [
        { find: /^@catchlight\/player\/wasm$/, replacement: resolve(repo, 'frontend/node_modules/@catchlight/player/dist/wasm/catchlight.js') },
        { find: /^@catchlight\/player$/, replacement: resolve(repo, 'frontend/node_modules/@catchlight/player/dist/index.js') },
      ],
    },
    server: { host: false, port, strictPort: true, fs: { allow: [repo] } },
    build: {
      outDir: resolve(here, 'assets'),
      emptyOutDir: false,
      target: 'es2022',
      assetsInlineLimit: 400000,
      cssCodeSplit: false,
      sourcemap: false,
      lib: { entry: resolve(here, 'src/main.ts'), formats: ['iife'], name, fileName: () => 'demo.js', cssFileName: 'demo' },
    },
  };
}
