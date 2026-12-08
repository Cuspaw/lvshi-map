import {
  PARTY_SIZE_META,
  TIME_SLOT_LABELS,
  type Place,
  type TimeSlot,
} from '../types';
import { computePlaceSummary } from './ratings';

export type RouteDaysOption = 0.5 | 1 | 2 | 3;
export type RoutePartyOption = 'any' | 'solo' | 'couple' | 'group';
export type RouteSourceMode = 'city_top' | 'wishlist_first' | 'filtered_only';

export const ROUTE_DAY_COLORS = ['#FF9F0A', '#64D2FF', '#FF375F'] as const;

const SLOT_ORDER: Record<TimeSlot, number> = {
  breakfast: 0,
  lunch: 1,
  afternoon: 2,
  dinner: 3,
  latenight: 4,
};

export interface RouteStop {
  place: Place;
  order: number;
  assignedSlot: TimeSlot;
  distanceFromPrevKm: number | null;
  estTravelLabel?: string;
  queueWarning?: string;
  verifyWarning?: string;
  partyHint?: string;
  partyMismatch?: boolean;
}

export function estimateTravelLeg(km: number): string {
  if (km <= 1.2) {
    return `步行约 ${Math.max(3, Math.round(km * 14))} 分钟`;
  }
  return `打车约 ${Math.max(5, Math.round(((km * 1.28) / 24) * 60))} 分钟`;
}

export interface RouteDayPlan {
  dayIndex: number; // 1-based
  label: string;
  color: string;
  stops: RouteStop[];
  totalDistanceKm: number;
  estBudgetPerPerson: number;
  queueCount: number;
  verifyCount: number;
  partyNotes: string[];
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function detectStopWarnings(
  place: Place,
  targetParty: RoutePartyOption
): {
  queueWarning?: string;
  verifyWarning?: string;
  partyHint?: string;
  partyMismatch?: boolean;
} {
  const blob = [
    place.queueTip ?? '',
    place.openHours ?? '',
    place.address ?? '',
    ...place.videos.map(
      (v) => `${v.warningNote ?? ''} ${v.highlightQuote ?? ''}`
    ),
  ].join(' ');

  let queueWarning: string | undefined;
  if (place.queueTip) {
    queueWarning = place.queueTip;
  } else if (/排号|万号|1800|排队|排长队|两小时|定闹钟/.test(blob)) {
    queueWarning = '热门高排队点位，建议错峰或早到';
  } else if (/售罄|卖空|卖完|限量|买不到/.test(blob)) {
    queueWarning = '常早早售罄，建议趁早或提前联系预留';
  } else if (/仅开\s*[1-4]\s*天|一周只开|周一至|限天数/.test(blob)) {
    queueWarning = '营业日/时段有限，务必提前确认当周营业日';
  } else if (/预约|提前订|预定/.test(blob)) {
    queueWarning = '部分餐品或席位建议提前预约';
  }

  let verifyWarning: string | undefined;
  if (place.businessStatus === 'verify') {
    verifyWarning = '门牌或近期营业状况待出发前核实（防跑空/搬迁）';
  }

  let partyHint: string | undefined;
  let partyMismatch = false;
  if (
    targetParty !== 'any' &&
    place.partySize !== 'any' &&
    place.partySize !== targetParty
  ) {
    if (targetParty === 'solo' && place.partySize === 'group') {
      partyMismatch = true;
      partyHint = '偏大份/桌餐，1人独食可能吃不完';
    } else if (targetParty === 'solo' && place.partySize === 'couple') {
      partyHint = '多为2人份额，独食建议减量点单';
    } else if (targetParty === 'group' && place.partySize === 'solo') {
      partyHint = '档口/小店座位偏少，多人同行可分批外带';
    }
  } else if (targetParty !== 'any' && place.partySize === targetParty) {
    partyHint = `契合${PARTY_SIZE_META[targetParty].label}`;
  }

  return { queueWarning, verifyWarning, partyHint, partyMismatch };
}

function pickBestSlot(
  place: Place,
  usedHeavySlots: Set<TimeSlot>,
  daysOption: RouteDaysOption
): TimeSlot {
  const preferredPool: TimeSlot[] =
    place.timeSlots.length > 0 ? place.timeSlots : ['lunch', 'afternoon'];

  if (daysOption === 0.5) {
    // Half day prefers lunch -> afternoon -> dinner -> latenight
    const halfPriority: TimeSlot[] = ['afternoon', 'lunch', 'dinner', 'breakfast', 'latenight'];
    const match = halfPriority.find(
      (s) => preferredPool.includes(s) && !usedHeavySlots.has(s)
    );
    if (match) return match;
    return preferredPool[0];
  }

  const unused = preferredPool.find((s) => !usedHeavySlots.has(s));
  if (unused) return unused;

  return preferredPool[0];
}

function scorePlaceForPlanner(
  place: Place,
  targetParty: RoutePartyOption,
  sourceMode: RouteSourceMode
): number {
  const summary = computePlaceSummary(place);
  let score = (summary.avgRatings.overall ?? 3.8) * 10;

  if (summary.hasMustGo) score += 4;
  if (summary.isConsensus) score += 5;
  if (place.visitStatus === 'wishlist') {
    score += sourceMode === 'wishlist_first' ? 14 : 3;
  }
  if (targetParty !== 'any') {
    if (place.partySize === targetParty) score += 3.5;
    else if (place.partySize === 'any') score += 1.5;
    else if (targetParty === 'solo' && place.partySize === 'group') score -= 6;
    else if (targetParty === 'group' && place.partySize === 'solo') score -= 3;
  }
  if (place.businessStatus === 'verify') score -= 2.5;
  return score;
}

function clusterPlacesByDay(places: Place[], numDays: number): Place[][] {
  if (numDays <= 1 || places.length <= 1) return [places];

  // Farthest-point seeding for spread clusters
  const centroids: { lat: number; lng: number }[] = [
    { lat: places[0].lat, lng: places[0].lng },
  ];
  while (centroids.length < numDays && centroids.length < places.length) {
    let bestPlace = places[0];
    let bestMinDist = -1;
    for (const p of places) {
      const minDist = Math.min(
        ...centroids.map((c) => haversineKm(p.lat, p.lng, c.lat, c.lng))
      );
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestPlace = p;
      }
    }
    centroids.push({ lat: bestPlace.lat, lng: bestPlace.lng });
  }

