import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Calendar,
  Award,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Thermometer,
  Waves,
  Anchor,
  Fish,
  ArrowUpDown,
} from 'lucide-react';
import { CatchLog } from '../types';
import {
  ProvenSpot,
  SpotRadiusYards,
  DEFAULT_SPOT_RADIUS_YARDS,
  groupCatchesIntoSpots,
  filterProvenSpots,
  getShortSpeciesLabel,
  formatFlowBadge,
} from '../utils/spotGrouping';

export interface ViewSpotOnMapRequest {
  spotId: string;
  lat: number;
  lon: number;
  minSpotFish: number;
  multiDaySpotsOnly: boolean;
  spotRadiusYards: SpotRadiusYards;
  species: string | null;
}

interface ProvenSpotsViewProps {
  catches: CatchLog[];
  onSelectCatch?: (catchLog: CatchLog) => void;
  onViewSpotOnMap?: (request: ViewSpotOnMapRequest) => void;
}

type SortMode = 'fish' | 'days' | 'biggest' | 'recent';

function getSpeciesDotClass(species: string): string {
  if (species.includes('Blue')) return 'bg-sky-400';
  if (species.includes('Flathead')) return 'bg-amber-400';
  if (species.includes('Channel')) return 'bg-emerald-400';
  if (species.includes('Bullhead')) return 'bg-purple-400';
  return 'bg-slate-400';
}

