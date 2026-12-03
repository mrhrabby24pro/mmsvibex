import { useState } from 'react';
import { Check, Code2, Copy, Link2 } from 'lucide-react';
import type { VideoItem } from '../types/video';

interface EmbedPanelProps {
  video: VideoItem;
  origin: string;
}

export function EmbedPanel({ video, origin }: EmbedPanelProps) {
  const [responsiveEmbed, setResponsiveEmbed] = useState(true);
  const [copiedField, setCopiedField] = useState<'iframe' | 'mp4' | 'page' | null>(null);

  const cleanOrigin = origin.replace(/\/$/, '');
  const embedSrc = `${cleanOrigin}/embed/${video.slug}`;
  const pageUrl = `${cleanOrigin}/video/${video.slug}`;

  const iframeSnippet = responsiveEmbed
    ? `<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:12px;">\n  <iframe src="${embedSrc}" title="${video.title.replace(/"/g, '&quot;')}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;" allowfullscreen loading="lazy"></iframe>\n</div>`
    : `<iframe src="${embedSrc}" title="${video.title.replace(/"/g, '&quot;')}" width="800" height="450" style="border:0;border-radius:12px;" allowfullscreen loading="lazy"></iframe>`;

  const copyText = async (value: string, field: 'iframe' | 'mp4' | 'page') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Fallback ignored if clipboard permissions are blocked
    }
  };

  return (
    <section
      aria-label="Embed and Share MP4"
      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Embed This MP4
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950">
          <button
            type="button"
            onClick={() => setResponsiveEmbed(true)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              responsiveEmbed
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            Responsive 16:9
          </button>
          <button
            type="button"
            onClick={() => setResponsiveEmbed(false)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              !responsiveEmbed
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            Fixed 800×450
          </button>
        </div>
      </div>

      <div>
        <pre className="w-full overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-xs font-mono text-zinc-800 dark:text-zinc-200 leading-relaxed">
          <code>{iframeSnippet}</code>
        </pre>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => copyText(iframeSnippet, 'iframe')}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          {copiedField === 'iframe' ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Copied Iframe</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Embed Code</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => copyText(pageUrl, 'page')}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors whitespace-nowrap"
        >
          {copiedField === 'page' ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Link Copied</span>
            </>
          ) : (
            <>
              <Link2 className="w-3.5 h-3.5" />
              <span>Copy Watch URL</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => copyText(video.embedUrl || video.mp4Url, 'mp4')}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors whitespace-nowrap"
        >
          {copiedField === 'mp4' ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Source Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>{video.sourceType === 'embed' ? 'Copy Source URL' : 'Copy MP4 Link'}</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
