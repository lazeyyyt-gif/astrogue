import { rm } from 'node:fs/promises';
import { resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const target = resolve(projectRoot, 'node_modules');

if (basename(target) !== 'node_modules' || target === projectRoot || !target.startsWith(projectRoot + '/')) {
  throw new Error('Refusing to remove a path outside the project node_modules directory.');
}

await rm(target, { recursive: true, force: true });
process.stdout.write('Removed project node_modules. Reinstall dependencies with bun install.\n');
