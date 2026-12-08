import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Map as MapIcon,
  Navigation,
  Plus,
  RefreshCw,
  Route,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CATEGORY_META,
  TIME_SLOT_LABELS,
  type Place,
} from '../types';
import { getAmapNavUrl } from '../utils/coordTransform';
import { computePlaceSummary } from '../utils/ratings';
import {
  formatRouteShareText,
  type RouteDayPlan,
  type RouteDaysOption,
  type RoutePartyOption,
  type RouteSourceMode,
} from '../utils/routePlanner';
import { AppleEmoji } from './AppleEmoji';
import { APPLE_SPRING, useIsMobile, useSwipeToDismiss } from './MotionSheet';

export type RouteSheetMode = 'peek' | 'expanded' | 'collapsed';

interface RoutePlannerDrawerProps {
  hasActiveRoute: boolean;
  sheetMode: RouteSheetMode;
  city: string;
  availableCities: string[];
  allPlaces: Place[];
  days: RouteDaysOption;
  party: RoutePartyOption;
  sourceMode: RouteSourceMode;
  dayPlans: RouteDayPlan[];
  activeDayIndex: number;
  topOffset?: number;
  onChangeCity: (city: string) => void;
  onChangeDays: (days: RouteDaysOption) => void;
  onChangeParty: (party: RoutePartyOption) => void;
  onChangeSourceMode: (mode: RouteSourceMode) => void;
  onSelectDay: (dayIndex: number) => void;
  onRegenerate: () => void;
  onReoptimizeActiveDay: () => void;
  onMoveStop: (dayIndex: number, stopIdx: number, dir: -1 | 1) => void;
  onRemoveStop: (dayIndex: number, placeId: string) => void;
  onSwapStop: (dayIndex: number, placeId: string) => void;
  onAddPlaceToDay: (dayIndex: number, placeId: string) => void;
  onSelectPlace: (placeId: string) => void;
  onCopyShareText: (text: string) => void;
  onChangeSheetMode: (mode: RouteSheetMode) => void;
  onEndRoute: () => void;
}

const DAYS_OPTIONS: { value: RouteDaysOption; label: string }[] = [
  { value: 0.5, label: '半日' },
  { value: 1, label: '1 日' },
  { value: 2, label: '2 日' },
  { value: 3, label: '3 日' },
];

const PARTY_OPTIONS: { value: RoutePartyOption; label: string }[] = [
  { value: 'any', label: '不限人数' },
  { value: 'solo', label: '1人独食' },
  { value: 'couple', label: '2人结伴' },
  { value: 'group', label: '3-4人聚餐' },
];

const SOURCE_OPTIONS: { value: RouteSourceMode; label: string }[] = [
  { value: 'city_top', label: '全城高分' },
  { value: 'wishlist_first', label: '优先想去' },
  { value: 'filtered_only', label: '当前筛选' },
];

export function RoutePlannerDrawer(props: RoutePlannerDrawerProps) {
  const isMobile = useIsMobile(768);
  const activeDay =
    props.dayPlans.find((d) => d.dayIndex === props.activeDayIndex) ??
    props.dayPlans[0];

  if (!props.hasActiveRoute) return null;

  return (
    <AnimatePresence mode="wait">
      {props.sheetMode === 'collapsed' ? (
        activeDay && activeDay.stops.length > 0 ? (
          <motion.div
            key="route-floating-pill"
            data-testid="route-floating-pill"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={APPLE_SPRING}
            className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--sab)+68px)] md:inset-x-auto md:bottom-5 md:left-1/2 md:-translate-x-1/2 z-[1015] flex justify-center"
          >
            <div className="pointer-events-auto apple-glass flex items-center gap-2 rounded-full border border-amber-400/35 px-3.5 py-2 text-xs text-zinc-100 shadow-2xl max-w-full">
              <AppleEmoji emoji="🗺️" size={14} />
              <span className="truncate font-medium">
                {props.city} {activeDay.label} · {activeDay.stops.length}站 · 约{' '}
                {activeDay.totalDistanceKm} km
              </span>
              <button
                type="button"
                data-testid="route-pill-expand-btn"
                onClick={() =>
                  props.onChangeSheetMode(isMobile ? 'peek' : 'expanded')
                }
                className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400 transition cursor-pointer"
              >
                展开行程
              </button>
              <button
                type="button"
                data-testid="route-pill-end-btn"
                onClick={props.onEndRoute}
                className="shrink-0 rounded-full border border-white/15 bg-white/8 px-2 py-1 text-[11px] text-zinc-300 hover:bg-red-500/20 hover:text-red-200 transition cursor-pointer"
              >
                结束
              </button>
            </div>
          </motion.div>
        ) : null
      ) : (
        <RoutePlannerDrawerContent key="route-planner" {...props} />
      )}
    </AnimatePresence>
  );
}

