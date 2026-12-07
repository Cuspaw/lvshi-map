import type {
  AppDataset,
  Blogger,
  BloggerFeedFile,
  Place,
  TimeSlot,
  VideoRecommendation,
  VisitStatus,
} from '../types';

type RawVideoWithAvoid = VideoRecommendation & { avoidReason?: string };

const VISIT_PRIORITY: Record<VisitStatus, number> = {
  none: 0,
  wishlist: 1,
  visited: 2,
};

const MIN_COORD_SEPARATION_DEG = 0.0012;

function normalizeCity(city: string): string {
  return city.trim().replace(/市$/, '');
}

function normalizeShopName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/[\s·・•\-_/(),【】\[\]&+]/g, '');
}

const GENERIC_FOOD_WORDS = [
  '螺蛳粉',
  '串串香',
  '大排档',
  '茶餐厅',
  '农家乐',
  '牛肉汤',
  '牛肉面',
  '牛肉店',
  '牛肉馆',
  '羊肉面',
  '美食城',
  '火锅',
  '烧烤',
  '拌面',
  '炒面',
  '拉面',
  '米线',
  '早茶',
  '豆浆',
  '咖啡',
  '甜品',
  '奶茶',
  '烤鸭',
  '烧鹅',
  '抓饭',
  '生煎',
  '菜饭',
  '海鲜',
  '私厨',
  '农庄',
  '夜市',
  '小吃',
  '美食',
  '面馆',
  '饭店',
  '餐厅',
  '食店',
  '酒馆',
  '茶馆',
  '旗舰店',
  '老店',
  '总店',
  '分店',
  '新店',
  '门店',
  '参考',
  '老铺',
  '铺',
  '店',
  '馆',
];

function extractCoreKeywords(
  name: string,
  city: string
): { core: string; tokens: Set<string> } {
  const normCity = normalizeCity(city).toLowerCase();
  let cleaned = name
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/[\s·・•\-_/(),（）【】\[\]&+'"“”‘’]/g, '');

  if (normCity && cleaned.startsWith(normCity)) {
    cleaned = cleaned.slice(normCity.length);
  }
  for (const word of GENERIC_FOOD_WORDS) {
    cleaned = cleaned.split(word).join('');
  }

  const tokens = new Set<string>();
  const cjkRuns = cleaned.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const run of cjkRuns) {
    if (run.length >= 2) {
      for (let i = 0; i <= run.length - 2; i++) {
        tokens.add(run.slice(i, i + 2));
      }
    }
  }
  const alnumRuns = cleaned.match(/[a-z0-9]{2,}/g) ?? [];
  for (const run of alnumRuns) {
    tokens.add(run);
  }

  return { core: cleaned, tokens };
}

function hasSharedNameKeywords(
  nameA: string,
  nameB: string,
  city: string
): boolean {
  const a = extractCoreKeywords(nameA, city);
  const b = extractCoreKeywords(nameB, city);
  if (!a.core || !b.core) return false;
  if (a.core.length >= 2 && b.core.length >= 2) {
    if (a.core.includes(b.core) || b.core.includes(a.core)) {
      return true;
    }
  }
  for (const token of a.tokens) {
    if (b.tokens.has(token)) {
      return true;
    }
  }
  return false;
}

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isSamePlace(existing: Place, incoming: Place): boolean {
  if (normalizeCity(existing.city) !== normalizeCity(incoming.city)) {
    return false;
  }
  if (normalizeShopName(existing.name) === normalizeShopName(incoming.name)) {
    return true;
  }
  const distMeters = haversineMeters(
    existing.lat,
    existing.lng,
    incoming.lat,
    incoming.lng
  );
  return distMeters <= 155 && hasSharedNameKeywords(existing.name, incoming.name, existing.city);
}

function collectAvoidReasons(
  placeAvoidReason: string | undefined,
  videos: RawVideoWithAvoid[]
): string | undefined {
  const parts: string[] = [];
  const pushUnique = (text?: string) => {
    const trimmed = text?.trim();
    if (!trimmed) return;
    if (!parts.some((p) => p === trimmed || p.includes(trimmed))) {
      parts.push(trimmed);
    }
  };

  pushUnique(placeAvoidReason);
  for (const v of videos) {
    pushUnique(v.avoidReason);
  }
  return parts.length > 0 ? parts.join('；') : undefined;
}

function sanitizeVideo(
  video: RawVideoWithAvoid,
  fallbackBloggerId: string
): VideoRecommendation {
  const { avoidReason, ...rest } = video;
  const warningNote = rest.warningNote?.trim() || avoidReason?.trim() || undefined;
  return {
    ...rest,
    bloggerId: rest.bloggerId || fallbackBloggerId,
    ...(warningNote ? { warningNote } : {}),
  };
}

function normalizeIncomingPlace(
  place: Place,
  fallbackBloggerId: string
): { normalized: Place; rawVideos: RawVideoWithAvoid[] } {
  const rawVideos = (Array.isArray(place.videos) ? place.videos : []) as RawVideoWithAvoid[];
  const dates = rawVideos
    .map((v) => v.publishedAt)
    .filter((d): d is string => Boolean(d))
    .sort();
  const fallbackDate = new Date().toISOString().slice(0, 10);
  const createdAt = place.createdAt || dates[0] || fallbackDate;
  const updatedAt = place.updatedAt || dates[dates.length - 1] || createdAt;
  const avoidReason = collectAvoidReasons(place.avoidReason, rawVideos);

  const normalized: Place = {
    ...place,
    mustOrder: Array.isArray(place.mustOrder) ? [...place.mustOrder] : [],
    ...(Array.isArray(place.avoidDishes) && place.avoidDishes.length > 0
      ? { avoidDishes: [...place.avoidDishes] }
      : {}),
    timeSlots:
      Array.isArray(place.timeSlots) && place.timeSlots.length > 0
        ? ([...place.timeSlots] as TimeSlot[])
        : ['lunch', 'dinner'],
    businessStatus: place.businessStatus ?? 'open',
    partySize: place.partySize ?? 'any',
    visitStatus: place.visitStatus ?? 'wishlist',
    friendVotes: typeof place.friendVotes === 'number' ? place.friendVotes : 1,
    notes: Array.isArray(place.notes) ? [...place.notes] : [],
    videos: rawVideos.map((v) => sanitizeVideo(v, fallbackBloggerId)),
    createdAt,
    updatedAt,
    ...(avoidReason ? { avoidReason } : {}),
  };

  return { normalized, rawVideos };
}

