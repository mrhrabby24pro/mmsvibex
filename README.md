# mmsvibex

Fast, mobile- and desktop-responsive **MP4 & embed video sharing platform** built with React 19 SSR, Express, Tailwind CSS v4, and TypeScript—configured for **GitHub + Vercel** deployment.

## Features

- **Server-Side Rendering (SSR)**: Full HTML rendering on `/`, `/category/:category`, `/video/:slug`, and `/admin` for instant first paint and search engine crawlability.
- **SEO & Google Video Discovery**: Per-route `<title>`, `<meta name="description">`, OpenGraph (`og:video`), Twitter cards, `VideoObject` and `WebSite` (`SearchAction`) JSON-LD structured data, `robots.txt`, and a dynamic Google Video `sitemap.xml`.
- **MP4 & Embed Player**: Preloads metadata cleanly (`preload="metadata"`), supports playback speed controls (`0.5x`–`2x`), Picture-in-Picture, theater width, external embed links, and standalone `/embed/:slug` iframe pages.
- **Search, Category Filtering & Dark Mode**: Instant keyword search (`/?q=...`), category navigation, sorting, and a persistent Light/Dark mode toggle.
- **Protected `/admin` Studio**: Salted `scrypt` admin login (or first-run account setup) to publish, edit, feature, and delete direct MP4 URLs or embed links with thumbnail previews.

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

The SSR development server runs at `http://localhost:3000`.

## Deploying to Vercel via GitHub

1. Push this repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial mmsvibex release"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. Import the GitHub repository in **Vercel** (`vercel.com/new`).
   - Vercel automatically reads `vercel.json` (`buildCommand: npm run build`, `outputDirectory: dist`, and `/api/index` serverless SSR routing).
3. Add the following **Environment Variables** in Vercel Project Settings:
   - `ADMIN_USERNAME` — Your `/admin` login username
   - `ADMIN_PASSWORD` — Your `/admin` login password
   - `SESSION_SECRET` — A random 32+ character string used to sign admin session tokens
   - `APP_URL` — Your production domain (e.g., `https://mmsvibex.vercel.app`) for canonical URLs and `sitemap.xml`
4. Deploy. Once live, visit `/admin` to sign in and publish MP4 streams or embed links.

## Routes

- `/` — Featured spotlight & searchable MP4 catalog
- `/category/:category` — Category-filtered SSR listing
- `/video/:slug` — SEO-indexed watch page with `VideoObject` JSON-LD & iframe generator
- `/embed/:slug` — Lightweight responsive `<iframe>` player for external websites
- `/admin` — Admin login & video management studio
- `/sitemap.xml` — Dynamic Google Video Sitemap
- `/robots.txt` — Search crawler rules
