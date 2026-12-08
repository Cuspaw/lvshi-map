import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddPlaceModal, type AddModalInitialMode } from './components/AddPlaceModal';
import {
  AddToHomeScreenBanner,
  AddToHomeScreenModal,
  useAddToHomeScreen,
} from './components/AddToHomeScreenTips';
import { DataStudioModal } from './components/DataStudioModal';
import { MapCanvas } from './components/MapCanvas';
import { PlaceDetailDrawer } from './components/PlaceDetailDrawer';
import {
  RoutePlannerDrawer,
  type RouteSheetMode,
} from './components/RoutePlannerDrawer';
import { SidebarPanel } from './components/SidebarPanel';
import { TopBloggerBar } from './components/TopBloggerBar';
import { CITY_PRESETS, SYNC_META } from './data/seedData';
import {
  deleteCloudNote,
  fetchCloudSnapshot,
  getClientId,
  isCloudSyncEnabled,
  publishCloudNote,
  toggleCloudVote,
} from './services/cloudSync';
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
import {
  buildDayPlan,
  generateCityRoutePlan,
  haversineKm,
  type RouteDayPlan,
  type RouteDaysOption,
  type RoutePartyOption,
  type RouteSourceMode,
} from './utils/routePlanner';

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
  recentOnly: false,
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
  const [fitBoundsTarget, setFitBoundsTarget] = useState<{
    points: [number, number][];
    seq: number;
  } | null>(null);
  const fitBoundsSeqRef = useRef(0);

  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [isLocating, setIsLocating] = useState(false);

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

  // Route planner state (A+B multi-day city itinerary, decoupled from sheet open state)
  const [hasActiveRoute, setHasActiveRoute] = useState(false);
  const [routeSheetMode, setRouteSheetMode] =
    useState<RouteSheetMode>('collapsed');
  const [routeCity, setRouteCity] = useState('上海');
  const [routeDays, setRouteDays] = useState<RouteDaysOption>(1);
  const a2hs = useAddToHomeScreen();
  const [routeParty, setRouteParty] = useState<RoutePartyOption>('any');
  const [routeSourceMode, setRouteSourceMode] =
    useState<RouteSourceMode>('city_top');
  const [routeDayPlans, setRouteDayPlans] = useState<RouteDayPlan[]>([]);
  const [activeRouteDayIndex, setActiveRouteDayIndex] = useState(1);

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

  // Pull shared cloud notes & votes when Supabase is configured
  useEffect(() => {
    if (!isCloudSyncEnabled()) return;
    let cancelled = false;
    fetchCloudSnapshot()
      .then((snap) => {
        if (cancelled) return;
        setDataset((prev) => ({
          ...prev,
          places: prev.places.map((p) => {
            const cloudNotes = snap.notesByPlace.get(p.id) ?? [];
            const cloudVote = snap.votesByPlace.get(p.id);
            const cloudIds = new Set(cloudNotes.map((n) => n.id));
            const mergedNotes = [
              ...cloudNotes,
              ...p.notes.filter((n) => !cloudIds.has(n.id)),
            ];
            return {
              ...p,
              notes: mergedNotes,
              ...(cloudVote
                ? {
                    friendVotes: Math.max(cloudVote.count, cloudVote.votedByMe ? 1 : 0),
                    votedByMe: cloudVote.votedByMe,
                  }
                : {}),
            };
          }),
        }));
      })
      .catch(() => {
        // Keep cached local dataset silently if offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const recentCutoffDate = useMemo(() => {
    const base = new Date(`${SYNC_META.lastSyncAt}T00:00:00Z`);
    if (Number.isNaN(base.getTime())) return '';
    return new Date(base.getTime() - 7 * 86400 * 1000).toISOString().slice(0, 10);
  }, []);

  const recentPlacesCount = useMemo(() => {
    if (!recentCutoffDate) return 0;
    return dataset.places.filter(
      (p) =>
        p.createdAt >= recentCutoffDate ||
        p.videos.some((v) => v.publishedAt >= recentCutoffDate)
    ).length;
  }, [dataset.places, recentCutoffDate]);

  const filteredPlaces = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();

    const list = dataset.places.filter((place) => {
      const summary = computePlaceSummary(place);

      if (filters.recentOnly && recentCutoffDate) {
        const isRecent =
          place.createdAt >= recentCutoffDate ||
          place.videos.some((v) => v.publishedAt >= recentCutoffDate);
        if (!isRecent) return false;
      }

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
      if (filters.sortBy === 'distance' && userLocation) {
        return (
          haversineKm(userLocation.lat, userLocation.lng, a.lat, a.lng) -
          haversineKm(userLocation.lat, userLocation.lng, b.lat, b.lng)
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
  }, [dataset.places, filters, bloggerMap, userLocation, recentCutoffDate]);

  const filteredPlacesRef = useRef(filteredPlaces);
  filteredPlacesRef.current = filteredPlaces;

  const selectedPlace = useMemo(
    () => dataset.places.find((p) => p.id === selectedPlaceId) ?? null,
    [dataset.places, selectedPlaceId]
  );

  // Close stale detail drawer whenever filters exclude the currently open place
  useEffect(() => {
    if (selectedPlaceId && !filteredPlaces.some((p) => p.id === selectedPlaceId)) {
      setSelectedPlaceId(null);
    }
  }, [filteredPlaces, selectedPlaceId]);

  // Debounced auto-fit map when search query narrows down results outside viewport
  useEffect(() => {
    const q = filters.searchQuery.trim();
    if (!q) return;
    const timer = window.setTimeout(() => {
      const current = filteredPlacesRef.current;
      if (current.length === 0) return;
      fitBoundsSeqRef.current += 1;
      setFitBoundsTarget({
        points: current.slice(0, 40).map((p) => [p.lat, p.lng]),
        seq: fitBoundsSeqRef.current,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [filters.searchQuery]);

  const triggerFlyTo = useCallback((lat: number, lng: number, zoom: number) => {
    flySeqRef.current += 1;
    setFlyTarget({ lat, lng, zoom, seq: flySeqRef.current });
  }, []);

  const requestUserLocation = useCallback(
    (switchToDistance = true) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        showToast('当前浏览器不支持定位，可手动选城市查看');
        return;
      }
      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setUserLocation(coords);
          setIsLocating(false);
          if (switchToDistance) {
            setFilters((prev) => ({
              ...prev,
              city: '全部',
              district: '全部',
              sortBy: 'distance',
            }));
          }
          triggerFlyTo(coords.lat, coords.lng, 13);
          showToast('已定位，按离你最近排序（位置仅在本机计算）');
        },
        () => {
          setIsLocating(false);
          showToast('未获取定位权限，可手动选城市或拖动地图查看');
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    },
    [showToast, triggerFlyTo]
  );

  const handleSelectCity = useCallback(
    (city: string) => {
      setFilters((prev) => ({
        ...prev,
        city,
        district: '全部',
        searchQuery: '',
      }));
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
      if (hasActiveRoute) {
        setRouteSheetMode('collapsed');
      }
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
      const place = dataset.places.find((p) => p.id === placeId);
      if (place) {
        triggerFlyTo(place.lat, place.lng, 15);
      }
    },
    [dataset.places, hasActiveRoute, triggerFlyTo]
  );

  const routeEligibleCities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of dataset.places) {
      if (!p.city || p.businessStatus === 'closed') continue;
      if (computePlaceSummary(p).isAvoid) continue;
      counts.set(p.city, (counts.get(p.city) ?? 0) + 1);
    }
    return availableCities.filter((c) => c !== '全部' && (counts.get(c) ?? 0) >= 2);
  }, [dataset.places, availableCities]);

  const rebuildRoutePlan = useCallback(
    (
      targetCity: string,
      days: RouteDaysOption,
      party: RoutePartyOption,
      mode: RouteSourceMode
    ) => {
      const filteredIds = new Set(filteredPlaces.map((p) => p.id));
      const plan = generateCityRoutePlan(dataset.places, {
        city: targetCity,
        days,
        party,
        sourceMode: mode,
        filteredPlaceIds: filteredIds,
      });
      setRouteDayPlans(plan);
      setActiveRouteDayIndex(1);
    },
    [dataset.places, filteredPlaces]
  );

  const handleOpenRoutePlanner = useCallback(() => {
    const fallbackCity = routeEligibleCities[0] ?? '上海';
    const nextCity =
      filters.city !== '全部' && routeEligibleCities.includes(filters.city)
        ? filters.city
        : routeEligibleCities.includes(routeCity)
          ? routeCity
          : fallbackCity;
    setRouteCity(nextCity);
    rebuildRoutePlan(nextCity, routeDays, routeParty, routeSourceMode);
    setSelectedPlaceId(null);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
      setRouteSheetMode('peek');
    } else {
      setRouteSheetMode('expanded');
    }
    setHasActiveRoute(true);
  }, [
    filters.city,
    routeCity,
    routeDays,
    routeEligibleCities,
    routeParty,
    routeSourceMode,
    rebuildRoutePlan,
  ]);

  const activeRouteStops = useMemo(() => {
    if (!hasActiveRoute) return [];
    const activeDay =
      routeDayPlans.find((d) => d.dayIndex === activeRouteDayIndex) ??
      routeDayPlans[0];
    if (!activeDay) return [];
    return activeDay.stops.map((s) => ({
      place: s.place,
      order: s.order,
      color: activeDay.color,
    }));
  }, [hasActiveRoute, routeDayPlans, activeRouteDayIndex]);

  const handleUpdateStatus = (placeId: string, status: VisitStatus) => {
    const today = new Date().toISOString().slice(0, 10);
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) =>
        p.id === placeId ? { ...p, visitStatus: status, updatedAt: today } : p
      ),
    }));
    let firstBackupTip = '';
    if (status === 'wishlist' || status === 'visited') {
      try {
        if (!localStorage.getItem('lvshi_local_backup_tip_v1')) {
          localStorage.setItem('lvshi_local_backup_tip_v1', '1');
          firstBackupTip = '（保存在本机浏览器，可在「数据」导出备份）';
        }
      } catch {
        // ignore storage errors
      }
    }
    const label =
      status === 'wishlist'
        ? `已加入「想去」❤️${firstBackupTip}`
        : status === 'visited'
          ? `已标记「已拔草」✅${firstBackupTip}`
          : '已取消标记';
    showToast(label);
  };

  const handleToggleVote = (placeId: string) => {
    const target = dataset.places.find((p) => p.id === placeId);
    const nextVoted = !(target?.votedByMe ?? false);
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
    if (isCloudSyncEnabled()) {
      toggleCloudVote(placeId, nextVoted).catch(() => {
        showToast('投票云端同步失败，已暂存本机');
      });
    }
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
    const newNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorName: payload.authorName,
      content: payload.content,
      tags: payload.tags,
      createdAt: today,
      clientId: getClientId(),
      isCloud: isCloudSyncEnabled(),
    };
    setDataset((prev) => ({
      ...prev,
      places: prev.places.map((p) =>
        p.id === placeId
          ? {
              ...p,
              notes: [newNote, ...p.notes],
              updatedAt: today,
            }
          : p
      ),
    }));
    if (isCloudSyncEnabled()) {
      showToast('已发布并同步到云端 ☁️');
      publishCloudNote(placeId, newNote).catch(() => {
        showToast('云端发布失败，已保存在本机');
      });
    } else {
      showToast('已发布旅伴记录（本机存储）');
    }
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
    if (isCloudSyncEnabled()) {
      deleteCloudNote(noteId).catch(() => {});
    }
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
    <div className="fixed inset-0 h-full w-full overflow-hidden bg-[#141518]">
      <MapCanvas
        places={filteredPlaces}
        bloggers={dataset.bloggers}
        selectedBloggerIds={filters.selectedBloggerIds}
        allPlacesCount={dataset.places.length}
        avoidCount={avoidCount}
        selectedPlaceId={selectedPlaceId}
        hoveredPlaceId={hoveredPlaceId}
        tileProvider={tileProvider}
        showAvoidOnMap={filters.showAvoidOnMap}
        highlightAvoidPins={filters.visitStatus === 'avoid'}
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
        fitBoundsTarget={fitBoundsTarget}
        userLocation={userLocation}
        isLocating={isLocating}
        isPickingLocation={isPickingLocation}
        activeRouteStops={activeRouteStops}
        isRoutePlannerOpen={hasActiveRoute}
        routeSheetMode={routeSheetMode}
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
        onRequestLocation={() => requestUserLocation(true)}
        onOpenRoutePlanner={() => {
          if (!hasActiveRoute) {
            handleOpenRoutePlanner();
          } else if (routeSheetMode === 'collapsed') {
            setSelectedPlaceId(null);
            if (typeof window !== 'undefined' && window.innerWidth < 768) {
              setIsSidebarOpen(false);
              setRouteSheetMode('peek');
            } else {
              setRouteSheetMode('expanded');
            }
          } else {
            setRouteSheetMode('collapsed');
          }
        }}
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
        cityTotalCount={
          filters.city === '全部'
            ? dataset.places.length
            : (cityCounts.get(filters.city) ?? 0)
        }
        bloggers={dataset.bloggers}
        availableCities={availableCities}
        cityCounts={cityCounts}
        availableDistricts={availableDistricts}
        filters={filters}
        selectedPlaceId={selectedPlaceId}
        userLocation={userLocation}
        isLocating={isLocating}
        isOpen={isSidebarOpen}
        onToggleOpen={() =>
          setIsSidebarOpen((prev) => {
            const next = !prev;
            if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
              setSelectedPlaceId(null);
              if (hasActiveRoute) {
                setRouteSheetMode('collapsed');
              }
            }
            return next;
          })
        }
        onChangeFilters={(patch) => {
          if (patch.sortBy === 'distance' && !userLocation) {
            requestUserLocation(true);
            return;
          }
          setFilters((prev) => ({ ...prev, ...patch }));
        }}
        onSelectCity={handleSelectCity}
        onRequestLocation={() => requestUserLocation(true)}
        onResetFilters={() => {
          setFilters(INITIAL_FILTERS);
          const allPreset = CITY_PRESETS[0];
          triggerFlyTo(allPreset.lat, allPreset.lng, allPreset.zoom);
        }}
        onOpenRoutePlanner={handleOpenRoutePlanner}
        onSelectPlace={handleSelectPlace}
        onHoverPlace={setHoveredPlaceId}
        syncMeta={SYNC_META}
        recentPlacesCount={recentPlacesCount}
        showInstallEntry={!a2hs.isStandalone}
        onOpenInstallGuide={a2hs.openModal}
      />

      <RoutePlannerDrawer
        hasActiveRoute={hasActiveRoute}
        sheetMode={routeSheetMode}
        city={routeCity}
        availableCities={routeEligibleCities}
        allPlaces={dataset.places}
        days={routeDays}
        party={routeParty}
        sourceMode={routeSourceMode}
        dayPlans={routeDayPlans}
        activeDayIndex={activeRouteDayIndex}
        topOffset={topBarHeight + 24}
        onChangeCity={(nextCity) => {
          setRouteCity(nextCity);
          rebuildRoutePlan(nextCity, routeDays, routeParty, routeSourceMode);
        }}
        onChangeDays={(nextDays) => {
          setRouteDays(nextDays);
          rebuildRoutePlan(routeCity, nextDays, routeParty, routeSourceMode);
        }}
        onChangeParty={(nextParty) => {
          setRouteParty(nextParty);
          rebuildRoutePlan(routeCity, routeDays, nextParty, routeSourceMode);
        }}
        onChangeSourceMode={(nextMode) => {
          setRouteSourceMode(nextMode);
          rebuildRoutePlan(routeCity, routeDays, routeParty, nextMode);
        }}
        onSelectDay={setActiveRouteDayIndex}
        onRegenerate={() =>
          rebuildRoutePlan(routeCity, routeDays, routeParty, routeSourceMode)
        }
        onReoptimizeActiveDay={() => {
          setRouteDayPlans((prev) =>
            prev.map((d) =>
              d.dayIndex === activeRouteDayIndex
                ? buildDayPlan(
                    d.dayIndex,
                    d.stops.map((s) => s.place),
                    routeParty,
                    routeDays,
                    true
                  )
                : d
            )
          );
          showToast('已按当前选中店铺重新排列最顺路顺序');
        }}
        onMoveStop={(dayIndex, stopIdx, dir) => {
          setRouteDayPlans((prev) =>
            prev.map((d) => {
              if (d.dayIndex !== dayIndex) return d;
              const arr = d.stops.map((s) => s.place);
              const nextIdx = stopIdx + dir;
              if (nextIdx < 0 || nextIdx >= arr.length) return d;
              [arr[stopIdx], arr[nextIdx]] = [arr[nextIdx], arr[stopIdx]];
              return buildDayPlan(d.dayIndex, arr, routeParty, routeDays, false);
            })
          );
        }}
        onRemoveStop={(dayIndex, placeId) => {
          setRouteDayPlans((prev) =>
            prev.map((d) => {
              if (d.dayIndex !== dayIndex) return d;
              const arr = d.stops
                .map((s) => s.place)
                .filter((p) => p.id !== placeId);
              return buildDayPlan(d.dayIndex, arr, routeParty, routeDays, false);
            })
          );
        }}
        onSwapStop={(dayIndex, placeId) => {
          const used = new Set<string>();
          for (const d of routeDayPlans) {
            for (const s of d.stops) used.add(s.place.id);
          }
          const replacement = dataset.places.find(
            (p) =>
              p.city === routeCity &&
              !used.has(p.id) &&
              p.businessStatus !== 'closed' &&
              !computePlaceSummary(p).isAvoid
          );
          if (!replacement) {
            showToast(`${routeCity} 暂无更多未排期店铺可替换`);
            return;
          }
          setRouteDayPlans((prev) =>
            prev.map((d) => {
              if (d.dayIndex !== dayIndex) return d;
              const arr = d.stops.map((s) =>
                s.place.id === placeId ? replacement : s.place
              );
              return buildDayPlan(d.dayIndex, arr, routeParty, routeDays, false);
            })
          );
          showToast(`已替换为「${replacement.name}」`);
        }}
        onAddPlaceToDay={(dayIndex, placeId) => {
          const found = dataset.places.find((p) => p.id === placeId);
          if (!found) return;
          setRouteDayPlans((prev) => {
            if (prev.length === 0) {
              return [buildDayPlan(1, [found], routeParty, routeDays, true)];
            }
            return prev.map((d) =>
              d.dayIndex === dayIndex
                ? buildDayPlan(
                    d.dayIndex,
                    [...d.stops.map((s) => s.place), found],
                    routeParty,
                    routeDays,
                    false
                  )
                : d
            );
          });
          showToast(`已将「${found.name}」加入第 ${dayIndex} 天`);
        }}
        onSelectPlace={handleSelectPlace}
        onCopyShareText={handleCopyAddress}
        onChangeSheetMode={setRouteSheetMode}
        onEndRoute={() => {
          setHasActiveRoute(false);
          setRouteSheetMode('collapsed');
          showToast('已结束当前路线');
        }}
      />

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

      <AddToHomeScreenBanner
        visible={
          a2hs.showBanner &&
          !isSidebarOpen &&
          !selectedPlace &&
          !hasActiveRoute
        }
        canNativeInstall={a2hs.canNativeInstall}
        onAction={() => {
          if (a2hs.canNativeInstall) {
            void a2hs.triggerNativeInstall();
          } else {
            a2hs.openModal();
          }
        }}
        onDismiss={a2hs.dismissBanner}
      />

      <AddToHomeScreenModal
        isOpen={a2hs.isModalOpen}
        env={a2hs.env}
        canNativeInstall={a2hs.canNativeInstall}
        onNativeInstall={() => {
          void a2hs.triggerNativeInstall();
        }}
        onClose={a2hs.closeModal}
        onDismissForever={a2hs.dismissBanner}
      />

      {toast && (
        <div className="pointer-events-none apple-glass fixed bottom-[calc(var(--sab)+24px)] left-1/2 z-[1300] -translate-x-1/2 rounded-full px-5 py-2.5 text-xs font-medium text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
