// Entrypoint for VOLT & BASALT (best-two-player-fighting-game-20261129-1200).
// Packages static game/ files, screenshots/, and deterministic dossier.json into /output
// (or MAKEFUN_OUTPUT_DIR when verifying locally).

import { closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_ROOT = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const SUBMISSION_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: {
    max: 4,
    max_bytes: 262144,
  },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function isSupportedImageFile(filePath: string): boolean {
  const header = Buffer.alloc(8);
  const fd = openSync(filePath, 'r');
  try {
    readSync(fd, header, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  const isPng = header.equals(PNG_MAGIC);
  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  return isPng || isJpeg;
}

function validatePrePackage(gameDir: string, shotsDir: string): void {
  const indexHtml = join(gameDir, 'index.html');
  if (!existsSync(indexHtml) || !statSync(indexHtml).isFile()) {
    throw new Error(`Missing required game entry page: ${indexHtml}`);
  }
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    throw new Error(`Missing required screenshots directory: ${shotsDir}`);
  }
  const shots = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`Expected 3 to 4 screenshots in screenshots/, found ${shots.length}`);
  }
  for (const name of shots) {
    const fullPath = join(shotsDir, name);
    const info = statSync(fullPath);
    if (!info.isFile()) {
      throw new Error(`Screenshot entry is not a regular file: ${name}`);
    }
    if (info.size > (SUBMISSION_CAPS.screenshots?.max_bytes ?? 262144)) {
      throw new Error(`Screenshot exceeds 256 KiB limit: ${name} (${info.size} bytes)`);
    }
    if (!isSupportedImageFile(fullPath)) {
      throw new Error(`Screenshot is neither PNG nor JPEG: ${name}`);
    }
  }
}

function copyDirectoryClean(sourceDir: string, targetDir: string): void {
  if (!existsSync(sourceDir)) {
    throw new Error(`Required directory missing: ${sourceDir}`);
  }
  if (existsSync(targetDir)) {
    rmSync(targetDir, { recursive: true, force: true });
  }
  mkdirSync(targetDir, { recursive: true });
  const entries = readdirSync(sourceDir).sort();
  for (const name of entries) {
    if (name.startsWith('.')) continue;
    const srcPath = join(sourceDir, name);
    const dstPath = join(targetDir, name);
    const info = statSync(srcPath);
    if (info.isDirectory()) {
      copyDirectoryClean(srcPath, dstPath);
    } else if (info.isFile()) {
      cpSync(srcPath, dstPath, { preserveTimestamps: false });
    }
  }
}

function packageEntry(): void {
  mkdirSync(OUTPUT_ROOT, { recursive: true });

  const sourceGameDir = join(REPO_ROOT, 'game');
  const sourceShotsDir = join(REPO_ROOT, 'screenshots');

  validatePrePackage(sourceGameDir, sourceShotsDir);

  copyDirectoryClean(sourceGameDir, join(OUTPUT_ROOT, 'game'));
  copyDirectoryClean(sourceShotsDir, join(OUTPUT_ROOT, 'screenshots'));

  const dossierBytes = buildDossier(OUTPUT_ROOT, SUBMISSION_CAPS);
  writeFileSync(join(OUTPUT_ROOT, 'dossier.json'), dossierBytes);
}

try {
  packageEntry();
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`[volt-and-basalt] Dossier validation failed: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
