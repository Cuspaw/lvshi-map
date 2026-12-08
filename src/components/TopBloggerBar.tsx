import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Blogger, FilterState, Place } from '../types';
import { computePlaceSummary } from '../utils/ratings';
import { AppleEmoji } from './AppleEmoji';
import { APPLE_SPRING } from './MotionSheet';

interface TopBloggerBarProps {
  bloggers: Blogger[];
  allPlaces: Place[];
  mergedCount: number;
  selectedBloggerIds: string[];
  visitStatus: FilterState['visitStatus'];
  onChangeFilters: (patch: Partial<FilterState>) => void;
  onOpenBloggerManager: () => void;
}

const MAX_INLINE_DESKTOP = 3;

function renderBloggerAvatar(
  b: Blogger,
  sizeClass: string,
  emojiSize: number,
  badgeClass: string,
  badgeSize: number
) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center rounded-full ${sizeClass}`}
      style={{ backgroundColor: `${b.avatarColor}30` }}
    >
      <AppleEmoji emoji={b.avatarEmoji} size={emojiSize} />
      {b.contributor && (
        <span
          title={`由 ${b.contributor.name} 推荐贡献`}
          className={`absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full border border-white/25 bg-zinc-950/90 shadow-sm ${badgeClass}`}
        >
          <AppleEmoji emoji={b.contributor.emoji} size={badgeSize} />
        </span>
      )}
    </span>
  );
}

export function TopBloggerBar({
  bloggers,
  allPlaces,
  mergedCount,
  selectedBloggerIds,
  visitStatus,
  onChangeFilters,
  onOpenBloggerManager,
}: TopBloggerBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const barRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 60);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
    };
  }, [dropdownOpen]);

  const bloggerStats = useMemo(() => {
    const map = new Map<string, { total: number; avoid: number }>();
    for (const b of bloggers) {
      map.set(b.id, { total: 0, avoid: 0 });
    }
    for (const p of allPlaces) {
      const seen = new Set<string>();
      const summary = computePlaceSummary(p);
      for (const v of p.videos) {
        if (seen.has(v.bloggerId)) continue;
        seen.add(v.bloggerId);
        const cur = map.get(v.bloggerId);
        if (cur) {
          cur.total += 1;
          if (summary.isAvoid) cur.avoid += 1;
        }
      }
    }
    return map;
  }, [bloggers, allPlaces]);

  const inlineDesktopBloggers = useMemo(() => {
    const selectedSet = new Set(selectedBloggerIds);
    const ordered = [
      ...bloggers.filter((b) => selectedSet.has(b.id)),
      ...bloggers.filter((b) => !selectedSet.has(b.id)),
    ];
    return ordered.slice(0, MAX_INLINE_DESKTOP);
  }, [bloggers, selectedBloggerIds]);

  const filteredGridBloggers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bloggers;
    return bloggers.filter((b) =>
      `${b.name} ${b.handle} ${b.specialty} ${b.contributor?.name ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [bloggers, searchQuery]);

  const isAllMode =
    selectedBloggerIds.length === 0 && visitStatus !== 'consensus';

  const handleSelectAll = () => {
    onChangeFilters({
      selectedBloggerIds: [],
      ...(visitStatus === 'consensus' ? { visitStatus: 'all' } : {}),
    });
  };

  const handleClickBlogger = (bloggerId: string) => {
    const exists = selectedBloggerIds.includes(bloggerId);
    const next = exists
      ? selectedBloggerIds.filter((id) => id !== bloggerId)
      : [...selectedBloggerIds, bloggerId];
    onChangeFilters({
      selectedBloggerIds: next,
      ...(visitStatus === 'consensus' ? { visitStatus: 'all' } : {}),
    });
  };

  const handleSoloBlogger = (bloggerId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChangeFilters({
      selectedBloggerIds: [bloggerId],
      ...(visitStatus === 'consensus' ? { visitStatus: 'all' } : {}),
    });
    setDropdownOpen(false);
  };

  const handleToggleConsensus = () => {
    const nextStatus = visitStatus === 'consensus' ? 'all' : 'consensus';
    onChangeFilters({
      visitStatus: nextStatus,
      ...(nextStatus === 'consensus' ? { selectedBloggerIds: [] } : {}),
    });
  };

  const hiddenDesktopCount = Math.max(
    0,
    bloggers.length - inlineDesktopBloggers.length
  );

  const renderInlinePill = (b: Blogger) => {
    const stats = bloggerStats.get(b.id) ?? { total: 0, avoid: 0 };
    const selected = selectedBloggerIds.includes(b.id);
    const contribTip = b.contributor
      ? ` · 贡献者：${b.contributor.name}`
      : '';
    return (
      <button
        key={b.id}
        type="button"
        onClick={() => handleClickBlogger(b.id)}
        title={`${b.name} (${b.handle}) · 收录 ${stats.total} 家${stats.avoid > 0 ? ` · 避雷 ${stats.avoid}` : ''}${contribTip}`}
        style={
          selected
            ? {
                borderColor: `${b.avatarColor}88`,
                backgroundColor: `${b.avatarColor}22`,
              }
            : undefined
        }
        className={`shrink-0 flex items-center gap-1 rounded-full border px-1.5 py-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
          selected
            ? 'text-white shadow-sm'
            : 'border-transparent text-zinc-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        {renderBloggerAvatar(b, 'h-4 w-4', 12, 'h-3 w-3', 8)}
        <span className="max-w-[64px] truncate">{b.name}</span>
        <span
          className={`tabular-nums text-[10px] ${
            selected ? 'text-zinc-200' : 'text-zinc-500'
          }`}
        >
          {stats.total}
        </span>
      </button>
    );
  };

  return (
    <div ref={barRef} className="pointer-events-auto relative max-w-full">
      <div
        data-testid="top-blogger-bar"
        className="apple-glass flex items-center gap-1 max-w-full rounded-full px-1.5 py-1 shadow-xl"
      >
        {/* Scrollable Quick Blogger Strip */}
        <div className="no-scrollbar flex flex-nowrap items-center gap-0.5 overflow-x-auto min-w-0">
          <button
            type="button"
            onClick={handleSelectAll}
            className={`shrink-0 flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
              isAllMode
                ? 'bg-white text-zinc-950 shadow-sm font-semibold'
                : 'text-zinc-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <AppleEmoji emoji="🌍" size={14} />
            <span>全部</span>
            <span
              className={`tabular-nums text-[10px] ${
                isAllMode ? 'text-zinc-600' : 'text-zinc-500'
              }`}
            >
              {allPlaces.length}
            </span>
          </button>

          {/* Desktop: top 4 quick inline pills */}
          <div className="hidden md:flex items-center gap-0.5">
            {inlineDesktopBloggers.map(renderInlinePill)}
          </div>

          {/* Mobile: all bloggers horizontally swipeable */}
          <div className="flex md:hidden items-center gap-0.5">
            {bloggers.map(renderInlinePill)}
          </div>
        </div>

        {/* Pinned Triangle Expand + Consensus + Manager */}
        <div className="shrink-0 flex items-center gap-1 pl-0.5">
          <button
            type="button"
            data-testid="blogger-dropdown-trigger"
            onClick={() => setDropdownOpen((v) => !v)}
            aria-label="展开全部博主网格"
            title={`展开全部 ${bloggers.length} 位博主（自由点选一位或多位）`}
            className={`flex h-6 items-center justify-center gap-0.5 rounded-full border px-1.5 transition cursor-pointer ${
              dropdownOpen || selectedBloggerIds.length > 1
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-white/10 text-zinc-200 hover:bg-white/18'
            }`}
          >
            {hiddenDesktopCount > 0 && (
              <span className="hidden md:inline text-[10px] font-semibold tabular-nums">
                +{hiddenDesktopCount}
              </span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                dropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <span className="h-3.5 w-px bg-white/12" />

          {mergedCount > 0 && (
            <button
              type="button"
              onClick={handleToggleConsensus}
              title="查看被多位博主共同探访或存在评价碰撞的门店"
              className={`shrink-0 flex items-center gap-1 rounded-full border px-1.5 sm:px-2 py-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                visitStatus === 'consensus'
                  ? 'border-amber-400/50 bg-amber-500/22 text-amber-200 shadow-sm'
                  : 'border-transparent text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <AppleEmoji emoji="🏆" size={13} />
              <span className="hidden sm:inline">重合</span>
              <span className="tabular-nums text-[10px] opacity-80">
                {mergedCount}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenBloggerManager}
            title="管理关注博主"
            className="shrink-0 flex h-6 w-6 items-center justify-center rounded-full bg-white/6 hover:bg-white/14 transition cursor-pointer"
            aria-label="管理关注博主"
          >
            <AppleEmoji emoji="⚙️" size={13} />
          </button>
        </div>
      </div>

      {/* Expandable Responsive Grid Panel (2-col mobile / 3-col desktop) */}
      <AnimatePresence>
        {dropdownOpen && (
          <motion.div
            data-testid="blogger-dropdown-panel"
            initial={{ opacity: 0, scale: 0.94, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -8 }}
            transition={APPLE_SPRING}
            style={{ transformOrigin: 'top left' }}
            className="apple-glass absolute top-full left-0 mt-2 z-[1200] w-[min(calc(100vw-24px),480px)] rounded-2xl p-3 shadow-2xl space-y-2.5"
          >
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜博主昵称、方向或贡献者..."
                className="w-full rounded-xl border border-white/10 bg-black/35 py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/50 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {selectedBloggerIds.length > 0 && (
              <button
                type="button"
                data-testid="blogger-clear-selection-btn"
                onClick={handleSelectAll}
                title="清空已选博主，查看全部"
                className="shrink-0 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25 transition cursor-pointer whitespace-nowrap"
              >
                已选 {selectedBloggerIds.length} · 清空
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setDropdownOpen(false);
                onOpenBloggerManager();
              }}
              className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-white/12 hover:text-white transition cursor-pointer"
            >
              管理
            </button>

            <button
              type="button"
              data-testid="blogger-dropdown-done-btn"
              onClick={() => setDropdownOpen(false)}
              className="shrink-0 rounded-full bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200 transition cursor-pointer"
            >
              完成
            </button>
          </div>

          <div className="thin-scroll max-h-[58vh] overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pr-0.5">
            {filteredGridBloggers.length === 0 ? (
              <div className="col-span-2 sm:col-span-3 py-6 text-center text-xs text-zinc-500">
                未找到匹配的博主
              </div>
            ) : (
              filteredGridBloggers.map((b) => {
                const stats = bloggerStats.get(b.id) ?? { total: 0, avoid: 0 };
                const selected = selectedBloggerIds.includes(b.id);
                const isSoleSelected =
                  selected && selectedBloggerIds.length === 1;
                const contribTip = b.contributor
                  ? ` · 由 ${b.contributor.name} 推荐贡献`
                  : '';
                return (
                  <div
                    key={b.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleClickBlogger(b.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleClickBlogger(b.id);
                      }
                    }}
                    title={`${b.name} (${b.handle}) · ${b.specialty}${contribTip}`}
                    style={
                      selected
                        ? {
                            borderColor: `${b.avatarColor}99`,
                            backgroundColor: `${b.avatarColor}22`,
                          }
                        : undefined
                    }
                    className={`relative flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center transition cursor-pointer ${
                      selected
                        ? 'text-white shadow-sm'
                        : 'border-white/8 bg-white/[0.04] text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    {selectedBloggerIds.length >= 1 && !isSoleSelected && (
                      <button
                        type="button"
                        onClick={(e) => handleSoloBlogger(b.id, e)}
                        title={`仅看 ${b.name}`}
                        className="absolute top-2 left-2 rounded-full border border-white/15 bg-black/45 px-1.5 py-0.5 text-[9px] font-medium text-zinc-300 hover:border-amber-400/50 hover:text-amber-200 transition cursor-pointer"
                      >
                        只看
                      </button>
                    )}
                    {selected && (
                      <Check className="absolute top-2 right-2 h-3.5 w-3.5 text-amber-400" />
                    )}
                    {renderBloggerAvatar(b, 'h-10 w-10', 20, 'h-4 w-4', 10)}
                    <div className="w-full truncate text-xs font-semibold">
                      {b.name}
                    </div>
                    <div className="flex items-center justify-center gap-1.5 text-[10px]">
                      <span className="tabular-nums text-zinc-300">
                        {stats.total} 家
                      </span>
                      {stats.avoid > 0 && (
                        <span className="rounded-full bg-red-500/15 px-1.5 py-0.5 text-red-300 tabular-nums">
                          避雷 {stats.avoid}
                        </span>
                      )}
                    </div>
                    {b.contributor && (
                      <span
                        data-testid={`grid-contributor-${b.id}`}
                        className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-200"
                      >
                        <AppleEmoji emoji={b.contributor.emoji} size={11} />
                        <span className="truncate">{b.contributor.name} 推荐</span>
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
