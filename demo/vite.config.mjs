import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoConfig } from './vite.shared.mjs';

export default demoConfig(dirname(fileURLToPath(import.meta.url)), 'FormAvatarDemo', 5320);
