import React, { useRef, useEffect } from 'react';
import {
  Map as MapIcon,
  Crosshair,
  Fish,
  BookOpen,
  LineChart,
  Settings,
  Plus,
  Smartphone,
  Lock,
  Mail,
  HelpCircle,
} from 'lucide-react';
import { LiveGpsState } from '../types';
import { LogoGraphic } from './LogoGraphic';
import { SyncStatusIndicator } from './SyncStatusIndicator';
import { BETA_REQUEST_ACCESS_MAILTO } from '../config/betaConfig';

interface HeaderProps {
  activeView: 'map' | 'logs' | 'insights' | 'settings';
  onViewChange: (view: 'map' | 'logs' | 'insights' | 'settings') => void;
  gpsState: LiveGpsState;
  onRefreshGps: () => void;
  onLogCatchClick: () => void;
  onDropPinClick?: () => void;
  onOpenInstallModal?: () => void;
  isStandalone?: boolean;
  isAnyModalOpen?: boolean;
  isDemoMode?: boolean;
  onDemoIntercept?: (action: string) => void;
  onOpenBetaSignIn?: () => void;
  onOpenBetaRequest?: () => void;
  onStartTour?: () => void;
  pendingBetaRequestCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onViewChange,
  gpsState,
  onRefreshGps,
  onLogCatchClick,
  onDropPinClick,
  onOpenInstallModal,
  isStandalone,
  isAnyModalOpen = false,
  isDemoMode = false,
  onDemoIntercept,
  onOpenBetaSignIn,
  onOpenBetaRequest,
  onStartTour,
  pendingBetaRequestCount = 0,
}) => {
  const navRef = useRef<HTMLElement>(null);
  const isDraggingNavRef = useRef(false);
  const startXNavRef = useRef(0);
  const scrollLeftNavRef = useRef(0);
  const hasMovedNavRef = useRef(false);

  // Auto-scroll active view tab into view on mobile
  useEffect(() => {
    if (!navRef.current) return;
    const activeBtn = navRef.current.querySelector(`#nav-${activeView}-btn`) as HTMLElement | null;
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [activeView]);

  const handleNavMouseDown = (e: React.MouseEvent) => {
    if (!navRef.current) return;
    isDraggingNavRef.current = true;
    startXNavRef.current = e.pageX - navRef.current.offsetLeft;
    scrollLeftNavRef.current = navRef.current.scrollLeft;
    hasMovedNavRef.current = false;
  };

  const handleNavMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingNavRef.current || !navRef.current) return;
    const x = e.pageX - navRef.current.offsetLeft;
    const walk = x - startXNavRef.current;
    if (Math.abs(walk) > 4) {
      hasMovedNavRef.current = true;
      navRef.current.scrollLeft = scrollLeftNavRef.current - walk;
    }
  };

  const handleNavMouseUp = () => {
    isDraggingNavRef.current = false;
  };

  const formatGpsCoords = () => {
    if (!gpsState.lat || !gpsState.lon) return 'STANDBY';
    const latDir = gpsState.lat >= 0 ? 'N' : 'S';
    const lonDir = gpsState.lon >= 0 ? 'E' : 'W';
    return `${Math.abs(gpsState.lat).toFixed(4)}° ${latDir}, ${Math.abs(gpsState.lon).toFixed(4)}° ${lonDir}`;
  };

  return (
    <header
      id="app-tactical-header"
      className="w-full max-w-full min-w-0 flex-shrink-0 flex flex-col bg-[#1E293B] border-b border-slate-700 text-[#F8FAFC] shadow-lg sticky top-0 z-30 select-none"
    >
      {/* Compact Read-Only Demo Banner (Public Preview Mode) */}
      {isDemoMode && (
        <div
          id="demo-mode-banner"
          className="w-full bg-gradient-to-r from-amber-950/95 via-slate-950 to-orange-950/95 border-b border-orange-500/40 px-2.5 sm:px-4 md:px-6 py-1 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Lock className="w-3 h-3 text-orange-400 shrink-0" />
            <span className="font-black tracking-wider uppercase text-orange-300 truncate">
              READ-ONLY DEMO · CLOSED BETA
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenBetaRequest ? (
              <button
                type="button"
                onClick={onOpenBetaRequest}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 text-orange-200 hover:text-white font-bold transition whitespace-nowrap cursor-pointer"
              >
                <Mail className="w-3 h-3 shrink-0" />
                <span>Request Beta Access</span>
              </button>
            ) : (
              <a
                href={BETA_REQUEST_ACCESS_MAILTO}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 text-orange-200 hover:text-white font-bold transition whitespace-nowrap"
              >
                <Mail className="w-3 h-3 shrink-0" />
                <span>Request Beta Access</span>
              </a>
            )}
            {onOpenBetaSignIn && (
              <button
                type="button"
                onClick={onOpenBetaSignIn}
                className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold transition cursor-pointer whitespace-nowrap"
              >
                Beta Sign In
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary Tactical Top Header */}
      <div className="w-full max-w-full min-w-0 flex items-center justify-between px-2 sm:px-4 md:px-6 py-2 sm:py-2.5 gap-1.5 sm:gap-3 flex-wrap sm:flex-nowrap">
        
        {/* Brand & Official Emblem */}
        <div
          className="flex items-center space-x-2 sm:space-x-3 cursor-pointer group shrink-0"
          onClick={() => onViewChange('map')}
          title="LEDGEr — by BIGGUY_littleboat"
        >
          <div className="flex items-center bg-[#F97316] p-1 rounded-full shadow-md group-hover:bg-orange-500 transition-colors">
            <LogoGraphic size="sm" />
          </div>

          <div className="flex flex-col">
            <h1 className="text-base sm:text-xl font-black tracking-tight leading-none text-white flex items-baseline">
              <span>LEDGE</span>
              <span className="text-[#F97316] font-black">r</span>
            </h1>
            <div className="flex items-center space-x-1 mt-0.5">
              <span className="font-mono text-[9px] sm:text-[10px] text-slate-300 font-semibold tracking-wide">
                by <span className="text-[#F97316] font-bold">BIGGUY_littleboat</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right Section: GPS Status + Drop Pin + Install + Sync + Log Catch */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 ml-auto">
          
          {/* GPS Telemetry Pill */}
          <div
            onClick={onRefreshGps}
            title="Click to refresh GPS fix"
            className="hidden xs:flex flex-col items-end cursor-pointer group px-1"
          >
            <div className="flex items-center gap-1 text-[10px] font-mono font-bold">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  gpsState.status === 'locked'
                    ? 'bg-[#84CC16] animate-pulse'
                    : gpsState.status === 'searching'
                    ? 'bg-amber-400 animate-ping'
                    : 'bg-red-500'
                }`}
              />
              <span className="text-slate-400 group-hover:text-slate-200">
                {gpsState.status.toUpperCase()}
              </span>
            </div>
            <span className="font-mono text-[9px] text-slate-400 group-hover:text-white">
              {formatGpsCoords()}
            </span>
          </div>

          {/* Direct Drop Pin Button (Quick Tactical - Map Screen Only & Hidden During Modals) */}
          {onDropPinClick && activeView === 'map' && !isAnyModalOpen && (
            <button
              type="button"
              id="header-drop-pin-btn"
              onClick={onDropPinClick}
              title="Drop tactical strike pin at current vessel location"
              className="hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 text-xs font-bold transition shadow-sm"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">DROP PIN</span>
            </button>
          )}

          {/* PWA Phone Install Button */}
          {onOpenInstallModal && !isStandalone && (
            <button
              type="button"
              id="header-pwa-install-btn"
              onClick={onOpenInstallModal}
              title="Install LEDGEr to Phone Home Screen"
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-orange-600/90 to-amber-600/90 hover:from-orange-500 hover:to-amber-500 border border-orange-400/50 text-white text-[11px] sm:text-xs font-bold transition shadow-sm cursor-pointer active:scale-95 shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">INSTALL</span>
            </button>
          )}

          {/* Guided App Tour Button (?) */}
          {onStartTour && (
            <button
              type="button"
              id="header-tour-btn"
              onClick={onStartTour}
              title="Take 45-second guided app tour"
              aria-label="Take guided app tour"
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 hover:border-sky-400/50 text-sky-300 hover:text-white text-[11px] sm:text-xs font-bold transition shadow-sm cursor-pointer active:scale-95 shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">TOUR</span>
            </button>
          )}

          {/* Offline / Cloud Sync Status Badge */}
          <SyncStatusIndicator
            compact={true}
            isDemoMode={isDemoMode}
            onDemoIntercept={onDemoIntercept}
          />

          {/* Primary LOG CATCH Action Button (Wet-Finger High Visibility - Map Screen Only & Hidden During Modals) */}
          {activeView === 'map' && !isAnyModalOpen && (
            <button
              type="button"
              id="log-catch-header-btn"
              onClick={onLogCatchClick}
              className="flex items-center gap-1 sm:gap-1.5 bg-[#F97316] hover:bg-orange-500 active:scale-95 text-white font-black text-xs sm:text-sm px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg shadow-md border border-orange-400/40 transition cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span className="tracking-wide whitespace-nowrap">LOG CATCH</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation: View Tabs */}
      <div className="relative w-full max-w-full min-w-0 flex-shrink-0 bg-[#0F172A]/90 border-t border-slate-800">
        <nav
          ref={navRef}
          aria-label="Main Navigation Views"
          onMouseDown={handleNavMouseDown}
          onMouseMove={handleNavMouseMove}
          onMouseUp={handleNavMouseUp}
          onMouseLeave={handleNavMouseUp}
          className="w-full max-w-full min-w-0 flex items-center justify-between px-2 sm:px-4 md:px-6 text-xs font-mono overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain select-none cursor-grab active:cursor-grabbing scroll-smooth"
        >
          <div className="flex items-center space-x-1 sm:space-x-1.5 md:space-x-2 py-1 min-w-max pr-6 lg:pr-0">
            <button
              type="button"
              id="nav-map-btn"
              onClick={() => {
                if (hasMovedNavRef.current) return;
                onViewChange('map');
              }}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md font-bold transition whitespace-nowrap text-[11px] sm:text-xs cursor-pointer active:scale-95 ${
                activeView === 'map'
                  ? 'bg-slate-800 text-sky-400 border border-sky-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5 shrink-0" />
              <span>TACTICAL MAP</span>
            </button>

            <button
              type="button"
              id="nav-logs-btn"
              onClick={() => {
                if (hasMovedNavRef.current) return;
                onViewChange('logs');
              }}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md font-bold transition whitespace-nowrap text-[11px] sm:text-xs cursor-pointer active:scale-95 ${
                activeView === 'logs'
                  ? 'bg-slate-800 text-amber-400 border border-amber-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>MASTER LOGBOOK</span>
            </button>

            <button
              type="button"
              id="nav-insights-btn"
              onClick={() => {
                if (hasMovedNavRef.current) return;
                onViewChange('insights');
              }}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md font-bold transition whitespace-nowrap text-[11px] sm:text-xs cursor-pointer active:scale-95 ${
                activeView === 'insights'
                  ? 'bg-slate-800 text-purple-400 border border-purple-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LineChart className="w-3.5 h-3.5 shrink-0" />
              <span>PATTERN ENGINE</span>
            </button>

            <button
              type="button"
              id="nav-settings-btn"
              onClick={() => {
                if (hasMovedNavRef.current) return;
                onViewChange('settings');
              }}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md font-bold transition whitespace-nowrap text-[11px] sm:text-xs cursor-pointer active:scale-95 ${
                activeView === 'settings'
                  ? 'bg-[#F97316] text-white font-black shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>SETTINGS</span>
              {pendingBetaRequestCount > 0 && (
                <span
                  id="nav-settings-pending-badge"
                  title={`${pendingBetaRequestCount} pending beta access request(s)`}
                  className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-black leading-tight ${
                    activeView === 'settings'
                      ? 'bg-slate-950 text-orange-300'
                      : 'bg-orange-500 text-slate-950 animate-pulse'
                  }`}
                >
                  {pendingBetaRequestCount}
                </span>
              )}
            </button>
          </div>

          {/* Status indicator on nav bar */}
          <div className="hidden lg:flex items-center gap-2 text-[10px] text-slate-400 font-mono pl-4 shrink-0">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="uppercase tracking-widest text-[9px]">RECON RADAR ACTIVE</span>
          </div>
        </nav>

        {/* Right scroll fade hint for mobile screens */}
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#0F172A] to-transparent lg:hidden" />
      </div>
    </header>
  );
};
