// Zip store: manifest.json di root zip (§7.9).
import { execSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'dist/chrome-unpacked');
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const zipPath = join(root, 'dist', `pengingat-shalat-chrome-${manifest.version}.zip`);

mkdirSync(join(root, 'dist'), { recursive: true });
rmSync(zipPath, { force: true });
// Compress-Archive dengan \* kadang tetap bersarang; ekstrak ulang ke folder flat lalu zip isinya.
const flat = join(root, 'dist/.flat');
rmSync(flat, { recursive: true, force: true });
mkdirSync(flat, { recursive: true });
execSync(`powershell -NoProfile -Command "Copy-Item -Path '${dir}\\*' -Destination '${flat}' -Recurse -Force"`);
execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${flat}\\*' -DestinationPath '${zipPath}'"`);
rmSync(flat, { recursive: true, force: true });
if (!existsSync(zipPath)) { console.error('Zip gagal dibuat'); process.exit(1); }
console.log(`Zip store dibuat: ${zipPath}`);