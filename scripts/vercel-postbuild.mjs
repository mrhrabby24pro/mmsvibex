import fs from 'fs';
import path from 'path';

const distHtml = path.resolve(process.cwd(), 'dist', 'index.html');
const ssrHtml = path.resolve(process.cwd(), 'dist-server', 'index.html');

if (fs.existsSync(distHtml)) {
  fs.mkdirSync(path.dirname(ssrHtml), { recursive: true });
  fs.copyFileSync(distHtml, ssrHtml);

  // On Vercel, remove dist/index.html so "/" routes to /api/index for full SSR
  if (process.env.VERCEL === '1') {
    fs.unlinkSync(distHtml);
  }
}
