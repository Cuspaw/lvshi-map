import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { Blogger, FilterState, Place } from '../types';
import { computePlaceSummary } from '../utils/ratings';
import { AppleEmoji } from './AppleEmoji';

interface TopBloggerBarProps {
  bloggers: Blogger[];
  allPlaces: Place[];
  mergedCount: number;
  selectedBloggerIds: string[];
  visitStatus: FilterState['visitStatus'];
  onChangeFilters: (patch: Partial<FilterState>) => void;
  onOpenBloggerManager: () => void;
}

const MAX_INLINE_BLOGGERS = 6;

export function TopBloggerBar({
  bloggers,
  allPlaces,
  mergedCount,
  selectedBloggerIds,
  visitStatus,
  onChangeFilters,
  onOpenBloggerManager,
}: TopBloggerBarProps) {
  const [multiSelect, setMultiSelect] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!overflowOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverflowOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [overflowOpen]);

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

  const inlineBloggers = bloggers.slice(0, MAX_INLINE_BLOGGERS);
  const overflowBloggers = bloggers.slice(MAX_INLINE_BLOGGERS);
  const isAllMode =
    selectedBloggerIds.length === 0 && visitStatus !== 'consensus';

  const handleSelectAll = () => {
    onChangeFilters({
      selectedBloggerIds: [],
      ...(visitStatus === 'consensus' ? { visitStatus: 'all' } : {}),
    });
  };

  const handleClickBlogger = (bloggerId: string) => {
    if (!multiSelect) {
      const alreadyOnlySelected =
        selectedBloggerIds.length === 1 &&
        selectedBloggerIds[0] === bloggerId &&
        visitStatus !== 'consensus';
      onChangeFilters({
        selectedBloggerIds: alreadyOnlySelected ? [] : [bloggerId],
        ...(visitStatus === 'consensus' ? { visitStatus: 'all' } : {}),
      });
      return;
    }

    const exists = selectedBloggerIds.includes(bloggerId);
    const next = exists
      ? selectedBloggerIds.filter((id) => id !== bloggerId)
      : [...selectedBloggerIds, bloggerId];
    onChangeFilters({
      selectedBloggerIds: next,
      ...(visitStatus === 'consensus' ? { visitStatus: 'all' } : {}),
    });
  };

  const handleToggleConsensus = () => {
    const nextStatus = visitStatus === 'consensus' ? 'all' : 'consensus';
    onChangeFilters({
      visitStatus: nextStatus,
      ...(nextStatus === 'consensus' ? { selectedBloggerIds: [] } : {}),
    });
  };

  const handleToggleMultiMode = () => {
    const nextMulti = !multiSelect;
    setMultiSelect(nextMulti);
    if (!nextMulti && selectedBloggerIds.length > 1) {
      onChangeFilters({ selectedBloggerIds: [selectedBloggerIds[0]] });
    }
  };

  return (
    <div
      ref={barRef}
      data-testid="top-blogger-bar"
      className="pointer-events-auto relative apple-glass no-scrollbar flex flex-nowrap md:flex-wrap items-center gap-0.5 overflow-x-auto md:overflow-visible max-w-full rounded-full px-1.5 py-1 shadow-xl"
    >
      {/* All Bloggers */}
      <button
        type="button"
        onClick={handleSelectAll}
        className={`shrink-0 flex items-center gap-1 rounded-full px-1.5 py-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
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

      {/* Individual Blogger Pills */}
      {inlineBloggers.map((b) => {
        const stats = bloggerStats.get(b.id) ?? { total: 0, avoid: 0 };
        const selected = selectedBloggerIds.includes(b.id);
        return (
          <button
            key={b.id}
            type="button"
            onClick={() => handleClickBlogger(b.id)}
            title={`${b.name} (${b.handle}) · 收录 ${stats.total} 家${stats.avoid > 0 ? ` · 避雷 ${stats.avoid}` : ''}`}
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
            <span
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: `${b.avatarColor}30` }}
            >
              <AppleEmoji emoji={b.avatarEmoji} size={12} />
            </span>
            <span className="max-w-[62px] truncate">{b.name}</span>
            <span
              className={`tabular-nums text-[10px] ${
                selected ? 'text-zinc-200' : 'text-zinc-500'
              }`}
            >
              {stats.total}
            </span>
          </button>
        );
      })}

      {/* Overflow Menu when > 6 bloggers */}
      {overflowBloggers.length > 0 && (
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setOverflowOpen((v) => !v)}
            className="flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/15 transition cursor-pointer"
          >
            <span>更多 +{overflowBloggers.length}</span>
            <ChevronDown className="h-3 w-3" />
          </button>
          {overflowOpen && (
            <div className="apple-glass absolute top-full left-0 mt-2 z-[1200] w-56 rounded-2xl p-1.5 shadow-2xl space-y-1">
              {overflowBloggers.map((b) => {
                const stats = bloggerStats.get(b.id) ?? { total: 0, avoid: 0 };
                const selected = selectedBloggerIds.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      handleClickBlogger(b.id);
                      if (!multiSelect) setOverflowOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs transition cursor-pointer ${
                      selected
                        ? 'bg-white/15 text-white'
                        : 'text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <AppleEmoji emoji={b.avatarEmoji} size={15} />
                      <span className="truncate">{b.name}</span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] tabular-nums text-zinc-400">
                      {stats.total}
                      {selected && <Check className="h-3 w-3 text-amber-400" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Divider */}
      <span className="shrink-0 h-3.5 w-px bg-white/12 hidden sm:inline-block" />

      {/* Cross-blogger merged overlap shortcut */}
      {mergedCount > 0 && (
        <button
          type="button"
          onClick={handleToggleConsensus}
          title="查看被多位博主共同探访或存在评价碰撞的门店"
          className={`shrink-0 flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
            visitStatus === 'consensus'
              ? 'border-amber-400/50 bg-amber-500/22 text-amber-200 shadow-sm'
              : 'border-transparent text-zinc-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          <AppleEmoji emoji="🏆" size={13} />
          <span>重合</span>
          <span className="tabular-nums text-[10px] opacity-80">
            {mergedCount}
          </span>
        </button>
      )}

      {/* Multi-select mode toggle */}
      <button
        type="button"
        onClick={handleToggleMultiMode}
        title={multiSelect ? '点击切回单选博主' : '开启后可多选对比多位博主'}
        className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
          multiSelect
            ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
            : 'border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200'
        }`}
      >
        {multiSelect ? '多选中' : '多选'}
      </button>

      {/* Blogger manager trigger */}
      <button
        type="button"
        onClick={onOpenBloggerManager}
        title="管理或添加关注的博主"
        className="shrink-0 flex h-6 w-6 items-center justify-center rounded-full bg-white/6 hover:bg-white/14 transition cursor-pointer"
        aria-label="管理或添加关注的博主"
      >
        <AppleEmoji emoji="⚙️" size={13} />
      </button>
    </div>
  );
}
