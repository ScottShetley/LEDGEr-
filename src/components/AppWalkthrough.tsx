import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Compass,
  Gauge,
  Waves,
  MapPin,
  Plus,
  BookOpen,
  LineChart,
  ChevronRight,
  ChevronLeft,
  X,
  Sparkles,
  Mail,
  Play,
  CheckCircle2,
} from 'lucide-react';
import { LogoGraphic } from './LogoGraphic';

export type WalkthroughView = 'map' | 'logs' | 'insights' | 'settings';
export type WalkthroughMode = 'closed' | 'welcome' | 'tour';

interface TourStepConfig {
  id: string;
  view: WalkthroughView;
  targetSelectors: string[];
  shape?: 'rect' | 'circle' | 'map-inset';
  padding?: number;
  borderRadius?: number;
  badge: string;
  title: string;
  description: string;
  tips: string[];
  accentColor: 'orange' | 'sky' | 'emerald' | 'amber' | 'purple';
  icon: React.ReactNode;
}

interface SpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
  isCircle: boolean;
}

export interface AppWalkthroughProps {
  mode: WalkthroughMode;
  isDemoMode: boolean;
  activeView: WalkthroughView;
  onChangeView: (view: WalkthroughView) => void;
  onStartTour: () => void;
  onClose: (markCompleted: boolean) => void;
  onOpenBetaRequest?: () => void;
  onOpenRiverGuide?: () => void;
}

const ACCENT_STYLES: Record<
  TourStepConfig['accentColor'],
  {
    ringStroke: string;
    ringGlow: string;
    badgeBg: string;
    iconBox: string;
    progressBar: string;
  }
> = {
  orange: {
    ringStroke: '#fb923c',
    ringGlow: 'rgba(249, 115, 22, 0.55)',
    badgeBg: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    iconBox: 'bg-orange-500/15 border-orange-500/40 text-orange-400',
    progressBar: 'bg-orange-500',
  },
  sky: {
    ringStroke: '#38bdf8',
    ringGlow: 'rgba(56, 189, 248, 0.55)',
    badgeBg: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    iconBox: 'bg-sky-500/15 border-sky-500/40 text-sky-400',
    progressBar: 'bg-sky-400',
  },
  emerald: {
    ringStroke: '#34d399',
    ringGlow: 'rgba(52, 211, 153, 0.55)',
    badgeBg: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    iconBox: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400',
    progressBar: 'bg-emerald-400',
  },
  amber: {
    ringStroke: '#fbbf24',
    ringGlow: 'rgba(251, 191, 36, 0.55)',
    badgeBg: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    iconBox: 'bg-amber-500/15 border-amber-500/40 text-amber-400',
    progressBar: 'bg-amber-400',
  },
  purple: {
    ringStroke: '#c084fc',
    ringGlow: 'rgba(192, 132, 252, 0.55)',
    badgeBg: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    iconBox: 'bg-purple-500/15 border-purple-500/40 text-purple-400',
    progressBar: 'bg-purple-400',
  },
};

