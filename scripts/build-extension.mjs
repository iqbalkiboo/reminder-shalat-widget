// Salin hasil build WXT ke dist/chrome-unpacked/ (§7.9).
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, '.output/chrome-mv3');
const dest = join(root, 'dist/chrome-unpacked');

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`Disalin ke ${dest}`);
