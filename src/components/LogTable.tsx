import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  FileText,
  Download,
  Search,
  ArrowUpDown,
  Navigation,
  ChevronRight,
  ChevronLeft,
  Fish,
  Scale,
  Ruler,
  Waves,
  Gauge,
  Sparkles,
  Trash2,
  AlertTriangle,
  Award,
  Anchor,
  Sliders,
  Layers,
  Thermometer,
  RotateCw,
  MapPin,
  Eye,
  X,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { CatchLog } from '../types';
import { exportCatchesToCsv, exportCatchesToJson } from '../utils/storage';
import { resolvePhotoBlobUrl } from '../utils/indexedDb';

interface LogTableProps {
  catches: CatchLog[];
  onSelectCatch: (log: CatchLog) => void;
  onCenterOnMap: (lat: number, lon: number) => void;
  onDeleteCatch: (id: string) => void;
  onOpenTrophyCard?: (log: CatchLog) => void;
  isDemoMode?: boolean;
  onDemoIntercept?: (action: string) => void;
}

interface DeckCarouselViewProps {
  catches: CatchLog[];
  onSelectCatch: (log: CatchLog) => void;
  onCenterOnMap: (lat: number, lon: number) => void;
  onOpenTrophyCard?: (log: CatchLog) => void;
  onClose: () => void;
}

interface SideDeckCardProps {
  catchLog: CatchLog;
  side: 'left' | 'right';
  onClick: () => void;
}

