import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeDirectory = path.join(root, 'runtime');
const target = path.join(runtimeDirectory, 'lua');
const source = process.env.LUA_BIN || execFileSync('which', ['lua'], { encoding: 'utf8' }).trim();
const version = execFileSync(source, ['-e', 'io.write(_VERSION)'], { encoding: 'utf8' }).trim();

if (!version.startsWith('Lua 5.')) throw new Error('Astrogue requires a Lua 5.x runtime.');
fs.mkdirSync(runtimeDirectory, { recursive: true });
fs.copyFileSync(source, target);
fs.chmodSync(target, 0o755);
console.log('Prepared bundled runtime:', version, 'from', source);
