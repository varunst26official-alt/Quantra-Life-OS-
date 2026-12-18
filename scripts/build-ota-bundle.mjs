import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const distDir = path.join(rootDir, 'dist');
const outDir = path.join(rootDir, 'ota');
const stagingDir = path.join(rootDir, '.ota-staging');
const zipPath = path.join(outDir, 'quantra-ota-bundle.zip');
const manifestPath = path.join(outDir, 'manifest.json');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run npm run build first.');
  process.exit(1);
}

const EXCLUDED_TOP_DIRS = new Set(['ort', 'models', 'tesseract', 'ota']);

function copyFilteredDist(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (src === distDir && entry.isDirectory() && EXCLUDED_TOP_DIRS.has(entry.name)) {
      continue;
    }
    if (entry.isDirectory()) {
      copyFilteredDist(srcPath, destPath);
    } else if (!entry.name.endsWith('.wasm')) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

fs.rmSync(stagingDir, { recursive: true, force: true });
copyFilteredDist(distDir, stagingDir);
fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

if (process.platform === 'win32') {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${stagingDir}\\*' -DestinationPath '${zipPath}' -Force"`,
    { stdio: 'inherit' }
  );
} else {
  execSync(`cd "${stagingDir}" && zip -r -q "${zipPath}" .`, { stdio: 'inherit' });
}

fs.rmSync(stagingDir, { recursive: true, force: true });

const zipBuf = fs.readFileSync(zipPath);
const sha256 = crypto.createHash('sha256').update(zipBuf).digest('hex');

const manifest = {
  version: pkg.version,
  minNativeVersion: '1.9.0',
  bundleUrl: 'https://raw.githubusercontent.com/varunst26official-alt/Quantra-Life-OS-/main/ota/quantra-ota-bundle.zip',
  sha256,
  sizeBytes: zipBuf.length,
  notes: process.env.OTA_NOTES || 'Quantra Life OS OTA web bundle update',
  publishedAt: new Date().toISOString(),
};

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`Built OTA bundle v${manifest.version}: ${(zipBuf.length / (1024 * 1024)).toFixed(2)} MB (sha256=${sha256.slice(0, 12)}...)`);