const SideDeckCard: React.FC<SideDeckCardProps> = ({ catchLog, side, onClick }) => {
  const [thumbUrl, setThumbUrl] = useState<string>(catchLog.photoUrl || '');

  useEffect(() => {
    let active = true;
    setThumbUrl(catchLog.photoUrl || '');
    if (catchLog.id && (catchLog.photoUrl || catchLog.photoBlobId)) {
      resolvePhotoBlobUrl(catchLog.id).then((fresh) => {
        if (active && fresh) setThumbUrl(fresh);
      });
    }
    return () => {
      active = false;
    };
  }, [catchLog.id, catchLog.photoUrl, catchLog.photoBlobId]);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${side === 'left' ? 'Previous' : 'Next'}: ${catchLog.species}${catchLog.weightLbs ? ` (${catchLog.weightLbs} lbs)` : ''}`}
      className="hidden lg:flex relative h-[76%] max-h-[540px] aspect-[2.5/3.5] shrink-0 rounded-2xl border border-amber-500/35 bg-slate-900/90 overflow-hidden flex-col text-left opacity-40 hover:opacity-75 transition-all duration-300 cursor-pointer group shadow-2xl"
      style={{
        transform: side === 'left' ? 'perspective(1100px) rotateY(16deg) scale(0.92)' : 'perspective(1100px) rotateY(-16deg) scale(0.92)',
      }}
    >
      {/* Slim Header */}
      <div className="px-3 py-1.5 bg-slate-900 border-b border-white/10 flex items-center justify-between shrink-0">
        <span className="font-black text-[10px] tracking-tight text-slate-300">
          LEDGE<span className="text-[#F97316]">r</span>
        </span>
        <span className="font-mono text-[9px] text-slate-500">
          {new Date(catchLog.timestamp).getFullYear()}
        </span>
      </div>

      {/* Photo Preview */}
      <div className="relative flex-1 min-h-0 bg-slate-950 flex items-center justify-center overflow-hidden">
        {thumbUrl ? (
          <>
            <img
              src={thumbUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover blur-md brightness-35 scale-125 pointer-events-none"
            />
            <img
              src={thumbUrl}
              alt={catchLog.species}
              className="relative z-10 max-w-full max-h-full object-contain"
              referrerPolicy="no-referrer"
            />
          </>
        ) : (
          <Fish className="w-10 h-10 text-amber-500/30" />
        )}
        <div className="absolute inset-0 z-20 bg-slate-950/35 group-hover:bg-slate-950/10 transition-colors" />
      </div>

      {/* Compact Footer */}
      <div className="px-3 py-2 bg-slate-950 border-t border-white/10 shrink-0">
        <div className="font-bold text-xs text-slate-200 uppercase truncate">{catchLog.species}</div>
        <div className="font-mono text-[10px] text-amber-400/90 font-bold">
          {catchLog.weightLbs ? `${catchLog.weightLbs} LBS` : 'RECORD CATCH'}
        </div>
      </div>
    </button>
  );
};

const DeckCarouselView: React.FC<DeckCarouselViewProps> = ({
  catches,
  onOpenTrophyCard,
  onClose,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [imageLoadError, setImageLoadError] = useState(false);

  // Keep index within bounds if filters change
  useEffect(() => {
    if (currentIndex >= catches.length) {
      setCurrentIndex(Math.max(0, catches.length - 1));
    }
  }, [catches.length, currentIndex]);

  const currentCatch = catches[currentIndex];
  const prevIndex = catches.length > 1 ? (currentIndex - 1 + catches.length) % catches.length : -1;
  const nextIndex = catches.length > 1 ? (currentIndex + 1) % catches.length : -1;
  const prevCatch = catches.length >= 3 ? catches[prevIndex] : null;
  const nextCatch = catches.length >= 2 ? catches[nextIndex] : null;

  // Resolve fresh photo URL from IndexedDB when card changes
  useEffect(() => {
    setIsFlipped(false);
    setImageLoadError(false);
    if (!currentCatch) {
      setPhotoUrl('');
      return;
    }
    const initial = currentCatch.photoUrl || '';
    setPhotoUrl(initial);

    if (currentCatch.id && (currentCatch.photoUrl || currentCatch.photoBlobId)) {
      resolvePhotoBlobUrl(currentCatch.id).then((fresh) => {
        if (fresh) {
          setPhotoUrl(fresh);
          setImageLoadError(false);
        }
      });
    }
  }, [currentCatch?.id, currentCatch?.photoUrl]);

  const handleDeckImageError = async () => {
    if (currentCatch?.id) {
      try {
        const fresh = await resolvePhotoBlobUrl(currentCatch.id);
        if (fresh && fresh !== photoUrl) {
          setPhotoUrl(fresh);
          setImageLoadError(false);
          return;
        }
      } catch {
        // ignore
      }
    }
    setImageLoadError(true);
  };

  const jumpToIndex = useCallback((idx: number) => {
    if (idx < 0 || idx >= catches.length) return;
    setIsFlipped(false);
    setCurrentIndex(idx);
    try {
      if ('vibrate' in navigator) navigator.vibrate(10);
    } catch {}
  }, [catches.length]);

  const goToNext = useCallback(() => {
    if (catches.length <= 1) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % catches.length);
    try {
      if ('vibrate' in navigator) navigator.vibrate(12);
    } catch {}
  }, [catches.length]);

  const goToPrev = useCallback(() => {
    if (catches.length <= 1) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + catches.length) % catches.length);
    try {
      if ('vibrate' in navigator) navigator.vibrate(12);
    } catch {}
  }, [catches.length]);

  // Touch swipe support across the deck stage on mobile
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) {
      if (deltaX < 0) {
        goToNext();
      } else {
        goToPrev();
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  // Android hardware back button handler
  useEffect(() => {
    window.history.pushState({ isDeckFullscreen: true }, '');
    const handlePop = () => {
      onClose();
    };
    window.addEventListener('popstate', handlePop);
    return () => {
      window.removeEventListener('popstate', handlePop);
    };
  }, [onClose]);

  // Keyboard arrow & flip listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        goToNext();
      } else if (e.key === 'ArrowLeft') {
        goToPrev();
      } else if (e.key === ' ' || e.key === 'f') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToNext, goToPrev, onClose]);

  if (!currentCatch || catches.length === 0) {
    return (
      <div className="fixed inset-0 z-[2600] bg-slate-950/98 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-slate-100 select-none">
        <div className="p-8 text-center text-slate-400 font-mono text-xs bg-slate-900 rounded-3xl border border-slate-800 max-w-sm">
          <Fish className="w-12 h-12 mx-auto text-amber-500/40 mb-3 animate-pulse" />
          <p className="font-bold text-white text-base">No catches found in current deck filter.</p>
          <p className="text-xs text-slate-500 mt-1">Adjust search or filter tabs to browse cards.</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-mono text-xs font-bold transition border border-slate-700 cursor-pointer"
          >
            Back to Logbook
          </button>
        </div>
      </div>
    );
  }

  const env = currentCatch.environmentalSnapshot || {};
  const catchDate = new Date(currentCatch.timestamp);
  const catchYear = catchDate.getFullYear();
  const formattedDate = catchDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = catchDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const getCardNumber = () => {
    const hash = currentCatch.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return `#${(hash % 900 + 100)}`;
  };

  return (
    <div
      id="deck-showcase-theater-modal"
      className="fixed inset-0 z-[2600] bg-slate-950 flex flex-col justify-between text-slate-100 select-none overflow-hidden animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      {/* Subtle Ambient Photo Glow + Stage Spotlight */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {photoUrl && !imageLoadError && (
          <img
            src={photoUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover blur-3xl opacity-[0.16] scale-125 transition-opacity duration-500"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(245, 158, 11, 0.12) 0%, rgba(2, 6, 23, 0.72) 48%, rgba(2, 6, 23, 0.96) 100%)',
          }}
        />
      </div>

      {/* ================= ZONE 1: CLEAN TOP BAR (NEVER OVERLAPS CARD) ================= */}
      <div className="relative z-30 flex items-center justify-between gap-2 px-3 sm:px-6 pt-3 pb-2 shrink-0">
        {/* Left: Subtle Deck Title */}
        <div className="flex items-center gap-2 min-w-[40px] sm:min-w-[140px]">
          <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-xs font-bold tracking-wider text-slate-400">
            <span className="font-sans font-black text-white">
              LEDGE<span className="text-[#F97316]">r</span>
            </span>
            <span className="text-slate-600">/</span>
            <span className="text-amber-400/90">3D DECK</span>
          </span>
        </div>

        {/* Center: Active Card Status Pill */}
        <div className="px-3.5 py-1.5 rounded-full bg-slate-900/85 border border-slate-700/70 backdrop-blur-md shadow-lg flex items-center gap-2 font-mono text-[11px] sm:text-xs max-w-[70vw] sm:max-w-[55vw]">
          <span className="text-amber-400 font-black whitespace-nowrap">
            {currentIndex + 1} / {catches.length}
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-white font-bold uppercase truncate">{currentCatch.species}</span>
          {currentCatch.weightLbs && (
            <>
              <span className="text-slate-600 hidden xs:inline">•</span>
              <span className="text-amber-300 font-semibold whitespace-nowrap hidden xs:inline">
                {currentCatch.weightLbs} LBS
              </span>
            </>
          )}
        </div>

        {/* Right: Exit Button */}
        <div className="flex items-center justify-end min-w-[40px] sm:min-w-[140px]">
          <button
            type="button"
            id="exit-deck-theater-btn"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-900/85 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700/70 shadow-lg backdrop-blur-md transition cursor-pointer active:scale-90"
            title="Exit 3D Deck (Esc)"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
          </button>
        </div>
      </div>

      {/* ================= ZONE 2: CENTER 3D COVERFLOW CARD STAGE ================= */}
      <div
        id="deck-stage-wrapper"
        className="relative z-20 flex-1 min-h-0 w-full flex items-center justify-center px-11 sm:px-16 py-2 select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Left Navigation Arrow */}
        {catches.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToPrev();
            }}
            aria-label="Previous card"
            className="absolute left-1.5 sm:left-5 z-30 p-2 sm:p-3 rounded-full bg-slate-900/85 hover:bg-amber-500 hover:text-slate-950 text-amber-400 border border-amber-500/35 shadow-2xl transition cursor-pointer backdrop-blur-md active:scale-90"
          >
            <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
          </button>
        )}

        {/* Right Navigation Arrow */}
        {catches.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToNext();
            }}
            aria-label="Next card"
            className="absolute right-1.5 sm:right-5 z-30 p-2 sm:p-3 rounded-full bg-slate-900/85 hover:bg-amber-500 hover:text-slate-950 text-amber-400 border border-amber-500/35 shadow-2xl transition cursor-pointer backdrop-blur-md active:scale-90"
          >
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
          </button>
        )}

        {/* Coverflow Trio: Previous Preview + Active 3D Card + Next Preview */}
        <div className="w-full h-full flex items-center justify-center gap-6 xl:gap-10 min-h-0">
          {prevCatch && (
            <SideDeckCard catchLog={prevCatch} side="left" onClick={goToPrev} />
          )}

          {/* Active 3D Flippable Card (auto-fits between top bar and bottom dock) */}
          <div
            className="relative h-full max-h-[680px] aspect-[2.5/3.5] max-w-full cursor-pointer select-none group shrink-0"
            style={{ perspective: '1400px' }}
            onClick={(e) => {
              e.stopPropagation();
              setIsFlipped(!isFlipped);
            }}
          >
            <div
              className="w-full h-full duration-500 transition-transform relative"
              style={{
                transformStyle: 'preserve-3d',
                transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              }}
            >
              {/* ================= CARD FRONT (Clean Single-Frame Structure) ================= */}
              <div
                className="absolute inset-0 w-full h-full rounded-2xl border-2 border-amber-500/85 bg-slate-950 flex flex-col overflow-hidden"
                style={{
                  backfaceVisibility: 'hidden',
                  boxShadow:
                    '0 28px 60px -15px rgba(0, 0, 0, 0.92), 0 0 38px -10px rgba(245, 158, 11, 0.25), inset 0 0 0 1px rgba(255, 255, 255, 0.12)',
                }}
              >
                {/* Slim Header Strip */}
                <div className="px-3.5 py-2 bg-gradient-to-r from-slate-900 via-slate-900/95 to-slate-900 border-b border-amber-500/25 flex items-center justify-between shrink-0">
                  <span className="font-sans font-black text-xs sm:text-sm tracking-tight text-white">
                    LEDGE<span className="text-[#F97316]">r</span>
                  </span>
                  <span className="font-mono text-[10px] sm:text-[11px] font-bold tracking-wider text-amber-400/90">
                    {getCardNumber()} • {catchYear}
                  </span>
                </div>

                {/* Uncropped Photo Window (Preserves full photo dimensions) */}
                <div className="relative flex-1 min-h-0 bg-slate-950 flex items-center justify-center overflow-hidden group/photo">
                  {photoUrl && !imageLoadError ? (
                    <div className="relative w-full h-full flex items-center justify-center bg-slate-950 overflow-hidden">
                      {/* Ambient blurred backdrop for letterbox framing */}
                      <img
                        src={photoUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover blur-md brightness-35 scale-125 pointer-events-none"
                      />
                      {/* Sharp distortion-free uncropped photo */}
                      <img
                        src={photoUrl}
                        alt={currentCatch.species}
                        onError={handleDeckImageError}
                        className="relative z-10 max-w-full max-h-full object-contain shadow-2xl transition-all duration-200"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center p-4">
                      <Fish className="w-16 h-16 sm:w-20 sm:h-20 text-amber-500/35 mb-2 animate-pulse" />
                      <span className="font-mono text-xs sm:text-sm font-bold text-amber-300">
                        TACTICAL CATCH RECORD
                      </span>
                      <span className="text-[10px] text-slate-400 mt-1">
                        Tap card to see tactical river telemetry
                      </span>
                    </div>
                  )}

                  {/* Subtle hover hint */}
                  <div className="absolute inset-0 z-10 bg-black/35 opacity-0 group-hover/photo:opacity-100 transition flex items-center justify-center text-white text-xs sm:text-sm font-mono font-bold">
                    Tap to flip card ↷
                  </div>
                </div>

                {/* Seamless Editorial Nameplate */}
                <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 bg-gradient-to-b from-slate-900 to-slate-950 border-t border-amber-500/25 shrink-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-sans font-black text-sm sm:text-lg text-white tracking-wide uppercase truncate">
                      {currentCatch.species}
                    </h2>
                    <div className="font-mono font-black text-xs sm:text-base text-amber-400 whitespace-nowrap shrink-0">
                      {currentCatch.weightLbs ? `${currentCatch.weightLbs} LBS` : 'RECORD'}
                      {currentCatch.lengthInches ? (
                        <span className="text-slate-400 font-bold text-[11px] sm:text-xs ml-1.5">
                          {currentCatch.lengthInches}"
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px] sm:text-[11px] text-slate-400">
                    <span className="truncate text-slate-300">
                      {currentCatch.baitRig || currentCatch.presentation}
                    </span>
                    <span className="whitespace-nowrap shrink-0 text-slate-500">
                      {formattedDate}
                    </span>
                  </div>
                </div>
              </div>

              {/* ================= CARD BACK (Matching Single-Frame Telemetry) ================= */}
              <div
                className="absolute inset-0 w-full h-full rounded-2xl border-2 border-amber-500/85 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 flex flex-col justify-between overflow-hidden"
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                  boxShadow:
                    '0 28px 60px -15px rgba(0, 0, 0, 0.92), 0 0 38px -10px rgba(245, 158, 11, 0.25), inset 0 0 0 1px rgba(255, 255, 255, 0.12)',
                }}
              >
                {/* Matching Slim Header Strip */}
                <div className="px-3.5 py-2 bg-slate-900 border-b border-amber-500/25 flex items-center justify-between font-mono text-[10px] sm:text-xs shrink-0">
                  <span className="font-black text-amber-400">LOG {getCardNumber()}</span>
                  <span className="font-bold text-slate-400">{catchYear} COLLECTION</span>
                </div>

                {/* Inner Body */}
                <div className="flex-1 min-h-0 flex flex-col justify-between px-3.5 py-2.5 sm:px-4 sm:py-3 gap-2">
                  {/* Hero Specs Row */}
                  <div className="pb-2 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <span className="text-white font-black text-sm sm:text-base block uppercase font-sans truncate">
                        {currentCatch.species}
                      </span>
                      <span className="text-[10px] text-amber-400/90 font-mono">
                        {formattedDate} • {formattedTime} ({currentCatch.mode.toUpperCase()})
                      </span>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <span className="text-sm sm:text-base font-black text-amber-400 block leading-tight">
                        {currentCatch.weightLbs ? `${currentCatch.weightLbs} LBS` : 'RECORD'}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {currentCatch.lengthInches ? `${currentCatch.lengthInches} IN` : 'LENGTH N/A'}
                      </span>
                    </div>
                  </div>

                  {/* Clean Stats Table */}
                  <div className="divide-y divide-slate-800/80 text-[10px] sm:text-xs font-mono shrink-0">
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400 font-bold">BAIT / RIG</span>
                      <span className="text-white font-semibold truncate max-w-[170px] sm:max-w-[205px]">
                        {currentCatch.baitRig}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400 font-bold">PRESENTATION</span>
                      <span className="text-white font-semibold truncate max-w-[170px] sm:max-w-[205px]">
                        {currentCatch.presentation}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400 font-bold">WATER DEPTH</span>
                      <span className="text-white font-semibold">
                        {currentCatch.waterDepthFeet} FT ({currentCatch.bottomStructure})
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400 font-bold">CURRENT / CLARITY</span>
                      <span className="text-white font-semibold">
                        {currentCatch.current} • {currentCatch.waterClarity}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400 font-bold">STREAMFLOW</span>
                      <span className="text-sky-400 font-semibold">
                        {env.usgsFlowCfs ? `${env.usgsFlowCfs.toLocaleString()} CFS` : 'Steady flow'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400 font-bold">SOLUNAR FEED</span>
                      <span className="text-amber-300 font-semibold">
                        {env.moonPhaseName || 'Gibbous'} ({env.solunarRating || 'Major'})
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400 font-bold">BARO / TEMP</span>
                      <span className="text-white font-semibold">
                        {env.pressureInHg ? `${env.pressureInHg.toFixed(2)} inHg` : '29.92 inHg'} •{' '}
                        {env.airTempF ?? 75}°F
                      </span>
                    </div>
                  </div>

                  {/* Field Notes */}
                  <div className="border-l-2 border-amber-500/70 pl-2.5 py-0.5 flex-1 flex flex-col justify-center min-h-0">
                    <span className="text-[9px] sm:text-[10px] font-mono font-bold text-amber-400/90 uppercase tracking-wider block mb-0.5">
                      Field Notes
                    </span>
                    <p className="text-[11px] sm:text-xs font-serif italic text-slate-200 leading-snug line-clamp-3">
                      "{currentCatch.notes || `Hooked on ${currentCatch.baitRig} along river ledge during active flow.`}"
                    </p>
                  </div>
                </div>

                {/* Slim GPS Footer */}
                <div className="px-3 py-2 bg-slate-900/80 border-t border-slate-800 text-center font-mono text-[9px] sm:text-[10px] text-slate-400 shrink-0">
                  <span className="flex items-center justify-center gap-1.5 text-slate-300">
                    <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="font-bold text-amber-400/90">HONEY-HOLE:</span>
                    <span>
                      {currentCatch.lat.toFixed(5)}°, {currentCatch.lon.toFixed(5)}°
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {nextCatch && (
            <SideDeckCard catchLog={nextCatch} side="right" onClick={goToNext} />
          )}
        </div>
      </div>

      {/* ================= ZONE 3: CLEAN BOTTOM DOCK (SCRUBBER + ACTIONS) ================= */}
      <div className="relative z-30 flex flex-col items-center gap-2 px-3 pt-1.5 pb-3 sm:pb-4 shrink-0">
        {/* Quick Jump Deck Scrubber */}
        {catches.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 max-w-[92vw] sm:max-w-[540px] overflow-x-auto no-scrollbar py-1 px-2">
            {catches.map((item, idx) => {
              const isActive = idx === currentIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpToIndex(idx)}
                  aria-label={`Jump to catch ${idx + 1}: ${item.species}`}
                  title={`#${idx + 1} • ${item.species}${item.weightLbs ? ` (${item.weightLbs} lbs)` : ''}`}
                  className={`h-2 rounded-full transition-all duration-200 cursor-pointer shrink-0 ${
                    isActive
                      ? 'w-6 bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.75)]'
                      : 'w-2 bg-slate-700 hover:bg-slate-400'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Primary Action Buttons (Single Card Studio Button) */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            id="logbook-deck-flip-btn"
            onClick={(e) => {
              e.stopPropagation();
              setIsFlipped(!isFlipped);
            }}
            className="px-4 py-2 rounded-full bg-slate-900/90 hover:bg-amber-500 hover:text-slate-950 text-amber-400 border border-amber-500/40 shadow-xl backdrop-blur-md font-mono text-xs font-bold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Flip to {isFlipped ? 'Front' : 'Stats'}</span>
          </button>

          {onOpenTrophyCard && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenTrophyCard(currentCatch);
              }}
              className="px-4 py-2 rounded-full bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700/70 shadow-xl backdrop-blur-md font-mono text-xs font-bold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Open Card Studio"
            >
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>Card Studio</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const LogTable: React.FC<LogTableProps> = ({
  catches,
  onSelectCatch,
  onCenterOnMap,
  onDeleteCatch,
  onOpenTrophyCard,
  isDemoMode = false,
  onDemoIntercept,
}) => {
  // View mode layout: 'table' vs 'deck' (3D flippable carousel)
  const [viewLayout, setViewLayout] = useState<'table' | 'deck'>('table');

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'weight' | 'depth'>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [modeFilter, setModeFilter] = useState<'all' | 'boat' | 'bank'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return catches.filter(c => {
      // 1. Platform mode filter
      if (modeFilter !== 'all' && c.mode !== modeFilter) return false;

      // 2. Search query
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchSp = c.species.toLowerCase().includes(q);
        const matchBait = c.baitRig?.toLowerCase().includes(q);
        const matchNotes = c.notes?.toLowerCase().includes(q);
        const matchStruct = c.bottomStructure?.toLowerCase().includes(q);
        const matchPres = c.presentation?.toLowerCase().includes(q);
        if (!matchSp && !matchBait && !matchNotes && !matchStruct && !matchPres) return false;
      }
      return true;
    });
  }, [catches, modeFilter, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortBy === 'date') {
        diff = a.timestamp - b.timestamp;
      } else if (sortBy === 'weight') {
        diff = (a.weightLbs ?? 0) - (b.weightLbs ?? 0);
      } else if (sortBy === 'depth') {
        diff = a.waterDepthFeet - b.waterDepthFeet;
      }
      return sortAsc ? diff : -diff;
    });
  }, [filtered, sortBy, sortAsc]);

  const toggleSort = (type: 'date' | 'weight' | 'depth') => {
    if (sortBy === type) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(type);
      setSortAsc(false);
    }
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    onDeleteCatch(id);
    setConfirmDeleteId(null);
  };

  return (
    <div id="catch-log-history" className="max-w-7xl mx-auto p-1 sm:p-2 space-y-4 text-slate-100 font-sans pb-16">
      
      {/* Header & Export Actions */}
      <div id="logbook-header-card" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-sky-400 font-mono text-xs font-bold uppercase tracking-wider mb-1">
            <FileText className="w-4 h-4" />
            <span>Master Logbook &amp; Catch Intel</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight font-mono">
            Recorded Catches &amp; Telemetry
          </h1>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            <span className="text-orange-400 font-bold">{catches.length} Recorded Catches</span> • Offline-first local storage.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Layout Mode Pill Switch: Table vs 3D Deck */}
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 font-mono text-xs shadow-inner">
            <button
              type="button"
              id="logbook-table-view-btn"
              onClick={() => setViewLayout('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                viewLayout === 'table'
                  ? 'bg-slate-800 text-sky-400 border border-slate-700 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              id="logbook-deck-view-btn"
              onClick={() => setViewLayout('deck')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                viewLayout === 'deck'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                  : 'text-amber-400 hover:text-amber-300'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>🎴 3D Deck</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isDemoMode) {
                onDemoIntercept?.('Export CSV');
                return;
              }
              exportCatchesToCsv(catches);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-400 border border-slate-700 font-mono font-bold text-xs transition shadow cursor-pointer active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isDemoMode) {
                onDemoIntercept?.('Backup JSON');
                return;
              }
              exportCatchesToJson(catches);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-mono font-bold text-xs transition shadow cursor-pointer active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Backup JSON</span>
          </button>
        </div>
      </div>

      {/* Search & Secondary Filter Controls */}
      <div className="flex flex-col sm:flex-row items-center gap-2 justify-between bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 font-mono text-xs">
        
        {/* Search Input */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search species, bait, rig, notes..."
            className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white placeholder-slate-500 focus:border-sky-500 outline-none text-xs"
          />
        </div>

        {/* Quick Sort & Platform Mode Filter */}
        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
          {/* Mobile / Compact Sort Controls */}
          <div className="flex md:hidden items-center gap-1">
            <span className="text-[10px] text-slate-400 uppercase font-bold">Sort:</span>
            <button
              type="button"
              onClick={() => toggleSort('date')}
              className={`px-2 py-1 rounded text-[11px] font-bold ${sortBy === 'date' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-400'}`}
            >
              Date
            </button>
            <button
              type="button"
              onClick={() => toggleSort('weight')}
              className={`px-2 py-1 rounded text-[11px] font-bold ${sortBy === 'weight' ? 'bg-orange-500 text-slate-950' : 'bg-slate-800 text-slate-400'}`}
            >
              Weight
            </button>
            <button
              type="button"
              onClick={() => toggleSort('depth')}
              className={`px-2 py-1 rounded text-[11px] font-bold ${sortBy === 'depth' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'}`}
            >
              Depth
            </button>
          </div>

          {/* Platform Mode (Boat / Bank) */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-slate-400 uppercase font-bold mr-1 hidden sm:inline">Platform:</span>
            {(['all', 'boat', 'bank'] as const).map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-2.5 py-1.5 rounded-lg capitalize font-bold transition text-[11px] sm:text-xs ${
                  modeFilter === m
                    ? 'bg-orange-500 text-slate-950 font-black'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Primary Display: 3D Deck Carousel OR Standard Table / List */}
      {viewLayout === 'deck' ? (
        <DeckCarouselView
          catches={sorted}
          onSelectCatch={onSelectCatch}
          onCenterOnMap={onCenterOnMap}
          onOpenTrophyCard={onOpenTrophyCard}
          onClose={() => setViewLayout('table')}
        />
      ) : (
        <>
          {/* ============================================================== */}
          {/* MOBILE / COMPACT CARD FEED VIEW (Displayed on screens < md)    */}
          {/* ============================================================== */}
          <div className="block md:hidden space-y-3 font-mono">
        {sorted.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs bg-slate-900 rounded-2xl border border-slate-800">
            <Anchor className="w-8 h-8 mx-auto text-orange-500/50 mb-2" />
            <p className="font-bold text-slate-300">No catfish catches found.</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Drop a pin on the map whenever you land a catfish!
            </p>
          </div>
        ) : (
          sorted.map(log => {
            const env = log.environmentalSnapshot;

            return (
              <div
                key={log.id}
                onClick={() => onSelectCatch(log)}
                className="p-3.5 bg-slate-900 rounded-2xl border transition shadow-lg space-y-2.5 cursor-pointer active:scale-98 border-slate-800 hover:border-orange-500/50 bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950/20"
              >
                {/* Header row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-extrabold text-white text-sm truncate">{log.species}</h3>
                      <span className="text-[10px] text-slate-400 uppercase bg-slate-800 px-1.5 py-0.2 rounded font-bold">
                        {log.mode}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold border ${
                          log.isSynced
                            ? 'bg-emerald-950/60 text-emerald-400 border-emerald-700/40'
                            : 'bg-amber-950/60 text-amber-400 border-amber-700/40'
                        }`}
                      >
                        {log.isSynced ? '☁️' : '⚡'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {new Date(log.timestamp).toLocaleDateString()} at{' '}
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>

                  {/* Right side metric: Weight & Length */}
                  {log.weightLbs ? (
                    <div className="text-right shrink-0">
                      <div className="text-base font-black text-orange-400 leading-none">
                        {log.weightLbs} <span className="text-xs font-normal">lbs</span>
                      </div>
                      {log.lengthInches ? (
                        <div className="text-[10px] text-slate-400 mt-0.5">{log.lengthInches} inches</div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Tactical details chips */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px] bg-slate-950 p-2.5 rounded-xl border border-slate-800/80">
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block font-bold">Bait &amp; Rig</span>
                    <span className="text-sky-300 font-bold truncate block">{log.baitRig}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block font-bold">Depth &amp; Structure</span>
                    <span className="text-amber-400 font-bold block">{log.waterDepthFeet} ft • {log.bottomStructure}</span>
                  </div>
                </div>

                {/* Telemetry pill */}
                {env && (
                  <div className="flex items-center justify-between text-[10px] text-slate-400 bg-slate-950/50 px-2.5 py-1.5 rounded-lg border border-slate-800/50">
                    <span className="flex items-center gap-1">
                      <Gauge className="w-3 h-3 text-cyan-400" />
                      {env.pressureInHg ? `${env.pressureInHg.toFixed(2)} inHg` : '29.95'}
                    </span>
                    <span className="flex items-center gap-1">
                      <Waves className="w-3 h-3 text-lime-400" />
                      {env.usgsFlowCfs ? `${env.usgsFlowCfs.toLocaleString()} CFS` : 'Flow N/A'}
                    </span>
                    <span className="text-orange-300 font-bold">
                      {env.solunarRating ?? 'Normal'}
                    </span>
                  </div>
                )}

                {/* Bottom actions */}
                <div className="pt-2 border-t border-slate-800/80">
                  {confirmDeleteId === log.id ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="p-2 bg-rose-950/80 border border-rose-600/70 rounded-xl flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-rose-200 font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        Delete permanently?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, log.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-slate-500 truncate max-w-[120px] sm:max-w-[200px]">
                        {log.notes || 'Tap to inspect spot'}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end ml-auto">
                        {onOpenTrophyCard && log.photoUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTrophyCard(log);
                            }}
                            className="flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 text-xs font-bold transition shadow cursor-pointer font-mono active:scale-95"
                            title="Open Baseball Trophy Card"
                          >
                            <Award className="w-3.5 h-3.5 shrink-0" />
                            <span>Card</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isDemoMode) {
                              onDemoIntercept?.('Delete Catch');
                              return;
                            }
                            setConfirmDeleteId(log.id);
                          }}
                          className="flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30 text-xs font-bold transition shadow"
                          title="Delete record"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCenterOnMap(log.lat, log.lon);
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg border text-xs font-bold transition shadow active:scale-95 bg-sky-500/20 hover:bg-sky-600 text-sky-300 hover:text-white border-sky-500/40"
                        >
                          <Navigation className="w-3.5 h-3.5 fill-current shrink-0" />
                          <span>Map</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ============================================================== */}
      {/* DESKTOP TABLE VIEW (Displayed on screens >= md)                */}
      {/* ============================================================== */}
      <div className="hidden md:block bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl font-mono text-xs">
        {sorted.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            <Anchor className="w-8 h-8 mx-auto text-orange-500/50 mb-2" />
            <p className="font-bold text-slate-300 text-sm">No catfish catches found.</p>
            <p className="text-slate-500 text-xs mt-1">
              Drop a pin on the Tactical Map whenever you hook a catfish.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider select-none whitespace-nowrap">
                  <th className="px-2.5 py-3 cursor-pointer hover:text-white" onClick={() => toggleSort('date')}>
                    <div className="flex items-center gap-1">
                      <span>Date</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>

                  <th className="px-2.5 py-3">Species</th>

                  <th className="px-2.5 py-3 cursor-pointer hover:text-white" onClick={() => toggleSort('weight')}>
                    <div className="flex items-center gap-1">
                      <span>Weight</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>

                  <th className="px-2.5 py-3">Bait &amp; Rig</th>

                  <th className="px-2.5 py-3 cursor-pointer hover:text-white" onClick={() => toggleSort('depth')}>
                    <div className="flex items-center gap-1">
                      <span>Depth</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>

                  <th className="hidden xl:table-cell px-2.5 py-3">Telemetry</th>
                  <th className="px-2.5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {sorted.map(log => {
                  const env = log.environmentalSnapshot;

                  return (
                    <tr
                      key={log.id}
                      onClick={() => onSelectCatch(log)}
                      className="transition cursor-pointer group hover:bg-slate-800/60"
                    >
                      {/* Date / Time */}
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        <div className="font-bold text-slate-200">
                          {new Date(log.timestamp).toLocaleDateString()}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {log.mode.toUpperCase()}
                        </div>
                      </td>

                      {/* Species & Sync Tag */}
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-white">
                            {log.species}
                          </span>
                          <span
                            title={log.isSynced ? 'Synced to cloud' : 'Saved locally (pending sync)'}
                            className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold border ${
                              log.isSynced
                                ? 'bg-emerald-950/60 text-emerald-400 border-emerald-700/40'
                                : 'bg-amber-950/60 text-amber-400 border-amber-700/40'
                            }`}
                          >
                            {log.isSynced ? '☁️' : '⚡'}
                          </span>
                        </div>
                      </td>

                      {/* Column 3: Weight & Length */}
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        <div>
                          {log.weightLbs ? (
                            <span className="font-extrabold text-orange-400 text-sm">
                              {log.weightLbs} lbs
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                          {log.lengthInches && (
                            <span className="text-[10px] text-slate-400 block">{log.lengthInches}"</span>
                          )}
                        </div>
                      </td>

                      {/* Column 4: Bait Rig & Presentation */}
                      <td className="px-2.5 py-2.5 max-w-[170px] lg:max-w-[220px]">
                        <div className="min-w-0">
                          <span className="text-sky-300 font-semibold block truncate" title={log.baitRig}>
                            {log.baitRig}
                          </span>
                          <span className="text-[10px] text-slate-500 block truncate" title={log.presentation}>
                            {log.presentation}
                          </span>
                        </div>
                      </td>

                      {/* Column 5: Depth & Structure */}
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        <span className="text-amber-400 font-bold">{log.waterDepthFeet} ft</span>
                        <span className="text-[10px] text-slate-400 block truncate max-w-[120px]">
                          {log.bottomStructure}
                        </span>
                      </td>

                      {/* Column 6: Telemetry (Shown on extra-wide screens; tap row anytime for full intel) */}
                      <td className="hidden xl:table-cell px-2.5 py-2.5 whitespace-nowrap text-[11px] text-slate-300">
                        <div>
                          <span>{env?.pressureInHg ? `${env.pressureInHg.toFixed(2)} inHg` : '29.95'}</span>
                          <span className="text-slate-600 mx-1">•</span>
                          <span>{env?.airTempF ?? 75}°F</span>
                        </div>
                        {env?.usgsFlowCfs && (
                          <div className="text-[10px] text-blue-400">
                            {env.usgsFlowCfs.toLocaleString()} CFS
                          </div>
                        )}
                      </td>

                      {/* Column 7: Actions */}
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {confirmDeleteId === log.id ? (
                            <div className="flex items-center gap-1 bg-rose-950/90 border border-rose-600/80 px-2 py-1 rounded-lg">
                              <span className="text-[10px] text-rose-200 font-bold mr-1">Delete?</span>
                              <button
                                type="button"
                                onClick={(e) => handleDelete(e, log.id)}
                                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] transition"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(null);
                                }}
                                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] transition"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <>
                              {onOpenTrophyCard && log.photoUrl && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenTrophyCard(log);
                                  }}
                                  title="Open Baseball Trophy Card"
                                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 text-xs font-mono font-bold transition shadow-sm cursor-pointer"
                                >
                                  <Award className="w-3.5 h-3.5" />
                                  <span>Card</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCenterOnMap(log.lat, log.lon);
                                }}
                                title="Fly to exact location on map"
                                className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-mono font-bold transition shadow-sm cursor-pointer border bg-sky-500/20 hover:bg-sky-600 text-sky-300 hover:text-white border-sky-500/40"
                              >
                                <Navigation className="w-3.5 h-3.5 fill-current" />
                                <span>Map</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isDemoMode) {
                                    onDemoIntercept?.('Delete Catch');
                                    return;
                                  }
                                  setConfirmDeleteId(log.id);
                                }}
                                title="Delete record"
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white border border-slate-700 hover:border-rose-500 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>
      )}

    </div>
  );
};