function mergeIntoPlace(
  existing: Place,
  incoming: Place,
  incomingRawVideos: RawVideoWithAvoid[]
): void {
  for (const video of incoming.videos) {
    const isDup = existing.videos.some(
      (ev) =>
        ev.id === video.id ||
        (video.douyinUrl && ev.douyinUrl === video.douyinUrl) ||
        (ev.bloggerId === video.bloggerId && ev.title === video.title)
    );
    if (!isDup) {
      existing.videos.push(video);
    }
  }

  for (const dish of incoming.mustOrder) {
    if (!existing.mustOrder.includes(dish)) {
      existing.mustOrder.push(dish);
    }
  }

  if (incoming.avoidDishes && incoming.avoidDishes.length > 0) {
    const mergedAvoidDishes = new Set([
      ...(existing.avoidDishes ?? []),
      ...incoming.avoidDishes,
    ]);
    existing.avoidDishes = Array.from(mergedAvoidDishes);
  }

  for (const slot of incoming.timeSlots) {
    if (!existing.timeSlots.includes(slot)) {
      existing.timeSlots.push(slot);
    }
  }

  for (const note of incoming.notes) {
    const dupNote = existing.notes.some(
      (en) =>
        en.id === note.id ||
        (en.authorName === note.authorName && en.content === note.content)
    );
    if (!dupNote) {
      existing.notes.push(note);
    }
  }

  const combinedAvoid = collectAvoidReasons(existing.avoidReason, [
    ...(incoming.avoidReason
      ? [{ ...incomingRawVideos[0], avoidReason: incoming.avoidReason } as RawVideoWithAvoid]
      : []),
    ...incomingRawVideos,
  ]);
  if (combinedAvoid) {
    existing.avoidReason = combinedAvoid;
  }

  if (VISIT_PRIORITY[incoming.visitStatus] > VISIT_PRIORITY[existing.visitStatus]) {
    existing.visitStatus = incoming.visitStatus;
  }
  existing.friendVotes = Math.max(existing.friendVotes, incoming.friendVotes);

  if (!existing.subArea && incoming.subArea) existing.subArea = incoming.subArea;
  if (!existing.address && incoming.address) existing.address = incoming.address;
  if (!existing.openHours && incoming.openHours) existing.openHours = incoming.openHours;
  if (!existing.queueTip && incoming.queueTip) existing.queueTip = incoming.queueTip;

  if (incoming.createdAt < existing.createdAt) {
    existing.createdAt = incoming.createdAt;
  }
  if (incoming.updatedAt > existing.updatedAt) {
    existing.updatedAt = incoming.updatedAt;
  }
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function separateCloseCoordinates(places: Place[]): Place[] {
  const placed: Place[] = [];

  for (const place of places) {
    let lat = place.lat;
    let lng = place.lng;

    const hasConflict = (testLat: number, testLng: number) =>
      placed.some(
        (other) =>
          Math.hypot(testLat - other.lat, testLng - other.lng) <
          MIN_COORD_SEPARATION_DEG
      );

    if (hasConflict(lat, lng)) {
      const baseAngle = ((hashString(place.id) % 360) * Math.PI) / 180;
      for (let attempt = 0; attempt < 64; attempt++) {
        const ring = Math.floor(attempt / 8);
        const radius = 0.00135 * (1 + ring * 0.65);
        const angle = baseAngle + attempt * (Math.PI / 4);
        const candLat = Number((place.lat + Math.sin(angle) * radius).toFixed(6));
        const candLng = Number((place.lng + Math.cos(angle) * radius).toFixed(6));
        if (!hasConflict(candLat, candLng)) {
          lat = candLat;
          lng = candLng;
          break;
        }
      }
    }

    placed.push(
      lat === place.lat && lng === place.lng ? place : { ...place, lat, lng }
    );
  }

  return placed;
}

export function mergeBloggerFeeds(
  feeds: BloggerFeedFile[],
  seedRevision: string
): AppDataset {
  const bloggerMap = new Map<string, Blogger>();
  const mergedPlaces: Place[] = [];

  for (const feed of feeds) {
    if (feed.blogger && !bloggerMap.has(feed.blogger.id)) {
      bloggerMap.set(feed.blogger.id, feed.blogger);
    }

    const fallbackBloggerId = feed.blogger?.id ?? '';

    for (const rawPlace of feed.places ?? []) {
      const { normalized, rawVideos } = normalizeIncomingPlace(
        rawPlace,
        fallbackBloggerId
      );
      const match = mergedPlaces.find((existing) =>
        isSamePlace(existing, normalized)
      );
      if (match) {
        mergeIntoPlace(match, normalized, rawVideos);
      } else {
        mergedPlaces.push(normalized);
      }
    }
  }

  return {
    version: 2,
    seedRevision,
    bloggers: Array.from(bloggerMap.values()),
    places: separateCloseCoordinates(mergedPlaces),
  };
}
