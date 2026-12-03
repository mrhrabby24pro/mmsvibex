import { useState } from 'react';
import { Film } from 'lucide-react';

interface PosterArtworkProps {
  title: string;
  category: string;
  posterUrl?: string;
  accentColor: string;
  priority?: boolean;
  className?: string;
}

export function PosterArtwork({
  title,
  category,
  posterUrl,
  accentColor,
  priority = false,
  className = '',
}: PosterArtworkProps) {
  const [hasError, setHasError] = useState(false);
  const showImage = Boolean(posterUrl && !hasError);

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-zinc-900 select-none ${className}`}
      style={{
        backgroundImage: !showImage
          ? `radial-gradient(circle at 80% 20%, ${accentColor}cc 0%, #18181b 68%, #09090b 100%)`
          : undefined,
      }}
    >
      {showImage ? (
        <img
          src={posterUrl}
          alt={`${title} – ${category} MP4 video thumbnail`}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          onError={() => setHasError(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex flex-col justify-between p-5 text-white">
          <svg
            aria-hidden="true"
            viewBox="0 0 400 225"
            className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
            preserveAspectRatio="none"
          >
            <circle cx="320" cy="60" r="110" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="320" cy="60" r="65" fill="none" stroke="currentColor" strokeWidth="1" />
            <line x1="0" y1="180" x2="400" y2="180" stroke="currentColor" strokeWidth="0.75" />
            <line x1="28" y1="0" x2="28" y2="225" stroke="currentColor" strokeWidth="0.75" />
          </svg>
          <div className="relative z-10 flex items-center gap-2 text-xs font-medium text-white/80">
            <Film className="w-4 h-4" />
            <span>{category}</span>
          </div>
          <div className="relative z-10 max-w-[90%]">
            <p className="font-display text-base sm:text-lg font-semibold leading-snug line-clamp-2 text-white">
              {title}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
