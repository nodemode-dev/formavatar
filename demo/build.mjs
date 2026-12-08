import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const vite = resolve(here, '../frontend/node_modules/.bin/vite');
const pages = [here, resolve(here, '../demos/animate'), resolve(here, '../demos/voice')];
for (const page of pages) {
  const run = spawnSync(vite, ['build', '--config', resolve(page, 'vite.config.mjs')], { stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status ?? 1);
}
