import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { LocateFixed } from 'lucide-react';
import L from '../utils/leafletSetup';
import 'leaflet.markercluster';
import {
  CATEGORY_META,
  type Blogger,
  type MapTileProvider,
  type Place,
} from '../types';
import { renderAppleEmojiHtml } from '../utils/appleEmoji';
import { fromMapCoords, toMapCoords } from '../utils/coordTransform';
import { computePlaceSummary } from '../utils/ratings';
import { AppleEmoji } from './AppleEmoji';

export interface ActiveRouteStopPin {
  place: Place;
  order: number;
  color: string;
}

interface MapCanvasProps {
  places: Place[];
  bloggers?: Blogger[];
  selectedBloggerIds?: string[];
  allPlacesCount: number;
  avoidCount: number;
  selectedPlaceId: string | null;
  hoveredPlaceId: string | null;
  tileProvider: MapTileProvider;
  showAvoidOnMap: boolean;
  highlightAvoidPins?: boolean;
  isSidebarOpen: boolean;
  topLeftSlot?: ReactNode;
  flyTarget: { lat: number; lng: number; zoom: number; seq: number } | null;
  fitBoundsTarget?: { points: [number, number][]; seq: number } | null;
  userLocation?: { lat: number; lng: number } | null;
  isLocating?: boolean;
  isPickingLocation: boolean;
  activeRouteStops?: ActiveRouteStopPin[];
  isRoutePlannerOpen?: boolean;
  routeSheetMode?: 'peek' | 'expanded' | 'collapsed';
  onSelectPlace: (placeId: string) => void;
  onPickLocation: (wgsLat: number, wgsLng: number) => void;
  onCancelPickLocation: () => void;
  onChangeTileProvider: (provider: MapTileProvider) => void;
  onToggleShowAvoid: () => void;
  onRequestLocation?: () => void;
  onOpenRoutePlanner?: () => void;
  onOpenAddModal: () => void;
  onOpenDataModal: () => void;
  onTopBarHeightChange?: (height: number) => void;
}

const TILE_CONFIGS: Record<
  MapTileProvider,
  {
    label: string;
    shortDesc: string;
    url: string;
    options: L.TileLayerOptions;
  }