export const ProvenSpotsView: React.FC<ProvenSpotsViewProps> = ({
  catches,
  onSelectCatch,
  onViewSpotOnMap,
}) => {
  const [minSpotFish, setMinSpotFish] = useState<number>(2);
  const [multiDayOnly, setMultiDayOnly] = useState<boolean>(false);
  const [radiusYards, setRadiusYards] = useState<SpotRadiusYards>(DEFAULT_SPOT_RADIUS_YARDS);
  const [selectedSpecies, setSelectedSpecies] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortMode>('fish');
  const [expandedSpotIds, setExpandedSpotIds] = useState<Record<string, boolean>>({});

  // Available species pills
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
      label: key === 'all' ? 'All' : getShortSpeciesLabel(key),
      count: counts[key] || 0,
    }));
  }, [catches]);

  // Filter catches by selected species before grouping into spots
  const speciesCatches = useMemo(() => {
    if (selectedSpecies === 'all') return catches;
    return catches.filter((c) => c.species === selectedSpecies);
  }, [catches, selectedSpecies]);

  // Group into fixed-radius spots
  const allSpots = useMemo(
    () => groupCatchesIntoSpots(speciesCatches, radiusYards),
    [speciesCatches, radiusYards]
  );

  // Apply fish count + multi-day filter + sorting
  const filteredSpots = useMemo(() => {
    const matched = filterProvenSpots(allSpots, {
      minSpotFish,
      multiDayOnly,
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'days') {
        if (b.uniqueDaysCount !== a.uniqueDaysCount) return b.uniqueDaysCount - a.uniqueDaysCount;
        return b.totalFish - a.totalFish;
      }
      if (sortBy === 'biggest') {
        const bw = b.heaviestCatch?.weightLbs ?? 0;
        const aw = a.heaviestCatch?.weightLbs ?? 0;
        if (bw !== aw) return bw - aw;
        return b.totalFish - a.totalFish;
      }
      if (sortBy === 'recent') {
        return b.latestTimestamp - a.latestTimestamp;
      }
      // Default: most fish, then most separate days
      if (b.totalFish !== a.totalFish) return b.totalFish - a.totalFish;
      return b.uniqueDaysCount - a.uniqueDaysCount;
    });
  }, [allSpots, minSpotFish, multiDayOnly, sortBy]);

  const totalMatchingFish = useMemo(
    () => filteredSpots.reduce((sum, s) => sum + s.totalFish, 0),
    [filteredSpots]
  );
  const multiDayCount = useMemo(
    () => filteredSpots.filter((s) => s.uniqueDaysCount >= 2).length,
    [filteredSpots]
  );

  const toggleExpand = (spotId: string) => {
    setExpandedSpotIds((prev) => ({
      ...prev,
      [spotId]: !prev[spotId],
    }));
  };

  if (catches.length === 0) {
    return (
      <div className="p-8 text-center bg-slate-900 border border-slate-800 rounded-2xl font-mono text-slate-400">
        <MapPin className="w-10 h-10 mx-auto text-slate-600 mb-2" />
        <h2 className="text-base font-bold text-slate-200">No logged spots yet.</h2>
        <p className="text-xs text-slate-500 mt-1">
          Log catches with GPS pins and LEDGEr will automatically rank your multi-fish spots and day logs here.
        </p>
      </div>
    );
  }

  return (
    <div id="proven-spots-view" className="space-y-4">
      {/* Unified Filter & Controls Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/25 border border-amber-500/30 shadow-xl space-y-3.5 font-mono">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-amber-400 text-[11px] font-bold uppercase tracking-wider">
              <MapPin className="w-3.5 h-3.5" />
              <span>Proven Spots &amp; Day Logs</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
              {filteredSpots.length} {filteredSpots.length === 1 ? 'Spot' : 'Spots'} · {totalMatchingFish}{' '}
              {totalMatchingFish === 1 ? 'Fish' : 'Fish'}
              {multiDayCount > 0 ? (
                <span className="text-amber-300 text-xs font-bold ml-2">
                  ({multiDayCount} repeat-day)
                </span>
              ) : null}
            </h2>
          </div>

          {/* Sort dropdown */}
          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              aria-label="Sort spots"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="bg-slate-950 border border-slate-700 text-slate-200 text-xs font-bold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="fish">Sort: Most Fish</option>
              <option value="days">Sort: Most Days</option>
              <option value="biggest">Sort: Biggest Fish</option>
              <option value="recent">Sort: Most Recent</option>
            </select>
          </div>
        </div>

        {/* Row 1: Fish Count + Multi-Day Toggle + Spot Radius */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Fish count selector */}
          <div className="inline-flex rounded-xl bg-slate-950/90 border border-slate-800 p-1 gap-1">
            {[
              { val: 2, label: '2+ Fish' },
              { val: 3, label: '3+' },
              { val: 5, label: '5+' },
              { val: 0, label: 'All Spots' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setMinSpotFish(opt.val)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  minSpotFish === opt.val
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Multi-Day Repeat Toggle */}
          <button
            type="button"
            onClick={() => setMultiDayOnly((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
              multiDayOnly
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-amber-400" />
            <span>Multi-Day Only</span>
          </button>

          {/* Spot Radius selector */}
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-950/80 border border-slate-800 px-2 py-1 ml-auto">
            <span className="text-[10px] text-slate-500 uppercase font-bold mr-1">Radius</span>
            {([50, 100, 250] as SpotRadiusYards[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRadiusYards(r)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                  radiusYards === r
                    ? 'bg-slate-200 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {r}yd
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: Species Quick Filter */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {availableSpecies.map((sp) => {
            const isSelected = selectedSpecies === sp.key;
            return (
              <button
                key={sp.key}
                type="button"
                onClick={() => setSelectedSpecies(sp.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                    : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {sp.key !== 'all' && (
                  <span className={`w-2 h-2 rounded-full ${getSpeciesDotClass(sp.key)}`} />
                )}
                <span>{sp.label}</span>
                <span className="text-[10px] text-slate-500">{sp.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty Match State */}
      {filteredSpots.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-slate-900 border border-slate-800 font-mono space-y-2.5">
          <Fish className="w-10 h-10 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-200">
            No spots match this filter yet
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Try widening the spot radius to 250 yd, turning off Multi-Day Only, or switching to All Spots to inspect single-catch pins.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {radiusYards !== 250 && (
              <button
                type="button"
                onClick={() => setRadiusYards(250)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold border border-slate-700 cursor-pointer"
              >
                Try 250 yd Radius
              </button>
            )}
            {(minSpotFish > 0 || multiDayOnly || selectedSpecies !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setMinSpotFish(0);
                  setMultiDayOnly(false);
                  setSelectedSpecies('all');
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                Show All Spots
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSpots.map((spot: ProvenSpot, index: number) => {
            const visibleExpanded =
              expandedSpotIds[spot.id] !== undefined ? expandedSpotIds[spot.id] : index === 0;

            return (
              <div
                key={spot.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 hover:border-amber-500/40 shadow-lg overflow-hidden transition font-mono"
              >
                {/* Card Top Summary */}
                <div className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Fish Count Badge */}
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/50 flex flex-col items-center justify-center shrink-0">
                        <span className="text-base font-black text-amber-300 leading-none">
                          {spot.totalFish}
                        </span>
                        <span className="text-[9px] uppercase text-amber-400/90 font-bold mt-0.5">
                          fish
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                            {spot.topStructure}
                            {spot.avgDepthFt ? ` · ~${spot.avgDepthFt} ft avg` : ''}
                          </h3>
                          {spot.isActiveThisTimeOfYear && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                              <Sparkles className="w-3 h-3" />
                              Active This Time of Year
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="text-amber-300 font-bold">
                            {spot.uniqueDaysCount}{' '}
                            {spot.uniqueDaysCount === 1 ? 'Day' : 'Separate Days'}
                          </span>
                          {spot.heaviestCatch?.weightLbs ? (
                            <span className="inline-flex items-center gap-1 text-orange-300 font-bold">
                              <Award className="w-3.5 h-3.5 text-orange-400" />
                              Best: {spot.heaviestCatch.weightLbs} lb{' '}
                              {getShortSpeciesLabel(spot.heaviestCatch.species)}
                            </span>
                          ) : null}
                          {spot.topBait && (
                            <span className="inline-flex items-center gap-1 text-slate-300">
                              <Anchor className="w-3 h-3 text-slate-400" />
                              {spot.topBait}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 shrink-0 self-start">
                      {onViewSpotOnMap && (
                        <button
                          type="button"
                          onClick={() =>
                            onViewSpotOnMap({
                              spotId: spot.id,
                              lat: spot.lat,
                              lon: spot.lon,
                              minSpotFish: Math.max(minSpotFish, spot.totalFish >= 2 ? 2 : 0),
                              multiDaySpotsOnly: multiDayOnly,
                              spotRadiusYards: radiusYards,
                              species: selectedSpecies === 'all' ? null : selectedSpecies,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F97316] hover:bg-orange-500 text-white font-bold text-xs shadow transition active:scale-95 cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Show on Map</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSpotIds((prev) => ({
                            ...prev,
                            [spot.id]: !visibleExpanded,
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer"
                      >
                        <span>{visibleExpanded ? 'Hide Days' : 'Day Log'}</span>
                        {visibleExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Compact Dates Strip (Always visible at a glance) */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-500 uppercase font-bold mr-1">
                      Dates Caught:
                    </span>
                    {spot.dayGroups.map((dg) => (
                      <button
                        key={dg.dateKey}
                        type="button"
                        onClick={() => {
                          if (!visibleExpanded) toggleExpand(spot.id);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                          dg.isPriorYearSeasonalMatch
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-slate-950/90 border-slate-800 text-slate-300 hover:border-amber-500/40'
                        }`}
                      >
                        <span>{dg.shortDate}</span>
                        <span className="text-amber-400">({dg.totalFish})</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Expanded Day-by-Day Catch & Conditions Log */}
                {visibleExpanded && (
                  <div className="border-t border-slate-800 bg-slate-950/60 p-3 sm:p-4 space-y-2.5">
                    {spot.dayGroups.map((day) => {
                      const flowLabel = formatFlowBadge(day.flowTrend, day.flowLevel);
                      return (
                        <div
                          key={day.dateKey}
                          className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div className="px-3 py-2 bg-slate-900/80 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span className="font-bold text-white text-xs">{day.displayDate}</span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-bold">
                                {day.totalFish} fish
                              </span>
                              {day.isPriorYearSeasonalMatch && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[9px] font-bold">
                                  Near today
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-400">
                              {day.avgWaterTempF !== null && (
                                <span className="inline-flex items-center gap-0.5 text-cyan-300">
                                  <Thermometer className="w-3 h-3" />
                                  {day.avgWaterTempF}°F water
                                </span>
                              )}
                              {flowLabel && (
                                <span className="inline-flex items-center gap-0.5 text-sky-300">
                                  <Waves className="w-3 h-3" />
                                  {flowLabel}
                                </span>
                              )}
                              {day.topBait && (
                                <span className="text-slate-300">{day.topBait}</span>
                              )}
                            </div>
                          </div>

                          <div className="divide-y divide-slate-800/60">
                            {day.catches.map((c) => (
                              <div
                                key={c.id}
                                onClick={() => onSelectCatch?.(c)}
                                className="px-3 py-2 hover:bg-slate-900/70 transition flex items-center justify-between gap-2 cursor-pointer text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${getSpeciesDotClass(c.species)}`}
                                  />
                                  <span className="font-bold text-slate-100 truncate">
                                    {c.species}
                                  </span>
                                  {c.weightLbs ? (
                                    <span className="text-orange-400 font-bold shrink-0">
                                      {c.weightLbs} lb
                                    </span>
                                  ) : null}
                                  <span className="text-[11px] text-slate-500 truncate hidden sm:inline">
                                    • {c.waterDepthFeet} ft • {c.baitRig}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[10px] text-slate-500">
                                    {new Date(c.timestamp).toLocaleTimeString([], {
                                      hour: 'numeric',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
