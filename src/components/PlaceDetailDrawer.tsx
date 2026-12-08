import { useRef, useState, type CSSProperties } from 'react';
import {
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Play,
  Plus,
  Sliders,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BUSINESS_STATUS_META,
  CATEGORY_META,
  EXTRACTION_SOURCE_LABELS,
  PARTY_SIZE_META,
  QUICK_NOTE_TAGS,
  RATING_DIM_META,
  REVIEW_NATURE_META,
  STANCE_META,
  TIME_SLOT_LABELS,
  type Blogger,
  type BloggerRatings,
  type Place,
  type RatingDimensionKey,
  type VisitStatus,
} from '../types';
import { getAmapNavUrl, getGoogleMapsNavUrl } from '../utils/coordTransform';
import { isCloudSyncEnabled } from '../services/cloudSync';
import { computePlaceSummary } from '../utils/ratings';
import { AppleEmoji } from './AppleEmoji';
import { APPLE_SPRING, useIsMobile, useSwipeToDismiss } from './MotionSheet';
import { StarRatingRow } from './StarRatingRow';

interface PlaceDetailDrawerProps {
  place: Place | null;
  bloggers: Blogger[];
  nickname: string;
  onChangeNickname: (name: string) => void;
  onClose: () => void;
  onUpdateStatus: (placeId: string, status: VisitStatus) => void;
  onToggleVote: (placeId: string) => void;
  onUpdateVideoRatings: (
    placeId: string,
    videoId: string,
    ratings: BloggerRatings
  ) => void;
  onAddNote: (
    placeId: string,
    payload: { authorName: string; content: string; tags: string[] }
  ) => void;
  onDeleteNote: (placeId: string, noteId: string) => void;
  onEditPlace: (place: Place) => void;
  onAddVideoToPlace: (placeId: string) => void;
  onDeletePlace: (placeId: string) => void;
  onCopyAddress: (text: string) => void;
  topOffset?: number;
}

const DIM_ORDER: RatingDimensionKey[] = [
  'overall',
  'dishes',
  'value',
  'experience',
];

export function PlaceDetailDrawer(props: PlaceDetailDrawerProps) {
  const { place } = props;
  return (
    <AnimatePresence>
      {place && <PlaceDetailDrawerContent key={place.id} {...props} place={place} />}
    </AnimatePresence>
  );
}

