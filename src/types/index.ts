export type PlaceCategory = 'meal' | 'snack' | 'cafe' | 'bar' | 'scenic';

export type TimeSlot = 'breakfast' | 'lunch' | 'afternoon' | 'dinner' | 'latenight';

export type VisitStatus = 'none' | 'wishlist' | 'visited';

export type VideoStance = 'must_go' | 'worth_try' | 'backup' | 'avoid';

export type PriceTier = 'all' | 'budget' | 'mid' | 'splurge';

export type SortOption =
  | 'overall'
  | 'dishes'
  | 'value'
  | 'experience'
  | 'price_asc'
  | 'newest'
  | 'distance';

export type MapTileProvider = 'amap_dark' | 'dark_matter' | 'amap_light';

export type ReviewNature = 'self_paid' | 'revisit' | 'suspected_ad' | 'unknown';

export type ExtractionSource =
  | 'comment_ai'
  | 'caption_comments'
  | 'subtitle'
  | 'chatcut'
  | 'manual';

export type BusinessStatus = 'open' | 'verify' | 'closed';

export type PartySize = 'solo' | 'couple' | 'group' | 'any';

export type RatingDimensionKey = 'overall' | 'dishes' | 'value' | 'experience';

export interface DimensionRating {
  /** 1..5 (supports 0.5 steps), null = 未提及 */
  score: number | null;
  reason?: string;
}

export interface BloggerRatings {
  overall: DimensionRating;
  dishes: DimensionRating;
  value: DimensionRating;
  experience: DimensionRating;
}

export interface BloggerContributor {
  name: string;
  emoji: string;
}

export interface Blogger {
  id: string;
  name: string;
  handle: string;
  avatarEmoji: string;
  avatarColor: string;
  specialty: string;
  bio?: string;
  profileUrl?: string;
  contributor?: BloggerContributor;
}

export interface VideoRecommendation {
  id: string;
  bloggerId: string;
  title: string;
  douyinUrl: string;
  stance: VideoStance;
  ratings: BloggerRatings;
  highlightQuote: string;
  warningNote?: string;
  avoidDishes?: string[];
  reviewNature?: ReviewNature;
  extractionSource?: ExtractionSource;
  likesCount?: number;
  publishedAt: string;
  durationText?: string;
}

export interface FriendNote {
  id: string;
  authorName: string;
  content: string;
  rating?: number;
  tags: string[];
  createdAt: string;
  clientId?: string;
  isCloud?: boolean;
}

export interface Place {
  id: string;
  name: string;
  city: string;
  /** Shanghai district or city sub-region, e.g., 静安区 / 徐汇区 */
  district: string;
  /** Optional neighborhood/landmark, e.g., 巨鹿路 / 安福路 */
  subArea?: string;
  address?: string;
  /** Stored internally in standard WGS-84 coordinates */
  lat: number;
  lng: number;
  category: PlaceCategory;
  avgPrice: number;
  mustOrder: string[];
  avoidDishes?: string[];
  timeSlots: TimeSlot[];
  openHours?: string;
  queueTip?: string;
  businessStatus: BusinessStatus;
  partySize: PartySize;
  avoidReason?: string;
  visitStatus: VisitStatus;
  myRating?: number;
  friendVotes: number;
  votedByMe?: boolean;
  videos: VideoRecommendation[];
  notes: FriendNote[];
  createdAt: string;
  updatedAt: string;
}

export interface AppDataset {
  version: number;
  seedRevision?: string;
  bloggers: Blogger[];
  places: Place[];
}

export interface BloggerFeedFile {
  blogger: Blogger;
  places: Place[];
}

export interface SyncMeta {
  lastSyncAt: string;
  lastSyncAddedPlaces: number;
  lastSyncAddedVideos: number;
}

export interface FilterState {
  searchQuery: string;
  city: string;
  district: string;
  selectedBloggerIds: string[];
  categories: PlaceCategory[];
  visitStatus: 'all' | 'must_go' | 'avoid' | 'consensus' | 'wishlist' | 'visited';
  timeSlots: TimeSlot[];
  priceTier: PriceTier;
  sortBy: SortOption;
  showAvoidOnMap: boolean;
  recentOnly?: boolean;
}

export interface CityPreset {
  name: string;
  lat: number;
  lng: number;
  zoom: number;
}

export const CATEGORY_META: Record<
  PlaceCategory,
  {
    label: string;
    shortLabel: string;
    emoji: string;
    color: string;
    pillClass: string;
  }
