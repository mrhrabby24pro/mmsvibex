import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Code2,
  Moon,
  Play,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { EmbedPanel } from './components/EmbedPanel';
import { PosterArtwork } from './components/PosterArtwork';
import { VideoCard } from './components/VideoCard';
import { VideoPlayer } from './components/VideoPlayer';
import { SEED_VIDEOS, VIDEO_CATEGORIES } from './data/seedVideos';
import { buildPageSeo, filterVideos, formatDateShort, formatViews } from './lib/seo';
import type { InitialPageState, SortOption, VideoCategory, VideoItem } from './types/video';

interface AppProps {
  initialState?: InitialPageState;
}

export default function App({ initialState }: AppProps) {
  const [videos, setVideos] = useState<VideoItem[]>(
    () => initialState?.videos ?? SEED_VIDEOS
  );
  const [query, setQuery] = useState<string>(initialState?.initialQuery ?? '');
  const [category, setCategory] = useState<VideoCategory>(
    initialState?.initialCategory ?? 'All'
  );
  const [sort, setSort] = useState<SortOption>('trending');
  const [activeSlug, setActiveSlug] = useState<string | null>(
    initialState?.activeVideoSlug ?? null
  );
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(
    Boolean(initialState?.isAdminRoute)
  );
  const [routePath, setRoutePath] = useState<string>(
    initialState?.routePath ?? '/'
  );
  const [origin, setOrigin] = useState<string>(
    initialState?.origin ?? 'https://mmsvibex.vercel.app'
  );
  const [theaterMode, setTheaterMode] = useState(false);
  const [heroEmbedCopied, setHeroEmbedCopied] = useState(false);

  // Admin Bearer session held strictly in React JS memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  // Keyboard shortcut '/' to focus search on public routes
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        !isAdminRoute &&
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdminRoute]);

  // Browser back/forward navigation support
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      const params = new URLSearchParams(window.location.search);
      const q = params.get('q') ?? '';
      setRoutePath(path);
      setQuery(q);

      if (path === '/admin' || path.startsWith('/admin/')) {
        setIsAdminRoute(true);
        setActiveSlug(null);
      } else if (path.startsWith('/video/')) {
        const slug = decodeURIComponent(path.slice('/video/'.length).replace(/\/+$/, ''));
        setIsAdminRoute(false);
        setActiveSlug(slug || null);
      } else if (path.startsWith('/category/')) {
        const catSlug = decodeURIComponent(path.slice('/category/'.length).replace(/\/+$/, ''));
        const matched = VIDEO_CATEGORIES.find(
          (c) => c.toLowerCase() === catSlug.toLowerCase()
        );
        setIsAdminRoute(false);
        setCategory(matched ?? 'All');
        setActiveSlug(null);
      } else {
        setIsAdminRoute(false);
        setActiveSlug(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const activeVideo = useMemo(
    () => (!isAdminRoute && activeSlug ? videos.find((v) => v.slug === activeSlug) ?? null : null),
    [videos, activeSlug, isAdminRoute]
  );

  // Sync document title on client-side navigation
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const seo = buildPageSeo({
      origin,
      routePath,
      videos,
      activeVideo,
      query,
      category,
      isAdminRoute,
    });
    document.title = seo.title;
  }, [origin, routePath, videos, activeVideo, query, category, isAdminRoute]);

  const navigate = useCallback(
    (
      nextPath: string,
      nextSlug: string | null,
      nextCat?: VideoCategory,
      nextQuery?: string,
      adminFlag = false
    ) => {
      setRoutePath(nextPath);
      setActiveSlug(nextSlug);
      setIsAdminRoute(adminFlag);
      if (nextCat !== undefined) setCategory(nextCat);
      if (nextQuery !== undefined) setQuery(nextQuery);

      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', nextPath);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const handleSelectVideo = useCallback(
    (video: VideoItem) => {
      navigate(`/video/${video.slug}`, video.slug, undefined, undefined, false);
    },
    [navigate]
  );

  const handleSelectCategory = useCallback(
    (nextCat: VideoCategory) => {
      const path =
        nextCat === 'All'
          ? query.trim()
            ? `/?q=${encodeURIComponent(query.trim())}`
            : '/'
          : `/category/${nextCat.toLowerCase()}`;
      navigate(path, null, nextCat, undefined, false);
    },
    [navigate, query]
  );

  const handleOpenAdmin = useCallback(() => {
    navigate('/admin', null, undefined, undefined, true);
  }, [navigate]);

  const handleQueryChange = useCallback(
    (nextValue: string) => {
      setQuery(nextValue);
      if (activeSlug) setActiveSlug(null);
      if (isAdminRoute) setIsAdminRoute(false);
      if (typeof window !== 'undefined') {
        const basePath = category === 'All' ? '/' : `/category/${category.toLowerCase()}`;
        const url = nextValue.trim()
          ? `${basePath}?q=${encodeURIComponent(nextValue.trim())}`
          : basePath;
        window.history.replaceState({}, '', url);
        setRoutePath(basePath);
      }
    },
    [activeSlug, isAdminRoute, category]
  );

  const handleToggleDarkMode = () => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const nextIsDark = !root.classList.contains('dark');
    root.classList.toggle('dark', nextIsDark);
    try {
      localStorage.setItem('mmsvibex_theme', nextIsDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  };

  const handlePlaybackStart = useCallback(async (slug: string) => {
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(slug)}/view`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = (await res.json()) as { video?: VideoItem };
        if (data.video) {
          setVideos((prev) =>
            prev.map((item) => (item.slug === slug ? data.video! : item))
          );
        }
      }
    } catch {
      // Non-blocking view count increment
    }
  }, []);

  const filteredVideos = useMemo(
    () => filterVideos(videos, query, category, sort),
    [videos, query, category, sort]
  );

  const spotlightVideo = useMemo(
    () => videos.find((v) => v.featured) ?? videos[0],
    [videos]
  );

  const relatedVideos = useMemo(() => {
    if (!activeVideo) return [];
    return videos
      .filter((v) => v.slug !== activeVideo.slug)
      .sort((a, b) => {
        const aSame = a.category === activeVideo.category ? 1 : 0;
        const bSame = b.category === activeVideo.category ? 1 : 0;
        if (aSame !== bSame) return bSame - aSame;
        return b.views - a.views;
      })
      .slice(0, 4);
  }, [videos, activeVideo]);

  const showHeroSpotlight = !isAdminRoute && !activeVideo && !query.trim() && category === 'All';

  const handleCopySpotlightEmbed = async () => {
    if (!spotlightVideo) return;
    const embedSrc = `${origin.replace(/\/$/, '')}/embed/${spotlightVideo.slug}`;
    const snippet = `<iframe src="${embedSrc}" title="${spotlightVideo.title.replace(/"/g, '&quot;')}" width="800" height="450" style="border:0;border-radius:12px;" allowfullscreen loading="lazy"></iframe>`;
    try {
      await navigator.clipboard.writeText(snippet);
      setHeroEmbedCopied(true);
      setTimeout(() => setHeroEmbedCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 transition-colors duration-200">
      {/* Strictly 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 h-14 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/', null, 'All', '', false);
            }}
            className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
          >
            mmsvibex
          </a>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-400"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/', null, 'All', '', false);
              }}
              className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Discover
            </a>
            <a
              href="/category/cinema"
              onClick={(e) => {
                e.preventDefault();
                handleSelectCategory('Cinema');
              }}
              className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Categories
            </a>
            <a
              href="#embed-guide"
              onClick={(e) => {
                if (activeVideo || isAdminRoute) {
                  e.preventDefault();
                  navigate('/', null, 'All', '', false);
                  setTimeout(() => {
                    document.getElementById('embed-guide')?.scrollIntoView({ behavior: 'smooth' });
                  }, 50);
                }
              }}
              className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Embed Guide
            </a>
            <a
              href="/sitemap.xml"
              className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sitemap
            </a>
          </nav>

          {/* Zone 3: Single Primary Action -> /admin Studio */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleOpenAdmin}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
            >
              <Shield className="w-4 h-4" />
              <span>{adminToken ? 'Admin Studio' : 'Admin Login'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Discovery, Search, Category Filter & Dark Mode Toolbar (Public Routes) */}
        {!isAdminRoute && (
          <section
            aria-label="Search and filter videos"
            className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Search Box */}
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={query}
                    onChange={(e) => handleQueryChange(e.target.value)}
                    placeholder="Search MP4 videos by title, creator, or tag (press /)"
                    aria-label="Search MP4 videos"
                    className="w-full min-h-[44px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 pl-10 pr-10 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => handleQueryChange('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                  <label className="sr-only" htmlFor="sort-videos">
                    Sort videos
                  </label>
                  <select
                    id="sort-videos"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortOption)}
                    className="min-h-[44px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="trending">Trending</option>
                    <option value="latest">Newest</option>
                    <option value="views">Most Viewed</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleToggleDarkMode}
                    aria-label="Toggle dark mode"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <Moon className="w-4 h-4 dark:hidden" />
                    <Sun className="w-4 h-4 hidden dark:inline text-amber-400" />
                    <span className="dark:hidden">Dark</span>
                    <span className="hidden dark:inline">Light</span>
                  </button>
                </div>
              </div>

              {/* Category Filter Tabs */}
              <div
                role="navigation"
                aria-label="Video categories"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                {VIDEO_CATEGORIES.map((cat) => {
                  const isActive = category === cat && !activeVideo;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        isActive
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                          : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 hover:text-zinc-950 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* /admin Route */}
        {isAdminRoute ? (
          <AdminDashboard
            videos={videos}
            origin={origin}
            adminToken={adminToken}
            adminUsername={adminUsername}
            onAuthenticated={(token, username) => {
              setAdminToken(token);
              setAdminUsername(username);
            }}
            onSignOut={() => {
              setAdminToken(null);
              setAdminUsername(null);
            }}
            onVideosChange={setVideos}
            onWatchVideo={handleSelectVideo}
            onBackHome={() => navigate('/', null, 'All', '', false)}
          />
        ) : activeVideo ? (
          /* Active Video Theater Page (/video/:slug) */
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigate('/', null, category, query, false)}
                className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Discover</span>
              </button>

              <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <a
                  href={`/category/${activeVideo.category.toLowerCase()}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectCategory(activeVideo.category);
                  }}
                  className="hover:text-zinc-900 dark:hover:text-white underline-offset-2 hover:underline"
                >
                  {activeVideo.category}
                </a>
                <span aria-hidden="true">/</span>
                <span className="truncate max-w-[200px] sm:max-w-xs text-zinc-800 dark:text-zinc-200">
                  {activeVideo.title}
                </span>
              </div>
            </div>

            <div className={theaterMode ? 'w-full' : 'max-w-5xl'}>
              <VideoPlayer
                video={activeVideo}
                origin={origin}
                theaterMode={theaterMode}
                onToggleTheater={() => setTheaterMode((prev) => !prev)}
                onPlaybackStart={handlePlaybackStart}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-7 space-y-4">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white [text-wrap:balance]">
                  {activeVideo.title}
                </h1>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">
                    {activeVideo.creator}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeVideo.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activeVideo.duration}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{formatViews(activeVideo.views)} views</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeVideo.resolution}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateShort(activeVideo.createdAt)}</span>
                </div>

                <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed max-w-2xl">
                  {activeVideo.description}
                </p>

                {activeVideo.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>Tags:</span>
                    {activeVideo.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleQueryChange(tag)}
                        className="hover:text-rose-600 dark:hover:text-rose-400 underline-offset-2 hover:underline"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5">
                <EmbedPanel video={activeVideo} origin={origin} />
              </div>
            </div>

            {relatedVideos.length > 0 && (
              <div className="pt-8 border-t border-zinc-200 dark:border-zinc-800 space-y-5">
                <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
                  More Videos to Watch &amp; Embed
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {relatedVideos.map((vid) => (
                    <VideoCard
                      key={vid.slug}
                      video={vid}
                      origin={origin}
                      onSelectVideo={handleSelectVideo}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Editorial Split Hero Spotlight */}
            {showHeroSpotlight && spotlightVideo && (
              <section className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                    <div className="lg:col-span-6 flex flex-col justify-between gap-6">
                      <div className="space-y-4">
                        <p className="text-xs font-semibold tracking-wide text-rose-600 dark:text-rose-400">
                          Embeddable MP4 Video Hub
                        </p>
                        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white leading-[1.1] [text-wrap:balance]">
                          Stream and embed fast MP4 videos anywhere.
                        </h1>
                        <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                          mmsvibex turns direct MP4 streams and embed links into search-indexed
                          watch pages and lightweight iframe embeds. Fast initial loads on mobile
                          and desktop, with built-in Schema.org metadata so visitors find your
                          videos on Google.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleSelectVideo(spotlightVideo)}
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Watch Spotlight</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCopySpotlightEmbed}
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-200 transition-colors whitespace-nowrap"
                        >
                          {heroEmbedCopied ? (
                            <>
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span>Iframe Copied</span>
                            </>
                          ) : (
                            <>
                              <Code2 className="w-4 h-4" />
                              <span>Copy Spotlight Embed</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-6">
                      <a
                        href={`/video/${spotlightVideo.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          handleSelectVideo(spotlightVideo);
                        }}
                        className="group relative block aspect-video lg:h-full w-full overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      >
                        <PosterArtwork
                          title={spotlightVideo.title}
                          category={spotlightVideo.category}
                          posterUrl={spotlightVideo.posterUrl}
                          accentColor={spotlightVideo.accentColor}
                          priority
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4 text-white">
                          <div className="space-y-1 min-w-0">
                            <p className="text-xs font-medium text-white/80">
                              Spotlight · {spotlightVideo.category} · {spotlightVideo.duration}
                            </p>
                            <h2 className="font-display text-lg sm:text-xl font-bold leading-snug truncate">
                              {spotlightVideo.title}
                            </h2>
                          </div>
                          <span className="flex items-center justify-center w-12 h-12 rounded-full bg-rose-600 text-white shrink-0 shadow-lg transition-transform duration-150 group-hover:scale-105">
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          </span>
                        </div>
                      </a>
                    </div>
                  </div>

                  {/* Full-width proof row directly below split hero */}
                  <div className="mt-8 pt-6 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8 text-sm">
                    <div className="flex items-baseline justify-between sm:block">
                      <span className="font-display text-lg font-bold text-zinc-950 dark:text-white font-mono">
                        {videos.length} Streams
                      </span>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Progressive MP4 &amp; embed catalog ready for instant playback
                      </p>
                    </div>
                    <div className="flex items-baseline justify-between sm:block">
                      <span className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                        Server-Rendered SEO
                      </span>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        VideoObject JSON-LD &amp; Google Video Sitemap built in
                      </p>
                    </div>
                    <div className="flex items-baseline justify-between sm:block">
                      <span className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                        Zero-Bloat Iframes
                      </span>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Dedicated responsive embed player on /embed/:slug
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Main Catalog Grid */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {query.trim()
                    ? `Results for "${query.trim()}"`
                    : category === 'All'
                    ? 'All Embedded MP4 Videos'
                    : `${category} MP4 Videos`}
                </h2>
                <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  {filteredVideos.length} {filteredVideos.length === 1 ? 'video' : 'videos'}
                </span>
              </div>

              {filteredVideos.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center space-y-3">
                  <p className="font-display text-lg font-semibold text-zinc-900 dark:text-white">
                    No videos matched your filter
                  </p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                    Try another keyword or switch categories to browse available streams.
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => navigate('/', null, 'All', '', false)}
                      className="min-h-[44px] px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      Reset Filters
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
                  {filteredVideos.map((video, idx) => (
                    <VideoCard
                      key={video.slug}
                      video={video}
                      origin={origin}
                      onSelectVideo={handleSelectVideo}
                      priority={idx < 4}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Embed & SEO Guide Section */}
            <section
              id="embed-guide"
              className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
                <div className="max-w-2xl space-y-2">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                    Built for fast embedding and Google discovery
                  </h2>
                  <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
                    Every published MP4 or embed link receives a server-rendered watch page,
                    VideoObject structured data, and a responsive iframe player.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-5 space-y-2">
                    <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                      01. Publish via /admin studio
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Sign in at /admin to upload direct MP4 URLs or external embed links along with
                      custom titles, thumbnail image URLs, categories, and tags.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-5 space-y-2">
                    <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                      02. Copy responsive iframe
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Embed on WordPress, Notion, or custom HTML sites using our lightweight
                      metadata-preloaded player that adapts smoothly to mobile and desktop screens.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-5 space-y-2">
                    <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                      03. Indexed by search engines
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Each video route renders complete HTML on the server with OpenGraph tags,
                      Schema.org VideoObject JSON-LD, and automatic Video Sitemap entries.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Clean Editorial Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <span className="font-display text-base font-bold text-zinc-950 dark:text-white">
              mmsvibex
            </span>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Fast, responsive MP4 video sharing &amp; embedding platform.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
            {VIDEO_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
              <a
                key={cat}
                href={`/category/${cat.toLowerCase()}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelectCategory(cat);
                }}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors"
              >
                {cat}
              </a>
            ))}
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                handleOpenAdmin();
              }}
              className="hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              Admin
            </a>
            <a href="/sitemap.xml" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Video Sitemap
            </a>
            <a href="/robots.txt" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Robots
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
