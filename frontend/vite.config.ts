import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const FRONTEND_PORT = 6320;
const BACKEND_PORT = Number(process.env.FORMAVATAR_PORT) || 8420;

if (BACKEND_PORT === FRONTEND_PORT || BACKEND_PORT === FRONTEND_PORT + 1) {
  process.stderr.write(`[formavatar] error: FORMAVATAR_PORT is ${BACKEND_PORT}, a port the window takes (${FRONTEND_PORT} for the window, ${FRONTEND_PORT + 1} for its preview), so the window would send its engine requests to itself. Unset FORMAVATAR_PORT to use 8420, or set it to another free port.\n`);
  process.exit(1);
}

const PLAYER = join('node_modules', '@catchlight', 'player');

const embedPlayer = (): Plugin => ({
  name: 'formavatar-embed-player',
  apply: 'build',
  closeBundle: () => {
    const out = join('dist', 'embed-player');
    for (const part of ['dist', 'LICENSE-APACHE', 'LICENSE-MIT', 'THIRD-PARTY-NOTICES.md', 'package.json']) {
      const from = join(PLAYER, part);
      if (existsSync(from)) cpSync(from, join(out, part), { recursive: true });
    }
  },
});

const proxy = {
  '/api': {
    target: `http://127.0.0.1:${BACKEND_PORT}`,
    changeOrigin: true,
    ws: true,
  },
};

export default defineConfig({
  root: '.',
  publicDir: 'public',
  plugins: [embedPlayer()],
  server: {
    port: FRONTEND_PORT,
    host: false,
    strictPort: true,
    proxy,
  },
  preview: {
    port: FRONTEND_PORT + 1,
    host: false,
    strictPort: true,
    proxy,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    target: 'es2022',
  },
});