> = {
  meal: {
    label: '正餐馆子',
    shortLabel: '正餐',
    emoji: '🍲',
    color: '#FF9F0A',
    pillClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  },
  snack: {
    label: '小吃面点',
    shortLabel: '小吃',
    emoji: '🥟',
    color: '#FF6B35',
    pillClass: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
  },
  cafe: {
    label: '咖啡烘焙',
    shortLabel: '咖啡',
    emoji: '☕',
    color: '#BF5AF2',
    pillClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
  },
  bar: {
    label: '茶饮酒馆',
    shortLabel: '酒馆',
    emoji: '🍸',
    color: '#64D2FF',
    pillClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  },
  scenic: {
    label: '街区打卡',
    shortLabel: '打卡',
    emoji: '📍',
    color: '#30D158',
    pillClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  },
};

export const TIME_SLOT_LABELS: Record<TimeSlot, string> = {
  breakfast: '早市/早茶',
  lunch: '午餐',
  afternoon: '下午茶',
  dinner: '晚餐',
  latenight: '夜宵',
};

export const STANCE_META: Record<
  VideoStance,
  { label: string; badgeClass: string }
> = {
  must_go: {
    label: '强烈推荐',
    badgeClass: 'bg-amber-500/18 text-amber-300 border border-amber-400/30',
  },
  worth_try: {
    label: '值得去吃',
    badgeClass: 'bg-emerald-500/16 text-emerald-300 border border-emerald-400/25',
  },
  backup: {
    label: '顺路备选',
    badgeClass: 'bg-white/10 text-zinc-300 border border-white/15',
  },
  avoid: {
    label: '⚠️ 避雷慎入',
    badgeClass: 'bg-red-500/20 text-red-300 border border-red-500/35',
  },
};

export const RATING_DIM_META: Record<
  RatingDimensionKey,
  { label: string; shortLabel: string; hint: string }
> = {
  overall: {
    label: '整体推荐',
    shortLabel: '整体',
    hint: '综合是否值得专程打卡',
  },
  dishes: {
    label: '推荐菜品',
    shortLabel: '菜品',
    hint: '招牌菜口味、火候与出品',
  },
  value: {
    label: '性价比',
    shortLabel: '性价比',
    hint: '结合人均、分量与同地段对比',
  },
  experience: {
    label: '环境体验',
    shortLabel: '体验',
    hint: '环境卫生、服务与排队舒适度',
  },
};

export const BUSINESS_STATUS_META: Record<
  BusinessStatus,
  { label: string; badgeClass: string }
> = {
  open: {
    label: '营业中',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  },
  verify: {
    label: '出发前核实营业',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  },
  closed: {
    label: '⚠️ 疑似歇业/搬迁',
    badgeClass: 'bg-red-500/20 text-red-300 border-red-500/35',
  },
};

export const PARTY_SIZE_META: Record<
  PartySize,
  { label: string; badgeClass: string }
> = {
  solo: {
    label: '适合独食',
    badgeClass: 'bg-white/8 text-zinc-300 border-white/12',
  },
  couple: {
    label: '2人刚好',
    badgeClass: 'bg-white/8 text-zinc-300 border-white/12',
  },
  group: {
    label: '建议3-4人',
    badgeClass: 'bg-white/8 text-zinc-300 border-white/12',
  },
  any: {
    label: '人数不限',
    badgeClass: 'bg-white/8 text-zinc-400 border-white/10',
  },
};

export const REVIEW_NATURE_META: Record<
  ReviewNature,
  { label: string; badgeClass: string; hint: string }
> = {
  self_paid: {
    label: '自费实测',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
    hint: '博主自费探店实测，内容参考度较高',
  },
  revisit: {
    label: '二刷复测',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/25',
    hint: '博主二次及以上复访验证',
  },
  suspected_ad: {
    label: '疑似推广',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    hint: '视频存在团购挂载、商业合作或软广特征，评分与推荐仅供参考',
  },
  unknown: {
    label: '探店实录',
    badgeClass: 'bg-white/8 text-zinc-400 border-white/12',
    hint: '探店视频实录提炼',
  },
};

export const EXTRACTION_SOURCE_LABELS: Record<ExtractionSource, string> = {
  comment_ai: '评论区AI总结',
  caption_comments: '文案与评论提炼',
  subtitle: '视频字幕提取',
  chatcut: 'ChatCut视频拆解',
  manual: '手动录入',
};

export const QUICK_NOTE_TAGS = [
  '味道惊艳',
  '确实排队',
  '性价比高',
  '适合聚餐',
  '下次再冲',
  '略踩雷',
] as const;

export const BLOGGER_COLOR_PRESETS = [
  '#FF9F0A',
  '#FF6B35',
  '#BF5AF2',
  '#64D2FF',
  '#30D158',
  '#FF375F',
  '#5E5CE6',
];

export const BLOGGER_EMOJI_PRESETS = [
  '🥢',
  '🍜',
  '🌶️',
  '☕',
  '🥟',
  '🍸',
  '🦀',
  '🧁',
  '🧭',
  '📸',
];

export const CONTRIBUTOR_EMOJI_PRESETS = [
  '✨',
  '🎁',
  '🫶',
  '💎',
  '🌟',
  '🎀',
  '🦊',
  '🐱',
];
