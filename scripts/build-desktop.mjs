// Build desktop widget (GPUI) — set env & panggil cargo.
// Pemakaian: node scripts/build-desktop.mjs [--dev]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const desktopDir = root;
const dev = process.argv.includes("--dev");

// MinGW toolchain (diperlukan untuk linking di Windows). Dapat dioverride lewat MINGW_BIN.
const mingwBin = process.env.MINGW_BIN ??
  "C:\\Users\\User\\AppData\\Local\\Microsoft\\WinGet\\Packages\\BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\\mingw64\\bin";

// Shader D3D11 precompiled (diperlukan gpui_platform saat build). Override: GPUI_SHADERS_DIR.
const shadersDir = process.env.GPUI_SHADERS_DIR ??
  "C:\\Users\\User\\AppData\\Local\\Temp\\opencode\\gpui-shaders";

const args = dev ? ["check"] : ["build", "--release"];
const env = {
  ...process.env,
  GPUI_SHADERS_DIR: shadersDir,
};
if (existsSync(mingwBin)) env.PATH = `${mingwBin};${process.env.PATH}`;

console.log(`> cargo ${args.join(" ")} (cwd: ${desktopDir})`);
const result = spawnSync("cargo", args, {
  cwd: desktopDir,
  env,
  stdio: "inherit",
  shell: true,
});

if (result.status !== 0) {
  console.error(`cargo ${args.join(" ")} gagal (exit ${result.status})`);
  process.exit(result.status ?? 1);
}

if (!dev) {
  const exe = path.join(desktopDir, "target", "release", "pengingat-shalat.exe");
  console.log(`\nBuild sukses: ${exe}`);
}