> = {
  amap_dark: {
    label: '暗夜',
    shortDesc: 'Apple风格暗夜高德中文路网',
    url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
    options: {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      minZoom: 2,
      attribution: '&copy; 高德地图',
    },
  },
  dark_matter: {
    label: '全球',
    shortDesc: '国内外通用暗夜底图（OpenStreetMap）',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      maxZoom: 19,
      minZoom: 2,
      attribution: '&copy; OpenStreetMap contributors',
    },
  },
  amap_light: {
    label: '浅色',
    shortDesc: '户外强光时切换浅色',
    url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
    options: {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      minZoom: 2,
      attribution: '&copy; 高德地图',
    },
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildConicGradient(colors: string[]): string {
  const palette = colors.slice(0, 3);
  if (palette.length <= 1) return palette[0] ?? '#FF9F0A';
  if (palette.length === 2) {
    return `conic-gradient(${palette[0]} 0deg 180deg, ${palette[1]} 180deg 360deg)`;
  }
  return `conic-gradient(${palette[0]} 0deg 120deg, ${palette[1]} 120deg 240deg, ${palette[2]} 240deg 360deg)`;
}

function createPlaceIcon(
  place: Place,
  isSelected: boolean,
  isHovered: boolean,
  bloggers: Blogger[] = [],
  selectedBloggerIds: string[] = [],
  highlightAvoidPins = false
): L.DivIcon {
  const cat = CATEGORY_META[place.category];
  const summary = computePlaceSummary(place);
  const active = isSelected || isHovered;
  const isWeakened =
    (summary.isAvoid || place.businessStatus === 'closed') &&
    !active &&
    !highlightAvoidPins;
  const shortName =
    place.name.length > 11 ? `${place.name.slice(0, 10)}…` : place.name;

  const isMultiBloggerMode = selectedBloggerIds.length >= 2;
  const matchingBloggers = isMultiBloggerMode
    ? bloggers.filter(
        (b) =>
          selectedBloggerIds.includes(b.id) &&
          place.videos.some((v) => v.bloggerId === b.id)
      )
    : [];
  const hasBloggerMatch = matchingBloggers.length > 0;
  const isMultiBloggerConsensus = matchingBloggers.length >= 2;

  const pinBg = hasBloggerMatch
    ? isMultiBloggerConsensus
      ? buildConicGradient(matchingBloggers.map((b) => b.avatarColor))
      : matchingBloggers[0].avatarColor
    : summary.isAvoid
      ? '#2C1417'
      : summary.isControversial
        ? '#4338CA'
        : cat.color;

  const ringColor = isSelected
    ? '#FFFFFF'
    : summary.isAvoid
      ? '#FF453A'
      : isMultiBloggerConsensus
        ? '#FF9F0A'
        : 'rgba(255,255,255,0.88)';

  const pinSize = isWeakened ? 22 : active ? 38 : 32;
  const glyphSize = isWeakened ? 12 : active ? 21 : 17;
  const glyph = hasBloggerMatch
    ? renderAppleEmojiHtml(
        matchingBloggers[0].avatarEmoji,
        glyphSize,
        'filter:drop-shadow(0 1px 2px rgba(0,0,0,0.55));'
      )
    : summary.isAvoid
      ? renderAppleEmojiHtml('💣', isWeakened ? 12 : active ? 19 : 16)
      : renderAppleEmojiHtml(cat.emoji, glyphSize);

  const consensusBadgeCount = isMultiBloggerConsensus
    ? matchingBloggers.length
    : summary.uniqueBloggerCount;

  const topRightBadge = isWeakened
    ? ''
    : summary.isAvoid
      ? `<span style="position:absolute;top:-5px;right:-8px;padding:0 4px;height:15px;border-radius:9999px;background:#FF453A;color:#fff;font-size:9px;font-weight:800;display:flex;align-items:center;border:1.5px solid #141518;">避雷</span>`
      : isMultiBloggerConsensus
        ? `<span style="position:absolute;top:-6px;right:-9px;padding:0 4px;height:16px;gap:2px;border-radius:9999px;background:#FF9F0A;color:#141518;font-size:9px;font-weight:800;display:flex;align-items:center;border:1.5px solid #141518;">${renderAppleEmojiHtml('🏆', 10)}<span>×${consensusBadgeCount}</span></span>`
        : summary.isControversial
          ? `<span style="position:absolute;top:-6px;right:-7px;width:16px;height:16px;border-radius:9999px;background:#F59E0B;display:flex;align-items:center;justify-content:center;border:1.5px solid #141518;">${renderAppleEmojiHtml('⚡', 10)}</span>`
          : summary.isConsensus
            ? `<span style="position:absolute;top:-6px;right:-9px;padding:0 4px;height:16px;gap:2px;border-radius:9999px;background:#FF9F0A;color:#141518;font-size:9px;font-weight:800;display:flex;align-items:center;border:1.5px solid #141518;">${renderAppleEmojiHtml('🏆', 10)}<span>×${summary.uniqueBloggerCount}</span></span>`
            : '';

  const statusDot =
    place.visitStatus === 'wishlist'
      ? '<span style="position:absolute;bottom:-2px;left:-2px;width:10px;height:10px;border-radius:9999px;background:#FF375F;border:2px solid #141518;"></span>'
      : place.visitStatus === 'visited'
        ? '<span style="position:absolute;bottom:-2px;left:-2px;width:10px;height:10px;border-radius:9999px;background:#30D158;border:2px solid #141518;"></span>'
        : '';

  const glowClass =
    summary.hasMustGo && !summary.isAvoid && !isSelected && !isWeakened
      ? 'must-go-glow'
      : '';

  const labelBg = isSelected
    ? '#F5F5F7'
    : summary.isAvoid
      ? 'rgba(44, 20, 23, 0.92)'
      : 'rgba(28, 28, 30, 0.86)';
  const labelText = isSelected
    ? '#141518'
    : summary.isAvoid
      ? '#FCA5A5'
      : '#F5F5F7';
  const labelBorder = isSelected
    ? '#FFFFFF'
    : summary.isAvoid
      ? 'rgba(255, 69, 58, 0.45)'
      : 'rgba(255, 255, 255, 0.14)';

  const scoreBadge =
    !summary.isAvoid && summary.avgRatings.overall !== null
      ? `<span style="margin-left:4px;color:${isSelected ? '#B45309' : '#FBBF24'};font-weight:700;">${summary.avgRatings.overall.toFixed(1)}</span>`
      : '';

  const labelHtml = isWeakened
    ? ''
    : `<div style="margin-top:4px;padding:2px 8px;border-radius:9999px;background:${labelBg};backdrop-filter:blur(10px);color:${labelText};font-size:11px;font-weight:500;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.42);border:1px solid ${labelBorder};font-variant-numeric:tabular-nums;">${escapeHtml(shortName)}${scoreBadge}</div>`;

  const html = `
    <div data-pin-weakened="${isWeakened ? '1' : '0'}" style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;opacity:${isWeakened ? 0.56 : 1};">
      <div data-pin-circle="1" class="${glowClass}" style="position:relative;width:${pinSize}px;height:${pinSize}px;border-radius:9999px;background:${pinBg};border:${isWeakened ? '1.5px' : '2px'} solid ${ringColor};box-shadow:0 ${active ? '12px 28px rgba(0,0,0,0.65)' : isWeakened ? '2px 6px rgba(0,0,0,0.35)' : '5px 14px rgba(0,0,0,0.48)'};display:flex;align-items:center;justify-content:center;transition:all 0.16s ease;transform:${active ? 'scale(1.12)' : 'scale(1)'};">
        ${glyph}
        ${statusDot}
        ${topRightBadge}
      </div>
      ${labelHtml}
    </div>
  `;

  return L.divIcon({
    className: 'doumap-div-icon',
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function MapCanvas({
  places,
  bloggers = [],
  selectedBloggerIds = [],
  allPlacesCount,
  avoidCount,
  selectedPlaceId,
  hoveredPlaceId,
  tileProvider,
  showAvoidOnMap,
  highlightAvoidPins = false,
  isSidebarOpen,
  topLeftSlot,
  flyTarget,
  fitBoundsTarget = null,
  userLocation = null,
  isLocating = false,
  isPickingLocation,
  activeRouteStops = [],
  isRoutePlannerOpen = false,
  routeSheetMode = 'collapsed',
  onSelectPlace,
  onPickLocation,
  onCancelPickLocation,
  onChangeTileProvider,
  onToggleShowAvoid,
  onRequestLocation,
  onOpenRoutePlanner,
  onOpenAddModal,
  onOpenDataModal,
  onTopBarHeightChange,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const clusterGroupRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const userLocationLayerRef = useRef<L.LayerGroup | null>(null);
  const markersMapRef = useRef<Map<string, L.Marker>>(new Map());

  const pickingRef = useRef(isPickingLocation);
  const providerRef = useRef(tileProvider);
  const onPickRef = useRef(onPickLocation);
  const onSelectRef = useRef(onSelectPlace);
  const onTopBarHeightRef = useRef(onTopBarHeightChange);

  pickingRef.current = isPickingLocation;
  providerRef.current = tileProvider;
  onPickRef.current = onPickLocation;
  onSelectRef.current = onSelectPlace;
  onTopBarHeightRef.current = onTopBarHeightChange;

  useEffect(() => {
    const el = topBarRef.current;
    if (!el) return;
    const report = () => {
      onTopBarHeightRef.current?.(Math.ceil(el.getBoundingClientRect().height));
    };
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => report());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [31.8, 115.5],
      zoom: 5,
      minZoom: 2,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const clusterGroup: L.LayerGroup =
      typeof L.markerClusterGroup === 'function'
        ? L.markerClusterGroup({
            showCoverageOnHover: false,
            maxClusterRadius: 44,
            spiderfyOnMaxZoom: true,
            disableClusteringAtZoom: 15,
            iconCreateFunction: (cluster) => {
              const count = cluster.getChildCount();
              const cls =
                count >= 6 ? 'lvshi-cluster lvshi-cluster-lg' : 'lvshi-cluster';
              const size = count >= 6 ? 40 : 34;
              return L.divIcon({
                html: `<div>${count}</div>`,
                className: cls,
                iconSize: L.point(size, size),
              });
            },
          })
        : L.layerGroup();

    map.addLayer(clusterGroup);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickingRef.current) {
        const [wgsLat, wgsLng] = fromMapCoords(
          e.latlng.lat,
          e.latlng.lng,
          providerRef.current
        );
        onPickRef.current(
          Number(wgsLat.toFixed(6)),
          Number(wgsLng.toFixed(6))
        );
      }
    });

    const routeLayer = L.layerGroup().addTo(map);
    const userLocationLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    clusterGroupRef.current = clusterGroup;
    routeLayerRef.current = routeLayer;
    userLocationLayerRef.current = userLocationLayer;

    const handleResize = () => {
      map.invalidateSize({ animate: false });
    };
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(handleResize)
        : null;
    if (resizeObserver && containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    window.visualViewport?.addEventListener('resize', handleResize);
    window.addEventListener('resize', handleResize);
    const settleTimer = window.setTimeout(handleResize, 250);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      clusterGroupRef.current = null;
      routeLayerRef.current = null;
      userLocationLayerRef.current = null;
    };
  }, []);

  // Switch tile layer and apply Apple-Dark tile-pane class
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    if (tileProvider === 'amap_dark' || tileProvider === 'dark_matter') {
      container.classList.add('map-amap-dark');
    } else {
      container.classList.remove('map-amap-dark');
    }

    const cfg = TILE_CONFIGS[tileProvider];
    const layer = L.tileLayer(cfg.url, cfg.options);
    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileProvider]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (isPickingLocation) {
      container.classList.add('picking-cursor');
    } else {
      container.classList.remove('picking-cursor');
    }
  }, [isPickingLocation]);

  const selectedLegendBloggers = useMemo(
    () =>
      selectedBloggerIds.length >= 2
        ? bloggers.filter((b) => selectedBloggerIds.includes(b.id))
        : [],
    [bloggers, selectedBloggerIds]
  );

  // Rebuild markers when places, tileProvider, or blogger selection change
  useEffect(() => {
    const group = clusterGroupRef.current;
    if (!group) return;

    group.clearLayers();
    const nextMap = new Map<string, L.Marker>();

    for (const place of places) {
      const [lat, lng] = toMapCoords(place.lat, place.lng, tileProvider);
      const summary = computePlaceSummary(place);
      const marker = L.marker([lat, lng], {
        icon: createPlaceIcon(
          place,
          place.id === selectedPlaceId,
          place.id === hoveredPlaceId,
          bloggers,
          selectedBloggerIds,
          highlightAvoidPins
        ),
        zIndexOffset:
          place.id === selectedPlaceId
            ? 1000
            : (summary.isAvoid || place.businessStatus === 'closed') &&
                !highlightAvoidPins
              ? -100
              : summary.hasMustGo
                ? 300
                : 0,
      });

      marker.on('click', () => {
        if (!pickingRef.current) {
          onSelectRef.current(place.id);
        }
      });

      nextMap.set(place.id, marker);
      group.addLayer(marker);
    }

    markersMapRef.current = nextMap;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, tileProvider, bloggers, selectedBloggerIds, highlightAvoidPins]);

  // Fast icon refresh when selection/hover/bloggers change
  useEffect(() => {
    for (const place of places) {
      const marker = markersMapRef.current.get(place.id);
      if (!marker) continue;
      const isSelected = place.id === selectedPlaceId;
      const isHovered = place.id === hoveredPlaceId;
      const summary = computePlaceSummary(place);
      const isWeakened =
        (summary.isAvoid || place.businessStatus === 'closed') &&
        !isSelected &&
        !isHovered &&
        !highlightAvoidPins;
      marker.setIcon(
        createPlaceIcon(
          place,
          isSelected,
          isHovered,
          bloggers,
          selectedBloggerIds,
          highlightAvoidPins
        )
      );
      marker.setZIndexOffset(
        isSelected
          ? 1000
          : isHovered
            ? 800
            : isWeakened
              ? -100
              : summary.hasMustGo
                ? 300
                : 0
      );
    }
  }, [
    places,
    selectedPlaceId,
    hoveredPlaceId,
    bloggers,
    selectedBloggerIds,
    highlightAvoidPins,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    const [lat, lng] = toMapCoords(flyTarget.lat, flyTarget.lng, tileProvider);
    map.flyTo([lat, lng], flyTarget.zoom, {
      duration: 0.75,
      easeLinearity: 0.25,
    });
  }, [flyTarget, tileProvider]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitBoundsTarget || fitBoundsTarget.points.length === 0) return;
    const mapped = fitBoundsTarget.points.map(([lat, lng]) =>
      toMapCoords(lat, lng, tileProvider)
    );
    if (mapped.length === 1) {
      map.flyTo(mapped[0], 14, { duration: 0.7, easeLinearity: 0.25 });
      return;
    }
    const bounds = map.getBounds();
    const anyVisible = mapped.some((pt) => bounds.contains(pt));
    if (!anyVisible) {
      map.fitBounds(L.latLngBounds(mapped), {
        paddingTopLeft: [isSidebarOpen && window.innerWidth >= 768 ? 380 : 32, 90],
        paddingBottomRight: [40, 80],
        maxZoom: 13,
      });
    }
  }, [fitBoundsTarget, tileProvider, isSidebarOpen]);

  useEffect(() => {
    const layer = userLocationLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!userLocation) return;
    const [lat, lng] = toMapCoords(userLocation.lat, userLocation.lng, tileProvider);
    const icon = L.divIcon({
      className: 'doumap-div-icon',
      html: `<div style="position:relative;width:18px;height:18px;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;"><span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(10,132,255,0.28);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span><span style="width:14px;height:14px;border-radius:9999px;background:#0A84FF;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.5);"></span></div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });
    L.marker([lat, lng], { icon, interactive: false, zIndexOffset: 900 }).addTo(layer);
  }, [userLocation, tileProvider]);

  // Render active route polyline & numbered stop pins
  useEffect(() => {
    const map = mapRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !routeLayer) return;

    routeLayer.clearLayers();
    if (activeRouteStops.length === 0) return;

    const coords = activeRouteStops.map((s) =>
      toMapCoords(s.place.lat, s.place.lng, tileProvider)
    );
    const lineColor = activeRouteStops[0]?.color ?? '#FF9F0A';

    if (coords.length >= 2) {
      L.polyline(coords, {
        color: lineColor,
        weight: 3.5,
        opacity: 0.9,
        dashArray: '8, 7',
      }).addTo(routeLayer);
    }

    activeRouteStops.forEach((s, idx) => {
      const [lat, lng] = coords[idx];
      const icon = L.divIcon({
        className: 'doumap-div-icon',
        html: `<div style="transform:translate(-50%,-155%);width:24px;height:24px;border-radius:9999px;background:${s.color};color:#141518;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(0,0,0,0.65);">${s.order}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      const badgeMarker = L.marker([lat, lng], {
        icon,
        zIndexOffset: 1200 + s.order,
      });
      badgeMarker.on('click', () => {
        onSelectRef.current(s.place.id);
      });
      badgeMarker.addTo(routeLayer);
    });

    if (coords.length >= 2) {
      const isMobile = window.innerWidth < 768;
      map.fitBounds(L.latLngBounds(coords), {
        paddingTopLeft: [isSidebarOpen && !isMobile ? 390 : 36, 95],
        paddingBottomRight: [
          !isMobile ? 470 : 36,
          isMobile && routeSheetMode === 'peek'
            ? Math.round(window.innerHeight * 0.52)
            : 95,
        ],
        maxZoom: 14,
      });
    } else if (coords.length === 1) {
      map.flyTo(coords[0], 14, { duration: 0.65 });
    }
  }, [activeRouteStops, tileProvider, isSidebarOpen, routeSheetMode]);

  return (
    <div className="relative h-full w-full select-none">
      <div ref={containerRef} className="h-full w-full z-0" />

      {/* Unified top floating bar: Scheme C Blogger Dock (left) + Map Utility Pills (right) */}
      <div
        ref={topBarRef}
        data-testid="map-top-bar"
        className={`pointer-events-none absolute top-[calc(var(--sat)+10px)] right-[calc(var(--sar)+12px)] md:top-3.5 md:right-3.5 z-[1000] flex flex-wrap items-center justify-between gap-1.5 transition-[left] duration-200 ${
          isSidebarOpen
            ? 'left-[calc(var(--sal)+12px)] md:left-[374px]'
            : 'left-[calc(var(--sal)+12px)] md:left-[188px]'
        }`}
      >
        <div className="min-w-0 w-full md:w-auto max-w-full">{topLeftSlot}</div>

        <div
          data-testid="map-utility-bar"
          className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 ml-auto"
        >
          {/* Avoid toggle */}
          <button
            type="button"
            onClick={onToggleShowAvoid}
            title={showAvoidOnMap ? '点击隐藏避雷点位' : '点击显示避雷点位'}
            className={`apple-glass flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
              showAvoidOnMap
                ? 'text-red-300 hover:bg-red-500/20'
                : 'text-zinc-400 opacity-50 line-through hover:opacity-80 hover:text-zinc-200'
            }`}
          >
            <AppleEmoji emoji="💣" size={13} />
            <span>避雷 {avoidCount}</span>
          </button>

          {/* Mobile single-tap tile switcher */}
          <button
            type="button"
            data-testid="mobile-tile-cycle"
            title="点击切换底图（暗夜/浅色/全球）"
            onClick={() => {
              const order: MapTileProvider[] = ['amap_dark', 'amap_light', 'dark_matter'];
              onChangeTileProvider(order[(order.indexOf(tileProvider) + 1) % order.length]);
            }}
            className="apple-glass sm:hidden flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
          >
            <AppleEmoji emoji="🗺️" size={13} />
            <span>{TILE_CONFIGS[tileProvider].label}</span>
          </button>

          {/* Tile provider segmented control */}
          <div className="apple-glass hidden sm:flex items-center gap-0.5 rounded-full p-0.5">
            {(Object.keys(TILE_CONFIGS) as MapTileProvider[]).map((key) => {
              const active = tileProvider === key;
              return (
                <button
                  key={key}
                  type="button"
                  title={TILE_CONFIGS[key].shortDesc}
                  onClick={() => onChangeTileProvider(key)}
                  className={`rounded-full px-2 py-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/16 text-white shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {TILE_CONFIGS[key].label}
                </button>
              );
            })}
          </div>

          {/* Route planner trigger */}
          {onOpenRoutePlanner && (
            <button
              type="button"
              data-testid="open-route-planner-btn"
              onClick={onOpenRoutePlanner}
              title="按城市规划多日旅食路线"
              className={`apple-glass flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                isRoutePlannerOpen
                  ? 'border-amber-400/55 bg-amber-500/20 text-amber-200'
                  : 'border-transparent text-zinc-200 hover:bg-white/10'
              }`}
            >
              <AppleEmoji emoji="🗺️" size={13} />
              <span>路线</span>
            </button>
          )}

          {/* Import / Share */}
          <button
            type="button"
            onClick={onOpenDataModal}
            title="导入 / 导出数据"
            className="apple-glass flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-white/10 transition cursor-pointer whitespace-nowrap"
          >
            <AppleEmoji emoji="📤" size={13} />
            <span className="hidden md:inline">数据</span>
          </button>

          {/* Add place CTA */}
          <button
            type="button"
            onClick={onOpenAddModal}
            className="flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 shadow-lg shadow-amber-500/25 hover:bg-amber-400 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
          >
            <AppleEmoji emoji="➕" size={11} />
            <span>录入</span>
          </button>
        </div>
      </div>

      {/* Coordinate picking banner */}
      {isPickingLocation && (
        <div className="pointer-events-auto absolute top-[calc(var(--sat)+64px)] left-1/2 z-[1100] -translate-x-1/2 flex items-center gap-3 rounded-full border border-amber-400/50 bg-amber-500 px-5 py-2.5 text-xs font-semibold text-zinc-950 shadow-2xl">
          <span className="inline-flex items-center gap-1.5">
            <AppleEmoji emoji="📍" size={15} />
            <span>请在地图上点击目标店铺位置，自动填入经纬度</span>
          </span>
          <button
            type="button"
            onClick={onCancelPickLocation}
            className="rounded-full bg-black/15 px-3 py-0.5 text-[11px] font-bold hover:bg-black/25 transition cursor-pointer"
          >
            取消
          </button>
        </div>
      )}

      {/* Multi-blogger color legend when 2+ bloggers selected */}
      {selectedLegendBloggers.length >= 2 && (
        <div
          data-testid="multi-blogger-legend"
          className={`pointer-events-auto apple-glass absolute bottom-[calc(var(--sab)+68px)] left-[calc(var(--sal)+12px)] max-w-[calc(100%-var(--sal)-var(--sar)-24px)] md:bottom-[calc(var(--sab)+16px)] md:max-w-[calc(100%-460px)] z-[900] flex-wrap items-center gap-x-2.5 gap-y-1 rounded-2xl md:rounded-full px-3 py-1.5 text-[11px] text-zinc-200 shadow-xl transition-[left] duration-200 ${
            isSidebarOpen || Boolean(selectedPlaceId) || isRoutePlannerOpen
              ? 'hidden md:flex'
              : 'flex'
          } ${isSidebarOpen ? 'md:left-[374px]' : 'md:left-4'}`}
        >
          {selectedLegendBloggers.map((b) => (
            <span
              key={b.id}
              className="inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/40"
                style={{ backgroundColor: b.avatarColor }}
              />
              <AppleEmoji emoji={b.avatarEmoji} size={13} />
              <span className="font-medium text-zinc-100">{b.name}</span>
            </span>
          ))}
        </div>
      )}

      {/* On-demand locate button above Leaflet zoom controls */}
      {onRequestLocation && (
        <button
          type="button"
          data-testid="locate-me-btn"
          onClick={onRequestLocation}
          disabled={isLocating}
          title="定位到我附近（仅按需本机计算，不上传位置）"
          aria-label="定位到我附近"
          className={`pointer-events-auto apple-glass absolute bottom-[calc(var(--sab)+96px)] md:bottom-[96px] right-2.5 z-[900] flex h-8 w-8 items-center justify-center rounded-xl transition cursor-pointer shadow-lg ${
            userLocation
              ? 'text-sky-400 border border-sky-400/40'
              : 'text-zinc-200 hover:bg-white/15 hover:text-white'
          } ${isLocating ? 'animate-pulse opacity-75' : ''}`}
        >
          <LocateFixed className="h-4 w-4" />
        </button>
      )}

      {/* Bottom-left subtle Apple dark legend */}
      <div className="pointer-events-auto apple-glass hidden lg:flex items-center gap-3 absolute bottom-4 right-14 z-[900] rounded-full px-3.5 py-1.5 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          推荐探店
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          避雷慎入
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-rose-500" />
          想去
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          已拔草
        </span>
        <span className="text-white/20">|</span>
        <span className="tabular-nums text-zinc-300">
          {places.length} / {allPlacesCount} 家
        </span>
      </div>
    </div>
  );
}
