import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BUSINESS_STATUS_META,
  CATEGORY_META,
  TIME_SLOT_LABELS,
  type Blogger,
  type FilterState,
  type Place,
  type PlaceCategory,
  type PriceTier,
  type SortOption,
  type SyncMeta,
  type TimeSlot,
} from '../types';
import { computePlaceSummary } from '../utils/ratings';
import { haversineKm } from '../utils/routePlanner';
import { AppleEmoji } from './AppleEmoji';
import { APPLE_SPRING, useIsMobile, useSwipeToDismiss } from './MotionSheet';

interface SidebarPanelProps {
  places: Place[];
  allPlacesCount: number;
  cityTotalCount: number;
  bloggers: Blogger[];
  availableCities: string[];
  cityCounts: Map<string, number>;
  availableDistricts: string[];
  filters: FilterState;
  selectedPlaceId: string | null;
  userLocation?: { lat: number; lng: number } | null;
  isLocating?: boolean;
  isOpen: boolean;
  onToggleOpen: () => void;
  onChangeFilters: (patch: Partial<FilterState>) => void;
  onSelectCity: (city: string) => void;
  onRequestLocation?: () => void;
  onResetFilters: () => void;
  onOpenRoutePlanner?: () => void;
  onSelectPlace: (placeId: string) => void;
  onHoverPlace: (placeId: string | null) => void;
  syncMeta?: SyncMeta;
  recentPlacesCount?: number;
  showInstallEntry?: boolean;
  onOpenInstallGuide?: () => void;
}

const STATUS_OPTIONS: {
  value: FilterState['visitStatus'];
  label: string;
  emoji?: string;
}[] = [
  { value: 'all', label: '全部' },
  { value: 'must_go', label: '推荐', emoji: '🔥' },
  { value: 'avoid', label: '避雷', emoji: '💣' },
  { value: 'wishlist', label: '想去', emoji: '💖' },
  { value: 'visited', label: '已拔草', emoji: '✅' },
];

const PRICE_OPTIONS: { value: PriceTier; label: string }[] = [
  { value: 'all', label: '不限人均' },
  { value: 'budget', label: '¥50 内' },
  { value: 'mid', label: '¥50-150' },
  { value: 'splurge', label: '¥150+' },
];

