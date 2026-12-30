import React, { useRef, useState, useEffect, useMemo } from 'react';
import {
  Wind,
  Thermometer,
  Waves,
  TrendingUp,
  TrendingDown,
  Minus,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Home,
} from 'lucide-react';
import { BankedMapInfo, BankingProgress, EnvironmentalSnapshot, SolunarData } from '../types';
import {
  BarometerCommandBezel,
  MiniBarometerDial,
  getCatfishPressureVerdict,
} from './FishingBarometerDial';
import { offlineMapService } from '../services/offlineMapService';
import { getSolarSkyState } from '../utils/solunar';

export interface TickerMapBezelControls {
  heatActive: boolean;
  onToggleHeat: () => void;
  activeFiltersCount: number;
  filterOpen: boolean;
  onToggleFilters: () => void;
  offlineOpen: boolean;
  onToggleOffline: () => void;
}

interface LiveTickerProps {
  weather: EnvironmentalSnapshot | null;
  solunar: SolunarData;
  lat?: number | null;
  lon?: number | null;
  isLoading?: boolean;
  isMapView?: boolean;
  mapBezelControls?: TickerMapBezelControls;
  onOpenMoonGuide?: () => void;
  onOpenPressureGuide?: () => void;
  onOpenRiverGuide?: () => void;
}

