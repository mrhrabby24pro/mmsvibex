import fs from 'fs';
import path from 'path';
import { SEED_VIDEOS } from '../src/data/seedVideos';
import { formatSecondsClock } from '../src/lib/seo';
import type { VideoCategory, VideoItem, VideoSourceType } from '../src/types/video';

const LOCAL_DATA_FILE = path.resolve(process.cwd(), 'data', 'videos.json');
const TMP_DATA_FILE = '/tmp/mmsvibex-videos.json';

let memoryCache: VideoItem[] | null = null;

function resolveWritableStorePath(): string {
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    return TMP_DATA_FILE;
  }
  return LOCAL_DATA_FILE;
}

export function loadVideos(): VideoItem[] {
  if (memoryCache) {
    return memoryCache;
  }

  const candidatePaths = [resolveWritableStorePath(), LOCAL_DATA_FILE, TMP_DATA_FILE];
  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as VideoItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          memoryCache = parsed;
          return memoryCache;
        }
      }
    } catch {
      // Fallback to next candidate or seed data
    }
  }

  memoryCache = [...SEED_VIDEOS];
  persistVideos(memoryCache);
  return memoryCache;
}

function persistVideos(videos: VideoItem[]): void {
  const targetPath = resolveWritableStorePath();
  try {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(targetPath, JSON.stringify(videos, null, 2), 'utf-8');
  } catch {
    try {
      fs.writeFileSync(TMP_DATA_FILE, JSON.stringify(videos, null, 2), 'utf-8');
    } catch {
      // Memory cache still maintains runtime state
    }
  }
}

export function getVideoBySlug(slug: string): VideoItem | null {
  const videos = loadVideos();
  return videos.find((v) => v.slug === slug) ?? null;
}

