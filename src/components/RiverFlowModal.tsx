import React, { useState, useEffect } from 'react';
import {
  X,
  Waves,
  TrendingUp,
  TrendingDown,
  Minus,
  MapPin,
  Check,
  RefreshCw,
  Thermometer,
  Compass,
  Info,
  Home,
  Search,
  Loader2,
  Lock,
  Navigation,
  Trash2,
} from 'lucide-react';
import {
  EnvironmentalSnapshot,
  HomeWatersGaugeConfig,
  RiverFlowLevel,
  RiverFlowTrend,
  UsgsGaugeSummary,
} from '../types';
import {
  getHomeWatersGauge,
  getPinnedUsgsGaugeId,
  searchUsgsGaugesByQuery,
  setHomeWatersGauge,
  setPinnedUsgsGaugeId,
} from '../services/weatherAndWaterService';

interface RiverFlowModalProps {
  isOpen: boolean;
  onClose: () => void;
  weather: EnvironmentalSnapshot | null;
  lat?: number | null;
  lon?: number | null;
  onSelectGauge: (gauge: UsgsGaugeSummary | null) => void;
  onHomeWatersChanged?: (gauge: UsgsGaugeSummary | null, config: HomeWatersGaugeConfig | null) => void;
  onRefreshData?: () => void;
}

function getCatfishFlowAdvice(
  trend: RiverFlowTrend | undefined,
  level: RiverFlowLevel | undefined
): {
  headline: string;
  summary: string;
  tactics: string[];
  accentText: string;
  accentBg: string;
  accentBorder: string;
} {
  if (level === 'high') {
    return {
      headline: 'Heavy Current Surging — Watch Debris & Fish Tight Seams',
      summary:
        'Water is pushing hard from heavy dam generation or rain runoff. Big catfish pull out of the main channel blast and stack behind wing dams, bridge pilings, creek mouths, and flooded eddies.',
      tactics: [
        'Skip the wide-open main channel and anchor along current breaks, rock eddies, and slack creek mouths.',
        'Step up sinker weight (4–8 oz no-roll or bank sinker) so bait holds bottom without tumbling.',
        'Watch for floating logs and heavy debris when running between holes.',
      ],
      accentText: 'text-rose-300',
      accentBg: 'bg-rose-950/35',
      accentBorder: 'border-rose-500/40',
    };
  }

  if (trend === 'rising' || level === 'pushing') {
    return {
      headline: 'Water Rising & Current Pushing — Prime Feeding Trigger',
      summary:
        'Rising flow (often from upstream dam generation) flushes shad and forage off flats and turns on active feeding lanes. Blue and channel catfish line up facing into the current along drop-offs and ledges.',
      tactics: [
        'Anchor upstream of channel ledges, humps, or rock piles and let fresh cut bait carry scent downstream.',
        'Drift or drag baits along the 10–20 ft channel edge while current is moving smoothly.',
        'If fishing below a dam, watch shoreline waterlines closely as generation rises.',
      ],
      accentText: 'text-cyan-300',
      accentBg: 'bg-cyan-950/35',
      accentBorder: 'border-cyan-500/40',
    };
  }

  if (trend === 'falling') {
    return {
      headline: 'Water Falling — Fish Pull Deeper Toward Main Channel',
      summary:
        'As water drops or turbines shut down, baitfish back off shallow banks and catfish slide toward the main river channel, deeper bends, and timber drop-offs.',
      tactics: [
        'Move off shallow flats and target the deeper side of channel ledges and outside river bends.',
        'Downsize sinkers as current eases so baits present naturally without snagging.',
        'Work slower, tighter pockets around submerged timber and deep holes.',
      ],
      accentText: 'text-amber-300',
      accentBg: 'bg-amber-950/35',
      accentBorder: 'border-amber-500/40',
    };
  }

  if (level === 'low') {
    return {
      headline: 'Light, Steady Flow — Target Deep Holes & Timber Cover',
      summary:
        'With minimal current moving, scent disperses more slowly and fish tend to hold tight to deep structure, shaded holes, and logjams instead of chasing along open seams.',
      tactics: [
        'Use fresh, bloody cut bait or lively bluegill/shad to draw fish in without strong current scent trails.',
        'Spread rods across multiple depths (shallow ledge lip down into the deepest hole).',
        'Slow-troll or bump baits directly over structure to trigger reaction strikes.',
      ],
      accentText: 'text-slate-200',
      accentBg: 'bg-slate-900/70',
      accentBorder: 'border-slate-700',
    };
  }

  return {
    headline: 'Normal, Steady Current — Classic Predictable Bite',
    summary:
      'Stable river level and steady current let catfish settle into textbook feeding lanes along channel ledges, sandbars, and timber edges.',
    tactics: [
      'Fish high-percentage structure: outside bends, channel drop-offs, and creek-mouth confluences.',
      'Set a staggered rod spread from ledge top down into the deeper channel trough.',
      'Check upstream gauges below—any spike upstream will reach your stretch in a few hours.',
    ],
    accentText: 'text-emerald-300',
    accentBg: 'bg-emerald-950/35',
    accentBorder: 'border-emerald-500/40',
  };
}