  const assignments = new Array<number>(places.length).fill(0);
  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < places.length; i++) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = haversineKm(
          places[i].lat,
          places[i].lng,
          centroids[c].lat,
          centroids[c].lng
        );
        if (d < bestDist) {
          bestDist = d;
          bestIdx = c;
        }
      }
      assignments[i] = bestIdx;
    }

    for (let c = 0; c < centroids.length; c++) {
      const group = places.filter((_, idx) => assignments[idx] === c);
      if (group.length > 0) {
        centroids[c] = {
          lat: group.reduce((s, p) => s + p.lat, 0) / group.length,
          lng: group.reduce((s, p) => s + p.lng, 0) / group.length,
        };
      }
    }
  }

  const buckets: Place[][] = Array.from({ length: numDays }, () => []);
  places.forEach((p, idx) => {
    buckets[assignments[idx] % numDays].push(p);
  });

  // Rebalance if any bucket ended up empty
  for (let i = 0; i < buckets.length; i++) {
    if (buckets[i].length === 0) {
      const donor = buckets.reduce(
        (maxIdx, arr, idx, all) => (arr.length > all[maxIdx].length ? idx : maxIdx),
        0
      );
      if (buckets[donor].length > 1) {
        buckets[i].push(buckets[donor].pop()!);
      }
    }
  }
  return buckets.filter((b) => b.length > 0);
}

