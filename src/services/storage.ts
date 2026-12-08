import { SEED_DATASET } from '../data/seedData';
import {
  BLOGGER_COLOR_PRESETS,
  BLOGGER_EMOJI_PRESETS,
  type AppDataset,
  type Blogger,
  type BloggerRatings,
  type MapTileProvider,
  type Place,
  type PlaceCategory,
  type TimeSlot,
  type VideoRecommendation,
  type VisitStatus,
} from '../types';
import { createEmptyRatings } from '../utils/ratings';

export const CURRENT_SEED_REVISION = 'multi-8bloggers-20261209-v1';

export const STORAGE_KEYS = {
  dataset: 'lvshi_map_multi_v10',
  nickname: 'lvshi_map_nickname_v2',
  tileProvider: 'lvshi_map_tile_v2',
} as const;

export interface ImportSummary {
  addedBloggers: number;
  addedPlaces: number;
  mergedVideos: number;
  mergedNotes: number;
  warnings: string[];
}

export interface CsvParseResult {
  places: Place[];
  newBloggers: Blogger[];
  warnings: string[];
}

function normalizeRatings(
  ratings: Partial<BloggerRatings> | undefined,
  stance?: VideoRecommendation['stance']
): BloggerRatings {
  const fallback = stance === 'avoid' ? 2 : stance === 'must_go' ? 4.5 : 4;
  const base = createEmptyRatings(fallback);
  if (!ratings) return base;
  return {
    overall: ratings.overall ?? base.overall,
    dishes: ratings.dishes ?? { score: null },
    value: ratings.value ?? { score: null },
    experience: ratings.experience ?? { score: null },
  };
}

function normalizePlace(p: Place): Place {
  return {
    ...p,
    businessStatus: p.businessStatus ?? 'open',
    partySize: p.partySize ?? 'any',
    mustOrder: Array.isArray(p.mustOrder) ? p.mustOrder : [],
    timeSlots:
      Array.isArray(p.timeSlots) && p.timeSlots.length > 0
        ? p.timeSlots
        : ['lunch', 'dinner'],
    notes: Array.isArray(p.notes) ? p.notes : [],
    videos: (Array.isArray(p.videos) ? p.videos : []).map((v) => ({
      ...v,
      ratings: normalizeRatings(v.ratings, v.stance),
    })),
  };
}

function cloneSeed(): AppDataset {
  const raw = JSON.parse(JSON.stringify(SEED_DATASET)) as AppDataset;
  return {
    version: raw.version ?? 2,
    seedRevision: CURRENT_SEED_REVISION,
    bloggers: raw.bloggers,
    places: raw.places.map(normalizePlace),
  };
}

function makePlaceMergeKey(city: string, name: string): string {
  const normCity = city.trim().replace(/市$/, '').toLowerCase();
  const normName = name
    .trim()
    .toLowerCase()
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/[\s·・•\-_/(),【】\[\]&+]/g, '');
  return `${normCity}::${normName}`;
}

