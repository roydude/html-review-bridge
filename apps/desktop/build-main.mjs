import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(dir, 'dist/main'), { recursive: true });
mkdirSync(path.join(dir, 'dist/preload'), { recursive: true });
mkdirSync(path.join(dir, 'dist/native-host'), { recursive: true });

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  external: ['electron']
};

await Promise.all([
  build({
    ...shared,
    entryPoints: [path.join(dir, 'src/main/index.ts')],
    outfile: path.join(dir, 'dist/main/index.js'),
    format: 'esm',
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }
  }),
  build({
    ...shared,
    entryPoints: [path.join(dir, 'src/preload/index.ts')],
    outfile: path.join(dir, 'dist/preload/index.cjs'),
    format: 'cjs'
  }),
  build({
    ...shared,
    entryPoints: [path.join(dir, 'src/native-host/host.ts')],
    outfile: path.join(dir, 'dist/native-host/host.cjs'),
    format: 'cjs',
    banner: { js: '#!/usr/bin/env node' }
  })
]);

console.log('Built desktop main, preload, and native-host bundles');
