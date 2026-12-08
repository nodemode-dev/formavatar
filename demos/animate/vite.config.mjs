import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoConfig } from '../../demo/vite.shared.mjs';

export default demoConfig(dirname(fileURLToPath(import.meta.url)), 'FormAvatarAnimateDemo', 5321);
