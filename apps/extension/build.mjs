import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(dir, 'dist');
mkdirSync(outDir, { recursive: true });

await Promise.all([
  build({
    entryPoints: [path.join(dir, 'src/background.ts')],
    outfile: path.join(outDir, 'background.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome120'
  }),
  build({
    entryPoints: [path.join(dir, 'src/content.ts')],
    outfile: path.join(outDir, 'content.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome120'
  })
]);

copyFileSync(path.join(dir, 'manifest.json'), path.join(outDir, 'manifest.json'));
console.log('Built Chrome/Edge MV3 extension into apps/extension/dist');