function nearestNeighborOrder(places: Place[]): Place[] {
  if (places.length <= 2) return [...places];
  // Start near earliest meal slot (breakfast/lunch -> dinner/latenight)
  const sortedByEarly = [...places].sort((a, b) => {
    const aMin = Math.min(...(a.timeSlots.length ? a.timeSlots : ['lunch'] as TimeSlot[]).map((s) => SLOT_ORDER[s]));
    const bMin = Math.min(...(b.timeSlots.length ? b.timeSlots : ['lunch'] as TimeSlot[]).map((s) => SLOT_ORDER[s]));
    return aMin - bMin;
  });

  const remaining = [...sortedByEarly];
  const ordered: Place[] = [remaining.shift()!];
  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const dist = haversineKm(prev.lat, prev.lng, cand.lat, cand.lng);
      const minSlot = Math.min(
        ...(cand.timeSlots.length ? cand.timeSlots : (['lunch'] as TimeSlot[])).map(
          (s) => SLOT_ORDER[s]
        )
      );
      // Balance proximity (km) and meal progression slightly
      const cost = dist + minSlot * 0.4;
      if (cost < bestScore) {
        bestScore = cost;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

export function buildDayPlan(
  dayIndex: number,
  rawPlaces: Place[],
  targetParty: RoutePartyOption,
  daysOption: RouteDaysOption,
  reoptimizeOrder = true
): RouteDayPlan {
  let orderedWithSlots: { place: Place; slot: TimeSlot }[];

  if (reoptimizeOrder) {
    const usedHeavySlots = new Set<TimeSlot>();
    const preAssigned = rawPlaces.map((place) => {
      const slot = pickBestSlot(place, usedHeavySlots, daysOption);
      if (slot === 'lunch' || slot === 'dinner' || slot === 'breakfast') {
        usedHeavySlots.add(slot);
      }
      return { place, slot };
    });

    // Strict chronological meal-slot grouping, nearest-neighbor within each slot
    const buckets = new Map<TimeSlot, Place[]>();
    for (const item of preAssigned) {
      const arr = buckets.get(item.slot) ?? [];
      arr.push(item.place);
      buckets.set(item.slot, arr);
    }

    const slotSequence: TimeSlot[] = [
      'breakfast',
      'lunch',
      'afternoon',
      'dinner',
      'latenight',
    ];
    orderedWithSlots = [];
    for (const slot of slotSequence) {
      const remaining = [...(buckets.get(slot) ?? [])];
      if (remaining.length === 0) continue;
      if (orderedWithSlots.length === 0 && remaining.length > 1) {
        // Seed first slot with most central or nearest-neighbor start
        const bestPairSeed = nearestNeighborOrder(remaining);
        for (const p of bestPairSeed) {
          orderedWithSlots.push({ place: p, slot });
        }
      } else {
        while (remaining.length > 0) {
          const prev = orderedWithSlots[orderedWithSlots.length - 1]?.place;
          if (!prev) {
            orderedWithSlots.push({ place: remaining.shift()!, slot });
            continue;
          }
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let i = 0; i < remaining.length; i++) {
            const d = haversineKm(prev.lat, prev.lng, remaining[i].lat, remaining[i].lng);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
          orderedWithSlots.push({ place: remaining.splice(bestIdx, 1)[0], slot });
        }
      }
    }
  } else {
    const usedHeavySlots = new Set<TimeSlot>();
    orderedWithSlots = rawPlaces.map((place) => {
      const slot = pickBestSlot(place, usedHeavySlots, daysOption);
      if (slot === 'lunch' || slot === 'dinner' || slot === 'breakfast') {
        usedHeavySlots.add(slot);
      }
      return { place, slot };
    });
  }

  const stops: RouteStop[] = [];
  let totalDistanceKm = 0;
  let estBudgetPerPerson = 0;
  let queueCount = 0;
  let verifyCount = 0;
  const partyNotesSet = new Set<string>();

  for (let i = 0; i < orderedWithSlots.length; i++) {
    const { place, slot: assignedSlot } = orderedWithSlots[i];

    let distanceFromPrevKm: number | null = null;
    let estTravelLabel: string | undefined;
    if (i > 0) {
      const prev = orderedWithSlots[i - 1].place;
      distanceFromPrevKm = Number(
        haversineKm(prev.lat, prev.lng, place.lat, place.lng).toFixed(1)
      );
      totalDistanceKm += distanceFromPrevKm;
      estTravelLabel = estimateTravelLeg(distanceFromPrevKm);
    }

    const warnings = detectStopWarnings(place, targetParty);
    if (warnings.queueWarning) queueCount += 1;
    if (warnings.verifyWarning) verifyCount += 1;
    if (warnings.partyMismatch && warnings.partyHint) {
      partyNotesSet.add(`${place.name}：${warnings.partyHint}`);
    }

    estBudgetPerPerson += place.avgPrice || 0;

    stops.push({
      place,
      order: i + 1,
      assignedSlot,
      distanceFromPrevKm,
      estTravelLabel,
      ...warnings,
    });
  }

  return {
    dayIndex,
    label: daysOption === 0.5 ? '半日轻旅路线' : `第 ${dayIndex} 天`,
    color: ROUTE_DAY_COLORS[(dayIndex - 1) % ROUTE_DAY_COLORS.length],
    stops,
    totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
    estBudgetPerPerson: Math.round(estBudgetPerPerson),
    queueCount,
    verifyCount,
    partyNotes: Array.from(partyNotesSet),
  };
}

export function generateCityRoutePlan(
  allPlaces: Place[],
  options: {
    city: string;
    days: RouteDaysOption;
    party: RoutePartyOption;
    sourceMode: RouteSourceMode;
    filteredPlaceIds?: Set<string>;
  }
): RouteDayPlan[] {
  const { city, days, party, sourceMode, filteredPlaceIds } = options;

  const eligible = allPlaces.filter((p) => {
    if (p.city !== city) return false;
    if (p.businessStatus === 'closed') return false;
    const summary = computePlaceSummary(p);
    if (summary.isAvoid) return false;
    if (sourceMode === 'filtered_only' && filteredPlaceIds) {
      return filteredPlaceIds.has(p.id);
    }
    return true;
  });

  if (eligible.length === 0) return [];

  const numDays = days === 0.5 ? 1 : days;
  const stopsPerDay = days === 0.5 ? 3 : 4;
  const maxTotal = Math.min(eligible.length, numDays * stopsPerDay);

  let selectedPool: Place[];
  if (eligible.length <= maxTotal) {
    selectedPool = [...eligible].sort(
      (a, b) =>
        scorePlaceForPlanner(b, party, sourceMode) -
        scorePlaceForPlanner(a, party, sourceMode)
    );
  } else {
    // Anchor in the city's urban core cluster so outer-county spots (e.g. Qiandao Lake) don't blow up city routes
    const scoredCache = new Map(
      eligible.map((p) => [p.id, scorePlaceForPlanner(p, party, sourceMode)])
    );
    let anchor = eligible[0];
    let bestAnchorDensity = -Infinity;
    for (const cand of eligible) {
      let density = 0;
      for (const other of eligible) {
        if (haversineKm(cand.lat, cand.lng, other.lat, other.lng) <= 18) {
          density += scoredCache.get(other.id) ?? 0;
        }
      }
      if (density > bestAnchorDensity) {
        bestAnchorDensity = density;
        anchor = cand;
      }
    }

    const corePool = eligible.filter(
      (p) => haversineKm(anchor.lat, anchor.lng, p.lat, p.lng) <= 22
    );
    const rankPool = corePool.length >= maxTotal ? corePool : eligible;
    selectedPool = [...rankPool]
      .sort((a, b) => {
        const distA = haversineKm(anchor.lat, anchor.lng, a.lat, a.lng);
        const distB = haversineKm(anchor.lat, anchor.lng, b.lat, b.lng);
        const scoreA =
          (scoredCache.get(a.id) ?? 0) - Math.max(0, distA - 8) * 0.45;
        const scoreB =
          (scoredCache.get(b.id) ?? 0) - Math.max(0, distB - 8) * 0.45;
        return scoreB - scoreA;
      })
      .slice(0, maxTotal);
  }

  const buckets = clusterPlacesByDay(selectedPool, numDays);
  return buckets.map((bucket, idx) =>
    buildDayPlan(idx + 1, bucket, party, days, true)
  );
}

export function formatRouteShareText(
  city: string,
  days: RouteDaysOption,
  party: RoutePartyOption,
  dayPlans: RouteDayPlan[]
): string {
  const dayLabel = days === 0.5 ? '半日游' : `${days}日游`;
  const partyLabel = party === 'any' ? '不限人数' : PARTY_SIZE_META[party].label;
  const lines: string[] = [
    `🗺️ 旅食地图 · ${city}美食路线（${dayLabel} · ${partyLabel}）`,
    '',
  ];

  for (const day of dayPlans) {
    lines.push(
      `📅 ${day.label}（${day.stops.length}站 · 跨度约${day.totalDistanceKm}km · 人均合计约¥${day.estBudgetPerPerson}）`
    );
    for (const st of day.stops) {
      const slot = TIME_SLOT_LABELS[st.assignedSlot];
      const dishes =
        st.place.mustOrder.length > 0
          ? `｜必吃：${st.place.mustOrder.slice(0, 3).join('、')}`
          : '';
      const tips = [st.queueWarning, st.verifyWarning, st.partyMismatch ? st.partyHint : undefined]
        .filter(Boolean)
        .join('；');
      const leg = st.estTravelLabel ? ` · ${st.estTravelLabel}` : '';
      lines.push(
        `  ${st.order}. [${slot}] ${st.place.name}（${st.place.district} · ¥${st.place.avgPrice}/人${leg}${dishes}）`
      );
      if (tips) lines.push(`     ⚠️ 提示：${tips}`);
    }
    lines.push('');
  }
  lines.push('🔗 打开地图直接查看点位与一键高德导航');
  return lines.join('\n');
}
