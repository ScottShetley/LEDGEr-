import { CatchLog, RiverFlowTrend } from '../types';
import { normalizeBaitName } from './baitNormalizer';

export type SpotRadiusYards = 50 | 100 | 250;

export const DEFAULT_SPOT_RADIUS_YARDS: SpotRadiusYards = 100;
const YARDS_TO_METERS = 0.9144;

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface SpotDayGroup {
  dateKey: string; // Local YYYY-MM-DD
  displayDate: string; // e.g., "May 18, 2027"
  shortDate: string; // e.g., "May 18 '27"
  timestamp: number; // Latest catch timestamp on this day
  year: number;
  monthIndex: number; // 0-11
  catches: CatchLog[];
  totalFish: number;
  heaviestCatch: CatchLog | null;
  avgWaterTempF: number | null;
  avgDepthFt: number | null;
  flowTrend: RiverFlowTrend | null;
  flowLevel: string | null;
  topBait: string | null;
  isPriorYearSeasonalMatch: boolean;
}

export interface ProvenSpot {
  id: string;
  lat: number;
  lon: number;
  catches: CatchLog[];
  totalFish: number;
  uniqueDaysCount: number;
  dayGroups: SpotDayGroup[];
  topStructure: string;
  avgDepthFt: number | null;
  heaviestCatch: CatchLog | null;
  topBait: string | null;
  speciesBreakdown: { species: string; count: number }[];
  latestTimestamp: number;
  isActiveThisTimeOfYear: boolean;
  activeMonths: string[];
}

export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLambda = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getLocalDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function isWithinSeasonalWindow(catchDate: Date, referenceDate: Date, windowDays = 14): boolean {
  const catchDoy = getDayOfYear(catchDate);
  const refDoy = getDayOfYear(referenceDate);
  const rawDiff = Math.abs(catchDoy - refDoy);
  const circularDiff = Math.min(rawDiff, 365 - rawDiff);
  return circularDiff <= windowDays;
}