function mergeUserStateIntoSeed(
  seed: AppDataset,
  cached: Partial<AppDataset>
): AppDataset {
  const cachedPlaces = Array.isArray(cached.places) ? cached.places : [];
  const cachedById = new Map<string, Place>();
  const cachedByKey = new Map<string, Place>();

  for (const cp of cachedPlaces) {
    if (!cp || !cp.id) continue;
    const norm = normalizePlace(cp);
    cachedById.set(norm.id, norm);
    if (norm.city && norm.name) {
      cachedByKey.set(makePlaceMergeKey(norm.city, norm.name), norm);
    }
  }

  const matchedCachedIds = new Set<string>();

  const mergedSeedPlaces = seed.places.map((sp) => {
    const key = sp.city && sp.name ? makePlaceMergeKey(sp.city, sp.name) : '';
    const prev =
      cachedById.get(sp.id) ?? (key ? cachedByKey.get(key) : undefined);
    if (!prev) return sp;

    matchedCachedIds.add(prev.id);

    // Preserve user notes deduped by id or (authorName + content)
    const mergedNotes = [...sp.notes];
    for (const note of prev.notes) {
      const dup = mergedNotes.some(
        (n) =>
          n.id === note.id ||
          (n.authorName === note.authorName && n.content === note.content)
      );
      if (!dup) mergedNotes.push(note);
    }

    // Preserve user manually-added videos on seed places
    const mergedVideos = [...sp.videos];
    for (const vid of prev.videos) {
      const isUserAdded =
        vid.extractionSource === 'manual' || /^vid-\d{10,}$/.test(vid.id);
      if (!isUserAdded) continue;
      const dup = mergedVideos.some(
        (sv) =>
          sv.id === vid.id ||
          (vid.douyinUrl && sv.douyinUrl === vid.douyinUrl)
      );
      if (!dup) mergedVideos.push(vid);
    }

    return {
      ...sp,
      visitStatus: prev.visitStatus ?? sp.visitStatus,
      votedByMe: prev.votedByMe ?? sp.votedByMe,
      friendVotes: Math.max(sp.friendVotes, prev.friendVotes ?? 0),
      myRating: prev.myRating ?? sp.myRating,
      notes: mergedNotes,
      videos: mergedVideos,
      updatedAt: prev.updatedAt > sp.updatedAt ? prev.updatedAt : sp.updatedAt,
    };
  });

  // Preserve user-created custom / CSV imported places not in seed
  const customPlaces = cachedPlaces
    .map((cp) => normalizePlace(cp))
    .filter((cp) => {
      if (matchedCachedIds.has(cp.id)) return false;
      return (
        /^place-\d{10,}$/.test(cp.id) ||
        /^csv-/.test(cp.id) ||
        cp.videos.some((v) => v.extractionSource === 'manual')
      );
    });

  // Keep seed bloggers (fresh contributors/colors/urls) + custom user bloggers
  const seedBloggerIds = new Set(seed.bloggers.map((b) => b.id));
  const customBloggers = Array.isArray(cached.bloggers)
    ? cached.bloggers.filter((b) => b && b.id && !seedBloggerIds.has(b.id))
    : [];

  return {
    version: seed.version ?? 2,
    seedRevision: CURRENT_SEED_REVISION,
    bloggers: [...seed.bloggers, ...customBloggers],
    places: [...customPlaces, ...mergedSeedPlaces],
  };
}

export function loadDataset(): AppDataset {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.dataset);
    if (!raw) return cloneSeed();
    const parsed = JSON.parse(raw) as Partial<AppDataset>;
    if (!Array.isArray(parsed.bloggers) || !Array.isArray(parsed.places)) {
      return cloneSeed();
    }
    if (parsed.seedRevision !== CURRENT_SEED_REVISION) {
      const merged = mergeUserStateIntoSeed(cloneSeed(), parsed);
      saveDataset(merged);
      return merged;
    }
    const seedBloggerMap = new Map(SEED_DATASET.bloggers.map((b) => [b.id, b]));
    return {
      version: parsed.version ?? 2,
      seedRevision: CURRENT_SEED_REVISION,
      bloggers: parsed.bloggers.map((b) => {
        const seedContributor = seedBloggerMap.get(b.id)?.contributor;
        return seedContributor
          ? { ...b, contributor: seedContributor }
          : b;
      }),
      places: parsed.places.map(normalizePlace),
    };
  } catch {
    return cloneSeed();
  }
}

export function saveDataset(dataset: AppDataset): void {
  try {
    localStorage.setItem(STORAGE_KEYS.dataset, JSON.stringify(dataset));
  } catch (err) {
    console.error('Failed to persist dataset:', err);
  }
}

export function resetDataset(): AppDataset {
  const seed = cloneSeed();
  saveDataset(seed);
  return seed;
}

export function loadNickname(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.nickname) || '我';
  } catch {
    return '我';
  }
}

export function saveNickname(name: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.nickname, name.trim() || '我');
  } catch {
    // ignore storage errors
  }
}

export function loadTileProvider(): MapTileProvider {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.tileProvider);
    if (val === 'amap_dark' || val === 'dark_matter' || val === 'amap_light') {
      return val;
    }
    return 'amap_dark';
  } catch {
    return 'amap_dark';
  }
}

