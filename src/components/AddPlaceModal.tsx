import { useEffect, useState } from 'react';
import {
  Crosshair,
  Link2,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { parseDouyinShareTextAsync } from '../services/douyinParser';
import {
  BLOGGER_COLOR_PRESETS,
  BLOGGER_EMOJI_PRESETS,
  BUSINESS_STATUS_META,
  CATEGORY_META,
  CONTRIBUTOR_EMOJI_PRESETS,
  PARTY_SIZE_META,
  RATING_DIM_META,
  REVIEW_NATURE_META,
  TIME_SLOT_LABELS,
  type Blogger,
  type BloggerRatings,
  type BusinessStatus,
  type PartySize,
  type Place,
  type PlaceCategory,
  type RatingDimensionKey,
  type ReviewNature,
  type TimeSlot,
  type VideoRecommendation,
  type VideoStance,
} from '../types';
import { createEmptyRatings } from '../utils/ratings';
import { AppleEmoji } from './AppleEmoji';
import { StarRatingRow } from './StarRatingRow';

export type AddModalInitialMode =
  | { kind: 'new_place' }
  | { kind: 'add_video'; placeId: string }
  | { kind: 'edit_place'; place: Place }
  | { kind: 'manage_bloggers' };

interface AddPlaceModalProps {
  isOpen: boolean;
  initialMode: AddModalInitialMode;
  bloggers: Blogger[];
  places: Place[];
  pickedCoords: { lat: number; lng: number } | null;
  onConsumePickedCoords: () => void;
  onRequestPickOnMap: () => void;
  onClose: () => void;
  onSaveNewPlace: (place: Place) => void;
  onUpdatePlace: (place: Place) => void;
  onAppendVideo: (placeId: string, video: VideoRecommendation) => void;
  onSaveBlogger: (blogger: Blogger) => void;
  onDeleteBlogger: (bloggerId: string) => void;
}

const DIM_ORDER: RatingDimensionKey[] = [
  'overall',
  'dishes',
  'value',
  'experience',
];

export function AddPlaceModal({
  isOpen,
  initialMode,
  bloggers,
  places,
  pickedCoords,
  onConsumePickedCoords,
  onRequestPickOnMap,
  onClose,
  onSaveNewPlace,
  onUpdatePlace,
  onAppendVideo,
  onSaveBlogger,
  onDeleteBlogger,
}: AddPlaceModalProps) {
  const [activeTab, setActiveTab] = useState<'place' | 'bloggers'>('place');
  const [entryMode, setEntryMode] = useState<'new' | 'append' | 'edit'>('new');
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [targetPlaceId, setTargetPlaceId] = useState<string>('');

  const [shareText, setShareText] = useState('');
  const [parseFeedback, setParseFeedback] = useState('');

  // Place fields
  const [name, setName] = useState('');
  const [city, setCity] = useState('上海');
  const [district, setDistrict] = useState('静安区');
  const [subArea, setSubArea] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState<PlaceCategory>('meal');
  const [avgPrice, setAvgPrice] = useState('80');
  const [latStr, setLatStr] = useState('31.2240');
  const [lngStr, setLngStr] = useState('121.4620');
  const [mustOrderStr, setMustOrderStr] = useState('');
  const [avoidDishesStr, setAvoidDishesStr] = useState('');
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>(['lunch', 'dinner']);
  const [openHours, setOpenHours] = useState('');
  const [queueTip, setQueueTip] = useState('');
  const [businessStatus, setBusinessStatus] = useState<BusinessStatus>('open');
  const [partySize, setPartySize] = useState<PartySize>('any');
  const [avoidReason, setAvoidReason] = useState('');

  // Video fields
  const [bloggerId, setBloggerId] = useState(bloggers[0]?.id ?? '');
  const [videoTitle, setVideoTitle] = useState('');
  const [douyinUrl, setDouyinUrl] = useState('');
  const [stance, setStance] = useState<VideoStance>('worth_try');
  const [reviewNature, setReviewNature] = useState<ReviewNature>('self_paid');
  const [ratings, setRatings] = useState<BloggerRatings>(createEmptyRatings(4));
  const [highlightQuote, setHighlightQuote] = useState('');
  const [warningNote, setWarningNote] = useState('');

  // Inline quick blogger add
  const [showQuickBlogger, setShowQuickBlogger] = useState(false);
  const [newBloggerName, setNewBloggerName] = useState('');
  const [newBloggerHandle, setNewBloggerHandle] = useState('');
  const [newBloggerSpecialty, setNewBloggerSpecialty] = useState('');
  const [newBloggerEmoji, setNewBloggerEmoji] = useState('🥢');
  const [newBloggerColor, setNewBloggerColor] = useState(
    BLOGGER_COLOR_PRESETS[0]
  );
  const [newBloggerContributorName, setNewBloggerContributorName] = useState('');
  const [newBloggerContributorEmoji, setNewBloggerContributorEmoji] = useState(
    CONTRIBUTOR_EMOJI_PRESETS[0]
  );

  // Existing blogger contributor editor
  const [editingContributorId, setEditingContributorId] = useState<string | null>(null);
  const [contribNameDraft, setContribNameDraft] = useState('');
  const [contribEmojiDraft, setContribEmojiDraft] = useState(
    CONTRIBUTOR_EMOJI_PRESETS[0]
  );

  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setParseFeedback('');

    if (initialMode.kind === 'manage_bloggers') {
      setActiveTab('bloggers');
      return;
    }

    setActiveTab('place');
    if (initialMode.kind === 'edit_place') {
      const p = initialMode.place;
      setEntryMode('edit');
      setEditingPlaceId(p.id);
      setName(p.name);
      setCity(p.city);
      setDistrict(p.district);
      setSubArea(p.subArea ?? '');
      setAddress(p.address ?? '');
      setCategory(p.category);
      setAvgPrice(String(p.avgPrice));
      setLatStr(String(p.lat));
      setLngStr(String(p.lng));
      setMustOrderStr(p.mustOrder.join('、'));
      setAvoidDishesStr((p.avoidDishes ?? []).join('、'));
      setTimeSlots(p.timeSlots);
      setOpenHours(p.openHours ?? '');
      setQueueTip(p.queueTip ?? '');
      setBusinessStatus(p.businessStatus);
      setPartySize(p.partySize);
      setAvoidReason(p.avoidReason ?? '');
    } else if (initialMode.kind === 'add_video') {
      setEntryMode('append');
      setTargetPlaceId(initialMode.placeId);
      setBloggerId(bloggers[0]?.id ?? '');
      setVideoTitle('');
      setDouyinUrl('');
      setStance('worth_try');
      setReviewNature('self_paid');
      setRatings(createEmptyRatings(4));
      setHighlightQuote('');
      setWarningNote('');
      setShareText('');
    } else {
      setEntryMode('new');
      setEditingPlaceId(null);
      setTargetPlaceId(places[0]?.id ?? '');
      setName('');
      setCity('上海');
      setDistrict('静安区');
      setSubArea('');
      setAddress('');
      setCategory('meal');
      setAvgPrice('80');
      setLatStr('31.2240');
      setLngStr('121.4620');
      setMustOrderStr('');
      setAvoidDishesStr('');
      setTimeSlots(['lunch', 'dinner']);
      setOpenHours('');
      setQueueTip('');
      setBusinessStatus('open');
      setPartySize('any');
      setAvoidReason('');
      setBloggerId(bloggers[0]?.id ?? '');
      setVideoTitle('');
      setDouyinUrl('');
      setStance('worth_try');
      setReviewNature('self_paid');
      setRatings(createEmptyRatings(4));
      setHighlightQuote('');
      setWarningNote('');
      setShareText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (pickedCoords) {
      setLatStr(String(pickedCoords.lat));
      setLngStr(String(pickedCoords.lng));
      onConsumePickedCoords();
    }
  }, [pickedCoords, onConsumePickedCoords]);

  if (!isOpen) return null;

  const handleParseShareText = async () => {
    if (!shareText.trim()) {
      setParseFeedback('请先粘贴一段抖音分享文案或链接');
      return;
    }
    const draft = await parseDouyinShareTextAsync(shareText, bloggers);
    if (draft.douyinUrl) setDouyinUrl(draft.douyinUrl);
    if (draft.title) setVideoTitle(draft.title);
    if (draft.detectedCity) setCity(draft.detectedCity);
    if (draft.detectedPrice) setAvgPrice(String(draft.detectedPrice));
    if (draft.matchedBloggerId) setBloggerId(draft.matchedBloggerId);
    if (!mustOrderStr && draft.hashtags.length > 0) {
      setMustOrderStr(draft.hashtags.slice(0, 3).join('、'));
    }

    const parts: string[] = [];
    if (draft.douyinUrl) parts.push('链接');
    if (draft.title) parts.push('视频标题');
    if (draft.detectedCity) parts.push(`城市(${draft.detectedCity})`);
    if (draft.detectedPrice) parts.push(`人均(¥${draft.detectedPrice})`);
    if (draft.matchedBloggerId) parts.push('匹配博主');

    setParseFeedback(
      parts.length > 0
        ? `已自动提取：${parts.join('、')}，请补全店名与位置。`
        : '已提取基础信息，请手动补全。'
    );
  };

  const toggleSlot = (slot: TimeSlot) => {
    setTimeSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const splitTags = (raw: string) =>
    raw
      .split(/[,，、;；\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSubmitPlaceOrVideo = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const today = new Date().toISOString().slice(0, 10);

    if (entryMode === 'append') {
      if (!targetPlaceId) {
        setFormError('请选择要补充视频的店铺');
        return;
      }
      if (!bloggerId) {
        setFormError('请选择推荐博主');
        return;
      }
      if (!videoTitle.trim()) {
        setFormError('请填写视频标题或评价摘要');
        return;
      }
      const targetPlace = places.find((p) => p.id === targetPlaceId);
      const finalUrl =
        douyinUrl.trim() ||
        `https://www.douyin.com/search/${encodeURIComponent(
          `${targetPlace?.city ?? ''} ${targetPlace?.name ?? videoTitle}`
        )}`;

      onAppendVideo(targetPlaceId, {
        id: `vid-${Date.now()}`,
        bloggerId,
        title: videoTitle.trim(),
        douyinUrl: finalUrl,
        stance,
        ratings,
        reviewNature,
        extractionSource: 'manual',
        highlightQuote: highlightQuote.trim() || videoTitle.trim(),
        warningNote: warningNote.trim() || undefined,
        publishedAt: today,
      });
      onClose();
      return;
    }

    if (!name.trim() || !city.trim()) {
      setFormError('店名和城市为必填项');
      return;
    }
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setFormError('经纬度无效，建议点击「在地图上点选坐标」直接拾取');
      return;
    }

    const mustOrder = splitTags(mustOrderStr);
    const avoidDishes = splitTags(avoidDishesStr);
    const parsedPrice = Math.max(0, Number(avgPrice) || 50);

    if (entryMode === 'edit' && editingPlaceId) {
      const existing = places.find((p) => p.id === editingPlaceId);
      if (!existing) return;
      onUpdatePlace({
        ...existing,
        name: name.trim(),
        city: city.trim(),
        district: district.trim() || city.trim(),
        subArea: subArea.trim() || undefined,
        address: address.trim() || undefined,
        category,
        avgPrice: parsedPrice,
        lat,
        lng,
        mustOrder: mustOrder.length > 0 ? mustOrder : ['招牌推荐'],
        avoidDishes: avoidDishes.length > 0 ? avoidDishes : undefined,
        timeSlots: timeSlots.length > 0 ? timeSlots : ['lunch', 'dinner'],
        openHours: openHours.trim() || undefined,
        queueTip: queueTip.trim() || undefined,
        businessStatus,
        partySize,
        avoidReason: avoidReason.trim() || undefined,
        updatedAt: today,
      });
      onClose();
      return;
    }

    if (!bloggerId) {
      setFormError('请选择或先添加一位博主');
      return;
    }
    const finalTitle = videoTitle.trim() || `${city.trim()} · ${name.trim()} 探店`;
    const finalUrl =
      douyinUrl.trim() ||
      `https://www.douyin.com/search/${encodeURIComponent(
        `${city.trim()} ${name.trim()}`
      )}`;

    const newPlace: Place = {
      id: `place-${Date.now()}`,
      name: name.trim(),
      city: city.trim(),
      district: district.trim() || city.trim(),
      subArea: subArea.trim() || undefined,
      address: address.trim() || undefined,
      lat,
      lng,
      category,
      avgPrice: parsedPrice,
      mustOrder: mustOrder.length > 0 ? mustOrder : [],
      avoidDishes: avoidDishes.length > 0 ? avoidDishes : undefined,
      timeSlots: timeSlots.length > 0 ? timeSlots : ['lunch', 'dinner'],
      openHours: openHours.trim() || undefined,
      queueTip: queueTip.trim() || undefined,
      businessStatus,
      partySize,
      avoidReason:
        stance === 'avoid'
          ? avoidReason.trim() || warningNote.trim() || highlightQuote.trim()
          : undefined,
      visitStatus: stance === 'avoid' ? 'none' : 'wishlist',
      friendVotes: 1,
      votedByMe: true,
      videos: [
        {
          id: `vid-${Date.now()}`,
          bloggerId,
          title: finalTitle,
          douyinUrl: finalUrl,
          stance,
          ratings,
          reviewNature,
          extractionSource: 'manual',
          highlightQuote: highlightQuote.trim() || finalTitle,
          warningNote: warningNote.trim() || undefined,
          publishedAt: today,
        },
      ],
      notes: [],
      createdAt: today,
      updatedAt: today,
    };

    onSaveNewPlace(newPlace);
    onClose();
  };

  const handleCreateBlogger = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBloggerName.trim()) return;
    const handle =
      newBloggerHandle.trim() || `@${newBloggerName.trim().replace(/\s+/g, '')}`;
    const contributorName = newBloggerContributorName.trim();
    const blogger: Blogger = {
      id: `blogger-${Date.now()}`,
      name: newBloggerName.trim(),
      handle: handle.startsWith('@') ? handle : `@${handle}`,
      avatarEmoji: newBloggerEmoji,
      avatarColor: newBloggerColor,
      specialty: newBloggerSpecialty.trim() || '城市探店',
      profileUrl: `https://www.douyin.com/search/${encodeURIComponent(
        newBloggerName.trim()
      )}?type=user`,
      ...(contributorName
        ? {
            contributor: {
              name: contributorName,
              emoji: newBloggerContributorEmoji,
            },
          }
        : {}),
    };
    onSaveBlogger(blogger);
    setBloggerId(blogger.id);
    setNewBloggerName('');
    setNewBloggerHandle('');
    setNewBloggerSpecialty('');
    setNewBloggerContributorName('');
    setShowQuickBlogger(false);
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-sm">
      <div className="apple-glass flex max-h-[90vh] w-full max-w-2xl flex-col rounded-[28px] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('place')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'place'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:bg-white/8 hover:text-zinc-200'
              }`}
            >
              {entryMode === 'edit' ? '编辑点位详情' : '录入点位 / 视频'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bloggers')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'bloggers'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:bg-white/8 hover:text-zinc-200'
              }`}
            >
              管理博主 ({bloggers.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="thin-scroll flex-1 overflow-y-auto p-5">
          {activeTab === 'place' ? (
            <form onSubmit={handleSubmitPlaceOrVideo} className="space-y-4">
              {entryMode !== 'edit' && (
                <div className="flex items-center gap-2 rounded-full bg-white/6 p-1 border border-white/8">
                  <button
                    type="button"
                    onClick={() => setEntryMode('new')}
                    className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition cursor-pointer ${
                      entryMode === 'new'
                        ? 'bg-white text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    新建店铺点位 + 视频
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryMode('append')}
                    className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition cursor-pointer ${
                      entryMode === 'append'
                        ? 'bg-white text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    给已有店补充博主视频
                  </button>
                </div>
              )}

              {entryMode !== 'edit' && (
                <div className="rounded-2xl border border-amber-400/25 bg-amber-500/8 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      抖音分享文案快捷解析
                    </span>
                    <span className="text-[10px] text-amber-200/65">
                      提取链接 / 标题 / 城市 / 人均
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={shareText}
                      onChange={(e) => setShareText(e.target.value)}
                      placeholder="粘贴抖音 App 复制的分享口令..."
                      className="flex-1 resize-none rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/50"
                    />
                    <button
                      type="button"
                      onClick={handleParseShareText}
                      className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition cursor-pointer"
                    >
                      智能解析
                    </button>
                  </div>
                  {parseFeedback && (
                    <div className="text-[11px] text-amber-200">
                      {parseFeedback}
                    </div>
                  )}
                </div>
              )}

              {entryMode === 'append' ? (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    选择已有店铺 *
                  </label>
                  <select
                    value={targetPlaceId}
                    onChange={(e) => setTargetPlaceId(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400/50"
                  >
                    {places.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.city} · {p.district}] {p.name}（{p.videos.length} 条视频）
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-white/8 bg-white/4 p-4">
                  <div className="text-xs font-semibold text-white">
                    店铺基础信息
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        店名 / 地点名称 *
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="例：某某本帮菜馆"
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-400/50"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          城市 *
                        </label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-xs text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          行政区
                        </label>
                        <input
                          type="text"
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          placeholder="静安区"
                          className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-xs text-zinc-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          商圈街道
                        </label>
                        <input
                          type="text"
                          value={subArea}
                          onChange={(e) => setSubArea(e.target.value)}
                          placeholder="巨鹿路"
                          className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-xs text-zinc-100"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        分类
                      </label>
                      <select
                        value={category}
                        onChange={(e) =>
                          setCategory(e.target.value as PlaceCategory)
                        }
                        className="w-full rounded-xl border border-white/10 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                      >
                        {(Object.keys(CATEGORY_META) as PlaceCategory[]).map(
                          (cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORY_META[cat].label}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        人均 (¥)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={avgPrice}
                        onChange={(e) => setAvgPrice(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        营业状态
                      </label>
                      <select
                        value={businessStatus}
                        onChange={(e) =>
                          setBusinessStatus(e.target.value as BusinessStatus)
                        }
                        className="w-full rounded-xl border border-white/10 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                      >
                        {(
                          Object.keys(BUSINESS_STATUS_META) as BusinessStatus[]
                        ).map((k) => (
                          <option key={k} value={k}>
                            {BUSINESS_STATUS_META[k].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        适合人数
                      </label>
                      <select
                        value={partySize}
                        onChange={(e) =>
                          setPartySize(e.target.value as PartySize)
                        }
                        className="w-full rounded-xl border border-white/10 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                      >
                        {(Object.keys(PARTY_SIZE_META) as PartySize[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              {PARTY_SIZE_META[k].label}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Map picker */}
                  <div className="rounded-xl bg-black/25 p-2.5 border border-white/6 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-zinc-400">
                        WGS-84 坐标（高德底图会自动对齐）
                      </span>
                      <button
                        type="button"
                        onClick={onRequestPickOnMap}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400 transition cursor-pointer"
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        <span>在地图上点选坐标</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={latStr}
                        onChange={(e) => setLatStr(e.target.value)}
                        placeholder="纬度 Lat"
                        className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100 tabular-nums"
                      />
                      <input
                        type="text"
                        value={lngStr}
                        onChange={(e) => setLngStr(e.target.value)}
                        placeholder="经度 Lng"
                        className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        推荐菜品（逗号或顿号分隔）
                      </label>
                      <input
                        type="text"
                        value={mustOrderStr}
                        onChange={(e) => setMustOrderStr(e.target.value)}
                        placeholder="响油鳝丝、红烧肉"
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        避坑菜品（选填）
                      </label>
                      <input
                        type="text"
                        value={avoidDishesStr}
                        onChange={(e) => setAvoidDishesStr(e.target.value)}
                        placeholder="博主吐槽难吃的菜"
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        详细地址
                      </label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="街道门牌号"
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        营业时间
                      </label>
                      <input
                        type="text"
                        value={openHours}
                        onChange={(e) => setOpenHours(e.target.value)}
                        placeholder="11:00 - 22:00"
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      适合时段
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map(
                        (slot) => {
                          const active = timeSlots.includes(slot);
                          return (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => toggleSlot(slot)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                                active
                                  ? 'bg-white text-zinc-950'
                                  : 'bg-white/6 text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {TIME_SLOT_LABELS[slot]}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      排队 / 预约贴士
                    </label>
                    <input
                      type="text"
                      value={queueTip}
                      onChange={(e) => setQueueTip(e.target.value)}
                      placeholder="例：饭点需提前排队"
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {/* Video + 4-Dim Ratings */}
              {entryMode !== 'edit' && (
                <div className="space-y-3 rounded-2xl border border-white/8 bg-white/4 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      视频评价与 4 维打分
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickBlogger((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>{showQuickBlogger ? '收起' : '快速新增博主'}</span>
                    </button>
                  </div>

                  {showQuickBlogger && (
                    <div className="rounded-xl bg-black/30 p-3 border border-white/8 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newBloggerName}
                          onChange={(e) => setNewBloggerName(e.target.value)}
                          placeholder="博主昵称 *"
                          className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100"
                        />
                        <input
                          type="text"
                          value={newBloggerSpecialty}
                          onChange={(e) => setNewBloggerSpecialty(e.target.value)}
                          placeholder="擅长城市/方向"
                          className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          {BLOGGER_EMOJI_PRESETS.slice(0, 6).map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => setNewBloggerEmoji(em)}
                              className={`h-6 w-6 rounded-md text-xs cursor-pointer ${
                                newBloggerEmoji === em
                                  ? 'bg-amber-500 text-zinc-950'
                                  : 'bg-white/8'
                              }`}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleCreateBlogger}
                          className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-zinc-950 cursor-pointer"
                        >
                          添加
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        博主 *
                      </label>
                      <select
                        value={bloggerId}
                        onChange={(e) => setBloggerId(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                      >
                        {bloggers.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        推荐结论
                      </label>
                      <select
                        value={stance}
                        onChange={(e) => {
                          const next = e.target.value as VideoStance;
                          setStance(next);
                          if (next === 'avoid') {
                            setRatings((prev) => ({
                              ...prev,
                              overall: { ...prev.overall, score: 2 },
                            }));
                          }
                        }}
                        className="w-full rounded-xl border border-white/10 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                      >
                        <option value="must_go">强烈推荐</option>
                        <option value="worth_try">值得去吃</option>
                        <option value="backup">顺路备选</option>
                        <option value="avoid">⚠️ 避雷慎入</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        探店性质
                      </label>
                      <select
                        value={reviewNature}
                        onChange={(e) =>
                          setReviewNature(e.target.value as ReviewNature)
                        }
                        className="w-full rounded-xl border border-white/10 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                      >
                        {(Object.keys(REVIEW_NATURE_META) as ReviewNature[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              {REVIEW_NATURE_META[k].label}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </div>

                  {stance === 'avoid' && (
                    <div>
                      <label className="block text-[11px] text-red-300 mb-1">
                        避雷原因摘要
                      </label>
                      <input
                        type="text"
                        value={avoidReason}
                        onChange={(e) => setAvoidReason(e.target.value)}
                        placeholder="例：预制菜感明显 / 价格虚高不值"
                        className="w-full rounded-xl border border-red-500/35 bg-red-950/25 px-3 py-2 text-xs text-red-100"
                      />
                    </div>
                  )}

                  {/* 4-Dimension Rating Editor */}
                  <div className="space-y-2 rounded-xl bg-black/25 p-3 border border-white/6">
                    <div className="text-[11px] font-medium text-zinc-300">
                      4 维分开打星（点同一颗星可切半星，不提可点「未提及」）
                    </div>
                    {DIM_ORDER.map((dim) => {
                      const val = ratings[dim];
                      return (
                        <div
                          key={dim}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1 border-b border-white/5 last:border-b-0"
                        >
                          <div className="flex items-center justify-between sm:justify-start gap-3">
                            <span className="w-16 text-xs text-zinc-300">
                              {RATING_DIM_META[dim].label}
                            </span>
                            <StarRatingRow
                              score={val.score}
                              interactive
                              onChange={(s) =>
                                setRatings((prev) => ({
                                  ...prev,
                                  [dim]: { ...prev[dim], score: s },
                                }))
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setRatings((prev) => ({
                                  ...prev,
                                  [dim]: { ...prev[dim], score: null },
                                }))
                              }
                              className={`text-[10px] rounded px-1.5 py-0.5 cursor-pointer ${
                                val.score === null
                                  ? 'bg-white/15 text-zinc-200'
                                  : 'text-zinc-500 hover:text-zinc-300'
                              }`}
                            >
                              未提及
                            </button>
                          </div>
                          <input
                            type="text"
                            value={val.reason ?? ''}
                            onChange={(e) =>
                              setRatings((prev) => ({
                                ...prev,
                                [dim]: { ...prev[dim], reason: e.target.value },
                              }))
                            }
                            placeholder="简短打分依据（选填）"
                            className="sm:w-44 rounded-lg border border-white/8 bg-black/35 px-2 py-1 text-[11px] text-zinc-200"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      视频标题 *
                    </label>
                    <input
                      type="text"
                      value={videoTitle}
                      onChange={(e) => setVideoTitle(e.target.value)}
                      placeholder="例：静安老弄堂本帮馆子实测"
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1 flex items-center gap-1">
                      <Link2 className="h-3 w-3" />
                      抖音视频链接
                    </label>
                    <input
                      type="url"
                      value={douyinUrl}
                      onChange={(e) => setDouyinUrl(e.target.value)}
                      placeholder="https://www.douyin.com/video/..."
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        核心评价摘录
                      </label>
                      <input
                        type="text"
                        value={highlightQuote}
                        onChange={(e) => setHighlightQuote(e.target.value)}
                        placeholder="视频核心夸赞或观点..."
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        避坑 / 缺点备注
                      </label>
                      <input
                        type="text"
                        value={warningNote}
                        onChange={(e) => setWarningNote(e.target.value)}
                        placeholder="选填"
                        className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              {formError && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/15 px-3.5 py-2 text-xs text-red-200">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-white/12 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/8 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {entryMode === 'edit'
                      ? '保存修改'
                      : entryMode === 'append'
                        ? '添加到该店'
                        : '保存并显示'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateBlogger}
                className="rounded-2xl border border-white/8 bg-white/4 p-4 space-y-3"
              >
                <div className="text-xs font-semibold text-white">
                  新增关注的抖音博主
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={newBloggerName}
                    onChange={(e) => setNewBloggerName(e.target.value)}
                    placeholder="博主昵称 *"
                    className="rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    value={newBloggerHandle}
                    onChange={(e) => setNewBloggerHandle(e.target.value)}
                    placeholder="抖音号（选填）"
                    className="rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    value={newBloggerSpecialty}
                    onChange={(e) => setNewBloggerSpecialty(e.target.value)}
                    placeholder="擅长方向（如上海小吃）"
                    className="rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newBloggerContributorName}
                    onChange={(e) => setNewBloggerContributorName(e.target.value)}
                    placeholder="贡献者昵称（选填，悬停小角标可见）"
                    className="rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100"
                  />
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[11px] text-zinc-400 mr-1">角标:</span>
                    {CONTRIBUTOR_EMOJI_PRESETS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setNewBloggerContributorEmoji(em)}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer transition ${
                          newBloggerContributorEmoji === em
                            ? 'bg-amber-500 ring-1 ring-white/50'
                            : 'bg-white/6 hover:bg-white/12'
                        }`}
                      >
                        <AppleEmoji emoji={em} size={14} />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {BLOGGER_EMOJI_PRESETS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setNewBloggerEmoji(em)}
                          className={`flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer transition ${
                            newBloggerEmoji === em
                              ? 'bg-amber-500 text-zinc-950'
                              : 'bg-white/6 hover:bg-white/12'
                          }`}
                        >
                          <AppleEmoji emoji={em} size={15} />
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
                      {BLOGGER_COLOR_PRESETS.map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => setNewBloggerColor(col)}
                          className={`h-4 w-4 rounded-full cursor-pointer transition ${
                            newBloggerColor === col
                              ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900'
                              : ''
                          }`}
                          style={{ backgroundColor: col }}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!newBloggerName.trim()}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-40 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>加入关注</span>
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-[11px] text-zinc-400">
                可点右侧「编辑贡献者」在本机实时预览小角标；确认后告诉我即可写入集中配置并发布让全网好友看见。
              </div>

              <div className="space-y-2">
                {bloggers.map((b) => {
                  const videoCount = places.reduce(
                    (acc, p) =>
                      acc + p.videos.filter((v) => v.bloggerId === b.id).length,
                    0
                  );
                  const isEditingContrib = editingContributorId === b.id;
                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-white/8 bg-white/4 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                            style={{ backgroundColor: `${b.avatarColor}38` }}
                          >
                            <AppleEmoji emoji={b.avatarEmoji} size={18} />
                            {b.contributor && (
                              <span
                                title={`由 ${b.contributor.name} 推荐贡献`}
                                className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white/25 bg-zinc-950/90 shadow-sm"
                              >
                                <AppleEmoji emoji={b.contributor.emoji} size={10} />
                              </span>
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-white">
                                {b.name}
                              </span>
                              <span className="text-[11px] text-zinc-500">
                                {b.handle}
                              </span>
                              {b.contributor && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2 py-0.5 text-[10px] text-zinc-300">
                                  <AppleEmoji emoji={b.contributor.emoji} size={10} />
                                  <span>{b.contributor.name} 贡献</span>
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-zinc-400 truncate">
                              {b.specialty} · 已收录 {videoCount} 条视频
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingContrib) {
                                setEditingContributorId(null);
                              } else {
                                setEditingContributorId(b.id);
                                setContribNameDraft(b.contributor?.name ?? '');
                                setContribEmojiDraft(
                                  b.contributor?.emoji ?? CONTRIBUTOR_EMOJI_PRESETS[0]
                                );
                              }
                            }}
                            className="rounded-full border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/12 hover:text-white transition cursor-pointer"
                          >
                            {isEditingContrib ? '收起' : '编辑贡献者'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBlogger(b.id)}
                            disabled={bloggers.length <= 1}
                            title={
                              bloggers.length <= 1
                                ? '至少保留一位博主'
                                : '移除'
                            }
                            className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/15 hover:text-red-300 disabled:opacity-25 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {isEditingContrib && (
                        <div className="rounded-xl border border-white/10 bg-black/30 p-2.5 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={contribNameDraft}
                              onChange={(e) => setContribNameDraft(e.target.value)}
                              placeholder="输入贡献者名字（留空即清除角标）"
                              className="flex-1 min-w-[160px] rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-zinc-100"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = contribNameDraft.trim();
                                onSaveBlogger({
                                  ...b,
                                  contributor: trimmed
                                    ? { name: trimmed, emoji: contribEmojiDraft }
                                    : undefined,
                                });
                                setEditingContributorId(null);
                              }}
                              className="rounded-full bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400 cursor-pointer"
                            >
                              保存角标
                            </button>
                            {b.contributor && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSaveBlogger({
                                    ...b,
                                    contributor: undefined,
                                  });
                                  setEditingContributorId(null);
                                }}
                                className="rounded-full border border-white/12 px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-red-300 cursor-pointer"
                              >
                                清除
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-[11px] text-zinc-400 mr-1">
                              选择小图标:
                            </span>
                            {CONTRIBUTOR_EMOJI_PRESETS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => setContribEmojiDraft(em)}
                                className={`flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer transition ${
                                  contribEmojiDraft === em
                                    ? 'bg-amber-500 ring-1 ring-white/50'
                                    : 'bg-white/6 hover:bg-white/12'
                                }`}
                              >
                                <AppleEmoji emoji={em} size={14} />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