function getMostFrequent(values: string[]): string | null {
  if (values.length === 0) return null;
  const counts = new Map<string, number>();
  for (const val of values) {
    const clean = val.trim();
    if (!clean) continue;
    counts.set(clean, (counts.get(clean) || 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [key, count] of counts.entries()) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}

function formatDisplayDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatShortDate(timestamp: number): string {
  const d = new Date(timestamp);
  const month = MONTH_SHORT[d.getMonth()];
  const day = d.getDate();
  const shortYear = String(d.getFullYear()).slice(-2);
  return `${month} ${day} '${shortYear}`;
}

/**
 * Groups catches into fixed-radius real-world spots (independent of map zoom)
 * and builds a day-by-day catch & condition timeline for each spot.
 */
export function groupCatchesIntoSpots(
  catches: CatchLog[],
  radiusYards: SpotRadiusYards = DEFAULT_SPOT_RADIUS_YARDS,
  referenceDate: Date = new Date()
): ProvenSpot[] {
  const radiusMeters = radiusYards * YARDS_TO_METERS;
  const refYear = referenceDate.getFullYear();

  // Filter valid GPS catches and sort oldest-first so anchor centroids stay deterministic
  const validCatches = catches
    .filter(
      (c) =>
        typeof c.lat === 'number' &&
        typeof c.lon === 'number' &&
        !isNaN(c.lat) &&
        !isNaN(c.lon) &&
        (c.lat !== 0 || c.lon !== 0)
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  interface RawGroup {
    id: string;
    sumLat: number;
    sumLon: number;
    lat: number;
    lon: number;
    catches: CatchLog[];
  }

  const rawGroups: RawGroup[] = [];

  for (const catchLog of validCatches) {
    let bestGroup: RawGroup | null = null;
    let bestDist = Infinity;

    for (const group of rawGroups) {
      const dist = getDistanceMeters(catchLog.lat, catchLog.lon, group.lat, group.lon);
      if (dist <= radiusMeters && dist < bestDist) {
        bestGroup = group;
        bestDist = dist;
      }
    }

    if (bestGroup) {
      bestGroup.catches.push(catchLog);
      bestGroup.sumLat += catchLog.lat;
      bestGroup.sumLon += catchLog.lon;
      bestGroup.lat = bestGroup.sumLat / bestGroup.catches.length;
      bestGroup.lon = bestGroup.sumLon / bestGroup.catches.length;
    } else {
      rawGroups.push({
        id: `spot-${catchLog.id}`,
        sumLat: catchLog.lat,
        sumLon: catchLog.lon,
        lat: catchLog.lat,
        lon: catchLog.lon,
        catches: [catchLog],
      });
    }
  }

  return rawGroups.map((group) => {
    const sortedCatches = [...group.catches].sort((a, b) => b.timestamp - a.timestamp);

    // Group catches by calendar date
    const dayMap = new Map<string, CatchLog[]>();
    for (const c of sortedCatches) {
      const key = getLocalDateKey(c.timestamp);
      const list = dayMap.get(key);
      if (list) {
        list.push(c);
      } else {
        dayMap.set(key, [c]);
      }
    }

    const dayGroups: SpotDayGroup[] = Array.from(dayMap.entries())
      .map(([dateKey, dayCatches]) => {
        const sortedDay = [...dayCatches].sort((a, b) => b.timestamp - a.timestamp);
        const leadTimestamp = sortedDay[0].timestamp;
        const leadDate = new Date(leadTimestamp);

        let heaviest: CatchLog | null = null;
        const waterTemps: number[] = [];
        const depths: number[] = [];
        const flowTrends: RiverFlowTrend[] = [];
        const flowLevels: string[] = [];
        const baits: string[] = [];

        for (const c of sortedDay) {
          if (
            typeof c.weightLbs === 'number' &&
            c.weightLbs > 0 &&
            (!heaviest || (heaviest.weightLbs ?? 0) < c.weightLbs)
          ) {
            heaviest = c;
          }
          if (typeof c.environmentalSnapshot?.waterTempF === 'number' && !isNaN(c.environmentalSnapshot.waterTempF)) {
            waterTemps.push(c.environmentalSnapshot.waterTempF);
          }
          if (typeof c.waterDepthFeet === 'number' && c.waterDepthFeet > 0) {
            depths.push(c.waterDepthFeet);
          }
          if (c.environmentalSnapshot?.usgsFlowTrend) {
            flowTrends.push(c.environmentalSnapshot.usgsFlowTrend);
          }
          if (c.environmentalSnapshot?.usgsFlowLevel) {
            flowLevels.push(c.environmentalSnapshot.usgsFlowLevel);
          }
          if (c.baitRig) {
            baits.push(normalizeBaitName(c.baitRig));
          }
        }

        const avgWaterTempF =
          waterTemps.length > 0
            ? Math.round(waterTemps.reduce((acc, v) => acc + v, 0) / waterTemps.length)
            : null;
        const avgDepthFt =
          depths.length > 0
            ? Math.round(depths.reduce((acc, v) => acc + v, 0) / depths.length)
            : null;

        const isPriorYearSeasonalMatch =
          leadDate.getFullYear() !== refYear && isWithinSeasonalWindow(leadDate, referenceDate, 14);

        return {
          dateKey,
          displayDate: formatDisplayDate(leadTimestamp),
          shortDate: formatShortDate(leadTimestamp),
          timestamp: leadTimestamp,
          year: leadDate.getFullYear(),
          monthIndex: leadDate.getMonth(),
          catches: sortedDay,
          totalFish: sortedDay.length,
          heaviestCatch: heaviest,
          avgWaterTempF,
          avgDepthFt,
          flowTrend: (getMostFrequent(flowTrends) as RiverFlowTrend | null) || null,
          flowLevel: getMostFrequent(flowLevels),
          topBait: getMostFrequent(baits),
          isPriorYearSeasonalMatch,
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp);

    // Spot-level rollups
    let heaviestSpotCatch: CatchLog | null = null;
    const depths: number[] = [];
    const structures: string[] = [];
    const baits: string[] = [];
    const speciesMap = new Map<string, number>();
    const monthSet = new Set<number>();

    for (const c of sortedCatches) {
      if (
        typeof c.weightLbs === 'number' &&
        c.weightLbs > 0 &&
        (!heaviestSpotCatch || (heaviestSpotCatch.weightLbs ?? 0) < c.weightLbs)
      ) {
        heaviestSpotCatch = c;
      }
      if (typeof c.waterDepthFeet === 'number' && c.waterDepthFeet > 0) {
        depths.push(c.waterDepthFeet);
      }
      if (c.bottomStructure) {
        structures.push(c.bottomStructure);
      }
      if (c.baitRig) {
        baits.push(normalizeBaitName(c.baitRig));
      }
      speciesMap.set(c.species, (speciesMap.get(c.species) || 0) + 1);
      monthSet.add(new Date(c.timestamp).getMonth());
    }

    const avgDepthFt =
      depths.length > 0
        ? Math.round(depths.reduce((acc, v) => acc + v, 0) / depths.length)
        : null;

    const speciesBreakdown = Array.from(speciesMap.entries())
      .map(([species, count]) => ({ species, count }))
      .sort((a, b) => b.count - a.count);

    const activeMonths = Array.from(monthSet)
      .sort((a, b) => a - b)
      .map((m) => MONTH_SHORT[m]);

    const isActiveThisTimeOfYear = dayGroups.some((dg) => dg.isPriorYearSeasonalMatch);

    return {
      id: group.id,
      lat: group.lat,
      lon: group.lon,
      catches: sortedCatches,
      totalFish: sortedCatches.length,
      uniqueDaysCount: dayGroups.length,
      dayGroups,
      topStructure: getMostFrequent(structures) || 'River Spot',
      avgDepthFt,
      heaviestCatch: heaviestSpotCatch,
      topBait: getMostFrequent(baits),
      speciesBreakdown,
      latestTimestamp: sortedCatches[0].timestamp,
      isActiveThisTimeOfYear,
      activeMonths,
    };
  });
}

export function filterProvenSpots(
  spots: ProvenSpot[],
  options: {
    minSpotFish?: number;
    multiDayOnly?: boolean;
  }
): ProvenSpot[] {
  const minFish = options.minSpotFish ?? 0;
  const multiDayOnly = Boolean(options.multiDayOnly);

  return spots.filter((spot) => {
    if (minFish > 0 && spot.totalFish < minFish) return false;
    if (multiDayOnly && spot.uniqueDaysCount < 2) return false;
    return true;
  });
}

export function getShortSpeciesLabel(species: string): string {
  if (species === 'Blue Catfish') return 'Blue';
  if (species === 'Flathead Catfish') return 'Flathead';
  if (species === 'Channel Catfish') return 'Channel';
  if (species === 'Freshwater Drum') return 'Drum';
  return species;
}

export function formatFlowBadge(trend: RiverFlowTrend | null, level: string | null): string | null {
  if (trend === 'rising') return 'Rising flow';
  if (trend === 'falling') return 'Falling flow';
  if (level === 'pushing' || level === 'high') return `${level.charAt(0).toUpperCase() + level.slice(1)} flow`;
  if (trend === 'steady') return 'Steady flow';
  return null;
}
