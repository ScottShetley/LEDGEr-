import React, { useMemo, useState } from 'react';
import {
  Calendar,
  MapPin,
  Fish,
  Anchor,
  ArrowDown,
  Clock,
  Waves,
  ChevronRight,
  Award,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';
import { CatchLog } from '../types';
import { normalizeBaitName } from '../utils/baitNormalizer';

interface CatchesOverTimeProps {
  catches: CatchLog[];
  onSelectCatch?: (catchLog: CatchLog) => void;
  onViewOnMap?: (filter: {
    month: number | null;
    year: number | null;
    species: string | null;
  }) => void;
}

const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_TINY = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

type Daypart = 'Dawn' | 'Morning' | 'Afternoon' | 'Dusk' | 'Night';

function getDaypart(timestamp: number): Daypart {
  const hour = new Date(timestamp).getHours();
  if (hour >= 5 && hour < 9) return 'Dawn';
  if (hour >= 9 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 21) return 'Dusk';
  return 'Night';
}

function getSpeciesDotClass(species: string): string {
  if (species.includes('Blue')) return 'bg-sky-400';
  if (species.includes('Flathead')) return 'bg-amber-400';
  if (species.includes('Channel')) return 'bg-emerald-400';
  if (species.includes('Bullhead')) return 'bg-purple-400';
  return 'bg-slate-400';
}

function getShortSpeciesName(species: string): string {
  if (species === 'Blue Catfish') return 'Blue';
  if (species === 'Flathead Catfish') return 'Flathead';
  if (species === 'Channel Catfish') return 'Channel';
  return species;
}

function getMostFrequent(values: string[]): string | null {
  if (values.length === 0) return null;
  const counts = new Map<string, number>();
  for (const v of values) {
    const clean = v.trim();
    if (!clean) continue;
    counts.set(clean, (counts.get(clean) || 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [k, c] of counts.entries()) {
    if (c > bestCount) {
      best = k;
      bestCount = c;
    }
  }
  return best;
}

export const CatchesOverTime: React.FC<CatchesOverTimeProps> = ({
  catches,
  onSelectCatch,
  onViewOnMap,
}) => {
  const [selectedYear, setSelectedYear] = useState<number | null>(null); // null = All Years
  const [selectedSpecies, setSelectedSpecies] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null); // 0-11 or null = All Months

  const currentMonthIdx = new Date().getMonth();

  // Available years sorted newest first
  const availableYears = useMemo(() => {
    const yearSet = new Set<number>();
    catches.forEach((c) => {
      const y = new Date(c.timestamp).getFullYear();
      if (!isNaN(y)) yearSet.add(y);
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [catches]);

  // Available species tabs (Big 3 + any other logged species)
  const availableSpecies = useMemo(() => {
    const counts: Record<string, number> = {
      all: catches.length,
      'Blue Catfish': 0,
      'Flathead Catfish': 0,
      'Channel Catfish': 0,
    };
    catches.forEach((c) => {
      counts[c.species] = (counts[c.species] || 0) + 1;
    });
    const base = ['all', 'Blue Catfish', 'Flathead Catfish', 'Channel Catfish'];
    const extras = Object.keys(counts).filter((k) => !base.includes(k) && counts[k] > 0);
    return [...base, ...extras].map((key) => ({
      key,
      label: key === 'all' ? 'All' : getShortSpeciesName(key),
      count: counts[key] || 0,
    }));
  }, [catches]);

  // Catches filtered by Year + Species (used to populate the 12-month bar chart)
  const yearAndSpeciesCatches = useMemo(() => {
    return catches.filter((c) => {
      if (selectedYear !== null && new Date(c.timestamp).getFullYear() !== selectedYear) {
        return false;
      }
      if (selectedSpecies !== 'all' && c.species !== selectedSpecies) {
        return false;
      }
      return true;
    });
  }, [catches, selectedYear, selectedSpecies]);

  // 12-month bucket metrics
  const monthlyStats = useMemo(() => {
    const buckets = Array.from({ length: 12 }, (_, idx) => ({
      monthIdx: idx,
      count: 0,
      maxWeight: 0,
    }));

    for (const c of yearAndSpeciesCatches) {
      const m = new Date(c.timestamp).getMonth();
      if (m >= 0 && m < 12) {
        buckets[m].count += 1;
        if (typeof c.weightLbs === 'number' && c.weightLbs > buckets[m].maxWeight) {
          buckets[m].maxWeight = c.weightLbs;
        }
      }
    }

    const maxCount = Math.max(...buckets.map((b) => b.count), 1);
    return { buckets, maxCount };
  }, [yearAndSpeciesCatches]);

  // Final active slice (Year + Species + optional Month)
  const activeSliceCatches = useMemo(() => {
    const list =
      selectedMonth === null
        ? yearAndSpeciesCatches
        : yearAndSpeciesCatches.filter((c) => new Date(c.timestamp).getMonth() === selectedMonth);
    return [...list].sort((a, b) => b.timestamp - a.timestamp);
  }, [yearAndSpeciesCatches, selectedMonth]);

  // "What Worked" summary stats for the active slice
  const summary = useMemo(() => {
    if (activeSliceCatches.length === 0) return null;

    let bestCatch: CatchLog | null = null;
    for (const c of activeSliceCatches) {
      if (
        typeof c.weightLbs === 'number' &&
        (!bestCatch || (bestCatch.weightLbs ?? 0) < c.weightLbs)
      ) {
        bestCatch = c;
      }
    }

    const topBait = getMostFrequent(
      activeSliceCatches.map((c) => normalizeBaitName(c.baitRig || ''))
    );
    const topRig = getMostFrequent(activeSliceCatches.map((c) => c.presentation || ''));

    const depths = activeSliceCatches
      .map((c) => c.waterDepthFeet)
      .filter((d): d is number => typeof d === 'number' && !isNaN(d) && d > 0)
      .sort((a, b) => a - b);
    const medianDepth =
      depths.length > 0 ? Math.round(depths[Math.floor(depths.length / 2)]) : null;
    const topStructure = getMostFrequent(activeSliceCatches.map((c) => c.bottomStructure || ''));

    // Conditions: Water temp (fallback to air temp), River flow CFS, Dominant baro trend
    const waterTemps = activeSliceCatches
      .map((c) => c.environmentalSnapshot?.waterTempF)
      .filter((t): t is number => typeof t === 'number' && !isNaN(t));
    const airTemps = activeSliceCatches
      .map((c) => c.environmentalSnapshot?.airTempF)
      .filter((t): t is number => typeof t === 'number' && !isNaN(t));
    const avgWaterTemp =
      waterTemps.length > 0
        ? Math.round(waterTemps.reduce((a, b) => a + b, 0) / waterTemps.length)
        : null;
    const avgAirTemp =
      airTemps.length > 0
        ? Math.round(airTemps.reduce((a, b) => a + b, 0) / airTemps.length)
        : null;

    const flows = activeSliceCatches
      .map((c) => c.environmentalSnapshot?.usgsFlowCfs)
      .filter((f): f is number => typeof f === 'number' && !isNaN(f) && f > 0);
    const avgFlowCfs =
      flows.length > 0 ? Math.round(flows.reduce((a, b) => a + b, 0) / flows.length) : null;

    const pressureTrends = activeSliceCatches
      .map((c) => c.environmentalSnapshot?.pressureTrend)
      .filter((t): t is 'rising' | 'falling' | 'steady' => Boolean(t));
    const topPressureTrend = getMostFrequent(pressureTrends) as
      | 'rising'
      | 'falling'
      | 'steady'
      | null;

    // Best time of day
    const daypartCounts = new Map<Daypart, number>();
    for (const c of activeSliceCatches) {
      const dp = getDaypart(c.timestamp);
      daypartCounts.set(dp, (daypartCounts.get(dp) || 0) + 1);
    }
    let bestDaypart: Daypart = 'Dawn';
    let bestDaypartCount = 0;
    for (const [dp, cnt] of daypartCounts.entries()) {
      if (cnt > bestDaypartCount) {
        bestDaypart = dp;
        bestDaypartCount = cnt;
      }
    }
    const bestDaypartPct = Math.round((bestDaypartCount / activeSliceCatches.length) * 100);

    return {
      count: activeSliceCatches.length,
      bestCatch,
      topBait,
      topRig,
      medianDepth,
      topStructure,
      avgWaterTemp,
      avgAirTemp,
      avgFlowCfs,
      topPressureTrend,
      bestDaypart,
      bestDaypartPct,
    };
  }, [activeSliceCatches]);

  // Group catches by outing calendar date (newest first)
  const groupedOutings = useMemo(() => {
    const groups = new Map<
      string,
      {
        dateKey: string;
        dateLabel: string;
        catches: CatchLog[];
        bestWeight: number | null;
        flowCfs: number | null;
        tempF: number | null;
        pressureTrend: 'rising' | 'falling' | 'steady' | null;
      }
    >();

    for (const c of activeSliceCatches) {
      const d = new Date(c.timestamp);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      let group = groups.get(dateKey);
      if (!group) {
        group = {
          dateKey,
          dateLabel: d.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          catches: [],
          bestWeight: null,
          flowCfs: null,
          tempF: null,
          pressureTrend: null,
        };
        groups.set(dateKey, group);
      }
      group.catches.push(c);
      if (typeof c.weightLbs === 'number' && (group.bestWeight === null || c.weightLbs > group.bestWeight)) {
        group.bestWeight = c.weightLbs;
      }
      if (group.flowCfs === null && typeof c.environmentalSnapshot?.usgsFlowCfs === 'number') {
        group.flowCfs = c.environmentalSnapshot.usgsFlowCfs;
      }
      if (group.tempF === null) {
        const t = c.environmentalSnapshot?.waterTempF ?? c.environmentalSnapshot?.airTempF;
        if (typeof t === 'number') group.tempF = Math.round(t);
      }
      if (group.pressureTrend === null && c.environmentalSnapshot?.pressureTrend) {
        group.pressureTrend = c.environmentalSnapshot.pressureTrend;
      }
    }

    return Array.from(groups.values());
  }, [activeSliceCatches]);

  const activePeriodLabel = useMemo(() => {
    const yearSuffix = selectedYear !== null ? ` ${selectedYear}` : '';
    if (selectedMonth !== null) {
      return `${MONTH_FULL[selectedMonth]}${yearSuffix}`;
    }
    return selectedYear !== null ? `All of ${selectedYear}` : 'All Months';
  }, [selectedMonth, selectedYear]);

  const renderTrendIcon = (trend: 'rising' | 'falling' | 'steady' | null) => {
    if (trend === 'rising') return <TrendingUp className="w-3.5 h-3.5 text-cyan-400 inline" />;
    if (trend === 'falling') return <TrendingDown className="w-3.5 h-3.5 text-amber-400 inline" />;
    if (trend === 'steady') return <Minus className="w-3.5 h-3.5 text-emerald-400 inline" />;
    return null;
  };

  return (
    <div id="catches-over-time-view" className="space-y-5">
      {/* 1. Compact Filter Strip: Year + Species */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <span>Catches Over Time</span>
          </div>

          {/* Year selector */}
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <button
              type="button"
              onClick={() => setSelectedYear(null)}
              className={`px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                selectedYear === null
                  ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              All Years
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                  selectedYear === yr
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </div>

        {/* Species strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80 font-mono text-xs">
          {availableSpecies.map((sp) => {
            const isSelected = selectedSpecies === sp.key;
            return (
              <button
                key={sp.key}
                type="button"
                onClick={() => setSelectedSpecies(sp.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                    : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {sp.key !== 'all' && (
                  <span className={`w-2 h-2 rounded-full ${getSpeciesDotClass(sp.key)}`} />
                )}
                <span>{sp.label}</span>
                <span className="text-[10px] text-slate-400">{sp.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 12-Month Catch Bar Chart (Jan - Dec) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white font-mono">
              Monthly Bite Calendar
            </h2>
            <p className="text-[11px] text-slate-400">
              Tap any month to see what bit, what worked, and where they held.
            </p>
          </div>
          {selectedMonth !== null && (
            <button
              type="button"
              onClick={() => setSelectedMonth(null)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-mono font-bold text-slate-200 border border-slate-700 transition cursor-pointer shrink-0"
            >
              Show All Months
            </button>
          )}
        </div>

        <div className="grid grid-cols-12 gap-1 sm:gap-2 pt-3 pb-1 items-end h-44 select-none">
          {monthlyStats.buckets.map((bucket) => {
            const isSelected = selectedMonth === bucket.monthIdx;
            const isCurrentMonth = bucket.monthIdx === currentMonthIdx;
            const heightPct =
              bucket.count === 0
                ? 6
                : Math.max(16, Math.round((bucket.count / monthlyStats.maxCount) * 100));

            return (
              <button
                key={bucket.monthIdx}
                type="button"
                onClick={() =>
                  setSelectedMonth((prev) => (prev === bucket.monthIdx ? null : bucket.monthIdx))
                }
                title={`${MONTH_FULL[bucket.monthIdx]}: ${bucket.count} ${
                  bucket.count === 1 ? 'catch' : 'catches'
                }`}
                className="flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer focus:outline-none"
              >
                <span
                  className={`text-[10px] sm:text-[11px] font-mono font-bold tabular-nums leading-none transition-colors ${
                    bucket.count === 0
                      ? 'text-slate-700'
                      : isSelected
                      ? 'text-amber-300'
                      : 'text-slate-300 group-hover:text-white'
                  }`}
                >
                  {bucket.count > 0 ? bucket.count : '·'}
                </span>

                <div className="w-full flex-1 flex items-end justify-center px-0.5 sm:px-1">
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full max-w-[34px] rounded-t-md transition-all duration-200 ${
                      bucket.count === 0
                        ? isSelected
                          ? 'bg-slate-700 border border-amber-400/70'
                          : 'bg-slate-800/70 group-hover:bg-slate-700/80'
                        : isSelected
                        ? 'bg-gradient-to-t from-amber-500 to-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                        : selectedMonth !== null
                        ? 'bg-cyan-500/30 group-hover:bg-cyan-400/60'
                        : 'bg-gradient-to-t from-cyan-600 to-cyan-400 group-hover:from-cyan-500 group-hover:to-cyan-300'
                    }`}
                  />
                </div>

                <div className="flex flex-col items-center gap-0.5">
                  <span
                    className={`text-[10px] sm:text-[11px] font-mono font-bold transition-colors ${
                      isSelected
                        ? 'text-amber-300'
                        : isCurrentMonth
                        ? 'text-cyan-300'
                        : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  >
                    <span className="sm:hidden">{MONTH_TINY[bucket.monthIdx]}</span>
                    <span className="hidden sm:inline">{MONTH_SHORT[bucket.monthIdx]}</span>
                  </span>
                  <span
                    className={`w-1 h-1 rounded-full ${
                      isCurrentMonth ? 'bg-cyan-400' : 'bg-transparent'
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. "What Worked" Summary Card + Outing List */}
      {!summary ? (
        <div className="p-8 text-center rounded-2xl bg-slate-900 border border-slate-800 font-mono space-y-2">
          <Fish className="w-10 h-10 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-200">
            No catches logged for {activePeriodLabel}
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Tap another month on the bar chart above or clear your filters to explore your logbook history.
          </p>
        </div>
      ) : (
        <>
          {/* What Worked Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 border border-cyan-500/30 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 font-bold">
                  What Worked · {activePeriodLabel}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-lg sm:text-xl font-extrabold text-white font-mono">
                    {summary.count} {summary.count === 1 ? 'Catch' : 'Catches'}
                  </h3>
                  {summary.bestCatch && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-amber-300 bg-amber-500/15 border border-amber-500/35 px-2.5 py-0.5 rounded-lg">
                      <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      Best: {summary.bestCatch.weightLbs} lb {getShortSpeciesName(summary.bestCatch.species)}
                    </span>
                  )}
                </div>
              </div>

              {onViewOnMap && (
                <button
                  type="button"
                  id="btn-over-time-show-on-map"
                  onClick={() =>
                    onViewOnMap({
                      month: selectedMonth,
                      year: selectedYear,
                      species: selectedSpecies === 'all' ? null : selectedSpecies,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-orange-500 text-white font-mono font-bold text-xs shadow-lg transition active:scale-95 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Show {selectedMonth !== null ? MONTH_SHORT[selectedMonth] : 'All'} on Map</span>
                </button>
              )}
            </div>

            {/* 4 Quick Readout Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono">
              {/* Top Bait & Rig */}
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Anchor className="w-3 h-3 text-amber-400" />
                  <span>Top Bait & Rig</span>
                </div>
                <div className="text-sm font-bold text-white mt-1 truncate">
                  {summary.topBait || '—'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {summary.topRig || 'Standard Bottom Rig'}
                </div>
              </div>

              {/* Typical Depth & Spot */}
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ArrowDown className="w-3 h-3 text-cyan-400" />
                  <span>Typical Depth & Spot</span>
                </div>
                <div className="text-sm font-bold text-cyan-300 mt-1 tabular-nums">
                  {summary.medianDepth !== null ? `${summary.medianDepth} ft` : '—'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {summary.topStructure || 'River Channel'}
                </div>
              </div>

              {/* Conditions */}
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Waves className="w-3 h-3 text-sky-400" />
                  <span>Typical Conditions</span>
                </div>
                <div className="text-sm font-bold text-white mt-1 tabular-nums truncate">
                  {summary.avgWaterTemp !== null
                    ? `${summary.avgWaterTemp}°F Water`
                    : summary.avgAirTemp !== null
                    ? `${summary.avgAirTemp}°F Air`
                    : 'Not recorded'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 truncate tabular-nums">
                  {summary.avgFlowCfs !== null && (
                    <span>{summary.avgFlowCfs.toLocaleString()} CFS</span>
                  )}
                  {summary.avgFlowCfs !== null && summary.topPressureTrend && <span>·</span>}
                  {summary.topPressureTrend && (
                    <span className="inline-flex items-center gap-1 capitalize">
                      {renderTrendIcon(summary.topPressureTrend)}
                      {summary.topPressureTrend} baro
                    </span>
                  )}
                  {summary.avgFlowCfs === null && !summary.topPressureTrend && (
                    <span>Offline / no telemetry</span>
                  )}
                </div>
              </div>

              {/* Best Time of Day */}
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3 h-3 text-emerald-400" />
                  <span>Best Time of Day</span>
                </div>
                <div className="text-sm font-bold text-emerald-300 mt-1">
                  {summary.bestDaypart}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                  {summary.bestDaypartPct}% of catches
                </div>
              </div>
            </div>
          </div>

          {/* Catches Grouped by Outing Date */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400">
                Outings & Catches ({groupedOutings.length}{' '}
                {groupedOutings.length === 1 ? 'Day' : 'Days'})
              </h3>
              <span className="text-[11px] text-slate-500 font-mono">
                Tap any catch for full details
              </span>
            </div>

            {groupedOutings.map((outing) => (
              <div
                key={outing.dateKey}
                className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden"
              >
                {/* Outing Date Header */}
                <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 font-mono">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{outing.dateLabel}</span>
                    <span className="text-[11px] text-slate-400">
                      · {outing.catches.length} {outing.catches.length === 1 ? 'fish' : 'fish'}
                    </span>
                    {outing.bestWeight !== null && (
                      <span className="text-[11px] text-amber-300 font-bold">
                        · Best {outing.bestWeight}#
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                    {outing.tempF !== null && <span>{outing.tempF}°F</span>}
                    {outing.flowCfs !== null && (
                      <>
                        {outing.tempF !== null && <span>·</span>}
                        <span>{outing.flowCfs.toLocaleString()} CFS</span>
                      </>
                    )}
                    {outing.pressureTrend && (
                      <>
                        {(outing.tempF !== null || outing.flowCfs !== null) && <span>·</span>}
                        <span className="inline-flex items-center gap-1 capitalize">
                          {renderTrendIcon(outing.pressureTrend)}
                          {outing.pressureTrend}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Individual Catches */}
                <div className="divide-y divide-slate-800/60">
                  {outing.catches.map((c) => {
                    const timeStr = new Date(c.timestamp).toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: '2-digit',
                    });
                    const baitLabel = normalizeBaitName(c.baitRig || 'Cut Bait');
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectCatch?.(c)}
                        className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/50 transition cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${getSpeciesDotClass(
                                c.species
                              )}`}
                            />
                            <span className="text-xs sm:text-sm font-bold text-white">
                              {c.species}
                            </span>
                            {typeof c.weightLbs === 'number' && c.weightLbs > 0 && (
                              <span className="text-xs font-mono font-bold text-amber-300">
                                {c.weightLbs} lb
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-slate-400">{timeStr}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] font-mono text-slate-400">
                            <span className="text-slate-300">{baitLabel}</span>
                            {c.presentation && (
                              <>
                                <span>·</span>
                                <span>{c.presentation}</span>
                              </>
                            )}
                            {typeof c.waterDepthFeet === 'number' && c.waterDepthFeet > 0 && (
                              <>
                                <span>·</span>
                                <span className="text-cyan-300">{c.waterDepthFeet} ft</span>
                              </>
                            )}
                            {c.bottomStructure && (
                              <>
                                <span>·</span>
                                <span>{c.bottomStructure}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default CatchesOverTime;
