import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import type { ViteDevServer } from 'vite';
import {
  type AuthenticatedRequest,
  claimInitialAdmin,
  getAdminConfigStatus,
  requireAdminAuth,
  verifyAdminCredentials,
} from './server/auth';
import {
  addVideo,
  deleteVideo,
  getVideoBySlug,
  incrementVideoViews,
  loadVideos,
  updateVideo,
} from './server/videoStore';
import { VIDEO_CATEGORIES } from './src/data/seedVideos';
import { buildPageSeo, escapeHtml, filterVideos, safeJsonLd } from './src/lib/seo';
import type { InitialPageState, VideoCategory } from './src/types/video';

const app = express();
app.use(express.json({ limit: '1mb' }));

const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

function resolveOrigin(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  const proto =
    (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host =
    (req.headers['x-forwarded-host'] as string)?.split(',')[0] ||
    req.get('host') ||
    `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function normalizeCategory(raw: string | undefined): VideoCategory {
  if (!raw) return 'All';
  const match = VIDEO_CATEGORIES.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  return match ?? 'All';
}

// SEO: robots.txt
app.get('/robots.txt', (req: Request, res: Response) => {
  const origin = resolveOrigin(req);
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n`
  );
});

// SEO: Dynamic XML Video Sitemap for Google Search & Video indexing
app.get('/sitemap.xml', (req: Request, res: Response) => {
  const origin = resolveOrigin(req);
  const videos = loadVideos();

  const categoryUrls = VIDEO_CATEGORIES.filter((c) => c !== 'All')
    .map(
      (cat) => `  <url>
    <loc>${escapeHtml(`${origin}/category/${cat.toLowerCase()}`)}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`
    )
    .join('\n');

  const videoUrls = videos
    .map((video) => {
      const thumb = video.posterUrl
        ? video.posterUrl.startsWith('http')
          ? video.posterUrl
          : `${origin}${video.posterUrl}`
        : `${origin}/src/assets/images/poster_cinema_forest_1796284710749.jpg`;

      return `  <url>
    <loc>${escapeHtml(`${origin}/video/${video.slug}`)}</loc>
    <lastmod>${escapeHtml(video.createdAt.split('T')[0])}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
    <video:video>
      <video:thumbnail_loc>${escapeHtml(thumb)}</video:thumbnail_loc>
      <video:title>${escapeHtml(video.title)}</video:title>
      <video:description>${escapeHtml(video.description)}</video:description>
      <video:content_loc>${escapeHtml(video.mp4Url)}</video:content_loc>
      <video:player_loc>${escapeHtml(`${origin}/embed/${video.slug}`)}</video:player_loc>
      <video:duration>${Math.max(1, Math.round(video.durationSeconds))}</video:duration>
      <video:view_count>${video.views}</video:view_count>
    </video:video>
  </url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
  <url>
    <loc>${escapeHtml(origin)}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
${categoryUrls}
${videoUrls}
</urlset>`;

  res.header('Content-Type', 'application/xml; charset=utf-8');
  res.header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
  res.send(xml);
});

// Admin authentication routes
app.get('/api/admin/status', (_req: Request, res: Response) => {
  res.json(getAdminConfigStatus());
});

app.post('/api/admin/claim', (req: Request, res: Response) => {
  const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
  const result = claimInitialAdmin(String(username ?? ''), String(password ?? ''));
  if (result.error || !result.token) {
    res.status(400).json({ error: result.error || 'Could not initialize admin account.' });
    return;
  }
  res.status(201).json({ token: result.token, username: result.username });
});

app.post('/api/admin/login', (req: Request, res: Response) => {
  const { username, password } = (req.body ?? {}) as { username?: string; password?: string };
  const result = verifyAdminCredentials(String(username ?? ''), String(password ?? ''));
  if (result.error || !result.token) {
    res.status(401).json({ error: result.error || 'Invalid credentials.' });
    return;
  }
  res.json({ token: result.token, username: result.username });
});

app.get('/api/admin/verify', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ authenticated: true, username: req.adminUser });
});

// Public video read & view tracking endpoints
app.get('/api/videos', (req: Request, res: Response) => {
  const videos = loadVideos();
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const category = normalizeCategory(
    typeof req.query.category === 'string' ? req.query.category : undefined
  );
  const sort =
    req.query.sort === 'latest' || req.query.sort === 'views' ? req.query.sort : 'trending';
  const filtered = filterVideos(videos, q, category, sort);
  res.json({ videos: filtered, total: videos.length });
});

