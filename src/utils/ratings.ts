import type {
  BloggerRatings,
  Place,
  RatingDimensionKey,
} from '../types';

export interface PlaceSummary {
  avgRatings: Record<RatingDimensionKey, number | null>;
  isAvoid: boolean;
  isControversial: boolean;
  isConsensus: boolean;
  hasMustGo: boolean;
  uniqueBloggerCount: number;
}

function averageDimension(
  videos: Place['videos'],
  key: RatingDimensionKey
): number | null {
  const vals = videos
    .map((v) => v.ratings?.[key]?.score)
    .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
  if (vals.length === 0) return null;
  const mean = vals.reduce((acc, n) => acc + n, 0) / vals.length;
  return Math.round(mean * 10) / 10;
}

export function createEmptyRatings(
  overallScore: number | null = 4
): BloggerRatings {
  return {
    overall: { score: overallScore },
    dishes: { score: null },
    value: { score: null },
    experience: { score: null },
  };
}

export function computePlaceSummary(place: Place): PlaceSummary {
  const avgRatings: Record<RatingDimensionKey, number | null> = {
    overall: averageDimension(place.videos, 'overall'),
    dishes: averageDimension(place.videos, 'dishes'),
    value: averageDimension(place.videos, 'value'),
    experience: averageDimension(place.videos, 'experience'),
  };

  const uniqueBloggers = new Set(place.videos.map((v) => v.bloggerId));
  const uniqueBloggerCount = uniqueBloggers.size;

  const positiveVideos = place.videos.filter(
    (v) =>
      v.stance === 'must_go' ||
      v.stance === 'worth_try' ||
      ((v.ratings?.overall?.score ?? 0) >= 4 && v.stance !== 'avoid')
  );
  const avoidVideos = place.videos.filter(
    (v) =>
      v.stance === 'avoid' ||
      (v.ratings?.overall?.score !== null &&
        v.ratings?.overall?.score !== undefined &&
        v.ratings.overall.score <= 2.5)
  );

  const isControversial =
    positiveVideos.length > 0 && avoidVideos.length > 0;

  const isAvoid =
    !isControversial &&
    place.videos.length > 0 &&
    (avoidVideos.length === place.videos.length ||
      (avgRatings.overall !== null && avgRatings.overall <= 2.5));

  const isConsensus =
    !isAvoid && !isControversial && uniqueBloggerCount >= 2;

  const hasMustGo = place.videos.some((v) => v.stance === 'must_go');

  return {
    avgRatings,
    isAvoid,
    isControversial,
    isConsensus,
    hasMustGo,
    uniqueBloggerCount,
  };
}

export function formatScore(score: number | null): string {
  if (score === null) return '未提及';
  return score.toFixed(1);
}
