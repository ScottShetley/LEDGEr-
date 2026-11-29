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
} from 'lucide-react';
import { BankedMapInfo, BankingProgress, EnvironmentalSnapshot, SolunarData } from '../types';
import {
  BarometerCommandBezel,
  MiniBarometerDial,
  getCatfishPressureVerdict,
} from './FishingBarometerDial';
import { offlineMapService } from '../services/offlineMapService';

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
  isLoading?: boolean;
  isMapView?: boolean;
  mapBezelControls?: TickerMapBezelControls;
  onOpenMoonGuide?: () => void;
  onOpenPressureGuide?: () => void;
}

const LAUNCH_PIN_STORAGE_KEY = 'bglb_barometer_launch_pin_v1';

function readLaunchPinPressure(): number | null {
  try {
    const raw = localStorage.getItem(LAUNCH_PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.pressureInHg === 'number' && !Number.isNaN(parsed.pressureInHg)) {
      return parsed.pressureInHg;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Plain-English moon phase helper with percentage and phase icon.
 */
function getSimplifiedMoonInfo(phaseName: string, pct: number): {
  icon: string;
  label: string;
  shortLabel: string;
} {
  const p = (phaseName || '').toLowerCase();

  if (p.includes('new')) {
    return { icon: '🌑', label: `New Moon (${pct}% full)`, shortLabel: `New (${pct}%)` };
  }
  if (p.includes('waxing crescent')) {
    return { icon: '🌒', label: `Crescent Moon (${pct}% full)`, shortLabel: `Crescent (${pct}%)` };
  }
  if (p.includes('first quarter')) {
    return { icon: '🌓', label: `Half Moon (${pct}% full)`, shortLabel: `Half (${pct}%)` };
  }
  if (p.includes('waxing gibbous')) {
    return { icon: '🌔', label: `Nearly Full (${pct}% full)`, shortLabel: `Gibbous (${pct}%)` };
  }
  if (p.includes('full')) {
    return { icon: '🌕', label: `Full Moon (${pct}% full)`, shortLabel: `Full (${pct}%)` };
  }
  if (p.includes('waning gibbous')) {
    return { icon: '🌖', label: `Nearly Full (${pct}% full)`, shortLabel: `Gibbous (${pct}%)` };
  }
  if (p.includes('last quarter') || p.includes('third quarter')) {
    return { icon: '🌗', label: `Half Moon (${pct}% full)`, shortLabel: `Half (${pct}%)` };
  }
  if (p.includes('waning crescent')) {
    return { icon: '🌘', label: `Crescent Moon (${pct}% full)`, shortLabel: `Crescent (${pct}%)` };
  }

  // Fallback heuristic based on percentage
  if (pct >= 95) return { icon: '🌕', label: `Full Moon (${pct}%)`, shortLabel: `Full (${pct}%)` };
  if (pct >= 60) return { icon: '🌔', label: `Nearly Full (${pct}%)`, shortLabel: `Gibbous (${pct}%)` };
  if (pct >= 40) return { icon: '🌓', label: `Half Moon (${pct}%)`, shortLabel: `Half (${pct}%)` };
  if (pct >= 10) return { icon: '🌒', label: `Crescent Moon (${pct}%)`, shortLabel: `Crescent (${pct}%)` };
  return { icon: '🌑', label: `New Moon (${pct}%)`, shortLabel: `New (${pct}%)` };
}

export const LiveTicker: React.FC<LiveTickerProps> = ({
  weather,
  solunar,
  isMapView = false,
  mapBezelControls,
  onOpenMoonGuide,
  onOpenPressureGuide,
}) => {
  const tickerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [launchPinInHg, setLaunchPinInHg] = useState<number | null>(() => readLaunchPinPressure());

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
  }, [isMapView]);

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
  const airTemp = weather?.airTempF ?? 79;
  const windSpeed = weather?.windSpeedMph ?? 6;
  const windDir = weather?.windDirectionCompass ?? 'SSW';
  const flowCfs = weather?.usgsFlowCfs ?? 41300;
  const stageFt = weather?.usgsStageFt ?? 15.72;

  const referencePressure = useMemo(() => {
    if (launchPinInHg !== null) return launchPinInHg;
    if (typeof weather?.pressure3hAgoInHg === 'number') return weather.pressure3hAgoInHg;
    if (rawTrend === 'rising') return Math.round((pressure - 0.05) * 100) / 100;
    if (rawTrend === 'falling') return Math.round((pressure + 0.05) * 100) / 100;
    return pressure;
  }, [launchPinInHg, weather?.pressure3hAgoInHg, pressure, rawTrend]);

  const activeTrend: 'rising' | 'falling' | 'steady' = useMemo(() => {
    if (launchPinInHg !== null) {
      const delta = pressure - launchPinInHg;
      if (delta > 0.02) return 'rising';
      if (delta < -0.02) return 'falling';
      return 'steady';
    }
    return rawTrend;
  }, [launchPinInHg, pressure, rawTrend]);

  const pressureVerdict = useMemo(
    () => getCatfishPressureVerdict(pressure, activeTrend),
    [pressure, activeTrend]
  );

  const offlineReady = bankedInfo.status === 'ready' && bankedInfo.tileCount > 0;

  const isMajorFeed = solunar.currentRating === 'Major';
  const isMinorFeed = solunar.currentRating === 'Minor';

  const moonInfo = getSimplifiedMoonInfo(
    solunar.moonPhaseName,
    solunar.moonIlluminationPercent
  );

  return (
    <div className="relative z-[26] w-full max-w-full min-w-0 flex-shrink-0 bg-slate-900 border-b border-slate-800 flex items-stretch h-10 overflow-visible">
      {/* 1. INTEGRATED BAROMETRIC PRESSURE + CURVED BEZEL COMMAND POD (Pinned Left) */}
      <div
        id="ticker-barometer-pod"
        className={`relative z-30 flex items-center shrink-0 h-full pr-2.5 sm:pr-3.5 border-r border-slate-800/90 transition font-mono ${
          isMapView ? 'pl-1.5 sm:pl-2.5 gap-2 sm:gap-2.5' : 'pl-2.5 sm:pl-3 gap-1.5 sm:gap-2'
        } ${pressureVerdict.podTintClass}`}
      >
        {/* Tactical Map: Full Molded Barometer + 3 Curved Bezel Buttons (Heat / Filters / 50-Mi) */}
        {isMapView && mapBezelControls ? (
          <div className="relative w-[138px] sm:w-[172px] h-full shrink-0 flex items-start justify-center">
            <div className="absolute top-[1px] left-0 w-[138px] h-[138px] sm:w-[172px] sm:h-[172px] rounded-full">
              {/* Seamless top bridge blending the circular collar into the dark slate info bar */}
              <div className="pointer-events-none absolute -top-[1px] left-[16px] right-[16px] h-[40px] bg-slate-900 rounded-t-full" />
              <BarometerCommandBezel
                pressureInHg={pressure}
                referencePressureInHg={referencePressure}
                trend={activeTrend}
                onOpenPressureGuide={() => onOpenPressureGuide?.()}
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
        )}

        {/* Pressure Number + Trend Arrow + Fishing Bite Verdict Pill */}
        <button
          type="button"
          id="ticker-barometer-btn"
          onClick={() => onOpenPressureGuide?.()}
          title={`${pressure.toFixed(2)} inHg (${activeTrend}) — ${pressureVerdict.summary}. Tap to open Fishing Barometer & Pressure Guide.`}
          className="flex items-center gap-1.5 whitespace-nowrap h-full cursor-pointer group"
        >
          <div className="flex items-center gap-0.5">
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
      </div>

      {/* Scrollable Telemetry Track: Wind, Temp, River Flow, Moon */}
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        {/* Scroll Left Quick Button */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-220)}
            aria-label="Scroll environmental ticker left"
            className="absolute left-0 top-0 bottom-0 z-20 flex items-center justify-center px-1 bg-gradient-to-r from-slate-950 via-slate-950/90 to-transparent text-slate-300 hover:text-white transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {/* Scroll Right Quick Button */}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(220)}
            aria-label="Scroll environmental ticker right"
            className="absolute right-0 top-0 bottom-0 z-20 flex items-center justify-center px-1 bg-gradient-to-l from-slate-950 via-slate-950/90 to-transparent text-cyan-400 hover:text-white transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 animate-pulse" />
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
          <div className="flex items-center min-w-full w-max xl:w-full xl:grid xl:grid-cols-4 text-xs font-mono divide-x divide-slate-800/80 h-full whitespace-nowrap">
            {/* 2. Wind Speed & Direction -> WIND */}
            <div
              className="flex items-center px-3 sm:px-3.5 h-full shrink-0 space-x-1.5 bg-slate-950/30 xl:justify-center"
              title="Wind Speed and Direction"
            >
              <Wind className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                WIND:
              </span>
              <span className="font-bold text-white whitespace-nowrap">
                {Math.round(windSpeed)} mph {windDir}
              </span>
            </div>

            {/* 3. Surface Air Temp -> AIR TEMP */}
            <div
              className="flex items-center px-3 sm:px-3.5 h-full shrink-0 space-x-1.5 bg-slate-950/30 xl:justify-center"
              title="Air Temperature"
            >
              <Thermometer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                <span className="hidden sm:inline">AIR </span>TEMP:
              </span>
              <span className="font-bold text-amber-300 whitespace-nowrap">
                {Math.round(airTemp)}°F
              </span>
            </div>

            {/* 4. USGS River Flow -> RIVER FLOW */}
            <div
              className="flex items-center px-3 sm:px-3.5 h-full shrink-0 space-x-1.5 bg-slate-950/30 xl:justify-center"
              title={weather?.usgsSiteName ?? 'River Current Flow & Water Level'}
            >
              <Waves className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
                <span className="hidden sm:inline">RIVER </span>FLOW:
              </span>
              <span className="font-bold text-emerald-300 whitespace-nowrap">
                {flowCfs ? `${flowCfs.toLocaleString()} CFS` : '41,300 CFS'}
              </span>
              {stageFt && (
                <span className="text-[11px] text-cyan-300 font-semibold whitespace-nowrap ml-0.5">
                  • {stageFt.toFixed(1)} ft
                </span>
              )}
            </div>

            {/* 5. Moon & Bite Status -> MOON & BITE (Clickable for Lunar Guide) */}
            <button
              type="button"
              onClick={() => {
                if (hasMovedRef.current) return;
                onOpenMoonGuide?.();
              }}
              className={`flex items-center px-3 sm:px-3.5 h-full shrink-0 space-x-1.5 xl:justify-center cursor-pointer transition text-left group ${
                isMajorFeed
                  ? 'bg-emerald-950/40 border-l border-emerald-500/40 hover:bg-emerald-900/60'
                  : isMinorFeed
                  ? 'bg-amber-950/40 border-l border-amber-500/40 hover:bg-amber-900/60'
                  : 'bg-slate-950/30 hover:bg-indigo-950/50 hover:border-indigo-500/30'
              }`}
              title="Click to open Lunar Fishing Master Guide (auto-focused on current phase)"
            >
              <span className="text-sm shrink-0 leading-none group-hover:scale-110 transition">
                {moonInfo.icon}
              </span>
              <span className="font-bold text-white whitespace-nowrap group-hover:underline decoration-indigo-400/50 underline-offset-2">
                <span className="hidden md:inline">{moonInfo.label}</span>
                <span className="md:hidden">{moonInfo.shortLabel}</span>
              </span>
              <span
                className={`ml-1 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase whitespace-nowrap shrink-0 ${
                  isMajorFeed
                    ? 'bg-emerald-400 text-slate-950 animate-pulse'
                    : isMinorFeed
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {isMajorFeed ? '🔥 PEAK' : isMinorFeed ? '⚡ ACTIVE' : 'NORMAL'}
              </span>
              <span className="ml-1 text-[8px] font-mono px-1 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold uppercase tracking-tighter opacity-70 group-hover:opacity-100 transition hidden lg:inline">
                GUIDE
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveTicker;
