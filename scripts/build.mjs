import { build as esbuild } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { build as viteBuild } from 'vite';

// Force production mode for both client and SSR React JSX transforms
process.env.NODE_ENV = 'production';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');
const distServerDir = path.resolve(rootDir, 'dist-server');

// 1. Build client bundle -> dist/
await viteBuild({
  root: rootDir,
  mode: 'production',
});

// 2. Build self-contained SSR React entry -> dist-server/entry-server.js
await viteBuild({
  root: rootDir,
  mode: 'production',
  ssr: {
    noExternal: true,
  },
  build: {
    ssr: path.resolve(rootDir, 'src', 'entry-server.tsx'),
    outDir: distServerDir,
    emptyOutDir: true,
  },
});

// 3. Copy HTML template for SSR and strip dist/index.html on Vercel so "/" routes to SSR
const distHtml = path.resolve(distDir, 'index.html');
const ssrHtml = path.resolve(distServerDir, 'index.html');

if (fs.existsSync(distHtml)) {
  fs.mkdirSync(distServerDir, { recursive: true });
  fs.copyFileSync(distHtml, ssrHtml);
  if (process.env.VERCEL === '1') {
    fs.unlinkSync(distHtml);
  }
}

// 4. Bundle Express SSR app -> dist-server/server.mjs
await esbuild({
  entryPoints: [path.resolve(rootDir, 'server.ts')],
  outfile: path.resolve(distServerDir, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  packages: 'external',
  sourcemap: false,
});