function RoutePlannerDrawerContent({
  sheetMode,
  city,
  availableCities,
  allPlaces,
  days,
  party,
  sourceMode,
  dayPlans,
  activeDayIndex,
  topOffset = 60,
  onChangeCity,
  onChangeDays,
  onChangeParty,
  onChangeSourceMode,
  onSelectDay,
  onRegenerate,
  onReoptimizeActiveDay,
  onMoveStop,
  onRemoveStop,
  onSwapStop,
  onAddPlaceToDay,
  onSelectPlace,
  onCopyShareText,
  onChangeSheetMode,
  onEndRoute,
}: RoutePlannerDrawerProps) {
  const [addPickerOpen, setAddPickerOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [copiedItinerary, setCopiedItinerary] = useState(false);

  const isMobile = useIsMobile(768);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { y: dragY, handleHeaderPointerDown } = useSwipeToDismiss({
    enabled: isMobile,
    isOpen: sheetMode !== 'collapsed',
    onDismiss: () => {
      if (isMobile && sheetMode === 'expanded') {
        onChangeSheetMode('peek');
      } else {
        onChangeSheetMode('collapsed');
      }
    },
    scrollRef,
  });

  const activeDay =
    dayPlans.find((d) => d.dayIndex === activeDayIndex) ?? dayPlans[0];

  const scheduledIds = useMemo(() => {
    const ids = new Set<string>();
    for (const d of dayPlans) {
      for (const s of d.stops) ids.add(s.place.id);
    }
    return ids;
  }, [dayPlans]);

  const unscheduledCityPlaces = useMemo(() => {
    const q = addQuery.trim().toLowerCase();
    return allPlaces
      .filter((p) => {
        if (p.city !== city) return false;
        if (scheduledIds.has(p.id)) return false;
        const summary = computePlaceSummary(p);
        if (summary.isAvoid || p.businessStatus === 'closed') return false;
        if (!q) return true;
        return `${p.name} ${p.district} ${p.mustOrder.join(' ')}`
          .toLowerCase()
          .includes(q);
      })
      .sort(
        (a, b) =>
          (computePlaceSummary(b).avgRatings.overall ?? 0) -
          (computePlaceSummary(a).avgRatings.overall ?? 0)
      );
  }, [allPlaces, city, scheduledIds, addQuery]);

  const handleCopy = () => {
    const text = formatRouteShareText(city, days, party, dayPlans);
    onCopyShareText(text);
    setCopiedItinerary(true);
    window.setTimeout(() => setCopiedItinerary(false), 1800);
  };

  const mobileHeightCls =
    sheetMode === 'peek'
      ? 'h-[48dvh] max-h-[52dvh]'
      : 'h-[82dvh] max-h-[calc(100%-var(--sat)-var(--sab)-68px)]';

  return (
    <motion.div
      initial={
        isMobile ? { y: '100%', opacity: 0.92 } : { x: 40, opacity: 0 }
      }
      animate={{ x: 0, y: 0, opacity: 1 }}
      exit={
        isMobile ? { y: '100%', opacity: 0.92 } : { x: 40, opacity: 0 }
      }
      transition={APPLE_SPRING}
      style={{ '--drawer-top': `${topOffset}px` } as CSSProperties}
      className={`pointer-events-none absolute left-2.5 right-2.5 bottom-[calc(var(--sab)+10px)] top-auto ${mobileHeightCls} md:h-auto md:max-h-none md:top-[var(--drawer-top)] md:left-auto md:right-3.5 md:bottom-3.5 z-[1025] flex md:w-[430px] lg:w-[450px] transition-[height,max-height] duration-200`}
    >
      <motion.aside
        data-testid="route-planner-drawer"
        data-sheet-mode={sheetMode}
        style={isMobile ? { y: dragY } : undefined}
        className="pointer-events-auto apple-glass flex w-full max-h-full flex-col rounded-[24px] md:rounded-[26px] overflow-hidden shadow-2xl"
      >
        <div
          onPointerDown={handleHeaderPointerDown}
          className="shrink-0 select-none touch-none md:touch-auto cursor-grab md:cursor-auto active:cursor-grabbing md:active:cursor-auto"
        >
          <div className="md:hidden mx-auto mt-2 mb-0.5 h-1 w-10 shrink-0 rounded-full bg-white/25" />

          {/* Header */}
          <div className="border-b border-white/8 px-4 sm:px-5 pt-2.5 pb-3 space-y-2.5 bg-gradient-to-b from-amber-500/[0.06] to-transparent">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AppleEmoji emoji="🗺️" size={18} />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">
                同城旅食路线规划
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                按市区核心与早午晚顺序编排，避开避雷店
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isMobile && (
              <button
                type="button"
                data-testid="route-sheet-toggle-height"
                onClick={() =>
                  onChangeSheetMode(sheetMode === 'peek' ? 'expanded' : 'peek')
                }
                title={sheetMode === 'peek' ? '展开看完整行程' : '收半屏露出地图'}
                className="flex items-center gap-0.5 rounded-full border border-white/12 bg-white/6 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/14 transition cursor-pointer"
              >
                {sheetMode === 'peek' ? (
                  <>
                    <ChevronUp className="h-3 w-3" />
                    <span>展开</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" />
                    <span>半屏</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onChangeSheetMode('collapsed')}
              title="收起面板，保留路线看地图"
              className="flex items-center gap-1 rounded-full border border-white/12 bg-white/6 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/14 transition cursor-pointer"
            >
              <MapIcon className="h-3 w-3" />
              <span className="hidden sm:inline">看地图</span>
            </button>
            <button
              type="button"
              onClick={onRegenerate}
              title="按当前条件重新推荐路线"
              className="flex items-center gap-1 rounded-full border border-white/12 bg-white/6 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/14 transition cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              <span className="hidden sm:inline">重排推荐</span>
            </button>
            <button
              type="button"
              data-testid="route-drawer-end-btn"
              onClick={onEndRoute}
              title="清除并结束路线"
              className="rounded-full bg-white/8 p-1.5 text-zinc-400 hover:bg-red-500/20 hover:text-red-200 transition cursor-pointer"
              aria-label="结束路线"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* City + Days */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <AppleEmoji emoji="📍" size={13} />
            <select
              data-testid="route-city-select"
              value={city}
              onChange={(e) => onChangeCity(e.target.value)}
              className="rounded-xl border border-white/12 bg-black/40 px-2.5 py-1 text-xs font-semibold text-amber-200 focus:border-amber-400/50 focus:outline-none cursor-pointer"
            >
              {availableCities.map((c) => (
                <option key={c} value={c} className="bg-zinc-900 text-zinc-100">
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-white/6 p-0.5">
            {DAYS_OPTIONS.map((opt) => {
              const active = days === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeDays(opt.value)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-zinc-950 font-semibold shadow-sm'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Party Size & Candidate Pool */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {PARTY_OPTIONS.map((opt) => {
              const active = party === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeParty(opt.value)}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                    active
                      ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                      : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            {SOURCE_OPTIONS.map((opt) => {
              const active = sourceMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeSourceMode(opt.value)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-white text-zinc-950 font-semibold'
                      : 'bg-white/6 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Day Tabs when >1 day */}
        {dayPlans.length > 1 && (
          <div className="flex items-center gap-1.5 pt-0.5">
            {dayPlans.map((day) => {
              const active = activeDay?.dayIndex === day.dayIndex;
              return (
                <button
                  key={day.dayIndex}
                  type="button"
                  onClick={() => onSelectDay(day.dayIndex)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'border-white/30 bg-white/14 text-white'
                      : 'border-white/8 bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: day.color }}
                  />
                  <span>{day.label}</span>
                  <span className="text-[10px] opacity-70">
                    ({day.stops.length})
                  </span>
                </button>
              );
            })}
          </div>
        )}
          </div>
        </div>

        {/* Scrollable Route Body */}
        <div
          ref={scrollRef}
          className="thin-scroll flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-5 py-3.5 space-y-3"
        >
        {!activeDay || activeDay.stops.length === 0 ? (
          <div className="rounded-2xl border border-white/8 bg-white/4 p-6 text-center space-y-2">
            <div className="text-xs text-zinc-300 font-medium">
              当前城市/筛选条件下暂无可排期店铺
            </div>
            <p className="text-[11px] text-zinc-500">
              可切换候选池为「全城高分」或改选其他城市，也可点击下方手动加店。
            </p>
          </div>
        ) : (
          <>
            {/* Day Summary & Advisories */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 text-zinc-200">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Route className="h-3.5 w-3.5 text-amber-400" />
                    <span>{activeDay.stops.length} 站</span>
                    <span className="text-zinc-500">·</span>
                    <span>约 {activeDay.totalDistanceKm} km</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold tabular-nums">
                    <AppleEmoji emoji="💰" size={12} />
                    <span>人均约 ¥{activeDay.estBudgetPerPerson}</span>
                  </span>
                </div>

                {activeDay.stops.length >= 3 && (
                  <button
                    type="button"
                    onClick={onReoptimizeActiveDay}
                    title="按当前保留门店重新计算不走回头路的最顺路顺序"
                    className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
                  >
                    按最顺路重排
                  </button>
                )}
              </div>

              {(activeDay.queueCount > 0 ||
                activeDay.verifyCount > 0 ||
                activeDay.partyNotes.length > 0) && (
                <div className="space-y-1 border-t border-white/8 pt-2 text-[11px] text-amber-200/90">
                  {(activeDay.queueCount > 0 || activeDay.verifyCount > 0) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      {activeDay.queueCount > 0 && (
                        <span>⏳ 需关注排队/售罄：{activeDay.queueCount} 家</span>
                      )}
                      {activeDay.verifyCount > 0 && (
                        <span>
                          🔍 出发前核实营业/门牌：{activeDay.verifyCount} 家
                        </span>
                      )}
                    </div>
                  )}
                  {activeDay.partyNotes.map((note) => (
                    <div key={note} className="text-sky-200/90">
                      👥 {note}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ordered Stops */}
            <div className="space-y-2.5">
              {activeDay.stops.map((stop, idx) => {
                const { place } = stop;
                const cat = CATEGORY_META[place.category];
                const summary = computePlaceSummary(place);
                return (
                  <div
                    key={place.id}
                    className="rounded-2xl border border-white/8 bg-white/[0.04] p-3 space-y-2 hover:border-white/18 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPlace(place.id)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <span
                          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-zinc-950 shadow-sm"
                          style={{ backgroundColor: activeDay.color }}
                        >
                          {stop.order}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                              <AppleEmoji emoji="🕒" size={10} className="mr-1" />
                              {TIME_SLOT_LABELS[stop.assignedSlot]}
                            </span>
                            {stop.distanceFromPrevKm !== null && (
                              <span className="text-[11px] text-zinc-400 tabular-nums">
                                距上站约 {stop.distanceFromPrevKm} km
                                {stop.estTravelLabel
                                  ? ` · ${stop.estTravelLabel}`
                                  : ''}
                              </span>
                            )}
                            {summary.avgRatings.overall !== null && (
                              <span className="text-[10px] font-semibold text-amber-400 tabular-nums">
                                ★ {summary.avgRatings.overall.toFixed(1)}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs font-semibold text-white group-hover:text-amber-300 transition truncate">
                            {place.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0 text-[10px] ${cat.pillClass}`}
                            >
                              <AppleEmoji emoji={cat.emoji} size={10} />
                              <span>{cat.shortLabel}</span>
                            </span>
                            <span>{place.district}</span>
                            {place.avgPrice > 0 && <span>¥{place.avgPrice}/人</span>}
                          </div>
                        </div>
                      </button>

                      {/* Mode B Reorder / Swap / Remove */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            onMoveStop(activeDay.dayIndex, idx, -1)
                          }
                          title="上移一站"
                          className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-20 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeDay.stops.length - 1}
                          onClick={() =>
                            onMoveStop(activeDay.dayIndex, idx, 1)
                          }
                          title="下移一站"
                          className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-20 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSwapStop(activeDay.dayIndex, place.id)
                          }
                          title="换一家本城备选"
                          className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-amber-300 cursor-pointer"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRemoveStop(activeDay.dayIndex, place.id)
                          }
                          title="从路线移除"
                          className="rounded-lg p-1 text-zinc-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {place.mustOrder.length > 0 && (
                      <div className="flex flex-wrap gap-1 pl-8">
                        {place.mustOrder.slice(0, 3).map((dish) => (
                          <span
                            key={dish}
                            className="rounded-md bg-white/6 px-1.5 py-0.5 text-[10px] text-zinc-300"
                          >
                            {dish}
                          </span>
                        ))}
                      </div>
                    )}

                    {(stop.queueWarning ||
                      stop.verifyWarning ||
                      stop.partyHint) && (
                      <div className="flex flex-wrap gap-1.5 pl-8 text-[10px]">
                        {stop.queueWarning && (
                          <span className="rounded-full bg-amber-500/12 border border-amber-400/25 px-2 py-0.5 text-amber-200">
                            ⏳ {stop.queueWarning}
                          </span>
                        )}
                        {stop.verifyWarning && (
                          <span className="rounded-full bg-orange-500/12 border border-orange-400/25 px-2 py-0.5 text-orange-200">
                            🔍 {stop.verifyWarning}
                          </span>
                        )}
                        {stop.partyHint && (
                          <span
                            className={`rounded-full px-2 py-0.5 border ${
                              stop.partyMismatch
                                ? 'bg-rose-500/12 border-rose-400/30 text-rose-200'
                                : 'bg-sky-500/12 border-sky-400/25 text-sky-200'
                            }`}
                          >
                            👥 {stop.partyHint}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pl-8">
                      <a
                        href={getAmapNavUrl(place)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/6 px-2.5 py-1 text-[10px] font-medium text-sky-300 hover:bg-white/12 transition"
                      >
                        <Navigation className="h-3 w-3" />
                        <span>高德导航去这站</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Mode B Manual Append Picker */}
        <div className="pt-1">
          {!addPickerOpen ? (
            <button
              type="button"
              onClick={() => setAddPickerOpen(true)}
              className="w-full flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] py-2.5 text-xs font-medium text-zinc-300 hover:border-amber-400/45 hover:text-amber-200 transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>手动加一家 {city} 的店到当前行程</span>
            </button>
          ) : (
            <div className="rounded-2xl border border-white/12 bg-black/35 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={addQuery}
                    onChange={(e) => setAddQuery(e.target.value)}
                    placeholder={`搜 ${city} 店名、区域或菜品...`}
                    className="w-full rounded-xl border border-white/10 bg-black/40 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAddPickerOpen(false);
                    setAddQuery('');
                  }}
                  className="rounded-full bg-white/8 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-white cursor-pointer"
                >
                  收起
                </button>
              </div>
              <div className="thin-scroll max-h-44 overflow-y-auto space-y-1">
                {unscheduledCityPlaces.length === 0 ? (
                  <div className="py-3 text-center text-[11px] text-zinc-500">
                    没有更多可添加的未排期店铺
                  </div>
                ) : (
                  unscheduledCityPlaces.slice(0, 20).map((p) => {
                    const ov = computePlaceSummary(p).avgRatings.overall;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onAddPlaceToDay(activeDay?.dayIndex ?? 1, p.id);
                          setAddPickerOpen(false);
                          setAddQuery('');
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-xl bg-white/5 px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-amber-500/15 hover:text-white transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">{p.name}</div>
                          <div className="text-[10px] text-zinc-400">
                            {p.district} · ¥{p.avgPrice}/人
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] font-semibold text-amber-400 tabular-nums">
                          {ov !== null ? `★ ${ov.toFixed(1)}` : ''} +加入
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Share CTA */}
      {dayPlans.some((d) => d.stops.length > 0) && (
        <div className="border-t border-white/8 px-4 sm:px-5 py-3 flex items-center justify-between gap-2 bg-black/25">
          <span className="text-[11px] text-zinc-400 truncate">
            点击地图序号或站名即可定位查看详情
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 transition cursor-pointer"
          >
            {copiedItinerary ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedItinerary ? '已复制行程' : '复制微信行程单'}</span>
          </button>
        </div>
      )}
      </motion.aside>
    </motion.div>
  );
}