export function saveTileProvider(provider: MapTileProvider): void {
  try {
    localStorage.setItem(STORAGE_KEYS.tileProvider, provider);
  } catch {
    // ignore storage errors
  }
}

export function serializeDataset(dataset: AppDataset): string {
  return JSON.stringify(dataset, null, 2);
}

export function exportDatasetJson(dataset: AppDataset): void {
  const json = serializeDataset(dataset);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lvshi-map-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const VISIT_PRIORITY: Record<VisitStatus, number> = {
  none: 0,
  wishlist: 1,
  visited: 2,
};

export function parseAndImportJson(
  jsonText: string,
  currentDataset: AppDataset,
  mode: 'merge' | 'replace'
): { dataset: AppDataset; summary: ImportSummary } {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('JSON 格式不正确，请检查是否复制完整。');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('导入文件不是有效的 JSON 对象。');
  }

  const incoming = raw as Partial<AppDataset>;
  if (!Array.isArray(incoming.bloggers) || !Array.isArray(incoming.places)) {
    throw new Error('缺少必要的 bloggers 或 places 字段，请确认是旅食地图导出的数据。');
  }

  const validBloggers = incoming.bloggers.filter(
    (b): b is Blogger =>
      Boolean(b && typeof b.id === 'string' && typeof b.name === 'string')
  );
  const validPlaces = incoming.places
    .filter(
      (p): p is Place =>
        Boolean(
          p &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            typeof p.lat === 'number' &&
            typeof p.lng === 'number'
        )
    )
    .map(normalizePlace);

  if (mode === 'replace') {
    const next: AppDataset = {
      version: 2,
      seedRevision: CURRENT_SEED_REVISION,
      bloggers: validBloggers,
      places: validPlaces,
    };
    return {
      dataset: next,
      summary: {
        addedBloggers: validBloggers.length,
        addedPlaces: validPlaces.length,
        mergedVideos: validPlaces.reduce((acc, p) => acc + p.videos.length, 0),
        mergedNotes: validPlaces.reduce((acc, p) => acc + p.notes.length, 0),
        warnings: [],
      },
    };
  }

  const nextBloggers = [...currentDataset.bloggers];
  const bloggerIdMap = new Map<string, string>();
  let addedBloggers = 0;

  for (const b of validBloggers) {
    const existing = nextBloggers.find(
      (eb) =>
        eb.id === b.id ||
        (b.handle && eb.handle.toLowerCase() === b.handle.toLowerCase()) ||
        eb.name === b.name
    );
    if (existing) {
      bloggerIdMap.set(b.id, existing.id);
    } else {
      nextBloggers.push(b);
      bloggerIdMap.set(b.id, b.id);
      addedBloggers++;
    }
  }

  const nextPlaces = currentDataset.places.map((p) => ({
    ...p,
    videos: [...p.videos],
    notes: [...p.notes],
    mustOrder: [...p.mustOrder],
    timeSlots: [...p.timeSlots],
  }));

  let addedPlaces = 0;
  let mergedVideos = 0;
  let mergedNotes = 0;

  for (const incomingPlace of validPlaces) {
    const mappedVideos: VideoRecommendation[] = incomingPlace.videos.map((v) => ({
      ...v,
      bloggerId: bloggerIdMap.get(v.bloggerId) ?? v.bloggerId,
    }));

    const existing = nextPlaces.find(
      (ep) =>
        ep.id === incomingPlace.id ||
        (ep.city === incomingPlace.city &&
          ep.name.trim().toLowerCase() === incomingPlace.name.trim().toLowerCase())
    );

    if (!existing) {
      nextPlaces.push({
        ...incomingPlace,
        videos: mappedVideos,
      });
      addedPlaces++;
      mergedVideos += mappedVideos.length;
      mergedNotes += incomingPlace.notes.length;
    } else {
      for (const v of mappedVideos) {
        const dupVideo = existing.videos.some(
          (ev) =>
            ev.id === v.id ||
            (v.douyinUrl && ev.douyinUrl === v.douyinUrl) ||
            (ev.bloggerId === v.bloggerId && ev.title === v.title)
        );
        if (!dupVideo) {
          existing.videos.push(v);
          mergedVideos++;
        }
      }
      for (const n of incomingPlace.notes) {
        const dupNote = existing.notes.some(
          (en) => en.id === n.id || (en.authorName === n.authorName && en.content === n.content)
        );
        if (!dupNote) {
          existing.notes.push(n);
          mergedNotes++;
        }
      }
      if (
        VISIT_PRIORITY[incomingPlace.visitStatus] >
        VISIT_PRIORITY[existing.visitStatus]
      ) {
        existing.visitStatus = incomingPlace.visitStatus;
      }
      existing.friendVotes = Math.max(
        existing.friendVotes,
        incomingPlace.friendVotes ?? 0
      );
      for (const dish of incomingPlace.mustOrder) {
        if (!existing.mustOrder.includes(dish)) {
          existing.mustOrder.push(dish);
        }
      }
      existing.updatedAt = new Date().toISOString().slice(0, 10);
    }
  }

  return {
    dataset: {
      version: 2,
      seedRevision: CURRENT_SEED_REVISION,
      bloggers: nextBloggers,
      places: nextPlaces,
    },
    summary: {
      addedBloggers,
      addedPlaces,
      mergedVideos,
      mergedNotes,
      warnings: [],
    },
  };
}