export function SidebarPanel({
  places,
  allPlacesCount,
  cityTotalCount,
  bloggers,
  availableCities,
  cityCounts,
  availableDistricts,
  filters,
  selectedPlaceId,
  userLocation = null,
  isLocating = false,
  isOpen,
  onToggleOpen,
  onChangeFilters,
  onSelectCity,
  onRequestLocation,
  onResetFilters,
  onOpenRoutePlanner,
  onSelectPlace,
  onHoverPlace,
  syncMeta,
  recentPlacesCount = 0,
  showInstallEntry = false,
  onOpenInstallGuide,
}: SidebarPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const cityPickerRef = useRef<HTMLDivElement>(null);
  const citySearchInputRef = useRef<HTMLInputElement>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile(768);

  const { y: dragY, handleHeaderPointerDown } = useSwipeToDismiss({
    enabled: isMobile,
    isOpen,
    onDismiss: onToggleOpen,
    scrollRef: listScrollRef,
  });

  useEffect(() => {
    if (!cityPickerOpen) return;
    citySearchInputRef.current?.focus();
    const handlePointer = (e: MouseEvent) => {
      if (
        cityPickerRef.current &&
        !cityPickerRef.current.contains(e.target as Node)
      ) {
        setCityPickerOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCityPickerOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [cityPickerOpen]);

  const topQuickCities = useMemo(
    () => availableCities.slice(0, 5),
    [availableCities]
  );

  const selectedCityOutsideQuick =
    filters.city !== '全部' && !topQuickCities.includes(filters.city);

  const filteredPickerCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    const list = availableCities.filter((c) => c !== '全部');
    if (!q) return list;
    return list.filter((c) => c.toLowerCase().includes(q));
  }, [availableCities, cityQuery]);

  const selectedAttributedBloggers = useMemo(
    () =>
      bloggers.filter(
        (b) => filters.selectedBloggerIds.includes(b.id) && b.contributor
      ),
    [bloggers, filters.selectedBloggerIds]
  );

  const hasActiveFilters =
    filters.searchQuery !== '' ||
    filters.city !== '全部' ||
    filters.district !== '全部' ||
    filters.selectedBloggerIds.length > 0 ||
    filters.categories.length > 0 ||
    filters.visitStatus !== 'all' ||
    filters.timeSlots.length > 0 ||
    filters.priceTier !== 'all' ||
    Boolean(filters.recentOnly);

  const toggleCategory = (cat: PlaceCategory) => {
    const exists = filters.categories.includes(cat);
    onChangeFilters({
      categories: exists
        ? filters.categories.filter((c) => c !== cat)
        : [...filters.categories, cat],
    });
  };

  const toggleTimeSlot = (slot: TimeSlot) => {
    const exists = filters.timeSlots.includes(slot);
    onChangeFilters({
      timeSlots: exists
        ? filters.timeSlots.filter((s) => s !== slot)
        : [...filters.timeSlots, slot],
    });
  };

  return (
    <AnimatePresence initial={false}>
      {!isOpen ? (
        <motion.div
          key="sidebar-collapsed"
          initial={
            isMobile
              ? { opacity: 0, y: 20, scale: 0.94 }
              : { opacity: 0, x: -24, scale: 0.95 }
          }
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          exit={
            isMobile
              ? { opacity: 0, y: 16, scale: 0.94 }
              : { opacity: 0, x: -24, scale: 0.95 }
          }
          transition={APPLE_SPRING}
          className="pointer-events-none absolute bottom-[calc(var(--sab)+20px)] inset-x-0 md:inset-x-auto md:bottom-auto md:top-3.5 md:left-3.5 z-[1000] flex justify-center md:block"
        >
          <button
            type="button"
            data-testid="sidebar-reopen-btn"
            onClick={onToggleOpen}
            className="pointer-events-auto apple-glass flex items-center gap-2 rounded-full px-4 py-2.5 md:px-3.5 md:py-2 text-xs font-semibold text-zinc-100 hover:bg-white/10 transition cursor-pointer shadow-2xl whitespace-nowrap"
          >
            <AppleEmoji emoji="🧭" size={16} />
            <span className="md:hidden">搜店 · 列表</span>
            <span className="hidden md:inline">旅食地图</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tabular-nums text-zinc-300">
              {places.length}
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
          </button>
        </motion.div>
      ) : (
        <motion.div
          key="sidebar-expanded"
          initial={
            isMobile
              ? { y: '100%', opacity: 0.92 }
              : { x: -372, opacity: 0 }
          }
          animate={{ x: 0, y: 0, opacity: 1 }}
          exit={
            isMobile
              ? { y: '100%', opacity: 0.92 }
              : { x: -372, opacity: 0 }
          }
          transition={APPLE_SPRING}
          className="pointer-events-none absolute inset-x-3 top-[calc(var(--sat)+10px)] bottom-[calc(var(--sab)+10px)] md:inset-x-auto md:top-3.5 md:bottom-3.5 md:left-3.5 z-[1010] md:z-[1000] flex md:w-[348px]"
        >
          <motion.aside
            style={isMobile ? { y: dragY } : undefined}
            className="pointer-events-auto apple-glass flex w-full h-full flex-col rounded-[24px] md:rounded-[26px] overflow-visible"
          >
            {/* Header: Grabber + Brand + Search + City + Status */}
            <div className="px-4 pt-2 md:pt-3.5 pb-3 space-y-2.5 border-b border-white/8">
              <div
                onPointerDown={handleHeaderPointerDown}
                className="select-none touch-none md:touch-auto cursor-grab md:cursor-auto active:cursor-grabbing md:active:cursor-auto"
              >
                <div className="md:hidden mx-auto mb-2 h-1 w-10 rounded-full bg-white/25" />
                <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 to-orange-500/25 border border-amber-400/30 shadow-md shadow-amber-500/15">
              <AppleEmoji emoji="🧭" size={20} />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold tracking-tight text-white">
                旅食地图
              </h1>
              <p className="text-[11px] text-zinc-400">
                跟着关注博主吃遍城中好店与避雷
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                title="重置全部筛选"
                className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="收起边栏，看地图"
              title="收起边栏，全屏看地图"
              className="flex items-center gap-1 rounded-full bg-white/6 md:bg-transparent px-2.5 py-1 md:p-1.5 text-zinc-300 md:text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="md:hidden text-[11px] font-medium">看地图</span>
            </button>
          </div>
        </div>
        </div>

        {/* Selected Blogger Contributor Attribution Banner (Scheme B) */}
        {selectedAttributedBloggers.length > 0 && (
          <div
            data-testid="sidebar-contributor-banner"
            className="rounded-xl border border-amber-400/30 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-transparent px-3 py-2 text-[11px] text-amber-100"
          >
            {selectedAttributedBloggers.length === 1 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <AppleEmoji
                  emoji={selectedAttributedBloggers[0].avatarEmoji}
                  size={13}
                />
                <span className="font-semibold text-white">
                  {selectedAttributedBloggers[0].name}
                </span>
                <span className="text-zinc-400">·</span>
                <AppleEmoji
                  emoji={selectedAttributedBloggers[0].contributor!.emoji}
                  size={12}
                />
                <span className="text-amber-200">
                  由 {selectedAttributedBloggers[0].contributor!.name} 推荐贡献
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedAttributedBloggers.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-black/25 px-2 py-0.5 text-[10px]"
                  >
                    <span>{b.name}</span>
                    <span className="text-zinc-500">·</span>
                    <AppleEmoji emoji={b.contributor!.emoji} size={10} />
                    <span className="text-amber-200">
                      {b.contributor!.name} 推荐
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Search input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => onChangeFilters({ searchQuery: e.target.value })}
            placeholder="搜店名、招牌菜、商圈或评价..."
            className="w-full rounded-xl bg-white/7 border border-white/8 py-2 pl-8 pr-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:bg-white/10 focus:border-amber-400/50 focus:outline-none transition"
          />
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => onChangeFilters({ searchQuery: '' })}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="清除搜索"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Top-5 Quick Cities + Searchable City Picker Dropdown */}
        {availableCities.length > 2 && (
          <div ref={cityPickerRef} className="relative flex flex-wrap items-center gap-1.5">
            {topQuickCities.map((city) => {
              const active = filters.city === city;
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    onSelectCity(city);
                    setCityPickerOpen(false);
                  }}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-white text-zinc-950 font-semibold'
                      : 'bg-white/7 text-zinc-400 hover:bg-white/12 hover:text-zinc-200'
                  }`}
                >
                  {city}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setCityPickerOpen((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                selectedCityOutsideQuick
                  ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                  : cityPickerOpen
                    ? 'border-white/25 bg-white/15 text-white'
                    : 'border-white/10 bg-white/6 text-zinc-300 hover:bg-white/12 hover:text-white'
              }`}
            >
              <AppleEmoji emoji="🗺️" size={12} />
              <span>
                {selectedCityOutsideQuick
                  ? `${filters.city} (${cityCounts.get(filters.city) ?? 0})`
                  : `更多城市 (${availableCities.length - 1})`}
              </span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${
                  cityPickerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {onOpenRoutePlanner && (
              <button
                type="button"
                onClick={() => {
                  setCityPickerOpen(false);
                  onOpenRoutePlanner();
                }}
                title="规划当前城市的旅食打卡路线"
                className="shrink-0 inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/22 transition cursor-pointer"
              >
                <AppleEmoji emoji="🧭" size={11} />
                <span>排路线</span>
              </button>
            )}

            {onRequestLocation && (
              <button
                type="button"
                data-testid="sidebar-nearby-btn"
                onClick={() => {
                  setCityPickerOpen(false);
                  onRequestLocation();
                }}
                disabled={isLocating}
                title="点击后向浏览器请求定位，按离我最近排序"
                className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  userLocation
                    ? 'border-sky-400/45 bg-sky-500/18 text-sky-200'
                    : 'border-white/12 bg-white/6 text-zinc-200 hover:bg-white/12'
                }`}
              >
                <LocateFixed className={`h-3 w-3 ${isLocating ? 'animate-pulse text-sky-300' : 'text-sky-400'}`} />
                <span>{isLocating ? '定位中' : '附近'}</span>
              </button>
            )}

            {syncMeta && (
              <button
                type="button"
                data-testid="sidebar-recent-updates-btn"
                onClick={() => {
                  const next = !filters.recentOnly;
                  onChangeFilters({
                    recentOnly: next,
                    ...(next ? { sortBy: 'newest' } : {}),
                  });
                }}
                title={`最近同步于 ${syncMeta.lastSyncAt}，点击筛选近7天上新视频`}
                className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  filters.recentOnly
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/12'
                }`}
              >
                <Sparkles className="h-3 w-3 text-emerald-400" />
                <span>更新于 {syncMeta.lastSyncAt.slice(5)}</span>
                {recentPlacesCount > 0 && (
                  <span className="text-emerald-300 tabular-nums">
                    · 近7天 {recentPlacesCount}
                  </span>
                )}
              </button>
            )}

            {showInstallEntry && onOpenInstallGuide && (
              <button
                type="button"
                data-testid="sidebar-install-guide-btn"
                onClick={() => {
                  setCityPickerOpen(false);
                  onOpenInstallGuide();
                }}
                title="如何将 Travel Food 添加到手机桌面"
                className="shrink-0 inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/12 transition cursor-pointer"
              >
                <Smartphone className="h-3 w-3 text-amber-300" />
                <span>存到桌面</span>
              </button>
            )}

            <AnimatePresence>
              {cityPickerOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -6 }}
                  transition={APPLE_SPRING}
                  style={{ transformOrigin: 'top center' }}
                  className="apple-glass absolute top-full left-0 right-0 mt-2 z-[1250] rounded-2xl border border-white/12 p-2.5 shadow-2xl"
                >
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    ref={citySearchInputRef}
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="搜城市，如 潮州、哈尔滨、三亚..."
                    className="w-full rounded-xl bg-black/35 border border-white/10 py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                  />
                  {cityQuery && (
                    <button
                      type="button"
                      onClick={() => setCityQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="mb-1.5 flex items-center justify-between px-1 text-[10px] text-zinc-500">
                  <span>共 {availableCities.length - 1} 座城市（按店数排序）</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCity('全部');
                      setCityPickerOpen(false);
                      setCityQuery('');
                    }}
                    className="text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    看全国 ({allPlacesCount})
                  </button>
                </div>

                <div className="thin-scroll max-h-56 overflow-y-auto grid grid-cols-2 gap-1 pr-0.5">
                  {filteredPickerCities.length === 0 ? (
                    <div className="col-span-2 py-4 text-center text-[11px] text-zinc-500">
                      未找到匹配城市
                    </div>
                  ) : (
                    filteredPickerCities.map((city) => {
                      const active = filters.city === city;
                      const cnt = cityCounts.get(city) ?? 0;
                      return (
                        <button
                          key={city}
                          type="button"
                          onClick={() => {
                            onSelectCity(city);
                            setCityPickerOpen(false);
                            setCityQuery('');
                          }}
                          className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                            active
                              ? 'bg-amber-500/22 text-amber-200 border border-amber-400/40 font-semibold'
                              : 'bg-white/5 text-zinc-300 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          <span className="truncate">{city}</span>
                          <span className="ml-1 shrink-0 tabular-nums text-[10px] text-zinc-400">
                            {cnt}家
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Dynamic District Pills */}
        {(filters.city !== '全部' || availableCities.length <= 2) &&
          availableDistricts.length > 1 && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              {availableDistricts.map((dist) => {
                const active = filters.district === dist;
                return (
                  <button
                    key={dist}
                    type="button"
                    onClick={() => onChangeFilters({ district: dist })}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                        : 'bg-white/5 text-zinc-400 border border-transparent hover:bg-white/10 hover:text-zinc-200'
                    }`}
                  >
                    {dist === '全部' ? '全城商圈' : dist}
                  </button>
                );
              })}
            </div>
          )}

        {/* Status pills with Apple Emojis */}
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          {STATUS_OPTIONS.map((opt) => {
            const active = filters.visitStatus === opt.value;
            const isAvoidOpt = opt.value === 'avoid';
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeFilters({ visitStatus: opt.value })}
                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? isAvoidOpt
                      ? 'bg-red-500/25 text-red-200 border border-red-400/40'
                      : 'bg-white text-zinc-950 font-semibold'
                    : 'bg-white/6 text-zinc-400 hover:bg-white/12 hover:text-zinc-200'
                }`}
              >
                {opt.emoji && <AppleEmoji emoji={opt.emoji} size={12} />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Advanced filter toggle + Sort */}
        <div className="flex items-center justify-between text-[11px]">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center gap-1 font-medium text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>分类 · 时段 · 人均</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${
                showAdvanced ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="flex items-center gap-2">
            <span className="tabular-nums text-zinc-400 font-medium">
              {places.length} 家
            </span>
            <select
              value={filters.sortBy}
              onChange={(e) =>
                onChangeFilters({ sortBy: e.target.value as SortOption })
              }
              aria-label="排序方式"
              className="rounded-lg border border-white/10 bg-zinc-900/90 px-2 py-1 text-[11px] font-medium text-zinc-200 focus:outline-none focus:border-amber-400/50 cursor-pointer"
            >
              <option value="overall">整体评分最高</option>
              <option value="distance">离我最近</option>
              <option value="dishes">推荐菜品最高</option>
              <option value="value">性价比最高</option>
              <option value="experience">环境体验最高</option>
              <option value="price_asc">人均从低到高</option>
              <option value="newest">最新发布优先</option>
            </select>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showAdvanced && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="space-y-2 rounded-2xl bg-white/5 p-2.5 border border-white/8">
            <div className="flex flex-wrap gap-1">
              {(Object.keys(CATEGORY_META) as PlaceCategory[]).map((cat) => {
                const meta = CATEGORY_META[cat];
                const active = filters.categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] transition cursor-pointer ${
                      active
                        ? meta.pillClass
                        : 'border-white/8 bg-white/4 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <AppleEmoji emoji={meta.emoji} size={12} />
                    <span>{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((slot) => {
                const active = filters.timeSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleTimeSlot(slot)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] transition cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {TIME_SLOT_LABELS[slot]}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1">
              {PRICE_OPTIONS.map((opt) => {
                const active = filters.priceTier === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeFilters({ priceTier: opt.value })}
                    className={`rounded-lg px-2 py-0.5 text-[11px] transition cursor-pointer ${
                      active
                        ? 'bg-white text-zinc-950 font-semibold'
                        : 'bg-white/5 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              </div>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Scrollable Place List */}
      <div
        ref={listScrollRef}
        className="thin-scroll flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-2.5"
      >
        {places.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
            <AppleEmoji emoji="🔎" size={28} className="mb-2 opacity-75" />
            <div className="text-xs font-semibold text-zinc-300">
              {filters.city === '全部' ? '全国' : filters.city}共 {cityTotalCount}{' '}
              家店，{filters.searchQuery.trim() ? `关键词「${filters.searchQuery.trim()}」` : '当前筛选条件'}下暂无匹配
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {filters.searchQuery.trim()
                ? '可以单独清空搜索词，或重置全部筛选条件看看全城好店'
                : '试试切换城市或重置筛选条件'}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {filters.searchQuery.trim() && (
                <button
                  type="button"
                  data-testid="empty-clear-search-btn"
                  onClick={() => onChangeFilters({ searchQuery: '' })}
                  className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
                >
                  仅清空搜索词
                </button>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition cursor-pointer"
                >
                  重置全部筛选
                </button>
              )}
            </div>
          </div>
        ) : (
          places.map((place) => {
            const cat = CATEGORY_META[place.category];
            const summary = computePlaceSummary(place);
            const selected = place.id === selectedPlaceId;
            const biz = BUSINESS_STATUS_META[place.businessStatus];
            const distKm = userLocation
              ? haversineKm(userLocation.lat, userLocation.lng, place.lat, place.lng)
              : null;

            return (
              <div
                key={place.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectPlace(place.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPlace(place.id);
                  }
                }}
                onMouseEnter={() => onHoverPlace(place.id)}
                onMouseLeave={() => onHoverPlace(null)}
                className={`rounded-2xl border p-3.5 transition cursor-pointer ${
                  selected
                    ? summary.isAvoid
                      ? 'border-red-400/60 bg-red-950/35'
                      : 'border-amber-400/60 bg-white/12'
                    : summary.isAvoid
                      ? 'border-red-500/25 bg-red-950/15 hover:border-red-400/45'
                      : 'border-white/8 bg-white/5 hover:border-white/20 hover:bg-white/8'
                }`}
              >
                {/* Row 1: Title + Score/Avoid pill */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-white truncate">
                        {place.name}
                      </span>
                      {place.visitStatus === 'wishlist' && (
                        <AppleEmoji emoji="💖" size={12} />
                      )}
                      {place.visitStatus === 'visited' && (
                        <AppleEmoji emoji="✅" size={12} />
                      )}
                      {summary.uniqueBloggerCount >= 2 && (
                        <span
                          title={`${summary.uniqueBloggerCount} 位博主共同探访`}
                          className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-semibold text-amber-300"
                        >
                          <AppleEmoji
                            emoji={summary.isControversial ? '⚡' : '🏆'}
                            size={10}
                          />
                          ×{summary.uniqueBloggerCount}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.2 text-[10px] font-medium ${cat.pillClass}`}
                      >
                        <AppleEmoji emoji={cat.emoji} size={11} />
                        <span>{cat.shortLabel}</span>
                      </span>
                      <span>
                        {place.city} · {place.district}
                      </span>
                      <span className="tabular-nums text-zinc-300">
                        ¥{place.avgPrice}/人
                      </span>
                      {distKm !== null && (
                        <span className="tabular-nums text-sky-300">
                          · 距你{' '}
                          {distKm < 1
                            ? `${Math.round(distKm * 1000)}m`
                            : `${distKm.toFixed(1)}km`}
                        </span>
                      )}
                    </div>
                  </div>

                  {summary.isAvoid ? (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-red-500/20 border border-red-500/35 px-2 py-0.5 text-[10px] font-bold text-red-300">
                      <AppleEmoji emoji="💣" size={11} />
                      <span>避雷</span>
                    </span>
                  ) : summary.avgRatings.overall !== null ? (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-500/18 border border-amber-400/30 px-2 py-0.5 text-[11px] font-bold tabular-nums text-amber-300">
                      <AppleEmoji emoji="⭐" size={11} />
                      <span>{summary.avgRatings.overall.toFixed(1)}</span>
                    </span>
                  ) : null}
                </div>

                {/* Row 2: 4-dim mini bar */}
                <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-xl bg-black/25 px-2 py-1.5 text-center text-[10px] tabular-nums">
                  <div>
                    <div className="text-zinc-500">整体</div>
                    <div className="font-semibold text-zinc-200">
                      {summary.avgRatings.overall !== null
                        ? `${summary.avgRatings.overall.toFixed(1)}★`
                        : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500">菜品</div>
                    <div className="font-semibold text-zinc-200">
                      {summary.avgRatings.dishes !== null
                        ? `${summary.avgRatings.dishes.toFixed(1)}★`
                        : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500">性价比</div>
                    <div className="font-semibold text-zinc-200">
                      {summary.avgRatings.value !== null
                        ? `${summary.avgRatings.value.toFixed(1)}★`
                        : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-zinc-500">体验</div>
                    <div className="font-semibold text-zinc-200">
                      {summary.avgRatings.experience !== null
                        ? `${summary.avgRatings.experience.toFixed(1)}★`
                        : '-'}
                    </div>
                  </div>
                </div>

                {/* Row 3: Must-order or avoid snippet + business status warning */}
                <div className="mt-2 flex items-center justify-between gap-2">
                  {summary.isAvoid && place.avoidReason ? (
                    <p className="text-[11px] text-red-300/90 line-clamp-1">
                      避雷：{place.avoidReason}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1 overflow-hidden max-h-5">
                      {place.mustOrder.slice(0, 3).map((dish) => (
                        <span
                          key={dish}
                          className="rounded-md bg-white/7 px-1.5 py-0.5 text-[10px] text-zinc-300"
                        >
                          {dish}
                        </span>
                      ))}
                    </div>
                  )}

                  {place.businessStatus !== 'open' && (
                    <span
                      className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] ${biz.badgeClass}`}
                    >
                      {biz.label}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