app.get('/api/videos/:slug', (req: Request, res: Response) => {
  const video = getVideoBySlug(req.params.slug);
  if (!video) {
    res.status(404).json({ error: 'Video not found' });
    return;
  }
  res.json({ video });
});

app.post('/api/videos/:slug/view', (req: Request, res: Response) => {
  const updated = incrementVideoViews(req.params.slug);
  if (!updated) {
    res.status(404).json({ error: 'Video not found' });
    return;
  }
  res.json({ video: updated });
});

// Admin-protected video mutation routes
app.post('/api/videos', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const result = addVideo(req.body ?? {});
  if (result.error || !result.video) {
    res.status(400).json({ error: result.error || 'Invalid video payload' });
    return;
  }
  res.status(201).json({ video: result.video });
});

app.patch('/api/videos/:slug', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const result = updateVideo(req.params.slug, req.body ?? {});
  if (result.error || !result.video) {
    res.status(result.error === 'Video not found.' ? 404 : 400).json({
      error: result.error || 'Could not update video',
    });
    return;
  }
  res.json({ video: result.video });
});

app.delete('/api/videos/:slug', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  const deleted = deleteVideo(req.params.slug);
  if (!deleted) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  res.json({ deleted: true, slug: req.params.slug });
});

// Lightweight standalone iframe embed route for external websites
app.get('/embed/:slug', (req: Request, res: Response) => {
  const video = getVideoBySlug(req.params.slug);
  const origin = resolveOrigin(req);

  if (!video) {
    res.status(404).send(`<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Video not found – mmsvibex</title></head>
  <body style="margin:0;background:#09090b;color:#fafafa;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
    <p style="font-size:14px;">This video is unavailable. <a href="${escapeHtml(origin)}" style="color:#fb7185;">Browse mmsvibex</a></p>
  </body>
</html>`);
    return;
  }

  const poster = video.posterUrl
    ? video.posterUrl.startsWith('http')
      ? video.posterUrl
      : `${origin}${video.posterUrl}`
    : '';
  const watchUrl = `${origin}/video/${video.slug}`;
  const isExternalEmbed = video.sourceType === 'embed' && Boolean(video.embedUrl);

  const playerMarkup = isExternalEmbed
    ? `<iframe src="${escapeHtml(video.embedUrl!)}" title="${escapeHtml(video.title)}" style="width:100%;height:100%;border:0;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="eager"></iframe>`
    : `<video controls playsinline preload="metadata"${poster ? ` poster="${escapeHtml(poster)}"` : ''}>
        <source src="${escapeHtml(video.mp4Url)}" type="video/mp4" />
      </video>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(video.title)} – mmsvibex Embed</title>
    <link rel="canonical" href="${escapeHtml(watchUrl)}" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: 100%; height: 100%; background: #09090b; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; }
      .player-wrap { position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: #09090b; }
      video { width: 100%; height: 100%; object-fit: contain; display: block; }
      .brand-link { position: absolute; top: 12px; right: 12px; padding: 6px 10px; border-radius: 6px; background: rgba(9, 9, 11, 0.72); color: #fafafa; font-size: 12px; font-weight: 600; text-decoration: none; border: 1px solid rgba(255,255,255,0.14); backdrop-filter: blur(6px); }
      .brand-link:hover { background: rgba(225, 29, 72, 0.9); border-color: transparent; }
    </style>
  </head>
  <body>
    <div class="player-wrap">
      ${playerMarkup}
      <a class="brand-link" href="${escapeHtml(watchUrl)}" target="_blank" rel="noopener noreferrer">mmsvibex</a>
    </div>
  </body>
</html>`);
});

let vitePromise: Promise<ViteDevServer> | null = null;
async function getVite(): Promise<ViteDevServer> {
  if (!vitePromise) {
    const vitePkg = 'vite';
    const { createServer } = (await import(/* @vite-ignore */ vitePkg)) as typeof import('vite');
    vitePromise = createServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'custom',
    });
  }
  return vitePromise;
}

if (isProduction) {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(path.join(distDir, 'assets'))) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
  }
  if (fs.existsSync(path.join(distDir, 'src', 'assets'))) {
    app.use(
      '/src/assets',
      express.static(path.join(distDir, 'src', 'assets'), {
        maxAge: '30d',
      })
    );
  }
  app.use(express.static(distDir, { index: false }));
} else {
  app.use(async (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/embed') ||
      req.path === '/robots.txt' ||
      req.path === '/sitemap.xml'
    ) {
      next();
      return;
    }
    try {
      const vite = await getVite();
      vite.middlewares(req, res, next);
    } catch (err) {
      next(err);
    }
  });
}