export function generateCsvTemplate(): string {
  const headers = [
    '店名',
    '城市',
    '区县商圈',
    '分类',
    '人均',
    '纬度',
    '经度',
    '必点招牌菜',
    '适合时段',
    '排队或预约提示',
    '地址',
    '推荐博主',
    '视频标题',
    '抖音链接',
    '视频亮点',
    '避雷提示',
  ];
  const sampleRow = [
    '示例老面馆',
    '上海',
    '静安区',
    'snack',
    '38',
    '31.2245',
    '121.4488',
    '葱油拌面;炸猪排',
    'lunch;dinner',
    '12点饭点人多',
    '静安区愚园路XX号',
    '达哥在上海',
    '静安老弄堂里的本帮拌面实测',
    'https://www.douyin.com/search/达哥在上海',
    '面条劲道，猪排现炸很香',
    '',
  ];
  const escapeCell = (cell: string) =>
    /[,"\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  return (
    '\uFEFF' +
    [headers.map(escapeCell).join(','), sampleRow.map(escapeCell).join(',')].join('\n')
  );
}

export function parseCsvRows(csvText: string): string[][] {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

const CATEGORY_ALIASES: Record<string, PlaceCategory> = {
  meal: 'meal',
  正餐: 'meal',
  正餐馆子: 'meal',
  snack: 'snack',
  小吃: 'snack',
  小吃面点: 'snack',
  cafe: 'cafe',
  咖啡: 'cafe',
  咖啡烘焙: 'cafe',
  bar: 'bar',
  酒吧: 'bar',
  茶饮酒馆: 'bar',
  scenic: 'scenic',
  街区打卡: 'scenic',
  景点: 'scenic',
};

const TIMESLOT_ALIASES: Record<string, TimeSlot> = {
  breakfast: 'breakfast',
  早市: 'breakfast',
  早茶: 'breakfast',
  lunch: 'lunch',
  午餐: 'lunch',
  afternoon: 'afternoon',
  下午茶: 'afternoon',
  dinner: 'dinner',
  晚餐: 'dinner',
  latenight: 'latenight',
  夜宵: 'latenight',
};

export function parseCsvPlaces(
  csvText: string,
  existingBloggers: Blogger[]
): CsvParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      places: [],
      newBloggers: [],
      warnings: ['CSV 至少需要包含表头行和一行数据。'],
    };
  }

  const header = rows[0];
  const colIndex = (name: string) => header.findIndex((h) => h === name);
  const idxName = colIndex('店名');
  const idxCity = colIndex('城市');
  const idxLat = colIndex('纬度');
  const idxLng = colIndex('经度');

  if (idxName === -1 || idxCity === -1 || idxLat === -1 || idxLng === -1) {
    return {
      places: [],
      newBloggers: [],
      warnings: ['CSV 表头缺少必填列：店名、城市、纬度、经度。请下载标准模板对照。'],
    };
  }

  const idxDistrict =
    colIndex('区县商圈') !== -1 ? colIndex('区县商圈') : colIndex('片区');
  const idxCat = colIndex('分类');
  const idxPrice = colIndex('人均');
  const idxMust = colIndex('必点招牌菜');
  const idxSlots = colIndex('适合时段');
  const idxQueue = colIndex('排队或预约提示');
  const idxAddr = colIndex('地址');
  const idxBlogger = colIndex('推荐博主');
  const idxTitle = colIndex('视频标题');
  const idxUrl = colIndex('抖音链接');
  const idxQuote = colIndex('视频亮点');
  const idxWarn = colIndex('避雷提示');

  const today = new Date().toISOString().slice(0, 10);
  const newBloggers: Blogger[] = [];
  const allBloggers = [...existingBloggers];
  const places: Place[] = [];
  const warnings: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const get = (idx: number) => (idx >= 0 ? row[idx] ?? '' : '');

    const name = get(idxName);
    const city = get(idxCity);
    const lat = Number(get(idxLat));
    const lng = Number(get(idxLng));

    if (!name || !city || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      warnings.push(`第 ${r + 1} 行缺少有效的店名、城市或经纬度，已跳过。`);
      continue;
    }

    const rawCat = get(idxCat).toLowerCase();
    const category: PlaceCategory = CATEGORY_ALIASES[rawCat] ?? 'meal';
    const avgPrice = Math.max(0, Number(get(idxPrice)) || 50);

    const mustOrder = get(idxMust)
      .split(/[;；、,，]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedSlots = get(idxSlots)
      .split(/[;；、,，]/)
      .map((s) => TIMESLOT_ALIASES[s.trim().toLowerCase()])
      .filter((s): s is TimeSlot => Boolean(s));
    const timeSlots: TimeSlot[] =
      parsedSlots.length > 0 ? parsedSlots : ['lunch', 'dinner'];

    const bloggerName = get(idxBlogger) || '手动导入博主';
    let blogger = allBloggers.find(
      (b) => b.name === bloggerName || b.handle === bloggerName
    );
    if (!blogger) {
      const idx = allBloggers.length;
      blogger = {
        id: `blogger-csv-${Date.now()}-${r}`,
        name: bloggerName,
        handle: `@${bloggerName.replace(/\s+/g, '')}`,
        avatarEmoji: BLOGGER_EMOJI_PRESETS[idx % BLOGGER_EMOJI_PRESETS.length],
        avatarColor: BLOGGER_COLOR_PRESETS[idx % BLOGGER_COLOR_PRESETS.length],
        specialty: `${city}探店`,
      };
      allBloggers.push(blogger);
      newBloggers.push(blogger);
    }

    const videoTitle = get(idxTitle) || `${city} · ${name} 探店`;
    const douyinUrl =
      get(idxUrl) ||
      `https://www.douyin.com/search/${encodeURIComponent(`${city} ${name}`)}`;
    const highlightQuote = get(idxQuote) || '网友导入推荐点位';
    const warningNote = get(idxWarn) || undefined;

    places.push({
      id: `place-csv-${Date.now()}-${r}`,
      name,
      city,
      district: get(idxDistrict) || city,
      address: get(idxAddr) || undefined,
      lat,
      lng,
      category,
      avgPrice,
      mustOrder: mustOrder.length > 0 ? mustOrder : ['招牌推荐'],
      timeSlots,
      queueTip: get(idxQueue) || undefined,
      businessStatus: 'open',
      partySize: 'any',
      visitStatus: 'wishlist',
      friendVotes: 1,
      videos: [
        {
          id: `vid-csv-${Date.now()}-${r}`,
          bloggerId: blogger.id,
          title: videoTitle,
          douyinUrl,
          stance: warningNote && !get(idxQuote) ? 'avoid' : 'worth_try',
          ratings: createEmptyRatings(4),
          highlightQuote,
          warningNote,
          extractionSource: 'manual',
          publishedAt: today,
        },
      ],
      notes: [],
      createdAt: today,
      updatedAt: today,
    });
  }

  return { places, newBloggers, warnings };
}
