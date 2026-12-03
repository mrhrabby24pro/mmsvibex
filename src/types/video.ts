export type VideoCategory =
  | 'All'
  | 'Cinema'
  | 'Automotive'
  | 'Music'
  | 'Nature'
  | 'Architecture'
  | 'Sports'
  | 'Motion';

export type SortOption = 'trending' | 'latest' | 'views';

export type VideoSourceType = 'mp4' | 'embed';

export interface VideoItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  sourceType?: VideoSourceType;
  mp4Url: string;
  embedUrl?: string;
  posterUrl?: string;
  accentColor: string;
  category: Exclude<VideoCategory, 'All'>;
  duration: string;
  durationSeconds: number;
  resolution: string;
  creator: string;
  views: number;
  createdAt: string;
  tags: string[];
  featured?: boolean;
}

export interface InitialPageState {
  videos: VideoItem[];
  routePath: string;
  initialQuery: string;
  initialCategory: VideoCategory;
  activeVideoSlug: string | null;
  isAdminRoute?: boolean;
  origin: string;
}