export function incrementVideoViews(slug: string): VideoItem | null {
  const videos = loadVideos();
  const idx = videos.findIndex((v) => v.slug === slug);
  if (idx === -1) return null;
  const updated: VideoItem = {
    ...videos[idx],
    views: videos[idx].views + 1,
  };
  const next = [...videos];
  next[idx] = updated;
  memoryCache = next;
  persistVideos(next);
  return updated;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function extractSafeHttpUrl(rawInput: string): string | null {
  let trimmed = rawInput.trim();
  if (!trimmed) return null;

  // If admin pastes an <iframe ... src="..."> snippet, extract src cleanly
  if (trimmed.toLowerCase().includes('<iframe')) {
    const srcMatch = trimmed.match(/src\s*=\s*["']([^"']+)["']/i);
    if (srcMatch?.[1]) {
      trimmed = srcMatch[1].trim();
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const VALID_CATEGORIES = new Set<Exclude<VideoCategory, 'All'>>([
  'Cinema',
  'Automotive',
  'Music',
  'Nature',
  'Architecture',
  'Sports',
  'Motion',
]);

const ACCENT_BY_CATEGORY: Record<Exclude<VideoCategory, 'All'>, string> = {
  Cinema: '#881337',
  Automotive: '#1e3a5f',
  Music: '#78350f',
  Nature: '#0f4c5c',
  Architecture: '#44403c',
  Sports: '#9a3412',
  Motion: '#312e81',
};

export interface CreateVideoInput {
  title: string;
  sourceType?: VideoSourceType;
  mp4Url?: string;
  embedUrl?: string;
  description?: string;
  category?: string;
  creator?: string;
  posterUrl?: string;
  durationSeconds?: number;
  resolution?: string;
  tags?: string[] | string;
  featured?: boolean;
}

function parseTags(rawTags?: string[] | string, fallbackCategory = 'cinema'): string[] {
  const list = Array.isArray(rawTags)
    ? rawTags
    : typeof rawTags === 'string'
    ? rawTags.split(',')
    : [];

  const cleaned = list
    .map((t) => String(t).trim().replace(/^#/, '').toLowerCase())
    .filter(Boolean)
    .slice(0, 8);

  return cleaned.length > 0 ? cleaned : [fallbackCategory.toLowerCase(), 'mp4', 'embed'];
}

export function addVideo(input: CreateVideoInput): { video?: VideoItem; error?: string } {
  const title = (input.title || '').trim();
  if (!title || title.length < 3) {
    return { error: 'Please provide a descriptive video title (at least 3 characters).' };
  }

  const rawMp4 = (input.mp4Url || '').trim();
  const rawEmbed = (input.embedUrl || '').trim();
  const inferredSourceType: VideoSourceType =
    input.sourceType === 'embed' || (!rawMp4 && Boolean(rawEmbed)) ? 'embed' : 'mp4';

  const safeMp4Url = rawMp4 ? extractSafeHttpUrl(rawMp4) : null;
  const safeEmbedUrl = rawEmbed ? extractSafeHttpUrl(rawEmbed) : null;

  if (inferredSourceType === 'mp4' && !safeMp4Url) {
    return { error: 'Please enter a valid http:// or https:// MP4 video URL.' };
  }
  if (inferredSourceType === 'embed' && !safeEmbedUrl) {
    return { error: 'Please enter a valid http:// or https:// embed link URL.' };
  }

  let safePosterUrl: string | undefined;
  if (input.posterUrl && input.posterUrl.trim()) {
    const validatedPoster = extractSafeHttpUrl(input.posterUrl);
    if (!validatedPoster) {
      return { error: 'Thumbnail image URL must be a valid http(s) URL.' };
    }
    safePosterUrl = validatedPoster;
  }

  const rawCategory = (input.category || 'Cinema') as Exclude<VideoCategory, 'All'>;
  const category: Exclude<VideoCategory, 'All'> = VALID_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'Cinema';

  const durationSeconds =
    typeof input.durationSeconds === 'number' &&
    Number.isFinite(input.durationSeconds) &&
    input.durationSeconds > 0
      ? Math.round(input.durationSeconds)
      : 60;

  const videos = loadVideos();
  const baseSlug = slugify(title) || `video-${Date.now()}`;
  let slug = baseSlug;
  let counter = 2;
  while (videos.some((v) => v.slug === slug)) {
    slug = `${baseSlug}-${counter++}`;
  }

  const newVideo: VideoItem = {
    id: `vid-${Date.now()}`,
    slug,
    title: title.slice(0, 120),
    description:
      (input.description || '').trim().slice(0, 500) ||
      `Embedded video "${title}" published on mmsvibex for responsive playback and search indexing.`,
    sourceType: inferredSourceType,
    mp4Url: safeMp4Url || safeEmbedUrl || '',
    embedUrl: safeEmbedUrl || undefined,
    posterUrl: safePosterUrl,
    accentColor: ACCENT_BY_CATEGORY[category],
    category,
    duration: formatSecondsClock(durationSeconds),
    durationSeconds,
    resolution: (input.resolution || '1080p HD').trim().slice(0, 24),
    creator: (input.creator || 'Admin Studio').trim().slice(0, 60),
    views: 1,
    createdAt: new Date().toISOString(),
    tags: parseTags(input.tags, category),
    featured: Boolean(input.featured),
  };

  let next = [newVideo, ...videos];
  if (newVideo.featured) {
    next = next.map((v) => (v.slug === newVideo.slug ? v : { ...v, featured: false }));
  }

  memoryCache = next;
  persistVideos(next);

  return { video: newVideo };
}

export function updateVideo(
  slug: string,
  input: Partial<CreateVideoInput>
): { video?: VideoItem; error?: string } {
  const videos = loadVideos();
  const idx = videos.findIndex((v) => v.slug === slug);
  if (idx === -1) {
    return { error: 'Video not found.' };
  }

  const existing = videos[idx];
  const title = input.title !== undefined ? input.title.trim() : existing.title;
  if (!title || title.length < 3) {
    return { error: 'Title must be at least 3 characters.' };
  }

  const nextSourceType: VideoSourceType =
    input.sourceType ?? existing.sourceType ?? (existing.embedUrl ? 'embed' : 'mp4');

  let nextMp4Url = existing.mp4Url;
  if (input.mp4Url !== undefined) {
    if (!input.mp4Url.trim() && nextSourceType === 'embed') {
      nextMp4Url = existing.embedUrl || existing.mp4Url;
    } else {
      const validated = extractSafeHttpUrl(input.mp4Url);
      if (!validated) {
        return { error: 'MP4 video URL must be a valid http(s) URL.' };
      }
      nextMp4Url = validated;
    }
  }

  let nextEmbedUrl = existing.embedUrl;
  if (input.embedUrl !== undefined) {
    if (!input.embedUrl.trim()) {
      nextEmbedUrl = undefined;
    } else {
      const validated = extractSafeHttpUrl(input.embedUrl);
      if (!validated) {
        return { error: 'Embed link URL must be a valid http(s) URL.' };
      }
      nextEmbedUrl = validated;
      if (nextSourceType === 'embed') {
        nextMp4Url = validated;
      }
    }
  }

  let nextPosterUrl = existing.posterUrl;
  if (input.posterUrl !== undefined) {
    if (!input.posterUrl.trim()) {
      nextPosterUrl = undefined;
    } else {
      const validated = extractSafeHttpUrl(input.posterUrl);
      if (!validated) {
        return { error: 'Thumbnail image URL must be a valid http(s) URL.' };
      }
      nextPosterUrl = validated;
    }
  }

  const rawCategory = (input.category || existing.category) as Exclude<VideoCategory, 'All'>;
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : existing.category;

  const durationSeconds =
    typeof input.durationSeconds === 'number' &&
    Number.isFinite(input.durationSeconds) &&
    input.durationSeconds > 0
      ? Math.round(input.durationSeconds)
      : existing.durationSeconds;

  const updated: VideoItem = {
    ...existing,
    title: title.slice(0, 120),
    description:
      input.description !== undefined
        ? input.description.trim().slice(0, 500) || existing.description
        : existing.description,
    sourceType: nextSourceType,
    mp4Url: nextMp4Url,
    embedUrl: nextEmbedUrl,
    posterUrl: nextPosterUrl,
    accentColor: ACCENT_BY_CATEGORY[category],
    category,
    durationSeconds,
    duration: formatSecondsClock(durationSeconds),
    resolution:
      input.resolution !== undefined
        ? input.resolution.trim().slice(0, 24) || existing.resolution
        : existing.resolution,
    creator:
      input.creator !== undefined
        ? input.creator.trim().slice(0, 60) || existing.creator
        : existing.creator,
    tags: input.tags !== undefined ? parseTags(input.tags, category) : existing.tags,
    featured: input.featured !== undefined ? Boolean(input.featured) : existing.featured,
  };

  let next = [...videos];
  next[idx] = updated;
  if (updated.featured) {
    next = next.map((v) => (v.slug === updated.slug ? v : { ...v, featured: false }));
  }

  memoryCache = next;
  persistVideos(next);
  return { video: updated };
}

export function deleteVideo(slug: string): boolean {
  const videos = loadVideos();
  const next = videos.filter((v) => v.slug !== slug);
  if (next.length === videos.length) {
    return false;
  }
  memoryCache = next;
  persistVideos(next);
  return true;
}
