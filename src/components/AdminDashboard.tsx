import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { VIDEO_CATEGORIES } from '../data/seedVideos';
import { formatViews } from '../lib/seo';
import type { VideoCategory, VideoItem, VideoSourceType } from '../types/video';
import { PosterArtwork } from './PosterArtwork';

interface AdminDashboardProps {
  videos: VideoItem[];
  origin: string;
  adminToken: string | null;
  adminUsername: string | null;
  onAuthenticated: (token: string, username: string) => void;
  onSignOut: () => void;
  onVideosChange: (nextVideos: VideoItem[]) => void;
  onWatchVideo: (video: VideoItem) => void;
  onBackHome: () => void;
}

const EDITABLE_CATEGORIES = VIDEO_CATEGORIES.filter(
  (c): c is Exclude<VideoCategory, 'All'> => c !== 'All'
);

function parseDurationToSeconds(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 60;
  if (/^\d+$/.test(trimmed)) {
    return Math.max(1, Number(trimmed));
  }
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 60;
  if (parts.length === 2) {
    return Math.max(1, parts[0] * 60 + parts[1]);
  }
  if (parts.length === 3) {
    return Math.max(1, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  return 60;
}

export function AdminDashboard({
  videos,
  origin,
  adminToken,
  adminUsername,
  onAuthenticated,
  onSignOut,
  onVideosChange,
  onWatchVideo,
  onBackHome,
}: AdminDashboardProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [isConfigured, setIsConfigured] = useState(true);
  const [envManaged, setEnvManaged] = useState(false);

  // Auth form state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Studio upload / edit form state
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<VideoSourceType>('embed');
  const [title, setTitle] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [category, setCategory] = useState<Exclude<VideoCategory, 'All'>>('Cinema');
  const [creator, setCreator] = useState('');
  const [durationInput, setDurationInput] = useState('03:30');
  const [resolution, setResolution] = useState('1080p HD');
  const [tagsInput, setTagsInput] = useState('');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(false);

  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Catalog management state
  const [filterText, setFilterText] = useState('');
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean; envManaged?: boolean }) => {
        if (!active) return;
        setIsConfigured(Boolean(data.configured));
        setEnvManaged(Boolean(data.envManaged));
        setStatusLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const resetForm = () => {
    setEditingSlug(null);
    setSourceType('embed');
    setTitle('');
    setMediaUrl('');
    setPosterUrl('');
    setCategory('Cinema');
    setCreator('');
    setDurationInput('03:30');
    setResolution('1080p HD');
    setTagsInput('');
    setDescription('');
    setFeatured(false);
    setFormError(null);
  };

  const handleLoadForEdit = (video: VideoItem) => {
    const resolvedType: VideoSourceType =
      video.sourceType === 'embed' || Boolean(video.embedUrl) ? 'embed' : 'mp4';
    setEditingSlug(video.slug);
    setSourceType(resolvedType);
    setTitle(video.title);
    setMediaUrl(resolvedType === 'embed' ? video.embedUrl || video.mp4Url : video.mp4Url);
    setPosterUrl(video.posterUrl || '');
    setCategory(video.category);
    setCreator(video.creator);
    setDurationInput(video.duration);
    setResolution(video.resolution);
    setTagsInput(video.tags.join(', '));
    setDescription(video.description);
    setFeatured(Boolean(video.featured));
    setFormError(null);
    setFormSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);

    const endpoint = isConfigured ? '/api/admin/login' : '/api/admin/claim';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput,
          password: passwordInput,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        error?: string;
      };

      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        setAuthSubmitting(false);
        return;
      }

      setIsConfigured(true);
      setPasswordInput('');
      setAuthSubmitting(false);
      onAuthenticated(data.token, data.username || usernameInput.trim());
    } catch {
      setAuthError('Network error while connecting to admin server.');
      setAuthSubmitting(false);
    }
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;

    setFormError(null);
    setFormSuccess(null);
    setFormSubmitting(true);

    const payload = {
      title,
      sourceType,
      mp4Url: sourceType === 'mp4' ? mediaUrl : '',
      embedUrl: sourceType === 'embed' ? mediaUrl : '',
      posterUrl,
      category,
      creator: creator || 'Admin Studio',
      durationSeconds: parseDurationToSeconds(durationInput),
      resolution,
      tags: tagsInput,
      description,
      featured,
    };

    try {
      const endpoint = editingSlug
        ? `/api/videos/${encodeURIComponent(editingSlug)}`
        : '/api/videos';
      const method = editingSlug ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { video?: VideoItem; error?: string };
      if (res.status === 401) {
        onSignOut();
        setFormSubmitting(false);
        return;
      }
      if (!res.ok || !data.video) {
        setFormError(data.error || 'Could not save video.');
        setFormSubmitting(false);
        return;
      }

      const saved = data.video;
      let updatedList: VideoItem[];
      if (editingSlug) {
        updatedList = videos.map((v) => (v.slug === editingSlug ? saved : v));
      } else {
        updatedList = [saved, ...videos];
      }
      if (saved.featured) {
        updatedList = updatedList.map((v) =>
          v.slug === saved.slug ? v : { ...v, featured: false }
        );
      }

      onVideosChange(updatedList);
      setFormSuccess(
        editingSlug
          ? `Updated "${saved.title}" successfully.`
          : `Published "${saved.title}" to mmsvibex and sitemap.xml.`
      );
      resetForm();
      setFormSubmitting(false);
    } catch {
      setFormError('Network error while saving video.');
      setFormSubmitting(false);
    }
  };

  const handleDelete = async (slug: string) => {
    if (!adminToken) return;
    setDeletingSlug(slug);
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        onSignOut();
        return;
      }
      if (res.ok) {
        onVideosChange(videos.filter((v) => v.slug !== slug));
        if (editingSlug === slug) {
          resetForm();
        }
      }
    } finally {
      setDeletingSlug(null);
      setConfirmDeleteSlug(null);
    }
  };

  const handleCopyEmbed = async (video: VideoItem) => {
    const embedSrc = `${origin.replace(/\/$/, '')}/embed/${video.slug}`;
    const snippet = `<iframe src="${embedSrc}" title="${video.title.replace(/"/g, '&quot;')}" width="800" height="450" style="border:0;border-radius:12px;" allowfullscreen loading="lazy"></iframe>`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedSlug(video.slug);
      setTimeout(() => setCopiedSlug(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const totalViews = useMemo(
    () => videos.reduce((sum, v) => sum + v.views, 0),
    [videos]
  );

  const filteredCatalog = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.creator.toLowerCase().includes(q)
    );
  }, [videos, filterText]);

  const cleanPosterPreview = /^https?:\/\/.+/i.test(posterUrl.trim())
    ? posterUrl.trim()
    : '';

  // Unauthenticated View: Admin Login or First-Run Setup
  if (!adminToken) {
    return (
      <section className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
              <Lock className="w-4 h-4" />
              <span>mmsvibex Admin Portal</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {statusLoading
                ? 'Checking admin status...'
                : isConfigured
                ? 'Sign in to Admin Studio'
                : 'Initialize Admin Account'}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {isConfigured
                ? 'Enter your admin username and password to upload embed links, MP4 streams, titles, and thumbnails.'
                : 'Set your initial admin username and password to lock and manage the mmsvibex video catalog.'}
            </p>
          </div>

          {!statusLoading && (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authError && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {authError}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-username"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Admin Username
                </label>
                <input
                  id="admin-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Enter admin username"
                  className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isConfigured ? 1 : 8}
                    autoComplete={isConfigured ? 'current-password' : 'new-password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 pl-3 pr-11 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-sm font-semibold text-white transition-colors"
              >
                {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {authSubmitting
                    ? 'Verifying...'
                    : isConfigured
                    ? 'Sign In to Admin'
                    : 'Claim Admin & Sign In'}
                </span>
              </button>

              {envManaged && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Credentials are verified against server environment configuration.
                </p>
              )}
            </form>
          )}

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              ← Return to public mmsvibex feed
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Authenticated Admin Studio Dashboard
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Studio Top Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Admin Video Studio
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            Signed in as <span className="font-semibold text-zinc-900 dark:text-zinc-200">{adminUsername}</span> · Publish embed links, MP4 streams, titles, and poster images.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 transition-colors whitespace-nowrap"
          >
            View Public Site
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-xs sm:text-sm font-semibold text-white dark:text-zinc-950 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Published Videos</p>
          <p className="font-display text-2xl font-bold font-mono text-zinc-950 dark:text-white">
            {videos.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Views</p>
          <p className="font-display text-2xl font-bold font-mono text-zinc-950 dark:text-white">
            {formatViews(totalViews)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">External Embeds</p>
          <p className="font-display text-2xl font-bold font-mono text-zinc-950 dark:text-white">
            {videos.filter((v) => v.sourceType === 'embed' || Boolean(v.embedUrl)).length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Direct MP4s</p>
          <p className="font-display text-2xl font-bold font-mono text-zinc-950 dark:text-white">
            {videos.filter((v) => v.sourceType !== 'embed' && !v.embedUrl).length}
          </p>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload / Edit Form */}
        <div className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
              {editingSlug ? 'Edit Video Entry' : 'Upload New Video'}
            </h2>
            {editingSlug && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              >
                Cancel edit
              </button>
            )}
          </div>

          {/* Source Type Segmented Control */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setSourceType('embed')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                sourceType === 'embed'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Embed Link</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceType('mp4')}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                sourceType === 'mp4'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Direct MP4 URL</span>
            </button>
          </div>

          <form onSubmit={handleSaveVideo} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            {formSuccess && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {formSuccess}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-media-url"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                {sourceType === 'embed'
                  ? 'Embed Link URL (or paste full <iframe> tag)'
                  : 'Direct MP4 Video URL'}
              </label>
              <input
                id="admin-media-url"
                type="text"
                required
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder={
                  sourceType === 'embed'
                    ? 'https://player.example.com/embed/video-id'
                    : 'https://cdn.example.com/videos/clip.mp4'
                }
                className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-video-title"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Video Title
              </label>
              <input
                id="admin-video-title"
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter SEO-friendly video title"
                className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-poster-url"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Thumbnail Image URL
              </label>
              <input
                id="admin-poster-url"
                type="url"
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://cdn.example.com/thumbnail.jpg"
                className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              {cleanPosterPreview && (
                <div className="mt-2 aspect-video w-full overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
                  <img
                    src={cleanPosterPreview}
                    alt="Thumbnail preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-category"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Category
                </label>
                <select
                  id="admin-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as Exclude<VideoCategory, 'All'>)
                  }
                  className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  {EDITABLE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-creator"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Creator / Source
                </label>
                <input
                  id="admin-creator"
                  type="text"
                  maxLength={60}
                  value={creator}
                  onChange={(e) => setCreator(e.target.value)}
                  placeholder="Channel or studio"
                  className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-duration"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Duration (MM:SS)
                </label>
                <input
                  id="admin-duration"
                  type="text"
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                  placeholder="03:30"
                  className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-resolution"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Resolution
                </label>
                <select
                  id="admin-resolution"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="4K UHD">4K UHD</option>
                  <option value="1080p HD">1080p HD</option>
                  <option value="720p HD">720p HD</option>
                  <option value="480p SD">480p SD</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-tags"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Tags (comma separated)
              </label>
              <input
                id="admin-tags"
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="cinema, trailer, hd"
                className="w-full min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-description"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Description (SEO Meta &amp; Snippet)
              </label>
              <textarea
                id="admin-description"
                rows={3}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe this video for visitors and search engines..."
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <label className="flex items-center gap-2.5 min-h-[40px] cursor-pointer text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Set as Homepage Spotlight Video</span>
            </label>

            <button
              type="submit"
              disabled={formSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-sm font-semibold text-white transition-colors"
            >
              {formSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {formSubmitting
                  ? 'Saving...'
                  : editingSlug
                  ? 'Save Video Changes'
                  : 'Publish Video'}
              </span>
            </button>
          </form>
        </div>

        {/* Catalog Manager */}
        <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
              Manage Catalog ({filteredCatalog.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter catalog..."
                aria-label="Filter admin catalog"
                className="w-full min-h-[40px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 pl-9 pr-3 py-1.5 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {filteredCatalog.map((video) => {
              const isEmbed = video.sourceType === 'embed' || Boolean(video.embedUrl);
              return (
                <div
                  key={video.slug}
                  className="py-4 first:pt-2 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-28 aspect-video rounded-lg overflow-hidden shrink-0 border border-zinc-200 dark:border-zinc-800">
                      <PosterArtwork
                        title={video.title}
                        category={video.category}
                        posterUrl={video.posterUrl}
                        accentColor={video.accentColor}
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="font-display text-sm font-semibold text-zinc-950 dark:text-white truncate">
                        {video.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {isEmbed ? 'Embed Link' : 'MP4 Stream'} · {video.category} ·{' '}
                        <span className="font-mono">{video.duration}</span> ·{' '}
                        <span className="font-mono">{formatViews(video.views)} views</span>
                        {video.featured ? ' · Spotlight' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onWatchVideo(video)}
                      aria-label={`Watch ${video.title}`}
                      className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyEmbed(video)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      {copiedSlug === video.slug ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Code2 className="w-3.5 h-3.5" />
                          <span>Embed</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleLoadForEdit(video)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {confirmDeleteSlug === video.slug ? (
                      <button
                        type="button"
                        disabled={deletingSlug === video.slug}
                        onClick={() => handleDelete(video.slug)}
                        className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white transition-colors"
                      >
                        {deletingSlug === video.slug ? 'Removing...' : 'Confirm Delete'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlug(video.slug)}
                        aria-label={`Delete ${video.title}`}
                        className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
