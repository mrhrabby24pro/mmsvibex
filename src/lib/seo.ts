import type { SortOption, VideoCategory, VideoItem } from '../types/video';

export function formatViews(views: number): string {
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (views >= 1_000) {
    return `${(views / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(views);
}

export function formatDateShort(isoDate: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return 'Dec 2026';
  }
  return `${months[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export function durationToIso8601(totalSeconds: number): string {
  const safe = Math.max(1, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  let out = 'PT';
  if (hours > 0) out += `${hours}H`;
  if (minutes > 0) out += `${minutes}M`;
  if (seconds > 0 || (hours === 0 && minutes === 0)) out += `${seconds}S`;
  return out;
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function filterVideos(
  videos: VideoItem[],
  query: string,
  category: VideoCategory,
  sort: SortOption = 'trending'
): VideoItem[] {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = videos.filter((video) => {
    const matchesCategory =
      category === 'All' || video.category.toLowerCase() === category.toLowerCase();

    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;

    const haystack = [
      video.title,
      video.description,
      video.creator,
      video.category,
      ...video.tags,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });

  const sorted = [...filtered];
  if (sort === 'views') {
    sorted.sort((a, b) => b.views - a.views);
  } else if (sort === 'latest') {
    sorted.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } else {
    sorted.sort((a, b) => {
      const aScore = (a.featured ? 1_000_000 : 0) + a.views;
      const bScore = (b.featured ? 1_000_000 : 0) + b.views;
      return bScore - aScore;
    });
  }

  return sorted;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export interface PageSeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: string;
  ogImage: string;
  ogVideo?: string;
  headTagsHtml: string;
}

export function buildPageSeo(params: {
  origin: string;
  routePath: string;
  videos: VideoItem[];
  activeVideo: VideoItem | null;
  query: string;
  category: VideoCategory;
  isAdminRoute?: boolean;
}): PageSeoMetadata {
  const { origin, routePath, videos, activeVideo, query, category, isAdminRoute } = params;
  const cleanOrigin = origin.replace(/\/$/, '');
  const fallbackImage = `${cleanOrigin}/src/assets/images/poster_cinema_forest_1796284710749.jpg`;

  let title = 'mmsvibex – Embed & Share Fast MP4 Videos Online';
  let description =
    'Discover, stream, and embed fast-loading MP4 videos with responsive players, instant iframe snippets, and search-indexed video pages on mmsvibex.';
  let ogType = 'website';
  let ogImage = fallbackImage;
  let ogVideo: string | undefined;
  let canonicalUrl = `${cleanOrigin}${routePath === '/' ? '' : routePath}`;

  if (isAdminRoute) {
    title = 'Admin Studio | mmsvibex';
    description = 'Manage embedded video links, titles, thumbnails, and metadata for mmsvibex.';
    canonicalUrl = `${cleanOrigin}/admin`;
  } else if (activeVideo) {
    title = `${activeVideo.title} – Watch & Embed MP4 | mmsvibex`;
    description = activeVideo.description.slice(0, 158);
    ogType = 'video.other';
    ogImage = activeVideo.posterUrl
      ? activeVideo.posterUrl.startsWith('http')
        ? activeVideo.posterUrl
        : `${cleanOrigin}${activeVideo.posterUrl}`
      : fallbackImage;
    ogVideo = activeVideo.mp4Url;
    canonicalUrl = `${cleanOrigin}/video/${activeVideo.slug}`;
  } else if (query.trim()) {
    title = `Search "${query.trim()}" MP4 Videos | mmsvibex`;
    description = `Browse and embed MP4 videos matching "${query.trim()}" on mmsvibex with fast progressive playback and mobile-friendly viewing.`;
    canonicalUrl = `${cleanOrigin}/?q=${encodeURIComponent(query.trim())}`;
  } else if (category !== 'All') {
    title = `${category} MP4 Videos – Watch & Embed | mmsvibex`;
    description = `Explore curated ${category} MP4 videos ready to stream and embed anywhere on the web with mmsvibex.`;
    canonicalUrl = `${cleanOrigin}/category/${encodeURIComponent(category.toLowerCase())}`;
  }

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'mmsvibex',
    url: cleanOrigin,
    description:
      'Fast, SEO-optimized, server-side rendered MP4 video sharing and embedding platform.',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${cleanOrigin}/?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  const schemas: unknown[] = [websiteSchema];

  if (activeVideo) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name: activeVideo.title,
      description: activeVideo.description,
      thumbnailUrl: [ogImage],
      uploadDate: activeVideo.createdAt,
      duration: durationToIso8601(activeVideo.durationSeconds),
      contentUrl: activeVideo.mp4Url,
      embedUrl: `${cleanOrigin}/embed/${activeVideo.slug}`,
      author: {
        '@type': 'Person',
        name: activeVideo.creator,
      },
      interactionStatistic: {
        '@type': 'InteractionCounter',
        interactionType: { '@type': 'WatchAction' },
        userInteractionCount: activeVideo.views,
      },
    });
  } else {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: category === 'All' ? 'Featured MP4 Videos on mmsvibex' : `${category} MP4 Videos`,
      itemListElement: videos.slice(0, 10).map((video, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${cleanOrigin}/video/${video.slug}`,
        name: video.title,
      })),
    });
  }

  const videoOgTags = ogVideo
    ? `
    <meta property="og:video" content="${escapeHtml(ogVideo)}" />
    <meta property="og:video:secure_url" content="${escapeHtml(ogVideo)}" />
    <meta property="og:video:type" content="video/mp4" />`
    : '';

  const headTagsHtml = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="${escapeHtml(ogType)}" />
    <meta property="og:site_name" content="mmsvibex" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />${videoOgTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
    ${schemas
      .map((schema) => `<script type="application/ld+json">${safeJsonLd(schema)}</script>`)
      .join('\n    ')}`;

  return {
    title,
    description,
    canonicalUrl,
    ogType,
    ogImage,
    ogVideo,
    headTagsHtml,
  };
}