export const AppWalkthrough: React.FC<AppWalkthroughProps> = ({
  mode,
  isDemoMode,
  activeView,
  onChangeView,
  onStartTour,
  onClose,
  onOpenBetaRequest,
  onOpenRiverGuide,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));

  const steps: TourStepConfig[] = useMemo(
    () => [
      {
        id: 'command-pod',
        view: 'map',
        targetSelectors: ['#barometer-command-pod-circle', '#ticker-barometer-pod'],
        shape: 'circle',
        padding: 6,
        badge: 'INSTRUMENT POD',
        title: 'Barometer, Sky Arch & Bezel Controls',
        description:
          'Everything you need at a glance is built right into this marine dial—and every section is tappable.',
        tips: [
          'Center dial: Current pressure zone + rising/falling arrow (tap for Barometer Guide & Launch Pin).',
          'Top sky arch: Live Sun/Moon tracker with sunrise/sunset flip (tap for Sun & Solunar Guide).',
          'Bottom 3 curved buttons: Heat Map, Pin Filters, and 50-Mile Offline Map Banking.',
        ],
        accentColor: 'sky',
        icon: <Gauge className="w-4 h-4" />,
      },
      {
        id: 'river-telemetry',
        view: 'map',
        targetSelectors: ['#ticker-river-flow-btn', '#live-environmental-ticker'],
        shape: 'rect',
        padding: 6,
        borderRadius: 10,
        badge: 'LIVE RIVER DATA',
        title: 'Wind, Temp & Live USGS River Flow',
        description:
          'Real-time wind, air/water temp, and plain-English river current from nearby USGS gauges stay pinned across the top.',
        tips: [
          'Tap RIVER anytime to inspect nearby river gauges or save your Home Waters station.',
        ],
        accentColor: 'emerald',
        icon: <Waves className="w-4 h-4" />,
      },
      {
        id: 'catch-map',
        view: 'map',
        targetSelectors: ['#tactical-map-view'],
        shape: 'map-inset',
        padding: 0,
        borderRadius: 18,
        badge: 'SATELLITE RECON',
        title: isDemoMode ? 'Tap Real Sample Catch Pins' : 'Interactive Satellite Catch Map',
        description: isDemoMode
          ? 'Every pin on this river is a real sample catch. Tap any pin after the tour to inspect the exact bait, rig, depth, and weather when it bit.'
          : 'Every fish you log plots automatically on high-res satellite imagery—and stays available offline once you bank your 50-mile river radius.',
        tips: [
          'Tap any catch pin to open full rig, bait, depth, photo, and weather telemetry.',
        ],
        accentColor: 'orange',
        icon: <MapPin className="w-4 h-4" />,
      },
      {
        id: 'log-catch',
        view: 'map',
        targetSelectors: ['#log-catch-header-btn', '#primary-drop-pin-catch-btn'],
        shape: 'rect',
        padding: 6,
        borderRadius: 12,
        badge: 'FAST DECK LOGGING',
        title: 'One-Tap Catch Logging',
        description: isDemoMode
          ? 'In your own account, tapping LOG CATCH drops a GPS pin and auto-stamps barometer, wind, moon phase, and river flow in seconds—even without cell service.'
          : 'Tap LOG CATCH on deck to stamp GPS, barometric pressure, wind, moon phase, and river flow automatically—even completely offline.',
        tips: [
          isDemoMode
            ? 'Logging and edits are locked in Read-Only Demo Mode, so feel free to tap around safely.'
            : 'Catches save immediately to your phone first, then sync to the cloud when signal returns.',
        ],
        accentColor: 'orange',
        icon: <Plus className="w-4 h-4" />,
      },
      {
        id: 'master-logbook',
        view: 'logs',
        targetSelectors: ['#logbook-header-card', '#nav-logs-btn'],
        shape: 'rect',
        padding: 8,
        borderRadius: 16,
        badge: 'MASTER LOGBOOK',
        title: 'Searchable Logbook & 3D Trophy Deck',
        description:
          'Review every catch in a fast table or flip through your catches in the interactive 3D Trophy Deck, complete with shareable Trophy Cards.',
        tips: [
          'Switch between Table view and 🎴 3D Deck right here, or jump straight back to any catch on the map.',
        ],
        accentColor: 'amber',
        icon: <BookOpen className="w-4 h-4" />,
      },
      {
        id: 'pattern-engine',
        view: 'insights',
        targetSelectors: ['#pattern-engine-subnav', '#nav-insights-btn'],
        shape: 'rect',
        padding: 8,
        borderRadius: 16,
        badge: 'PATTERN ENGINE',
        title: 'Turn Past Catches Into Today’s Gameplan',
        description:
          'LEDGEr analyzes your logged fish against live weather and river flow to show your best baits, rigs, seasonal trends, and proven repeat spots.',
        tips: [
          'Use Gameplan for live setup ideas, Patterns for bait/depth stats, Over Time for trends, and Spots to revisit proven areas.',
        ],
        accentColor: 'purple',
        icon: <LineChart className="w-4 h-4" />,
      },
    ],
    [isDemoMode]
  );

  // Reset to step 0 whenever tour opens
  useEffect(() => {
    if (mode === 'tour') {
      setStepIndex(0);
    }
  }, [mode]);

  const currentStep = steps[stepIndex] || steps[0];

  // Switch active app tab whenever the tour step moves to another view
  useEffect(() => {
    if (mode !== 'tour' || !currentStep) return;
    if (activeView !== currentStep.view) {
      onChangeView(currentStep.view);
    }
  }, [mode, currentStep, activeView, onChangeView]);

  const measureTarget = useCallback(() => {
    if (mode !== 'tour' || !currentStep) {
      setSpotlight(null);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });

    let foundEl: HTMLElement | null = null;
    for (const selector of currentStep.targetSelectors) {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          foundEl = el;
          break;
        }
      }
    }

    if (!foundEl) {
      setSpotlight(null);
      return;
    }

    // If the target lives inside the horizontally scrollable live ticker on mobile, scroll it smoothly into view
    if (foundEl.closest('#live-environmental-ticker')) {
      foundEl.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'nearest', inline: 'center' });
    }

    const rect = foundEl.getBoundingClientRect();
    const pad = currentStep.padding ?? 6;

    if (currentStep.shape === 'map-inset') {
      // Frame a generous scenic window of the live satellite map clear of the top-left command pod
      const insetTop = Math.min(rect.top + (vw < 640 ? 96 : 112), rect.bottom - 140);
      const insetBottom = Math.max(insetTop + 120, rect.bottom - (vw < 640 ? 255 : 230));
      const insetX = vw < 640 ? 16 : Math.min(80, vw * 0.08);
      setSpotlight({
        left: rect.left + insetX,
        top: insetTop,
        width: Math.max(120, rect.width - insetX * 2),
        height: Math.max(110, insetBottom - insetTop),
        radius: currentStep.borderRadius ?? 18,
        isCircle: false,
      });
      return;
    }

    if (currentStep.shape === 'circle') {
      const size = Math.max(rect.width, rect.height) + pad * 2;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      setSpotlight({
        left: cx - size / 2,
        top: cy - size / 2,
        width: size,
        height: size,
        radius: size / 2,
        isCircle: true,
      });
      return;
    }

    setSpotlight({
      left: Math.max(4, rect.left - pad),
      top: Math.max(4, rect.top - pad),
      width: Math.min(vw - 8, rect.width + pad * 2),
      height: Math.min(vh - 8, rect.height + pad * 2),
      radius: currentStep.borderRadius ?? 12,
      isCircle: false,
    });
  }, [mode, currentStep]);

  // Re-measure after view mounts and on resize/scroll
  useEffect(() => {
    if (mode !== 'tour') return;
    measureTarget();
    const rafId = requestAnimationFrame(measureTarget);
    const t1 = window.setTimeout(measureTarget, 120);
    const t2 = window.setTimeout(measureTarget, 320);

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [mode, stepIndex, activeView, measureTarget]);

  const handleNext = useCallback(() => {
    if (stepIndex < steps.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      onChangeView('map');
      onClose(true);
    }
  }, [stepIndex, steps.length, onChangeView, onClose]);

  const handlePrev = useCallback(() => {
    if (stepIndex > 0) {
      setStepIndex((prev) => prev - 1);
    }
  }, [stepIndex]);

  // Keyboard shortcuts while welcome prompt or tour is open
  useEffect(() => {
    if (mode === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(true);
      } else if (mode === 'tour') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNext();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrev();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handleNext, handlePrev, onClose]);

  if (mode === 'closed') return null;

  // 1. WELCOME PROMPT MODAL
  if (mode === 'welcome') {
    return (
      <div
        id="app-walkthrough-welcome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="walkthrough-welcome-title"
        className="fixed inset-0 z-[2100] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm"
      >
        <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden text-slate-100">
          {/* Top accent bar */}
          <div className="h-1 w-full bg-gradient-to-r from-orange-500 via-amber-400 to-sky-400" />

          <button
            type="button"
            onClick={() => onClose(true)}
            aria-label="Close welcome prompt"
            className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center bg-[#F97316] p-1.5 rounded-full shadow-lg shrink-0">
                <LogoGraphic size="sm" />
              </div>
              <div className="min-w-0">
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    isDemoMode
                      ? 'bg-orange-500/15 text-orange-300 border-orange-500/40'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  {isDemoMode ? 'Live Public Demo' : 'Welcome Aboard'}
                </span>
                <h2
                  id="walkthrough-welcome-title"
                  className="text-lg sm:text-xl font-black tracking-tight text-white mt-1"
                >
                  Welcome to LEDGE<span className="text-[#F97316]">r</span>
                </h2>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isDemoMode
                ? 'Explore real river catches, live barometric pressure, USGS streamflow, and pattern analytics in read-only demo mode. Want a quick 45-second walkthrough of the gauges and tools?'
                : 'Your offline-first catfish logbook, live marine barometer, USGS river tracker, and pattern engine. Want a quick 45-second tour of the main controls?'}
            </p>

            {/* Compact 3-point overview */}
            <div className="grid grid-cols-1 gap-2 text-xs">
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                <Gauge className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="text-slate-200">
                  <strong className="text-white">Command Dial:</strong> Live barometer, sun/moon arch &amp; map controls
                </span>
              </div>
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                <Waves className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-slate-200">
                  <strong className="text-white">River &amp; Pins:</strong> Live USGS flow + satellite catch telemetry
                </span>
              </div>
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                <LineChart className="w-4 h-4 text-purple-400 shrink-0" />
                <span className="text-slate-200">
                  <strong className="text-white">Logbook &amp; Patterns:</strong> 3D Trophy Deck &amp; live gameplan engine
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                id="walkthrough-start-btn"
                onClick={onStartTour}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-orange-500 active:scale-[0.98] text-white font-black text-xs sm:text-sm shadow-lg border border-orange-400/40 transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Take 45-Second Tour</span>
              </button>
              <button
                type="button"
                id="walkthrough-explore-btn"
                onClick={() => onClose(true)}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs sm:text-sm border border-slate-700 transition cursor-pointer"
              >
                Just Explore
              </button>
            </div>

            <p className="text-[11px] font-mono text-slate-400 text-center">
              You can replay this tour anytime from the <strong className="text-slate-200">?</strong> button in the header.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 2. INTERACTIVE SPOTLIGHT TOUR OVERLAY
  const accent = ACCENT_STYLES[currentStep.accentColor];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const progressPercent = ((stepIndex + 1) / steps.length) * 100;

  // Smart card placement so it never obscures the highlighted UI element
  const isMobile = viewport.w < 640;
  const cardWidth = isMobile ? viewport.w - 24 : 380;
  const targetCenterY = spotlight ? spotlight.top + spotlight.height / 2 : viewport.h * 0.35;
  const placeCardAbove = !isMobile && spotlight !== null && targetCenterY > viewport.h * 0.58;

  let cardStyle: React.CSSProperties;
  if (isMobile) {
    // Dock cleanly to bottom on mobile (or top if spotlight is near bottom)
    const targetNearBottom = spotlight !== null && spotlight.top > viewport.h * 0.55;
    cardStyle = targetNearBottom
      ? { top: 12, left: 12, right: 12 }
      : { bottom: 14, left: 12, right: 12 };
  } else if (currentStep.shape === 'map-inset' || !spotlight) {
    // Centered cleanly near bottom so the satellite river map & pins stay wide open
    cardStyle = {
      bottom: 24,
      left: Math.max(16, (viewport.w - cardWidth) / 2),
      width: cardWidth,
    };
  } else {
    // Position cleanly below or beside the spotlight target, clamped within viewport
    const targetBottom = spotlight.top + spotlight.height;
    const spaceBelow = viewport.h - targetBottom;
    const spaceRight = viewport.w - (spotlight.left + spotlight.width);

    if (currentStep.shape === 'circle' && spaceRight > cardWidth + 40) {
      // Place directly to the right of the circular Command Pod on desktop
      cardStyle = {
        top: Math.max(16, Math.min(spotlight.top + 8, viewport.h - 320)),
        left: spotlight.left + spotlight.width + 20,
        width: cardWidth,
      };
    } else if (!placeCardAbove && spaceBelow >= 230) {
      const idealLeft = spotlight.left + spotlight.width / 2 - cardWidth / 2;
      cardStyle = {
        top: Math.min(targetBottom + 16, viewport.h - 260),
        left: Math.max(16, Math.min(idealLeft, viewport.w - cardWidth - 16)),
        width: cardWidth,
      };
    } else {
      const idealLeft = spotlight.left + spotlight.width / 2 - cardWidth / 2;
      cardStyle = {
        bottom: Math.max(16, viewport.h - spotlight.top + 16),
        left: Math.max(16, Math.min(idealLeft, viewport.w - cardWidth - 16)),
        width: cardWidth,
      };
    }
  }

  return (
    <div
      id="app-walkthrough-tour"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkthrough-step-title"
      className="fixed inset-0 z-[2100] pointer-events-auto"
    >
      {/* Full-viewport SVG Spotlight Mask Dimmer */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        width={viewport.w}
        height={viewport.h}
        aria-hidden="true"
      >
        <defs>
          <mask id="ledger-tour-spotlight-mask">
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {spotlight &&
              (spotlight.isCircle ? (
                <circle
                  cx={spotlight.left + spotlight.width / 2}
                  cy={spotlight.top + spotlight.height / 2}
                  r={spotlight.width / 2}
                  fill="black"
                />
              ) : (
                <rect
                  x={spotlight.left}
                  y={spotlight.top}
                  width={spotlight.width}
                  height={spotlight.height}
                  rx={spotlight.radius}
                  ry={spotlight.radius}
                  fill="black"
                />
              ))}
          </mask>
        </defs>

        {/* Dimmed overlay with transparent cutout over the active UI target */}
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(2, 6, 23, 0.74)"
          mask="url(#ledger-tour-spotlight-mask)"
        />

        {/* Crisp glowing tactical highlight border around the cutout */}
        {spotlight &&
          (spotlight.isCircle ? (
            <circle
              cx={spotlight.left + spotlight.width / 2}
              cy={spotlight.top + spotlight.height / 2}
              r={spotlight.width / 2 + 1}
              fill="none"
              stroke={accent.ringStroke}
              strokeWidth="3"
              style={{ filter: `drop-shadow(0 0 10px ${accent.ringGlow})` }}
            />
          ) : (
            <rect
              x={spotlight.left - 1}
              y={spotlight.top - 1}
              width={spotlight.width + 2}
              height={spotlight.height + 2}
              rx={spotlight.radius + 1}
              ry={spotlight.radius + 1}
              fill="none"
              stroke={accent.ringStroke}
              strokeWidth="2.5"
              style={{ filter: `drop-shadow(0 0 10px ${accent.ringGlow})` }}
            />
          ))}
      </svg>

      {/* Floating Tour Callout Card */}
      <div
        style={cardStyle}
        className="fixed z-[2110] rounded-2xl bg-slate-900/98 backdrop-blur-md border border-slate-700 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100 transition-all duration-200"
      >
        {/* Top Progress Track */}
        <div className="h-1 w-full bg-slate-800">
          <div
            className={`h-full ${accent.progressBar} transition-all duration-300`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          {/* Header Row: Step Badge + Counter + Close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${accent.iconBox}`}
              >
                {currentStep.icon}
              </div>
              <span
                className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border truncate ${accent.badgeBg}`}
              >
                {currentStep.badge}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                {stepIndex + 1} / {steps.length}
              </span>
              <button
                type="button"
                onClick={() => onClose(true)}
                aria-label="Skip guided tour"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Step Title & Body */}
          <div className="space-y-1.5">
            <h3
              id="walkthrough-step-title"
              className="text-sm sm:text-base font-extrabold text-white tracking-tight"
            >
              {currentStep.title}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">{currentStep.description}</p>
          </div>

          {/* Scannable Tips */}
          {currentStep.tips.length > 0 && (
            <ul className="space-y-1.5 pt-0.5">
              {currentStep.tips.map((tip, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-[11px] sm:text-xs text-slate-300 bg-slate-950/70 border border-slate-800/90 rounded-lg px-2.5 py-1.5 leading-snug"
                >
                  <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Footer Navigation / Final CTAs */}
          <div className="pt-1.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {!isFirst ? (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onClose(true)}
                  className="px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white text-xs font-semibold transition cursor-pointer"
                >
                  Skip Tour
                </button>
              )}
            </div>

            {isLast ? (
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                {isDemoMode && onOpenBetaRequest ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeView('map');
                        onClose(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer whitespace-nowrap"
                    >
                      Explore Map
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeView('map');
                        onClose(true);
                        onOpenBetaRequest();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#F97316] hover:bg-orange-500 text-white text-xs font-black shadow-md border border-orange-400/40 transition cursor-pointer whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Request Beta</span>
                    </button>
                  </>
                ) : (
                  <>
                    {onOpenRiverGuide && (
                      <button
                        type="button"
                        onClick={() => {
                          onChangeView('map');
                          onClose(true);
                          onOpenRiverGuide();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold border border-cyan-500/35 transition cursor-pointer whitespace-nowrap"
                      >
                        <Waves className="w-3.5 h-3.5" />
                        <span>Home Waters</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-md transition cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Start Fishing</span>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                id="walkthrough-next-btn"
                onClick={handleNext}
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#F97316] hover:bg-orange-500 active:scale-95 text-white text-xs font-black shadow-md border border-orange-400/40 transition cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AppWalkthrough;
