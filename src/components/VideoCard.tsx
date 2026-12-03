import { useState } from 'react';
import { Check, Code2, Play } from 'lucide-react';
import { formatViews } from '../lib/seo';
import type { VideoItem } from '../types/video';
import { PosterArtwork } from './PosterArtwork';

interface VideoCardProps {
  video: VideoItem;
  origin: string;
  onSelectVideo: (video: VideoItem) => void;
  priority?: boolean;
}

export function VideoCard({
  video,
  origin,
  onSelectVideo,
  priority = false,
}: VideoCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyEmbed = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const embedSrc = `${origin.replace(/\/$/, '')}/embed/${video.slug}`;
    const snippet = `<iframe src="${embedSrc}" title="${video.title.replace(/"/g, '&quot;')}" width="800" height="450" style="border:0;border-radius:12px;" allowfullscreen loading="lazy"></iframe>`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <article className="group flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden transition-colors hover:border-zinc-300 dark:hover:border-zinc-700">
      <a
        href={`/video/${video.slug}`}
        onClick={(e) => {
          e.preventDefault();
          onSelectVideo(video);
        }}
        className="relative aspect-video w-full overflow-hidden block focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
      >
        <PosterArtwork
          title={video.title}
          category={video.category}
          posterUrl={video.posterUrl}
          accentColor={video.accentColor}
          priority={priority}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-80 group-hover:opacity-100 transition-opacity" />
        <span className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-md bg-zinc-950/85 px-2 py-0.5 text-[11px] font-mono font-medium text-white backdrop-blur-sm">
          {video.duration}
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        >
          <span className="flex items-center justify-center w-12 h-12 rounded-full bg-rose-600/95 text-white shadow-lg">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </span>
        </span>
      </a>

      <div className="flex flex-1 flex-col justify-between p-4 gap-3">
        <div className="space-y-1.5">
          <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-1">
            <a
              href={`/video/${video.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectVideo(video);
              }}
              className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              {video.title}
            </a>
          </h3>

          {/* Zero-pill unboxed metadata with typographic separators */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            <span>{video.category}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[130px]">{video.creator}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{formatViews(video.views)} views</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
          <a
            href={`/video/${video.slug}`}
            onClick={(e) => {
              e.preventDefault();
              onSelectVideo(video);
            }}
            className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Watch MP4</span>
          </a>

          <button
            type="button"
            onClick={handleCopyEmbed}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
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
        </div>
      </div>
    </article>
  );
}
