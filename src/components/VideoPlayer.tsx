import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { VideoItem } from '../types/video';
import { PosterArtwork } from './PosterArtwork';

interface VideoPlayerProps {
  video: VideoItem;
  origin: string;
  theaterMode: boolean;
  onToggleTheater: () => void;
  onPlaybackStart?: (slug: string) => void;
}

const PLAYBACK_RATES = [0.5, 1, 1.25, 1.5, 2] as const;

export function VideoPlayer({
  video,
  theaterMode,
  onToggleTheater,
  onPlaybackStart,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [streamError, setStreamError] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);
  const viewReportedRef = useRef<string | null>(null);

  const isExternalEmbed = video.sourceType === 'embed' && Boolean(video.embedUrl);

  useEffect(() => {
    setHasStarted(false);
    setStreamError(false);
    setPlaybackRate(1);
    if (videoRef.current) {
      videoRef.current.playbackRate = 1;
      videoRef.current.load();
    }
  }, [video.slug]);

  useEffect(() => {
    setPipSupported(
      typeof document !== 'undefined' &&
        'pictureInPictureEnabled' in document &&
        Boolean(document.pictureInPictureEnabled)
    );
  }, []);

  const handleStart = () => {
    setHasStarted(true);
    setStreamError(false);
    if (viewReportedRef.current !== video.slug) {
      viewReportedRef.current = video.slug;
      onPlaybackStart?.(video.slug);
    }
    if (!isExternalEmbed) {
      requestAnimationFrame(() => {
        videoRef.current?.play().catch(() => {
          // Native controls handle playback if autoplay is blocked
        });
      });
    }
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  };

  const handlePip = async () => {
    const el = videoRef.current;
    if (!el || !pipSupported) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP errors
    }
  };

  return (
    <div className="w-full">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950">
        {!hasStarted ? (
          <div className="relative w-full h-full group">
            <PosterArtwork
              title={video.title}
              category={video.category}
              posterUrl={video.posterUrl}
              accentColor={video.accentColor}
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            <button
              type="button"
              onClick={handleStart}
              aria-label={`Play ${video.title}`}
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <span className="flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-xl transition-transform duration-150 group-hover:scale-105">
                <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current ml-1" />
              </span>
              <span className="text-xs sm:text-sm font-medium tracking-wide text-white/95 bg-black/55 px-3 py-1 rounded-md backdrop-blur-sm">
                {isExternalEmbed ? 'Load Embedded Player' : 'Play MP4 Stream'} · {video.duration}
              </span>
            </button>
          </div>
        ) : isExternalEmbed ? (
          <iframe
            src={video.embedUrl}
            title={video.title}
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
            className="w-full h-full border-0 bg-black"
          />
        ) : streamError ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-zinc-200 bg-zinc-950 gap-3">
            <AlertCircle className="w-8 h-8 text-rose-500" />
            <div className="max-w-md space-y-1">
              <p className="font-display font-semibold text-base text-white">
                Unable to load this MP4 stream
              </p>
              <p className="text-xs text-zinc-400">
                The source server may restrict cross-origin embedding or be temporarily unreachable.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
              <button
                type="button"
                onClick={() => {
                  setStreamError(false);
                  videoRef.current?.load();
                }}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Stream
              </button>
              <a
                href={video.mp4Url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white transition-colors"
              >
                Open Direct MP4
              </a>
            </div>
          </div>
        ) : (
          <video
            ref={videoRef}
            controls
            playsInline
            preload="metadata"
            poster={video.posterUrl}
            onPlay={() => {
              if (viewReportedRef.current !== video.slug) {
                viewReportedRef.current = video.slug;
                onPlaybackStart?.(video.slug);
              }
            }}
            onError={() => setStreamError(true)}
            className="w-full h-full object-contain bg-black"
          >
            <source src={video.mp4Url} type="video/mp4" />
            Your browser does not support HTML5 MP4 video playback.
          </video>
        )}
      </div>

      {/* Player Control Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
        {!isExternalEmbed ? (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mr-1 whitespace-nowrap">
              Speed
            </span>
            {PLAYBACK_RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => handleRateChange(rate)}
                className={`min-h-[36px] px-2.5 py-1 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                  playbackRate === rate
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Embedded external stream
          </span>
        )}

        <div className="flex items-center gap-2">
          {!isExternalEmbed && pipSupported && hasStarted && (
            <button
              type="button"
              onClick={handlePip}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
              <span>PiP</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheater}
            className="hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            {theaterMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Standard View</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Theater Width</span>
              </>
            )}
          </button>

          {isExternalEmbed ? (
            <a
              href={video.embedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Source Link</span>
            </a>
          ) : (
            <a
              href={video.mp4Url}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Direct MP4</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