export const RiverFlowModal: React.FC<RiverFlowModalProps> = ({
  isOpen,
  onClose,
  weather,
  lat,
  lon,
  onSelectGauge,
  onHomeWatersChanged,
  onRefreshData,
}) => {
  const [pinnedId, setPinnedId] = useState<string | null>(() => getPinnedUsgsGaugeId());
  const [homeConfig, setHomeConfig] = useState<HomeWatersGaugeConfig | null>(() => getHomeWatersGauge());
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Home Waters search state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<UsgsGaugeSummary[]>([]);
  const [searchResolvedPlace, setSearchResolvedPlace] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPinnedId(getPinnedUsgsGaugeId());
    setHomeConfig(getHomeWatersGauge());
    setSearchError(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const nearbyGauges = weather?.usgsNearbyGauges || [];
  const hasGauge = Boolean(
    weather?.usgsSiteId || weather?.usgsFlowCfs !== undefined || weather?.usgsStageFt !== undefined
  );
  const advice = getCatfishFlowAdvice(weather?.usgsFlowTrend, weather?.usgsFlowLevel);
  const isShowingHomeWaters = Boolean(
    weather?.usgsIsHomeWaters ||
      (homeConfig && weather?.usgsSiteId && weather.usgsSiteId === homeConfig.siteId)
  );
  const refLat = lat ?? 32.461;
  const refLon = lon ?? -84.9877;

  const handlePinGauge = (gauge: UsgsGaugeSummary) => {
    // If user explicitly picks a local gauge while Home Waters was hard-locked, switch Home Waters to fallback mode
    if (homeConfig?.alwaysUse && homeConfig.siteId !== gauge.siteId) {
      const updatedHome: HomeWatersGaugeConfig = { ...homeConfig, alwaysUse: false };
      setHomeWatersGauge(updatedHome);
      setHomeConfig(updatedHome);
    }
    setPinnedUsgsGaugeId(gauge.siteId);
    setPinnedId(gauge.siteId);
    onSelectGauge(gauge);
  };

  const handleResetAuto = () => {
    setPinnedUsgsGaugeId(null);
    setPinnedId(null);
    if (homeConfig?.alwaysUse) {
      const updatedHome: HomeWatersGaugeConfig = { ...homeConfig, alwaysUse: false };
      setHomeWatersGauge(updatedHome);
      setHomeConfig(updatedHome);
    }
    onSelectGauge(null);
  };

  const handleSaveAsHomeWaters = (gauge: UsgsGaugeSummary, alwaysUse?: boolean) => {
    const nextConfig: HomeWatersGaugeConfig = {
      siteId: gauge.siteId,
      siteName: gauge.siteName,
      lat: gauge.lat,
      lon: gauge.lon,
      alwaysUse: alwaysUse ?? homeConfig?.alwaysUse ?? false,
    };
    setHomeWatersGauge(nextConfig);
    setHomeConfig(nextConfig);
    setIsSearchOpen(false);
    setSearchResults([]);
    setSearchQuery('');
    setSearchResolvedPlace(null);
    setSearchError(null);
    onHomeWatersChanged?.({ ...gauge, isHomeWaters: true }, nextConfig);
  };

  const handleToggleHomeMode = (alwaysUse: boolean) => {
    if (!homeConfig) return;
    const nextConfig: HomeWatersGaugeConfig = { ...homeConfig, alwaysUse };
    setHomeWatersGauge(nextConfig);
    setHomeConfig(nextConfig);
    if (alwaysUse) {
      setPinnedUsgsGaugeId(null);
      setPinnedId(null);
    }
    onHomeWatersChanged?.(weather?.usgsHomeWatersGauge ?? null, nextConfig);
  };

  const handleClearHomeWaters = () => {
    setHomeWatersGauge(null);
    setHomeConfig(null);
    onHomeWatersChanged?.(null, null);
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setIsSearching(true);
    setSearchError(null);
    setSearchResults([]);
    setSearchResolvedPlace(null);

    try {
      const { gauges, resolvedLocation } = await searchUsgsGaugesByQuery(q, refLat, refLon);
      setSearchResolvedPlace(resolvedLocation ?? null);
      if (gauges.length === 0) {
        setSearchError(
          resolvedLocation
            ? `No active USGS gauges reported near ${resolvedLocation}. Try a nearby river city or an 8-digit USGS station number.`
            : 'No matching location or active USGS gauge found. Try "City, ST", a 5-digit zip code, or an 8-digit USGS Station ID.'
        );
      } else {
        setSearchResults(gauges);
      }
    } catch {
      setSearchError('Could not reach USGS right now. Check your connection and try again.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleManualRefresh = () => {
    if (!onRefreshData) return;
    setIsRefreshing(true);
    onRefreshData();
    setTimeout(() => setIsRefreshing(false), 900);
  };

  const renderTrendIcon = (trend?: RiverFlowTrend, className = 'w-4 h-4') => {
    if (trend === 'rising') return <TrendingUp className={`${className} text-cyan-400`} />;
    if (trend === 'falling') return <TrendingDown className={`${className} text-amber-400`} />;
    return <Minus className={`${className} text-emerald-400`} />;
  };

  const showSearchBox = isSearchOpen || (!homeConfig && !hasGauge);

  return (
    <div
      className="fixed inset-0 z-[5000] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="River Flow & USGS Gauge Picker"
        className="w-full max-w-2xl max-h-[90dvh] bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Waves className="w-5 h-5 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
                  River Current & Gauge Monitor
                </h2>
                {isShowingHomeWaters && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 rounded shrink-0">
                    <Home className="w-2.5 h-2.5" />
                    Home
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 truncate">
                {weather?.usgsSiteName
                  ? `${weather.usgsSiteName}${weather.usgsDistanceMiles !== undefined ? ` · ${weather.usgsDistanceMiles} mi ${weather.usgsBearingCompass || ''}` : ''}`
                  : 'Live USGS Stream & Lake Gauges'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onRefreshData && (
              <button
                type="button"
                onClick={handleManualRefresh}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                title="Refresh live USGS river readings"
                aria-label="Refresh live USGS river readings"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              aria-label="Close river current guide"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {!hasGauge ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 text-center space-y-2">
              <Waves className="w-8 h-8 text-slate-500 mx-auto" />
              <h3 className="text-sm font-bold text-white">No Active USGS Gauge Within 25 Miles</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Set a <strong className="text-slate-200">Home Waters</strong> gauge below so your river bar always stays live with your go-to river—even when you are at home, at the office, or fishing an ungauged pond.
              </p>
            </div>
          ) : (
            <>
              {/* Plain-English Fishing Verdict Banner */}
              <div className={`rounded-xl border p-4 space-y-3 ${advice.accentBg} ${advice.accentBorder}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                      {renderTrendIcon(weather?.usgsFlowTrend, 'w-4 h-4')}
                      <span>Plain-English Readout: {weather?.usgsFlowPlainLabel || 'Normal · Steady'}</span>
                    </div>
                    <h3 className={`text-base font-bold leading-snug ${advice.accentText}`}>
                      {advice.headline}
                    </h3>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {advice.summary}
                </p>

                <ul className="space-y-1.5 pt-1 border-t border-white/10">
                  {advice.tactics.map((tip, idx) => (
                    <li key={idx} className="text-xs text-slate-300 flex items-start gap-2">
                      <span className="text-cyan-400 font-bold mt-0.5">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Active Gauge Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider">River Flow</div>
                  <div className="text-base sm:text-lg font-bold text-white mt-0.5">
                    {weather?.usgsFlowCfs !== undefined ? weather.usgsFlowCfs.toLocaleString() : '—'}
                    {weather?.usgsFlowCfs !== undefined && (
                      <span className="text-[10px] text-slate-400 ml-1">CFS</span>
                    )}
                  </div>
                  {weather?.usgsFlowChangePercent !== undefined && (
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      6h: {weather.usgsFlowChangePercent > 0 ? '+' : ''}
                      {weather.usgsFlowChangePercent}%
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider">Water Level</div>
                  <div className="text-base sm:text-lg font-bold text-cyan-300 mt-0.5">
                    {weather?.usgsStageFt !== undefined ? weather.usgsStageFt.toFixed(2) : '—'}
                    {weather?.usgsStageFt !== undefined && (
                      <span className="text-[10px] text-slate-400 ml-1">FT</span>
                    )}
                  </div>
                  {weather?.usgsStageDeltaFt !== undefined && (
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      6h: {weather.usgsStageDeltaFt > 0 ? '+' : ''}
                      {weather.usgsStageDeltaFt.toFixed(2)} ft
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider">6h Trend</div>
                  <div className="flex items-center gap-1.5 text-base sm:text-lg font-bold text-white mt-0.5 capitalize">
                    {renderTrendIcon(weather?.usgsFlowTrend, 'w-4 h-4')}
                    <span>{weather?.usgsFlowTrend || 'Steady'}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {weather?.usgsDistanceMiles !== undefined
                      ? `${weather.usgsDistanceMiles} mi ${weather.usgsBearingCompass || ''}`
                      : 'Active gauge'}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Thermometer className="w-3 h-3 text-sky-400" />
                    <span>Water Temp</span>
                  </div>
                  <div className="text-base sm:text-lg font-bold text-sky-300 mt-0.5">
                    {weather?.waterTempF !== undefined ? `${weather.waterTempF}°F` : 'N/A'}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {weather?.waterTempF !== undefined ? 'USGS sensor' : 'Not on gauge'}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Home Waters Default / Fallback Gauge Section */}
          <div className="rounded-xl border border-amber-500/25 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Home className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Home Waters Gauge</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Your go-to river gauge. Always stays live when you are away from the water—or lock it on full-time.
                </p>
              </div>
              {homeConfig && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsSearchOpen((prev) => !prev)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 border border-slate-700 transition cursor-pointer"
                  >
                    {isSearchOpen ? 'Cancel' : 'Change'}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearHomeWaters}
                    className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-700/80 transition cursor-pointer"
                    title="Clear Home Waters gauge"
                    aria-label="Clear Home Waters gauge"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {homeConfig ? (
              <div className="space-y-2.5">
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-200 truncate">{homeConfig.siteName}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>USGS #{homeConfig.siteId}</span>
                      {weather?.usgsHomeWatersGauge?.flowCfs !== undefined && (
                        <>
                          <span>·</span>
                          <span className="text-slate-200">
                            {weather.usgsHomeWatersGauge.flowCfs.toLocaleString()} CFS
                          </span>
                        </>
                      )}
                      {weather?.usgsHomeWatersGauge?.stageFt !== undefined && (
                        <>
                          <span>·</span>
                          <span className="text-cyan-300">
                            {weather.usgsHomeWatersGauge.stageFt.toFixed(1)} ft
                          </span>
                        </>
                      )}
                      {weather?.usgsHomeWatersGauge?.plainLabel && (
                        <>
                          <span>·</span>
                          <span>{weather.usgsHomeWatersGauge.plainLabel}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {weather?.usgsHomeWatersGauge && weather.usgsSiteId !== homeConfig.siteId && (
                    <button
                      type="button"
                      onClick={() => onSelectGauge({ ...weather.usgsHomeWatersGauge!, isHomeWaters: true })}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-[11px] font-semibold text-amber-300 transition cursor-pointer shrink-0"
                    >
                      View Now
                    </button>
                  )}
                </div>

                {/* Behavior Mode Toggle */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleHomeMode(false)}
                    className={`px-3 py-2 rounded-lg border text-left transition cursor-pointer ${
                      !homeConfig.alwaysUse
                        ? 'bg-cyan-950/45 border-cyan-500/50 text-white'
                        : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Navigation className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Auto GPS + Fallback</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Nearest river when near water; Home Waters when away
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleHomeMode(true)}
                    className={`px-3 py-2 rounded-lg border text-left transition cursor-pointer ${
                      homeConfig.alwaysUse
                        ? 'bg-amber-950/40 border-amber-500/50 text-white'
                        : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Always Home Waters</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Always monitor this station everywhere you go
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              !showSearchBox && (
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  className="w-full py-2.5 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-bold text-amber-200 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Search & Set Home Waters Gauge</span>
                </button>
              )
            )}

            {/* Inline Home Waters Search Box (City, Zip, or USGS Site ID) */}
            {showSearchBox && (
              <div className="space-y-2.5 pt-1">
                <form onSubmit={handleSearchSubmit} className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="City, ST, Zip, or USGS # (e.g. Columbus, GA or 02341460)"
                      className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearching || !searchQuery.trim()}
                    className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    {isSearching ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    <span>Find</span>
                  </button>
                </form>

                {searchError && (
                  <p className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-500/25 rounded-lg px-3 py-2">
                    {searchError}
                  </p>
                )}

                {searchResults.length > 0 && (
                  <div className="space-y-1.5">
                    {searchResolvedPlace && (
                      <div className="text-[11px] text-slate-400">
                        Active USGS gauges near <strong className="text-slate-200">{searchResolvedPlace}</strong> — tap one to save as Home Waters:
                      </div>
                    )}
                    <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-slate-950/70 max-h-56 overflow-y-auto">
                      {searchResults.map((g) => (
                        <button
                          key={g.siteId}
                          type="button"
                          onClick={() => handleSaveAsHomeWaters(g)}
                          className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-amber-950/30 transition cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">{g.siteName}</div>
                            <div className="flex flex-wrap items-center gap-x-2 mt-0.5 text-[11px] font-mono text-slate-400 tabular-nums">
                              <span>#{g.siteId}</span>
                              {g.flowCfs !== undefined && (
                                <>
                                  <span>·</span>
                                  <span className="text-slate-200">{g.flowCfs.toLocaleString()} CFS</span>
                                </>
                              )}
                              {g.stageFt !== undefined && (
                                <>
                                  <span>·</span>
                                  <span className="text-cyan-300">{g.stageFt.toFixed(1)} ft</span>
                                </>
                              )}
                              <span>·</span>
                              <span>{g.plainLabel}</span>
                            </div>
                          </div>
                          <span className="px-2 py-1 rounded-md bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300 shrink-0">
                            Set Home
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Nearby River Gauges Picker (For Fishing Between 2 Dams or Downriver) */}
          {nearbyGauges.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-cyan-400" />
                    <span>Nearby River Gauges ({nearbyGauges.length})</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Tap any upstream or downstream gauge to track it, or tap the house icon to save it as Home Waters.
                  </p>
                </div>
                {(pinnedId || homeConfig?.alwaysUse) && (
                  <button
                    type="button"
                    onClick={handleResetAuto}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 border border-slate-700 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Auto Nearest
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
                {nearbyGauges.map((g) => {
                  const isActive = weather?.usgsSiteId === g.siteId;
                  const isPinned = pinnedId === g.siteId;
                  const isHome = homeConfig?.siteId === g.siteId;
                  return (
                    <div
                      key={g.siteId}
                      className={`flex items-center justify-between gap-2 px-3.5 py-3 transition ${
                        isActive
                          ? 'bg-cyan-950/40 hover:bg-cyan-950/55'
                          : 'hover:bg-slate-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handlePinGauge(g)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white truncate">
                            {g.siteName}
                          </span>
                          {isHome && (
                            <span className="text-[10px] font-mono text-amber-300 shrink-0">
                              Home
                            </span>
                          )}
                          {isPinned && !isHome && (
                            <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                              Pinned
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1 text-[11px] font-mono text-slate-400 tabular-nums">
                          <span className="inline-flex items-center gap-1 text-slate-300">
                            <MapPin className="w-3 h-3 text-slate-500" />
                            {g.distanceMiles} mi {g.bearingCompass}
                          </span>
                          <span>·</span>
                          <span className="text-slate-200">{g.plainLabel}</span>
                          {g.flowCfs !== undefined && (
                            <>
                              <span>·</span>
                              <span>{g.flowCfs.toLocaleString()} CFS</span>
                            </>
                          )}
                          {g.stageFt !== undefined && (
                            <>
                              <span>·</span>
                              <span>{g.stageFt.toFixed(1)} ft</span>
                            </>
                          )}
                          {g.waterTempF !== undefined && (
                            <>
                              <span>·</span>
                              <span className="text-sky-300">{g.waterTempF}°F</span>
                            </>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSaveAsHomeWaters(g);
                          }}
                          title={isHome ? 'Saved as Home Waters' : 'Set as Home Waters gauge'}
                          aria-label={isHome ? 'Saved as Home Waters' : `Set ${g.siteName} as Home Waters`}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            isHome
                              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                              : 'bg-slate-900/70 border-slate-700/80 text-slate-400 hover:text-amber-300 hover:border-amber-500/40'
                          }`}
                        >
                          <Home className="w-3.5 h-3.5" />
                        </button>
                        {renderTrendIcon(g.trend, 'w-4 h-4')}
                        <button
                          type="button"
                          onClick={() => handlePinGauge(g)}
                          aria-label={`Select ${g.siteName}`}
                          className={`w-6 h-6 rounded-full flex items-center justify-center border cursor-pointer ${
                            isActive
                              ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                              : 'border-slate-700 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Downriver & Between-Dams Field Note */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/40 p-3.5 flex items-start gap-2.5 text-xs text-slate-400 leading-relaxed">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-slate-200">Reading flow far from a dam:</strong> Dam releases typically travel <strong className="text-slate-200">1.5 to 3 mph</strong> downstream. If you are 15 miles below a dam or between two dams, check an upstream gauge to spot incoming current surges hours before they arrive—and a downstream gauge to see if the lower dam is pulling water through your pool.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RiverFlowModal;