function PlaceDetailDrawerContent({
  place,
  bloggers,
  nickname,
  onChangeNickname,
  onClose,
  onUpdateStatus,
  onToggleVote,
  onUpdateVideoRatings,
  onAddNote,
  onDeleteNote,
  onEditPlace,
  onAddVideoToPlace,
  onDeletePlace,
  onCopyAddress,
  topOffset = 60,
}: Omit<PlaceDetailDrawerProps, 'place'> & { place: Place }) {
  const [noteContent, setNoteContent] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingRatings, setEditingRatings] = useState(false);
  const [expandedNatureIds, setExpandedNatureIds] = useState<Record<string, boolean>>({});

  const isMobile = useIsMobile(768);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { y: dragY, handleHeaderPointerDown } = useSwipeToDismiss({
    enabled: isMobile,
    isOpen: true,
    onDismiss: onClose,
    scrollRef,
  });

  const bloggerMap = new Map(bloggers.map((b) => [b.id, b]));
  const cat = CATEGORY_META[place.category];
  const biz = BUSINESS_STATUS_META[place.businessStatus];
  const party = PARTY_SIZE_META[place.partySize];
  const summary = computePlaceSummary(place);

  const primaryVideo = place.videos[0];
  const ratingBloggers = Array.from(
    new Map(
      place.videos
        .map((v) => bloggerMap.get(v.bloggerId))
        .filter((b): b is Blogger => Boolean(b))
        .map((b) => [b.id, b])
    ).values()
  );
  const knownFriendNames = Array.from(
    new Set(['我', '旅伴A', ...place.notes.map((n) => n.authorName)])
  );

  const toggleNoteTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim() && selectedTags.length === 0) return;
    onAddNote(place.id, {
      authorName: nickname.trim() || '我',
      content: noteContent.trim() || selectedTags.join(' · '),
      tags: selectedTags,
    });
    setNoteContent('');
    setSelectedTags([]);
  };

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
      className="pointer-events-none absolute left-2.5 right-2.5 bottom-[calc(var(--sab)+10px)] top-auto max-h-[calc(100%-var(--sat)-var(--sab)-76px)] md:max-h-none md:top-[var(--drawer-top)] md:left-auto md:right-3.5 md:bottom-3.5 z-[1020] flex md:w-[410px] lg:w-[436px]"
    >
      <motion.aside
        data-testid="place-detail-drawer"
        style={isMobile ? { y: dragY } : undefined}
        className="pointer-events-auto apple-glass flex w-full max-h-full flex-col rounded-[24px] md:rounded-[26px] overflow-hidden shadow-2xl"
      >
        <div
          onPointerDown={handleHeaderPointerDown}
          className="shrink-0 select-none touch-none md:touch-auto cursor-grab md:cursor-auto active:cursor-grabbing md:active:cursor-auto"
        >
          <div className="md:hidden mx-auto mt-2 mb-0.5 h-1 w-10 shrink-0 rounded-full bg-white/25" />
          {/* Header */}
          <div className="border-b border-white/8 px-5 pt-4 pb-4 bg-gradient-to-b from-white/[0.04] to-transparent">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cat.pillClass}`}
            >
              <AppleEmoji emoji={cat.emoji} size={12} />
              <span>{cat.shortLabel}</span>
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${biz.badgeClass}`}
            >
              {biz.label}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${party.badgeClass}`}
            >
              <Users className="h-3 w-3" />
              {party.label}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEditPlace(place)}
              title="编辑点位"
              className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <Edit3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete((v) => !v)}
              title="删除点位"
              className="rounded-full p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-300 transition cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="关闭"
              className="rounded-full bg-white/8 p-1.5 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <h2 className="mt-2.5 text-lg font-semibold leading-snug text-white">
          {place.name}
        </h2>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1 text-zinc-300">
            <MapPin className="h-3.5 w-3.5 text-amber-400" />
            {place.city} · {place.district}
            {place.subArea ? ` · ${place.subArea}` : ''}
          </span>
          {place.address && (
            <button
              type="button"
              onClick={() => onCopyAddress(place.address || place.name)}
              className="inline-flex items-center gap-1 text-zinc-400 hover:text-amber-300 transition cursor-pointer"
              title="复制地址"
            >
              <span>{place.address}</span>
              <Copy className="h-3 w-3" />
            </button>
          )}
        </div>

        {confirmDelete && (
          <div className="mt-3 flex items-center justify-between rounded-2xl border border-red-500/35 bg-red-500/15 px-3 py-2 text-xs text-red-200">
            <span>确定删除「{place.name}」吗？</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-zinc-200 hover:bg-white/20 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => onDeletePlace(place.id)}
                className="rounded-lg bg-red-500 px-2.5 py-1 font-semibold text-white hover:bg-red-600 cursor-pointer"
              >
                删除
              </button>
            </div>
          </div>
        )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          ref={scrollRef}
          className="thin-scroll flex-1 overflow-y-auto overflow-x-hidden px-5 py-4 space-y-5"
        >
        {/* Avoid or Controversy Alert */}
        {summary.isAvoid && (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/15 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-red-300">
              <AppleEmoji emoji="💣" size={14} />
              <span>博主避雷提醒</span>
            </div>
            <p className="text-xs leading-relaxed text-red-100/90">
              {place.avoidReason ||
                primaryVideo?.warningNote ||
                primaryVideo?.highlightQuote ||
                '博主对该店给出负面/不推荐评价，出行前建议慎重选择。'}
            </p>
          </div>
        )}

        {summary.isControversial && (
          <div className="rounded-2xl border border-amber-400/35 bg-amber-500/12 p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <AppleEmoji emoji="⚡" size={14} />
              <span>多博主评价有争议</span>
            </div>
            <p className="text-xs text-amber-100/85">
              不同博主对该店评价存在分歧，建议下滑对比各自视频观点再决定。
            </p>
          </div>
        )}

        {/* Action Strip */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-full bg-white/6 p-1 border border-white/8">
              {(
                [
                  { value: 'none', label: '未标记' },
                  { value: 'wishlist', label: '想去', emoji: '💖' },
                  { value: 'visited', label: '已拔草', emoji: '✅' },
                ] as { value: VisitStatus; label: string; emoji?: string }[]
              ).map((item) => {
                const active = place.visitStatus === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => onUpdateStatus(place.id, item.value)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {item.emoji && <AppleEmoji emoji={item.emoji} size={12} />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onToggleVote(place.id)}
              className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                place.votedByMe
                  ? 'border-amber-400/45 bg-amber-500/18 text-amber-200'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" />
              <span className="tabular-nums">同想去 · {place.friendVotes}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getAmapNavUrl(place)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/12 transition"
            >
              <Navigation className="h-3.5 w-3.5 text-sky-400" />
              <span>高德导航</span>
              <ExternalLink className="h-3 w-3 text-zinc-500" />
            </a>
            <a
              href={getGoogleMapsNavUrl(place)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/12 transition"
            >
              <MapPin className="h-3.5 w-3.5 text-emerald-400" />
              <span>Google Maps</span>
              <ExternalLink className="h-3 w-3 text-zinc-500" />
            </a>
            <button
              type="button"
              onClick={() =>
                onCopyAddress(
                  `${place.name}（${place.district}${place.address ? ' ' + place.address : ''}）`
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/12 transition cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-zinc-400" />
              <span>复制店址</span>
            </button>
          </div>
        </section>

        {/* 4-Dimension Independent Star Ratings */}
        <section className="rounded-2xl border border-white/8 bg-white/5 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-white">
                博主 4 维评价（五星制）
              </div>
              {ratingBloggers.length > 0 && (
                <div
                  data-testid="ratings-blogger-attribution"
                  className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-300"
                >
                  {ratingBloggers.length === 1 ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2 py-0.5 text-zinc-100">
                        <AppleEmoji emoji={ratingBloggers[0].avatarEmoji} size={12} />
                        <span className="font-medium">{ratingBloggers[0].name}</span>
                      </span>
                      {primaryVideo && (
                        <span
                          title={REVIEW_NATURE_META[primaryVideo.reviewNature ?? 'unknown'].hint}
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${REVIEW_NATURE_META[primaryVideo.reviewNature ?? 'unknown'].badgeClass}`}
                        >
                          {REVIEW_NATURE_META[primaryVideo.reviewNature ?? 'unknown'].label}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-zinc-300">
                      由 {ratingBloggers.map((b) => b.name).join('、')} 等{' '}
                      {ratingBloggers.length} 位博主综合评分
                    </span>
                  )}
                </div>
              )}
              <div className="text-[11px] text-zinc-400">
                视频未提及的维度标为「视频未提及」，不强行打分
              </div>
            </div>

            {primaryVideo && (
              <button
                type="button"
                onClick={() => setEditingRatings((v) => !v)}
                className="shrink-0 inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/6 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/12 transition cursor-pointer"
              >
                <Sliders className="h-3 w-3" />
                <span>{editingRatings ? '完成微调' : '微调星级'}</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {DIM_ORDER.map((dim) => {
              const meta = RATING_DIM_META[dim];
              const avgScore = summary.avgRatings[dim];
              const firstReason = place.videos.find(
                (v) => v.ratings?.[dim]?.reason
              )?.ratings?.[dim]?.reason;

              return (
                <div
                  key={dim}
                  className="rounded-xl bg-black/25 px-3 py-2.5 border border-white/5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-200">
                      {meta.label}
                    </span>
                    <div className="flex items-center gap-2">
                      <StarRatingRow
                        score={
                          editingRatings && primaryVideo
                            ? primaryVideo.ratings[dim].score
                            : avgScore
                        }
                        interactive={editingRatings && Boolean(primaryVideo)}
                        onChange={(nextScore) => {
                          if (!primaryVideo) return;
                          onUpdateVideoRatings(place.id, primaryVideo.id, {
                            ...primaryVideo.ratings,
                            [dim]: {
                              ...primaryVideo.ratings[dim],
                              score: nextScore,
                            },
                          });
                        }}
                      />
                      {editingRatings && primaryVideo && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateVideoRatings(place.id, primaryVideo.id, {
                              ...primaryVideo.ratings,
                              [dim]: {
                                ...primaryVideo.ratings[dim],
                                score: null,
                              },
                            });
                          }}
                          className="text-[10px] text-zinc-500 hover:text-zinc-200 cursor-pointer"
                        >
                          清零
                        </button>
                      )}
                    </div>
                  </div>
                  {firstReason && (
                    <div className="mt-1.5 text-xs text-zinc-300 leading-relaxed">
                      {firstReason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Eating & Travel Decision Card */}
        <section className="rounded-2xl border border-white/8 bg-white/5 p-4 space-y-3">
          <div className="text-xs font-semibold text-zinc-300">
            探店实用信息
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-black/25 p-2.5 border border-white/5">
              <div className="text-[10px] text-zinc-500">人均参考</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                ¥{place.avgPrice}
              </div>
            </div>
            <div className="rounded-xl bg-black/25 p-2.5 border border-white/5">
              <div className="text-[10px] text-zinc-500">适合时段</div>
              <div className="mt-0.5 text-[11px] font-medium text-zinc-200 leading-tight">
                {place.timeSlots.map((s) => TIME_SLOT_LABELS[s]).join(' / ')}
              </div>
            </div>
            <div className="rounded-xl bg-black/25 p-2.5 border border-white/5">
              <div className="text-[10px] text-zinc-500 flex items-center gap-1">
                <Clock className="h-3 w-3" />
                营业时间
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-zinc-200 leading-tight">
                {place.openHours || '出发前核实'}
              </div>
            </div>
          </div>

          {place.mustOrder.length > 0 && (
            <div>
              <div className="text-[11px] font-medium text-zinc-400 mb-1.5">
                推荐菜品
              </div>
              <div className="flex flex-wrap gap-1.5">
                {place.mustOrder.map((dish) => (
                  <span
                    key={dish}
                    className="rounded-lg border border-amber-400/20 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200"
                  >
                    {dish}
                  </span>
                ))}
              </div>
            </div>
          )}

          {place.avoidDishes && place.avoidDishes.length > 0 && (
            <div>
              <div className="text-[11px] font-medium text-red-400 mb-1.5">
                避坑菜品
              </div>
              <div className="flex flex-wrap gap-1.5">
                {place.avoidDishes.map((dish) => (
                  <span
                    key={dish}
                    className="rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1 text-xs text-red-200"
                  >
                    {dish}
                  </span>
                ))}
              </div>
            </div>
          )}

          {place.queueTip && (
            <div className="rounded-xl border border-amber-400/20 bg-amber-500/8 p-3 text-[13px] text-amber-100/95 leading-relaxed">
              <span className="font-semibold text-amber-300">贴士：</span>
              {place.queueTip}
            </div>
          )}
        </section>

        {/* Blogger Videos */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-zinc-200">
              抖音视频实录 ({place.videos.length})
            </div>
            <button
              type="button"
              onClick={() => onAddVideoToPlace(place.id)}
              className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-white/14 transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>补充视频</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {place.videos.map((video) => {
              const blogger = bloggerMap.get(video.bloggerId);
              const stance = STANCE_META[video.stance];
              const nature =
                REVIEW_NATURE_META[video.reviewNature ?? 'unknown'];
              const sourceLabel =
                video.extractionSource
                  ? EXTRACTION_SOURCE_LABELS[video.extractionSource]
                  : null;

              return (
                <div
                  key={video.id}
                  className="rounded-2xl border border-white/8 bg-white/5 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: `${blogger?.avatarColor || '#FF9F0A'}35`,
                        }}
                      >
                        <AppleEmoji emoji={blogger?.avatarEmoji || '🥢'} size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {blogger?.name || '关注博主'}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                          <span>{video.publishedAt}</span>
                          {sourceLabel && (
                            <span className="rounded-md bg-white/8 px-1.5 py-0.5 text-[10px] text-zinc-300">
                              来源：{sourceLabel}
                            </span>
                          )}
                        </div>
                        {blogger?.contributor && (
                          <div
                            data-testid={`drawer-contributor-${blogger.id}`}
                            className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/12 px-2 py-0.5 text-[10px] font-medium text-amber-200"
                          >
                            <AppleEmoji
                              emoji={blogger.contributor.emoji}
                              size={11}
                            />
                            <span>
                              由 {blogger.contributor.name} 推荐收录
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNatureIds((prev) => ({
                            ...prev,
                            [video.id]: !prev[video.id],
                          }))
                        }
                        title={nature.hint}
                        className={`rounded-full border px-2 py-0.5 text-[11px] cursor-pointer transition hover:brightness-110 ${nature.badgeClass}`}
                      >
                        {nature.label}
                      </button>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${stance.badgeClass}`}
                      >
                        {stance.label}
                      </span>
                    </div>
                  </div>

                  {expandedNatureIds[video.id] && (
                    <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-100/90 leading-relaxed">
                      <span className="font-semibold text-amber-300">
                        「{nature.label}」说明：
                      </span>
                      {nature.hint}
                    </div>
                  )}

                  <a
                    href={video.douyinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-gradient-to-r from-zinc-800/90 to-zinc-900/90 p-3 hover:border-amber-400/40 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium leading-snug text-zinc-100 line-clamp-2">
                        {video.title}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-zinc-400">
                        <span className="text-amber-300">去抖音看原视频 ↗</span>
                        {video.durationText && <span>· {video.durationText}</span>}
                      </div>
                    </div>
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 group-hover:bg-amber-500 group-hover:text-zinc-950 transition">
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                    </div>
                  </a>

                  <div className="rounded-xl bg-black/25 p-3 text-[13px] text-zinc-200 leading-relaxed">
                    <span className="font-semibold text-white">核心评价：</span>
                    {video.highlightQuote}
                  </div>

                  {video.warningNote && (
                    <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-[13px] text-red-100 leading-relaxed">
                      <span className="font-semibold text-red-300">
                        避坑 / 缺点：
                      </span>
                      {video.warningNote}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Personal & Friend Notes */}
        <section className="space-y-3 pt-2 border-t border-white/8">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-zinc-200">
              个人与旅伴笔记 ({place.notes.length})
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] ${
                isCloudSyncEnabled()
                  ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-zinc-400'
              }`}
            >
              {isCloudSyncEnabled() ? '☁️ 云端全员共享' : '📱 仅本机（接云端后共享）'}
            </span>
          </div>

          <form
            onSubmit={handleSubmitNote}
            className="rounded-2xl border border-white/8 bg-white/5 p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                <span>记录人：</span>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => onChangeNickname(e.target.value)}
                  maxLength={12}
                  className="w-20 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-xs font-semibold text-white focus:outline-none focus:border-amber-400/50"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {knownFriendNames.slice(0, 4).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => onChangeNickname(name)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] transition cursor-pointer ${
                      nickname === name
                        ? 'bg-white text-zinc-950 font-semibold'
                        : 'bg-white/6 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="记录实际口味、约饭计划或补充避雷..."
              className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/50"
            />

            <div className="flex flex-wrap gap-1">
              {QUICK_NOTE_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleNoteTag(tag)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] transition cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'bg-white/6 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!noteContent.trim() && selectedTags.length === 0}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>发布记录</span>
              </button>
            </div>
          </form>

          {place.notes.length > 0 && (
            <div className="space-y-2">
              {place.notes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-2xl border border-white/8 bg-white/4 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-[11px] font-bold text-amber-300">
                        {note.authorName.slice(0, 1)}
                      </span>
                      <span className="text-xs font-semibold text-white">
                        {note.authorName}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        {note.createdAt}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(place.id, note.id)}
                      className="text-zinc-500 hover:text-red-400 transition cursor-pointer"
                      title="删除"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {note.content}
                  </p>

                  {note.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {note.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-md bg-white/6 px-1.5 py-0.5 text-[10px] text-zinc-400"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      </motion.aside>
    </motion.div>
  );
}
