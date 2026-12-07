import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddPlaceModal, type AddModalInitialMode } from './components/AddPlaceModal';
import { DataStudioModal } from './components/DataStudioModal';
import { MapCanvas } from './components/MapCanvas';
import { PlaceDetailDrawer } from './components/PlaceDetailDrawer';
import { SidebarPanel } from './components/SidebarPanel';
import { TopBloggerBar } from './components/TopBloggerBar';
import { CITY_PRESETS } from './data/seedData';
import {
  loadDataset,
  loadNickname,
  loadTileProvider,
  resetDataset,
  saveDataset,
  saveNickname,
  saveTileProvider,
} from './services/storage';
import type {
  AppDataset,
  Blogger,
  BloggerRatings,
  FilterState,
  MapTileProvider,
  Place,
  VideoRecommendation,
  VisitStatus,
} from './types';
import { computePlaceSummary } from './utils/ratings';

const INITIAL_FILTERS: FilterState = {
  searchQuery: '',
  city: '全部',
  district: '全部',
  selectedBloggerIds: [],
  categories: [],
  visitStatus: 'all',
  timeSlots: [],
  priceTier: 'all',
  sortBy: 'overall',
  showAvoidOnMap: true,
};

export function App() {
  const [dataset, setDataset] = useState<AppDataset>(() => loadDataset());
  const [nickname, setNickname] = useState<string>(() => loadNickname());
  const [tileProvider, setTileProvider] = useState<MapTileProvider>(() =>
    loadTileProvider()
  );

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [hoveredPlaceId, setHoveredPlaceId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const [flyTarget, setFlyTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    seq: number;
  } | null>(null);
  const flySeqRef = useRef(0);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalMode, setAddModalMode] = useState<AddModalInitialMode>({
    kind: 'new_place',
  });
  const [isDataModalOpen, setIsDataModalOpen] = useState(false);
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [topBarHeight, setTopBarHeight] = useState(38);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  useEffect(() => {
    saveDataset(dataset);
  }, [dataset]);

  useEffect(() => {
    saveNickname(nickname);
  }, [nickname]);

  useEffect(() => {
    saveTileProvider(tileProvider);
  }, [tileProvider]);

  const bloggerMap = useMemo(
    () => new Map(dataset.bloggers.map((b) => [b.id, b])),
    [dataset.bloggers]
  );

  const { availableCities, cityCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of dataset.places) {
      if (p.city) {
        counts.set(p.city, (counts.get(p.city) ?? 0) + 1);
      }
    }
    const others = Array.from(counts.keys())
      .filter((c) => c !== '上海')
      .sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
    const ordered = counts.has('上海') ? ['上海', ...others] : others;
    return {
      availableCities: ['全部', ...ordered],
      cityCounts: counts,
    };
  }, [dataset.places]);

  const mergedCount = useMemo(
    () =>
      dataset.places.filter(
        (p) => computePlaceSummary(p).uniqueBloggerCount >= 2
      ).length,
    [dataset.places]
  );

  const availableDistricts = useMemo(() => {
    const set = new Set<string>();
    for (const p of dataset.places) {
      if (filters.city !== '全部' && p.city !== filters.city) continue;
      if (p.district) set.add(p.district);
    }
    return ['全部', ...Array.from(set)];
  }, [dataset.places, filters.city]);

  const avoidCount = useMemo(
    () => dataset.places.filter((p) => computePlaceSummary(p).isAvoid).length,
    [dataset.places]
  );

  const filteredPlaces = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();

    const list = dataset.places.filter((place) => {
      const summary = computePlaceSummary(place);

      if (
        !filters.showAvoidOnMap &&
        summary.isAvoid &&
        filters.visitStatus !== 'avoid'
      ) {
        return false;
      }

      if (filters.city !== '全部' && place.city !== filters.city) {
        return false;
      }

      if (filters.district !== '全部' && place.district !== filters.district) {
        return false;
      }

      if (filters.selectedBloggerIds.length > 0) {
        const hasMatch = place.videos.some((v) =>
          filters.selectedBloggerIds.includes(v.bloggerId)
        );
        if (!hasMatch) return false;
      }

      if (
        filters.categories.length > 0 &&
        !filters.categories.includes(place.category)
      ) {
        return false;
      }

      if (filters.visitStatus === 'must_go') {
        if (!summary.hasMustGo || summary.isAvoid) return false;
      } else if (filters.visitStatus === 'avoid') {
        if (!summary.isAvoid && !summary.isControversial) return false;
      } else if (filters.visitStatus === 'consensus') {
        if (summary.uniqueBloggerCount < 2) return false;
      } else if (
        filters.visitStatus !== 'all' &&
        place.visitStatus !== filters.visitStatus
      ) {
        return false;
      }

      if (filters.timeSlots.length > 0) {
        const hasSlot = place.timeSlots.some((s) =>
          filters.timeSlots.includes(s)
        );
        if (!hasSlot) return false;
      }

      if (filters.priceTier === 'budget' && place.avgPrice > 50) return false;
      if (
        filters.priceTier === 'mid' &&
        (place.avgPrice < 50 || place.avgPrice > 150)
      ) {
        return false;
      }
      if (filters.priceTier === 'splurge' && place.avgPrice <= 150) return false;

      if (q) {
        const bloggerNames = place.videos
          .map((v) => bloggerMap.get(v.bloggerId)?.name ?? '')
          .join(' ');
        const haystack = [
          place.name,
          place.city,
          place.district,
          place.subArea ?? '',
          place.address ?? '',
          place.mustOrder.join(' '),
          place.avoidReason ?? '',
          place.videos
            .map((v) => `${v.title} ${v.highlightQuote} ${v.warningNote ?? ''}`)
            .join(' '),
          bloggerNames,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      const sa = computePlaceSummary(a);
      const sb = computePlaceSummary(b);

      if (filters.sortBy === 'overall') {
        const diff =
          (sb.avgRatings.overall ?? -1) - (sa.avgRatings.overall ?? -1);
        if (diff !== 0) return diff;
        return b.friendVotes - a.friendVotes;
      }
      if (filters.sortBy === 'dishes') {
        return (sb.avgRatings.dishes ?? -1) - (sa.avgRatings.dishes ?? -1);
      }
      if (filters.sortBy === 'value') {
        return (sb.avgRatings.value ?? -1) - (sa.avgRatings.value ?? -1);
      }
      if (filters.sortBy === 'experience') {
        return (
          (sb.avgRatings.experience ?? -1) - (sa.avgRatings.experience ?? -1)
        );
      }
      if (filters.sortBy === 'price_asc') {
        return a.avgPrice - b.avgPrice;
      }
      const dateA = a.videos[0]?.publishedAt ?? a.createdAt;
      const dateB = b.videos[0]?.publishedAt ?? b.createdAt;
      return dateB.localeCompare(dateA);
    });

    return list;
  }, [dataset.places, filters, bloggerMap]);

  const selectedPlace = useMemo(
    () => dataset.places.find((p) => p.id === selectedPlaceId) ?? null,
    [dataset.places, selectedPlaceId]
  );

  const triggerFlyTo = useCallback((lat: number, lng: number, zoom: number) => {
    flySeqRef.current += 1;
    setFlyTarget({ lat, lng, zoom, seq: flySeqRef.current });
  }, []);

  const handleSelectCity = useCallback(
    (city: string) => {
      setFilters((prev) => ({ ...prev, city, district: '全部' }));
      const preset = CITY_PRESETS.find((c) => c.name === city);
      if (preset) {
        triggerFlyTo(preset.lat, preset.lng, preset.zoom);
        return;
      }
      const cityPlaces = dataset.places.filter((p) => p.city === city);
      if (cityPlaces.length > 0) {
        const avgLat =
          cityPlaces.reduce((s, p) => s + p.lat, 0) / cityPlaces.length;
        const avgLng =
          cityPlaces.reduce((s, p) => s + p.lng, 0) / cityPlaces.length;
        triggerFlyTo(avgLat, avgLng, 12);
      }
    },
    [dataset.places, triggerFlyTo]
  );

  const handleSelectPlace = useCallback(
    (placeId: string) => {
      setSelectedPlaceId(placeId);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
      const place = dataset.places.find((p) => p.id === placeId);
      if (place) {
        triggerFlyTo(place.lat, place.lng, 15);
      }
    },
    [dataset.places, triggerFlyTo]
  );

  const handleUpdateStatus = (placeId: string, status: VisitStatus) => {
    const today = new Date().toISOString().slice(0, 10);
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) =>
        p.id === placeId ? { ...p, visitStatus: status, updatedAt: today } : p
      ),
    }));
    const label =
      status === 'wishlist'
        ? '已加入「想去」❤️'
        : status === 'visited'
          ? '已标记「已拔草」✅'
          : '已取消标记';
    showToast(label);
  };

  const handleToggleVote = (placeId: string) => {
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) => {
        if (p.id !== placeId) return p;
        const voted = !p.votedByMe;
        return {
          ...p,
          votedByMe: voted,
          friendVotes: Math.max(0, p.friendVotes + (voted ? 1 : -1)),
        };
      }),
    }));
  };

  const handleUpdateVideoRatings = (
    placeId: string,
    videoId: string,
    ratings: BloggerRatings
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) =>
        p.id === placeId
          ? {
              ...p,
              videos: p.videos.map((v) =>
                v.id === videoId ? { ...v, ratings } : v
              ),
              updatedAt: today,
            }
          : p
      ),
    }));
  };

  const handleAddNote = (
    placeId: string,
    payload: { authorName: string; content: string; tags: string[] }
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) =>
        p.id === placeId
          ? {
              ...p,
              notes: [
                {
                  id: `note-${Date.now()}`,
                  authorName: payload.authorName,
                  content: payload.content,
                  tags: payload.tags,
                  createdAt: today,
                },
                ...p.notes,
              ],
              updatedAt: today,
            }
          : p
      ),
    }));
    showToast('已发布旅伴记录');
  };

  const handleDeleteNote = (placeId: string, noteId: string) => {
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) =>
        p.id === placeId
          ? { ...p, notes: p.notes.filter((n) => n.id !== noteId) }
          : p
      ),
    }));
  };

  const handleSaveNewPlace = (place: Place) => {
    setDataset((prev) => ({
      ...prev,
      places: [place, ...prev.places],
    }));
    setSelectedPlaceId(place.id);
    setFilters((prev) => ({
      ...prev,
      city: prev.city === '全部' || prev.city === place.city ? prev.city : place.city,
      district: '全部',
    }));
    triggerFlyTo(place.lat, place.lng, 15);
    showToast(`已收录「${place.name}」`);
  };

  const handleUpdatePlace = (updated: Place) => {
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) => (p.id === updated.id ? updated : p)),
    }));
    triggerFlyTo(updated.lat, updated.lng, 15);
    showToast(`已更新「${updated.name}」`);
  };

  const handleAppendVideo = (placeId: string, video: VideoRecommendation) => {
    const today = new Date().toISOString().slice(0, 10);
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) =>
        p.id === placeId
          ? { ...p, videos: [video, ...p.videos], updatedAt: today }
          : p
      ),
    }));
    setSelectedPlaceId(placeId);
    showToast('已将该条视频归集到店铺');
  };

  const handleDeletePlace = (placeId: string) => {
    setDataset((prev) => ({
      ...prev,
      places: prev.places.filter((p) => p.id !== placeId),
    }));
    if (selectedPlaceId === placeId) {
      setSelectedPlaceId(null);
    }
    showToast('已删除该点位');
  };

  const handleSaveBlogger = (blogger: Blogger) => {
    const exists = dataset.bloggers.some((b) => b.id === blogger.id);
    setDataset((prev) => ({
      ...prev,
      bloggers: exists
        ? prev.bloggers.map((b) => (b.id === blogger.id ? blogger : b))
        : [...prev.bloggers, blogger],
    }));
    showToast(exists ? `已更新「${blogger.name}」` : `已关注「${blogger.name}」`);
  };

  const handleDeleteBlogger = (bloggerId: string) => {
    setDataset((prev) => ({
      ...prev,
      bloggers: prev.bloggers.filter((b) => b.id !== bloggerId),
    }));
    setFilters((prev) => ({
      ...prev,
      selectedBloggerIds: prev.selectedBloggerIds.filter(
        (id) => id !== bloggerId
      ),
    }));
    showToast('已移除博主');
  };

  const handleCopyAddress = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制到剪贴板');
    } catch {
      showToast(text);
    }
  };

  return (
    <div className="relative h-screen h-[100dvh] w-screen overflow-hidden bg-[#141518]">
      <MapCanvas
        places={filteredPlaces}
        allPlacesCount={dataset.places.length}
        avoidCount={avoidCount}
        selectedPlaceId={selectedPlaceId}
        hoveredPlaceId={hoveredPlaceId}
        tileProvider={tileProvider}
        showAvoidOnMap={filters.showAvoidOnMap}
        isSidebarOpen={isSidebarOpen}
        topLeftSlot={
          <TopBloggerBar
            bloggers={dataset.bloggers}
            allPlaces={dataset.places}
            mergedCount={mergedCount}
            selectedBloggerIds={filters.selectedBloggerIds}
            visitStatus={filters.visitStatus}
            onChangeFilters={(patch) =>
              setFilters((prev) => ({ ...prev, ...patch }))
            }
            onOpenBloggerManager={() => {
              setAddModalMode({ kind: 'manage_bloggers' });
              setIsAddModalOpen(true);
            }}
          />
        }
        flyTarget={flyTarget}
        isPickingLocation={isPickingLocation}
        onSelectPlace={handleSelectPlace}
        onPickLocation={(lat, lng) => {
          setPickedCoords({ lat, lng });
          setIsPickingLocation(false);
          setIsAddModalOpen(true);
          showToast(`已拾取坐标 (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }}
        onCancelPickLocation={() => {
          setIsPickingLocation(false);
          setIsAddModalOpen(true);
        }}
        onChangeTileProvider={setTileProvider}
        onToggleShowAvoid={() =>
          setFilters((prev) => ({
            ...prev,
            showAvoidOnMap: !prev.showAvoidOnMap,
          }))
        }
        onOpenAddModal={() => {
          setAddModalMode({ kind: 'new_place' });
          setIsAddModalOpen(true);
        }}
        onOpenDataModal={() => setIsDataModalOpen(true)}
        onTopBarHeightChange={setTopBarHeight}
      />

      <SidebarPanel
        places={filteredPlaces}
        allPlacesCount={dataset.places.length}
        availableCities={availableCities}
        cityCounts={cityCounts}
        availableDistricts={availableDistricts}
        filters={filters}
        selectedPlaceId={selectedPlaceId}
        isOpen={isSidebarOpen}
        onToggleOpen={() =>
          setIsSidebarOpen((prev) => {
            const next = !prev;
            if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
              setSelectedPlaceId(null);
            }
            return next;
          })
        }
        onChangeFilters={(patch) =>
          setFilters((prev) => ({ ...prev, ...patch }))
        }
        onSelectCity={handleSelectCity}
        onResetFilters={() => {
          setFilters(INITIAL_FILTERS);
          const allPreset = CITY_PRESETS[0];
          triggerFlyTo(allPreset.lat, allPreset.lng, allPreset.zoom);
        }}
        onSelectPlace={handleSelectPlace}
        onHoverPlace={setHoveredPlaceId}
      />

      {selectedPlace && (
        <PlaceDetailDrawer
          place={selectedPlace}
          bloggers={dataset.bloggers}
          nickname={nickname}
          onChangeNickname={setNickname}
          onClose={() => setSelectedPlaceId(null)}
          onUpdateStatus={handleUpdateStatus}
          onToggleVote={handleToggleVote}
          onUpdateVideoRatings={handleUpdateVideoRatings}
          onAddNote={handleAddNote}
          onDeleteNote={handleDeleteNote}
          onEditPlace={(place) => {
            setAddModalMode({ kind: 'edit_place', place });
            setIsAddModalOpen(true);
          }}
          onAddVideoToPlace={(placeId) => {
            setAddModalMode({ kind: 'add_video', placeId });
            setIsAddModalOpen(true);
          }}
          onDeletePlace={handleDeletePlace}
          onCopyAddress={handleCopyAddress}
          topOffset={topBarHeight + 24}
        />
      )}

      <AddPlaceModal
        isOpen={isAddModalOpen && !isPickingLocation}
        initialMode={addModalMode}
        bloggers={dataset.bloggers}
        places={dataset.places}
        pickedCoords={pickedCoords}
        onConsumePickedCoords={() => setPickedCoords(null)}
        onRequestPickOnMap={() => setIsPickingLocation(true)}
        onClose={() => setIsAddModalOpen(false)}
        onSaveNewPlace={handleSaveNewPlace}
        onUpdatePlace={handleUpdatePlace}
        onAppendVideo={handleAppendVideo}
        onSaveBlogger={handleSaveBlogger}
        onDeleteBlogger={handleDeleteBlogger}
      />

      <DataStudioModal
        isOpen={isDataModalOpen}
        dataset={dataset}
        onClose={() => setIsDataModalOpen(false)}
        onApplyDataset={(next, msg) => {
          setDataset(next);
          setSelectedPlaceId(null);
          showToast(msg);
        }}
        onResetToSeed={() => {
          const seed = resetDataset();
          setDataset(seed);
          setSelectedPlaceId(null);
          setFilters(INITIAL_FILTERS);
          const allPreset = CITY_PRESETS[0];
          triggerFlyTo(allPreset.lat, allPreset.lng, allPreset.zoom);
          showToast('已恢复初始数据');
        }}
      />

      {toast && (
        <div className="pointer-events-none apple-glass fixed bottom-6 left-1/2 z-[1300] -translate-x-1/2 rounded-full px-5 py-2.5 text-xs font-medium text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