// SSR Page Handler for Home, Categories, Search, Video Pages, and /admin
app.get('*', async (req: Request, res: Response) => {
  try {
    const urlPath = req.path;
    const origin = resolveOrigin(req);
    const videos = loadVideos();

    let activeVideoSlug: string | null = null;
    let initialCategory: VideoCategory = 'All';
    const initialQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const isAdminRoute = urlPath === '/admin' || urlPath.startsWith('/admin/');
    let statusCode = 200;

    if (urlPath.startsWith('/video/')) {
      const slug = decodeURIComponent(urlPath.slice('/video/'.length).replace(/\/+$/, ''));
      const found = videos.find((v) => v.slug === slug);
      if (found) {
        activeVideoSlug = found.slug;
      } else {
        statusCode = 404;
      }
    } else if (urlPath.startsWith('/category/')) {
      const catSlug = decodeURIComponent(urlPath.slice('/category/'.length).replace(/\/+$/, ''));
      initialCategory = normalizeCategory(catSlug);
    }

    const activeVideo = activeVideoSlug
      ? videos.find((v) => v.slug === activeVideoSlug) ?? null
      : null;

    const initialState: InitialPageState = {
      videos,
      routePath: urlPath,
      initialQuery,
      initialCategory,
      activeVideoSlug,
      isAdminRoute,
      origin,
    };

    let template: string;
    let renderFn: (state: InitialPageState) => string;

    if (!isProduction) {
      const vite = await getVite();
      const rawTemplate = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
      template = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
      const mod = (await vite.ssrLoadModule('/src/entry-server.tsx')) as {
        render: (state: InitialPageState) => string;
      };
      renderFn = mod.render;
    } else {
      const moduleDir = path.dirname(fileURLToPath(import.meta.url));
      const htmlCandidates = [
        path.resolve(moduleDir, 'index.html'),
        path.resolve(process.cwd(), 'dist-server', 'index.html'),
        path.resolve(process.cwd(), 'dist', 'index.html'),
      ];
      const templatePath = htmlCandidates.find((p) => fs.existsSync(p));
      if (!templatePath) {
        throw new Error(`SSR HTML template not found in: ${htmlCandidates.join(', ')}`);
      }
      const entryCandidates = [
        path.resolve(moduleDir, 'entry-server.js'),
        path.resolve(process.cwd(), 'dist-server', 'entry-server.js'),
      ];
      const ssrEntryPath = entryCandidates.find((p) => fs.existsSync(p));
      if (!ssrEntryPath) {
        throw new Error(`SSR entry bundle not found in: ${entryCandidates.join(', ')}`);
      }
      template = fs.readFileSync(templatePath, 'utf-8');
      const mod = (await import(pathToFileURL(ssrEntryPath).href)) as {
        render: (state: InitialPageState) => string;
      };
      renderFn = mod.render;
    }

    const appHtml = renderFn(initialState);
    const seo = buildPageSeo({
      origin,
      routePath: urlPath,
      videos,
      activeVideo,
      query: initialQuery,
      category: initialCategory,
      isAdminRoute,
    });

    const cleanedTemplate = template
      .replace(/<title>[\s\S]*?<\/title>/i, '')
      .replace(/<meta\s+name="description"[^>]*>/i, '')
      .replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, '')
      .replace(/<meta\s+name="twitter:[^"]+"[^>]*>/gi, '')
      .replace(
        /<meta\s+name="robots"[^>]*>/i,
        isAdminRoute
          ? '<meta name="robots" content="noindex, nofollow" />'
          : '<meta name="robots" content="index, follow, max-video-preview:-1, max-image-preview:large" />'
      );

    const serializedState = `<script>window.__INITIAL_DATA__ = ${safeJsonLd(initialState)};</script>`;

    const finalHtml = cleanedTemplate
      .replace('<!--ssr-head-->', seo.headTagsHtml)
      .replace('<!--ssr-outlet-->', appHtml)
      .replace('<!--ssr-state-->', serializedState);

    res.status(statusCode).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(finalHtml);
  } catch (err) {
    if (!isProduction) {
      try {
        const vite = await getVite();
        vite.ssrFixStacktrace(err as Error);
      } catch {
        // Ignore fix stacktrace errors
      }
    }
    console.error('SSR error:', err);
    res.status(500).send('Internal Server Error');
  }
});

if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`mmsvibex SSR server running at http://0.0.0.0:${PORT}`);
  });
}

export default app;