const LAUNCH_PIN_STORAGE_KEY = 'bglb_barometer_launch_pin_v1';
const LAUNCH_PIN_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function readLaunchPinPressure(): number | null {
  try {
    const raw = localStorage.getItem(LAUNCH_PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.pressureInHg === 'number' &&
      !Number.isNaN(parsed.pressureInHg)
    ) {
      if (
        typeof parsed?.pinnedAt === 'number' &&
        Date.now() - parsed.pinnedAt > LAUNCH_PIN_MAX_AGE_MS
      ) {
        localStorage.removeItem(LAUNCH_PIN_STORAGE_KEY);
        return null;
      }
      return parsed.pressureInHg;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Plain-English moon phase helper for compact non-map tabs.
 */
function getSimplifiedMoonInfo(phaseName: string, pct: number): {
  icon: string;
  shortLabel: string;
} {
  const p = (phaseName || '').toLowerCase();
  if (p.includes('new')) return { icon: '🌑', shortLabel: `New (${pct}%)` };
  if (p.includes('waxing crescent')) return { icon: '🌒', shortLabel: `Crescent (${pct}%)` };
  if (p.includes('first quarter')) return { icon: '🌓', shortLabel: `Half (${pct}%)` };
  if (p.includes('waxing gibbous')) return { icon: '🌔', shortLabel: `Gibbous (${pct}%)` };
  if (p.includes('full')) return { icon: '🌕', shortLabel: `Full (${pct}%)` };
  if (p.includes('waning gibbous')) return { icon: '🌖', shortLabel: `Gibbous (${pct}%)` };
  if (p.includes('last quarter') || p.includes('third quarter')) return { icon: '🌗', shortLabel: `Half (${pct}%)` };
  if (p.includes('waning crescent')) return { icon: '🌘', shortLabel: `Crescent (${pct}%)` };
  if (pct >= 95) return { icon: '🌕', shortLabel: `Full (${pct}%)` };
  if (pct >= 60) return { icon: '🌔', shortLabel: `Gibbous (${pct}%)` };
  if (pct >= 40) return { icon: '🌓', shortLabel: `Half (${pct}%)` };
  if (pct >= 10) return { icon: '🌒', shortLabel: `Crescent (${pct}%)` };
  return { icon: '🌑', shortLabel: `New (${pct}%)` };
}

export const LiveTicker: React.FC<LiveTickerProps> = ({
  weather,
  solunar,
  lat,
  lon,
  isMapView = false,
  mapBezelControls,
  onOpenMoonGuide,
  onOpenPressureGuide,
  onOpenRiverGuide,
}) => {
  const tickerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [launchPinInHg, setLaunchPinInHg] = useState<number | null>(() => readLaunchPinPressure());
  const [skyClockTick, setSkyClockTick] = useState<number>(() => Date.now());

  // Live 50-mile offline banking status for the right-lower bezel button
  const [bankedInfo, setBankedInfo] = useState<BankedMapInfo>(() => offlineMapService.getBankedInfo());
  const [bankingProgress, setBankingProgress] = useState<BankingProgress>({
    isBanking: false,
    downloaded: 0,
    total: 0,
    percent: 0,
  });

  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasMovedRef = useRef(false);

  // Update the GPS/UTC Sky Arc position once per minute
  useEffect(() => {
    const timer = setInterval(() => setSkyClockTick(Date.now()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // Subscribe to offline map status for the 50-Mi bezel indicator
  useEffect(() => {
    const unsubInfo = offlineMapService.subscribeInfo((info) => setBankedInfo(info));
    const unsubProg = offlineMapService.subscribeProgress((prog) => setBankingProgress(prog));
    return () => {
      unsubInfo();
      unsubProg();
    };
  }, []);

  // Keep gold reference needle in sync when user pins/resets launch pressure in PressureGuideModal
  useEffect(() => {
    const syncPin = () => setLaunchPinInHg(readLaunchPinPressure());
    window.addEventListener('bglb_barometer_pin_changed', syncPin);
    window.addEventListener('storage', syncPin);
    return () => {
      window.removeEventListener('bglb_barometer_pin_changed', syncPin);
      window.removeEventListener('storage', syncPin);
    };
  }, []);

  const checkScroll = () => {
    const el = tickerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 6);
  };

  useEffect(() => {
    checkScroll();
    const el = tickerRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll);
    return () => {
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [isMapView, weather?.usgsSiteId, weather?.waterTempF]);

  const handleMouseDown = (e: React.MouseEvent) => {
    const el = tickerRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftRef.current = el.scrollLeft;
    hasMovedRef.current = false;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !tickerRef.current) return;
    const x = e.pageX - tickerRef.current.offsetLeft;
    const walk = x - startXRef.current;
    if (Math.abs(walk) > 4) {
      hasMovedRef.current = true;
      tickerRef.current.scrollLeft = scrollLeftRef.current - walk;
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const scrollByAmount = (offset: number) => {
    if (tickerRef.current) {
      tickerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  const pressure = weather?.pressureInHg ?? 29.92;
  const rawTrend = weather?.pressureTrend ?? 'steady';
  const airTemp = weather?.airTempF ?? 74;
  const waterTemp = weather?.waterTempF;
  const windSpeed = weather?.windSpeedMph ?? 6;
  const windDir = weather?.windDirectionCompass ?? 'SSW';

  const isWeatherPending = weather === null;
  const hasUsgsGauge = Boolean(
    weather?.usgsSiteId || weather?.usgsFlowCfs !== undefined || weather?.usgsStageFt !== undefined
  );
  const flowPlainLabel = isWeatherPending
    ? 'Loading…'
    : hasUsgsGauge
    ? weather?.usgsFlowPlainLabel || 'Normal · Steady'
    : 'Set Home';
  const flowTrend = weather?.usgsFlowTrend ?? 'steady';
  const flowLevel = weather?.usgsFlowLevel ?? 'normal';

  const flowColorClass = !hasUsgsGauge
    ? 'text-slate-400'
    : flowLevel === 'high'
    ? 'text-rose-300'
    : flowTrend === 'rising' || flowLevel === 'pushing'
    ? 'text-cyan-300'
    : flowTrend === 'falling'
    ? 'text-amber-300'
    : 'text-emerald-300';

  const referencePressure = useMemo(() => {
    if (launchPinInHg !== null) return launchPinInHg;
    if (typeof weather?.pressure3hAgoInHg === 'number') return weather.pressure3hAgoInHg;
    if (rawTrend === 'rising') return Math.round((pressure - 0.05) * 100) / 100;
    if (rawTrend === 'falling') return Math.round((pressure + 0.05) * 100) / 100;
    return pressure;
  }, [launchPinInHg, weather?.pressure3hAgoInHg, pressure, rawTrend]);

  // Live 3-hour meteorological trend (never overwritten by the gold Launch Pin bookmark)
  const activeTrend: 'rising' | 'falling' | 'steady' = rawTrend;

  const pressureVerdict = useMemo(
    () => getCatfishPressureVerdict(pressure, activeTrend),
    [pressure, activeTrend]
  );

  // Pure GPS + UTC solar sky state (immune to border-river timezone flips)
  const solarSky = useMemo(
    () => getSolarSkyState(new Date(skyClockTick), lat ?? 32.461, lon ?? -84.9877),
    [skyClockTick, lat, lon]
  );

  const offlineReady = bankedInfo.status === 'ready' && bankedInfo.tileCount > 0;
  const showFullCommandPod = Boolean(isMapView && mapBezelControls);
  const moonInfo = getSimplifiedMoonInfo(solunar.moonPhaseName, solunar.moonIlluminationPercent);

  return (
    <div className="relative z-[26] w-full max-w-full min-w-0 flex-shrink-0 bg-slate-900 border-b border-slate-800 flex items-stretch h-10 overflow-visible">
      {/* 1. INTEGRATED BAROMETRIC PRESSURE + SKY ARC + CURVED BEZEL COMMAND POD (Pinned Left) */}
      <div
        id="ticker-barometer-pod"
        className={`relative z-30 flex items-center shrink-0 h-full border-r border-slate-800/90 transition font-mono ${
          showFullCommandPod
            ? 'px-1.5 sm:px-2.5 bg-slate-900'
            : `pl-2.5 sm:pl-3 pr-2.5 sm:pr-3.5 gap-1.5 sm:gap-2 ${pressureVerdict.podTintClass}`
        }`}
      >
        {showFullCommandPod && mapBezelControls ? (
          <div className="relative w-[138px] sm:w-[172px] h-full shrink-0 flex items-start justify-center">
            <div
              id="barometer-command-pod-circle"
              className="absolute top-[1px] left-0 w-[138px] h-[138px] sm:w-[172px] sm:h-[172px] rounded-full"
            >
              {/* Seamless top bridge blending the circular collar into the dark slate info bar */}
              <div className="pointer-events-none absolute -top-[1px] left-[16px] right-[16px] h-[40px] bg-slate-900 rounded-t-full" />
              <BarometerCommandBezel
                pressureInHg={pressure}
                referencePressureInHg={referencePressure}
                trend={activeTrend}
                onOpenPressureGuide={() => onOpenPressureGuide?.()}
                isDaytime={solarSky.isDaytime}
                skyProgress={solarSky.progress}
                skyPhase={solarSky.phase}
                weatherCondition={weather?.weatherCondition ?? 'clear'}
                weatherLabel={weather?.weatherLabel ?? 'Clear Sky'}
                moonPhaseName={solunar.moonPhaseName}
                moonIlluminationPercent={solunar.moonIlluminationPercent}
                solunarRating={solunar.currentRating}
                nextEventLabel={solarSky.nextEventLabel}
                onOpenSkyMoonGuide={() => onOpenMoonGuide?.()}
                heatActive={mapBezelControls.heatActive}
                onToggleHeat={mapBezelControls.onToggleHeat}
                activeFiltersCount={mapBezelControls.activeFiltersCount}
                filterOpen={mapBezelControls.filterOpen}
                onToggleFilters={mapBezelControls.onToggleFilters}
                offlineReady={offlineReady}
                isBanking={bankingProgress.isBanking}
                bankingPercent={bankingProgress.percent}
                offlineOpen={mapBezelControls.offlineOpen}
                onToggleOffline={mapBezelControls.onToggleOffline}
                className="relative z-10 w-full h-full"
              />
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onOpenPressureGuide?.()}
              className="shrink-0 cursor-pointer"
              title={`${pressure.toFixed(2)} inHg (${activeTrend}) — ${pressureVerdict.summary}`}
            >
              <MiniBarometerDial
                pressureInHg={pressure}
                referencePressureInHg={referencePressure}
                trend={activeTrend}
                compact={true}
                className="w-7 h-7 hover:scale-110 transition-transform"
              />
            </button>

            {/* Pressure Number + Trend Arrow + Fishing Bite Verdict (Non-Map Tabs Only) */}
            <button
              type="button"
              id="ticker-barometer-btn"
              onClick={() => onOpenPressureGuide?.()}
              title={`${pressure.toFixed(2)} inHg (${activeTrend}) — ${pressureVerdict.summary}. Tap to open Fishing Barometer & Pressure Guide.`}
              className="flex items-center gap-1.5 whitespace-nowrap h-full cursor-pointer group"
            >
              <div className="flex items-center gap-0.5 tabular-nums">
                <span className="font-bold text-xs text-white group-hover:underline decoration-white/40 underline-offset-2">
                  {pressure.toFixed(2)}
                </span>
                {activeTrend === 'falling' && (
                  <TrendingDown
                    className={`w-3.5 h-3.5 ${pressureVerdict.trendTextClass} shrink-0`}
                    aria-label="Falling"
                  />
                )}
                {activeTrend === 'rising' && (
                  <TrendingUp
                    className={`w-3.5 h-3.5 ${pressureVerdict.trendTextClass} shrink-0`}
                    aria-label="Rising"
                  />
                )}
                {activeTrend === 'steady' && (
                  <Minus
                    className={`w-3 h-3 ${pressureVerdict.trendTextClass} shrink-0`}
                    aria-label="Steady"
                  />
                )}
              </div>

              <span
                className={`text-[9px] sm:text-[10px] px-1.5 py-0.5 rounded uppercase tracking-wide leading-none whitespace-nowrap ${pressureVerdict.badgeClass}`}
              >
                {pressureVerdict.badgeText}
              </span>
            </button>
          </>
        )}
      </div>

      {/* Scrollable Telemetry Track: Wind, Air/Water Temp, Plain-English River Flow (+ Sky/Moon on non-map tabs) */}
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-200)}
            aria-label="Scroll environmental ticker left"
            className="absolute left-0 top-0 bottom-0 z-20 flex items-center justify-center px-1 bg-gradient-to-r from-slate-950 via-slate-950/90 to-transparent text-slate-300 hover:text-white transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(200)}
            aria-label="Scroll environmental ticker right"
            className="absolute right-0 top-0 bottom-0 z-20 flex items-center justify-center px-1 bg-gradient-to-l from-slate-950 via-slate-950/90 to-transparent text-cyan-400 hover:text-white transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}

        <div
          id="live-environmental-ticker"
          ref={tickerRef}
          aria-label="Live River & Weather Conditions"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="w-full h-full max-w-full min-w-0 select-none overflow-x-auto no-scrollbar shadow-inner touch-pan-x overscroll-x-contain cursor-grab active:cursor-grabbing scroll-smooth"
        >
          <div
            className={`flex items-center min-w-full w-max lg:w-full lg:grid ${
              showFullCommandPod ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
            } text-xs font-mono tabular-nums divide-x divide-slate-800/80 h-full whitespace-nowrap`}
          >
            {/* 2. Wind Speed & Direction */}
            <div
              className="flex items-center px-3 sm:px-4 h-full shrink-0 gap-1.5 bg-slate-950/30 lg:justify-center"
              title={`Wind ${Math.round(windSpeed)} mph from ${windDir}`}
            >
              <Wind className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                WIND
              </span>
              <span className="font-bold text-white whitespace-nowrap">
                {Math.round(windSpeed)} mph {windDir}
              </span>
            </div>

            {/* 3. Air Temp (+ Live Water Temp when reported by active USGS gauge) */}
            <div
              className="flex items-center px-3 sm:px-4 h-full shrink-0 gap-1.5 bg-slate-950/30 lg:justify-center"
              title={
                waterTemp !== undefined
                  ? `Air ${Math.round(airTemp)}°F · Water ${waterTemp}°F`
                  : `Air Temperature ${Math.round(airTemp)}°F`
              }
            >
              <Thermometer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                AIR
              </span>
              <span className="font-bold text-amber-300 whitespace-nowrap">
                {Math.round(airTemp)}°F
              </span>
              {waterTemp !== undefined && (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <Droplets className="w-3 h-3 text-cyan-400 shrink-0" />
                  <span className="font-bold text-cyan-300 whitespace-nowrap">
                    {waterTemp}°F
                  </span>
                </>
              )}
            </div>

            {/* 4. Plain-English River Current & Tappable Gauge Picker */}
            <button
              type="button"
              id="ticker-river-flow-btn"
              onClick={() => {
                if (hasMovedRef.current) return;
                onOpenRiverGuide?.();
              }}
              className="flex items-center px-3 sm:px-4 h-full shrink-0 gap-1.5 bg-slate-950/30 hover:bg-slate-800/70 lg:justify-center cursor-pointer transition text-left group"
              title={
                weather?.usgsSiteName
                  ? `${weather.usgsSiteName}${weather.usgsIsHomeWaters ? ' (Home Waters)' : ''} — ${flowPlainLabel}. Tap for plain-English river current guide & Home Waters settings.`
                  : 'Tap to inspect nearby USGS river gauges or set your Home Waters gauge'
              }
            >
              <Waves className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                RIVER
              </span>
              {hasUsgsGauge && weather?.usgsIsHomeWaters && (
                <Home className="w-3 h-3 text-amber-400 shrink-0" aria-label="Home Waters" />
              )}
              <span className={`font-bold whitespace-nowrap group-hover:underline decoration-white/30 underline-offset-2 ${flowColorClass}`}>
                {flowPlainLabel}
              </span>
              {hasUsgsGauge && flowTrend === 'rising' && (
                <TrendingUp className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-label="Rising" />
              )}
              {hasUsgsGauge && flowTrend === 'falling' && (
                <TrendingDown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-label="Falling" />
              )}
              {hasUsgsGauge && weather?.usgsStageDeltaFt !== undefined && Math.abs(weather.usgsStageDeltaFt) >= 0.1 && (
                <span className="hidden md:inline text-[11px] text-slate-400 whitespace-nowrap">
                  ({weather.usgsStageDeltaFt > 0 ? '+' : ''}
                  {weather.usgsStageDeltaFt.toFixed(1)} ft)
                </span>
              )}
            </button>

            {/* 5. Compact Sky/Moon access ONLY on non-map tabs (on Map View, Sky & Moon live on the upper bezel arc!) */}
            {!showFullCommandPod && (
              <button
                type="button"
                onClick={() => {
                  if (hasMovedRef.current) return;
                  onOpenMoonGuide?.();
                }}
                className="flex items-center px-3 sm:px-4 h-full shrink-0 gap-1.5 bg-slate-950/30 hover:bg-slate-800/70 lg:justify-center cursor-pointer transition text-left group"
                title={`${weather?.weatherLabel || 'Sky'} · ${solarSky.nextEventLabel} · ${solunar.moonPhaseName}. Tap for Sun & Lunar Guide.`}
              >
                <span className="text-sm leading-none shrink-0">{moonInfo.icon}</span>
                <span className="font-bold text-slate-200 group-hover:text-white whitespace-nowrap">
                  {moonInfo.shortLabel}
                </span>
                <span className="hidden xl:inline text-[11px] text-slate-400">
                  · {solarSky.nextEventLabel}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveTicker;
