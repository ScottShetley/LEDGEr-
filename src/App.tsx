import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  CatchLog,
  FishingMode,
  LiveGpsState,
  MapFilterState,
  EnvironmentalSnapshot,
} from './types';
import {
  loadCatches,
  saveCatches,
  updateCatch,
  deleteCatch,
  clearAllCatches,
  clearLegacyLocalStorageCatches,
  getFishingMode,
  saveFishingMode,
  SAMPLE_CATCHES,
  getLastKnownLocation,
  saveLastKnownLocation,
} from './utils/storage';
import {
  loadCatchesFromIndexedDB,
  saveAllCatchesToIndexedDB,
  requestPersistentStorage,
} from './utils/indexedDb';
import {
  canAccessGeolocation,
  markGeolocationBlocked,
  resetGeolocationBlocked,
  isGeolocationBlockedByPolicy,
} from './utils/geolocation';
import { offlineSyncService } from './services/offlineSyncService';
import { offlineMapService } from './services/offlineMapService';
import { calculateSolunar } from './utils/solunar';
import {
  getLiveEnvironmentalSnapshot,
  applyUsgsGaugeToSnapshot,
  selectActiveGauge,
} from './services/weatherAndWaterService';
import { Header } from './components/Header';
import { LiveTicker } from './components/LiveTicker';
import { MapView, MapLocationPickerState } from './components/MapView';
import { CatchModal } from './components/CatchModal';
import { CatchDetailModal } from './components/CatchDetailModal';
import { TrophyCardModal } from './components/TrophyCardModal';
import { LogTable } from './components/LogTable';
import { PatternInsights } from './components/PatternInsights';
import { SettingsView } from './components/SettingsView';
import { PwaInstallModal } from './components/PwaInstallModal';
import { MoonCycleModal } from './components/MoonCycleModal';
import { PressureGuideModal } from './components/PressureGuideModal';
import { RiverFlowModal } from './components/RiverFlowModal';
import { ClosedBetaGate } from './components/ClosedBetaGate';
import { DemoInterceptModal } from './components/DemoInterceptModal';
import { BetaRequestModal } from './components/BetaRequestModal';
import { AppWalkthrough, WalkthroughMode } from './components/AppWalkthrough';
import { LogoGraphic } from './components/LogoGraphic';
import { fetchPublicDemoCatches, subscribeToBetaRequests } from './services/firebase';
import {
  isDemoModeUrl,
  setDemoModeActive,
  isBetaAllowedEmail,
  isAdminEmail,
} from './config/betaConfig';
import { User } from 'firebase/auth';
import { CheckCircle2, Loader2, AlertTriangle, RefreshCw } from 'lucide-react';

export default function App() {
  // Invite-Only Closed Beta Auth & Public Read-Only Demo Mode State
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    const initial = isDemoModeUrl();
    setDemoModeActive(initial);
    return initial;
  });
  const [authUser, setAuthUser] = useState<User | null>(() => offlineSyncService.getCurrentUser());
  const [authReady, setAuthReady] = useState<boolean>(() => offlineSyncService.isAuthReady());
  const [deniedBetaEmail, setDeniedBetaEmail] = useState<string | null>(null);
  const [isDemoLoading, setIsDemoLoading] = useState<boolean>(false);
  const [demoLoadError, setDemoLoadError] = useState<string | null>(null);
  const [demoInterceptAction, setDemoInterceptAction] = useState<string | null>(null);
  const [betaRequestModalState, setBetaRequestModalState] = useState<{
    isOpen: boolean;
    initialEmail?: string | null;
  }>({ isOpen: false, initialEmail: null });
  const [pendingBetaRequestCount, setPendingBetaRequestCount] = useState<number>(0);

  const isAuthorizedBetaUser = Boolean(
    authUser && authUser.emailVerified && isBetaAllowedEmail(authUser.email)
  );
  const isVerifiedAdminUser = Boolean(
    !isDemoMode && authUser && authUser.emailVerified && isAdminEmail(authUser.email)
  );

  // App Platform Mode (Boat vs Bank)
  const [mode, setMode] = useState<FishingMode>(() =>
    isDemoModeUrl() ? 'boat' : getFishingMode()
  );

  // Master Catches State (initialized empty so private IndexedDB/localStorage never leaks prior to auth)
  const [catches, setCatches] = useState<CatchLog[]>([]);
  
  // Navigation View & Map Target Focus
  const [activeView, setActiveView] = useState<'map' | 'logs' | 'insights' | 'settings'>('map');
  const [mapFocusTarget, setMapFocusTarget] = useState<{ lat: number; lon: number; zoom?: number; timestamp?: number; spotId?: string } | null>(null);

  // Modals & State
  const [isCatchModalOpen, setIsCatchModalOpen] = useState(false);
  const [catchModalInitialCoords, setCatchModalInitialCoords] = useState<
    { lat: number; lon: number; accuracy?: number; source?: 'map' | 'gps' } | undefined
  >();
  const [catchModalPrefill, setCatchModalPrefill] = useState<any | undefined>(undefined);
  const [selectedCatch, setSelectedCatch] = useState<CatchLog | null>(null);
  const [trophyCardCatch, setTrophyCardCatch] = useState<CatchLog | null>(null);
  const [mapLocationPicker, setMapLocationPicker] = useState<MapLocationPickerState | null>(null);
  const [saveSuccessToast, setSaveSuccessToast] = useState<string | null>(null);

  // Lunar, Barometric, and River Current Modals
  const [isMoonModalOpen, setIsMoonModalOpen] = useState(false);
  const [isPressureModalOpen, setIsPressureModalOpen] = useState(false);
  const [isRiverModalOpen, setIsRiverModalOpen] = useState(false);

  // Interactive Welcome Prompt & Guided Spotlight Walkthrough
  const [walkthroughMode, setWalkthroughMode] = useState<WalkthroughMode>('closed');
  const walkthroughAutoPromptedRef = useRef<string | null>(null);

  // Tactical Map Bezel Command Controls (Heat Map, Filters Drawer, 50-Mile Offline Bank)
  const [showHeatMap, setShowHeatMap] = useState<boolean>(() => {
    if (isDemoModeUrl()) return true;
    try {
      const stored = localStorage.getItem('ledger_show_heatmap');
      if (stored !== null) return stored === 'true';
      return true;
    } catch {
      return true;
    }
  });
  const [showHeatMapSettings, setShowHeatMapSettings] = useState<boolean>(false);
  const [showFilterDrawer, setShowFilterDrawer] = useState<boolean>(false);
  const [showOfflineMapCard, setShowOfflineMapCard] = useState<boolean>(false);

  const handleToggleHeatFromBezel = useCallback(() => {
    setShowHeatMap((prev) => {
      const next = !prev;
      setShowHeatMapSettings(next);
      if (!isDemoMode) {
        try {
          localStorage.setItem('ledger_show_heatmap', String(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, [isDemoMode]);

  const handleToggleFiltersFromBezel = useCallback(() => {
    setShowOfflineMapCard(false);
    setShowFilterDrawer((prev) => !prev);
  }, []);

  const handleToggleOfflineFromBezel = useCallback(() => {
    setShowFilterDrawer(false);
    setShowOfflineMapCard((prev) => !prev);
  }, []);

  // PWA Install Prompt State
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  // Listen for PWA install prompt and standalone state
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(isStandaloneMode);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Android Hardware Back Button & Gesture Navigation Handler
  // Intercepts Android system back buttons / edge swipe gestures to dismiss modals or navigate to map
  const modalOpenRef = useRef(false);

  // Check if any full-screen modal or dialog window is active
  const isAnyModalOpen = Boolean(
    (isCatchModalOpen && mapLocationPicker?.mode !== 'pick_for_new_catch') ||
    selectedCatch ||
    trophyCardCatch ||
    isMoonModalOpen ||
    isPressureModalOpen ||
    isRiverModalOpen ||
    isInstallModalOpen ||
    demoInterceptAction ||
    betaRequestModalState.isOpen ||
    mapLocationPicker
  );

  useEffect(() => {
    if (isAnyModalOpen && !modalOpenRef.current) {
      modalOpenRef.current = true;
      window.history.pushState({ isModalOpen: true }, '');
    } else if (!isAnyModalOpen && modalOpenRef.current) {
      modalOpenRef.current = false;
    }
  }, [isAnyModalOpen]);

  useEffect(() => {
    const handlePopState = () => {
      // 0. If moving/picking a pin on the map, cancel picker first
      if (mapLocationPicker) {
        setMapLocationPicker(null);
        modalOpenRef.current = false;
        return;
      }

      // 0b. If guided walkthrough or welcome prompt is open, dismiss it cleanly
      if (walkthroughMode !== 'closed') {
        setWalkthroughMode('closed');
        return;
      }

      // 1. If any modal is open, close it cleanly
      if (
        isCatchModalOpen ||
        selectedCatch ||
        trophyCardCatch ||
        isMoonModalOpen ||
        isPressureModalOpen ||
        isRiverModalOpen ||
        isInstallModalOpen ||
        demoInterceptAction ||
        betaRequestModalState.isOpen
      ) {
        setIsCatchModalOpen(false);
        setCatchModalPrefill(undefined);
        setCatchModalInitialCoords(undefined);
        setSelectedCatch(null);
        setTrophyCardCatch(null);
        setIsMoonModalOpen(false);
        setIsPressureModalOpen(false);
        setIsRiverModalOpen(false);
        setIsInstallModalOpen(false);
        setDemoInterceptAction(null);
        setBetaRequestModalState({ isOpen: false, initialEmail: null });
        modalOpenRef.current = false;
        return;
      }

      // 2. If no modal is open and on a secondary tab, return to primary map view
      if (activeView !== 'map') {
        setActiveView('map');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    mapLocationPicker,
    walkthroughMode,
    isCatchModalOpen,
    selectedCatch,
    trophyCardCatch,
    isMoonModalOpen,
    isPressureModalOpen,
    isRiverModalOpen,
    isInstallModalOpen,
    demoInterceptAction,
    betaRequestModalState.isOpen,
    activeView,
  ]);

  const markWalkthroughSeen = useCallback(
    (demo: boolean) => {
      try {
        if (demo) {
          sessionStorage.setItem('bglb_demo_tour_seen_v1', '1');
        } else {
          localStorage.setItem('bglb_app_tour_seen_v1', '1');
        }
      } catch {
        // Ignore storage errors in private browsing
      }
    },
    []
  );

  const handleStartWalkthroughTour = useCallback(() => {
    // Close floating map drawers so spotlight targets are unobstructed
    setShowFilterDrawer(false);
    setShowHeatMapSettings(false);
    setShowOfflineMapCard(false);
    setActiveView('map');
    setWalkthroughMode('tour');
  }, []);

  const handleCloseWalkthrough = useCallback(
    (markCompleted: boolean) => {
      setWalkthroughMode('closed');
      if (markCompleted) {
        markWalkthroughSeen(isDemoMode);
      }
    },
    [isDemoMode, markWalkthroughSeen]
  );

  // Show a non-intrusive Welcome Prompt once on first visit (Demo visitors & newly signed-in users)
  useEffect(() => {
    const isAppReadyForTour =
      (isDemoMode && !isDemoLoading) || (!isDemoMode && authReady && isAuthorizedBetaUser);
    if (!isAppReadyForTour) return;

    const contextKey = isDemoMode ? 'demo' : `user:${authUser?.uid || 'auth'}`;
    if (walkthroughAutoPromptedRef.current === contextKey) return;
    walkthroughAutoPromptedRef.current = contextKey;

    let alreadySeen = false;
    try {
      alreadySeen = isDemoMode
        ? sessionStorage.getItem('bglb_demo_tour_seen_v1') === '1'
        : localStorage.getItem('bglb_app_tour_seen_v1') === '1';
    } catch {
      alreadySeen = false;
    }

    if (alreadySeen) return;

    const timer = window.setTimeout(() => {
      setWalkthroughMode((prev) => (prev === 'closed' ? 'welcome' : prev));
    }, 650);

    return () => window.clearTimeout(timer);
  }, [isDemoMode, isDemoLoading, authReady, isAuthorizedBetaUser, authUser?.uid]);

  // Subscribe to Firebase Auth & Closed Beta Allowlist state
  useEffect(() => {
    const unsubUser = offlineSyncService.subscribeAuthUser((user) => {
      setAuthUser(user);
    });
    const unsubReady = offlineSyncService.subscribeAuthReady((ready) => {
      setAuthReady(ready);
    });
    const unsubDenied = offlineSyncService.subscribeBetaDenied((email) => {
      setDeniedBetaEmail(email);
    });
    return () => {
      unsubUser();
      unsubReady();
      unsubDenied();
    };
  }, []);

  // Admin-only live badge counter for pending Closed Beta access requests
  useEffect(() => {
    if (!isVerifiedAdminUser) {
      setPendingBetaRequestCount(0);
      return;
    }
    const unsub = subscribeToBetaRequests(
      (reqs) => {
        setPendingBetaRequestCount(reqs.filter((r) => r.status === 'pending').length);
      },
      () => {
        // Silently ignore badge errors; AdminBetaManager surfaces full errors in Settings
      }
    );
    return () => unsub();
  }, [isVerifiedAdminUser]);

  // Public Read-Only Demo Snapshot loader (never touches IndexedDB or localStorage)
  const loadPublicDemoSnapshot = useCallback(async () => {
    setIsDemoLoading(true);
    setDemoLoadError(null);
    try {
      const demoCatches = await fetchPublicDemoCatches();
      setCatches(demoCatches);
    } catch (err: any) {
      console.error('Failed to load Public Demo snapshot:', err);
      setDemoLoadError(err?.message || 'Unable to load public demo catches right now.');
    } finally {
      setIsDemoLoading(false);
    }
  }, []);

  // Enter Public Read-Only Demo Mode from Closed Beta Gate
  const handleEnterDemo = useCallback(() => {
    offlineSyncService.detachCloudSyncForDemo();
    setDemoModeActive(true);
    setSelectedCatch(null);
    setTrophyCardCatch(null);
    setIsCatchModalOpen(false);
    setMapLocationPicker(null);
    setDemoInterceptAction(null);
    setCatches([]);
    setActiveView('map');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('demo', 'true');
      window.history.replaceState({}, '', url.pathname + url.search);
    } catch {
      // ignore
    }
    setIsDemoMode(true);
  }, []);

  // Transition from Demo Mode into an Authorized Closed Beta account
  const handleAuthorizedSignInFromDemo = useCallback(() => {
    setDemoModeActive(false);
    setDemoInterceptAction(null);
    setSelectedCatch(null);
    setTrophyCardCatch(null);
    setDemoLoadError(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('demo');
      const nextSearch = url.searchParams.toString();
      window.history.replaceState({}, '', url.pathname + (nextSearch ? `?${nextSearch}` : ''));
    } catch {
      // ignore
    }
    setIsDemoMode(false);
    offlineSyncService.attachUserCloudSync();
  }, []);

  // Load catches based on mode:
  // - Demo Mode: fetch exclusively from public_demo_catches (zero IndexedDB/localStorage access)
  // - Authorized Beta User: hydrate IndexedDB + legacy migration + cloud real-time sync
  // - Unauthenticated on Gate: clear in-memory catches
  useEffect(() => {
    if (isDemoMode) {
      loadPublicDemoSnapshot();
      return;
    }

    if (!isAuthorizedBetaUser) {
      setCatches([]);
      setSelectedCatch(null);
      setTrophyCardCatch(null);
      return;
    }

    let cancelled = false;
    requestPersistentStorage().catch(() => {});

    loadCatchesFromIndexedDB().then(async (idbCatches) => {
      if (cancelled) return;
      const legacyLocal = loadCatches();

      if (legacyLocal.length > 0) {
        const mergedMap = new Map<string, CatchLog>(idbCatches.map((c) => [c.id, c]));
        let migratedAny = false;
        for (const legacyCatch of legacyLocal) {
          if (!mergedMap.has(legacyCatch.id)) {
            mergedMap.set(legacyCatch.id, legacyCatch);
            migratedAny = true;
          }
        }
        const mergedList = Array.from(mergedMap.values()).sort(
          (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
        );
        if (migratedAny || idbCatches.length === 0) {
          await saveAllCatchesToIndexedDB(mergedList).catch(() => {});
        }
        clearLegacyLocalStorageCatches();
        if (!cancelled) setCatches(mergedList);
      } else {
        if (!cancelled) setCatches(idbCatches);
      }

      // Proactively heal any orphaned photo blobs or un-synced queue items from previous sessions
      offlineSyncService.repairLocalCatches().catch(() => {});
    });

    const unsubscribe = offlineSyncService.subscribeCatchesUpdate((updatedCatches) => {
      if (cancelled) return;
      setCatches(updatedCatches);
      setSelectedCatch((prev) =>
        prev ? updatedCatches.find((c) => c.id === prev.id) || prev : null
      );
      setTrophyCardCatch((prev) =>
        prev ? updatedCatches.find((c) => c.id === prev.id) || prev : null
      );
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isDemoMode, isAuthorizedBetaUser, loadPublicDemoSnapshot]);

  // GPS Telemetry State (seeded with last-known coordinates only for initial map framing;
  // status stays 'searching' with isLiveFix: false until real hardware GPS responds)
  const [gpsState, setGpsState] = useState<LiveGpsState>(() => {
    const lastLoc = getLastKnownLocation();
    if (lastLoc) {
      return {
        lat: lastLoc.lat,
        lon: lastLoc.lon,
        accuracy: null,
        heading: null,
        speedMph: null,
        status: 'searching',
        lastUpdated: null,
        isLiveFix: false,
      };
    }
    return {
      lat: 32.4610,
      lon: -84.9877,
      accuracy: null,
      heading: null,
      speedMph: null,
      status: 'searching',
      lastUpdated: null,
      isLiveFix: false,
    };
  });

  // Environmental Telemetry State
  const [liveWeather, setLiveWeather] = useState<EnvironmentalSnapshot | null>(null);
  const [solunar, setSolunar] = useState(() => {
    const lastLoc = getLastKnownLocation();
    const initLat = lastLoc?.lat ?? 32.4610;
    const initLon = lastLoc?.lon ?? -84.9877;
    return calculateSolunar(new Date(), initLat, initLon);
  });

  // Map Filter State
  const [filterState, setFilterState] = useState<MapFilterState>({
    species: [],
    baitType: [],
    mode: 'all',
    dateRange: 'all',
    minWeightLbs: 0,
    searchQuery: '',
    minSpotFish: 0,
    multiDaySpotsOnly: false,
    spotRadiusYards: 100,
  });

  // Handle Mode Change
  const handleModeChange = (newMode: FishingMode) => {
    if (isDemoMode) {
      setDemoInterceptAction('Change Fishing Mode');
      return;
    }
    setMode(newMode);
    saveFishingMode(newMode);
  };

  // Real-time GPS Watcher
  const watchIdRef = useRef<number | null>(null);

  const startGpsWatch = useCallback(async () => {
    // Reset any temporary blocked state so an explicit refresh can re-query hardware
    resetGeolocationBlocked();

    const lastLoc = getLastKnownLocation();
    const fallbackLat = lastLoc?.lat ?? 32.4610;
    const fallbackLon = lastLoc?.lon ?? -84.9877;

    if (!('geolocation' in navigator)) {
      setGpsState(prev => ({
        ...prev,
        lat: prev.lat ?? fallbackLat,
        lon: prev.lon ?? fallbackLon,
        status: 'idle',
        isLiveFix: false,
        error: 'Geolocation is not supported by this browser.',
      }));
      return;
    }

    // Check if geolocation access is permitted or blocked by the parent iframe's permissions policy
    const canAccess = await canAccessGeolocation();
    if (!canAccess) {
      if (watchIdRef.current !== null) {
        try {
          navigator.geolocation.clearWatch(watchIdRef.current);
        } catch {
          // ignore
        }
        watchIdRef.current = null;
      }
      setGpsState(prev => ({
        lat: prev.lat ?? fallbackLat,
        lon: prev.lon ?? fallbackLon,
        accuracy: prev.accuracy ?? null,
        heading: prev.heading,
        speedMph: prev.speedMph,
        status: prev.isLiveFix ? 'locked' : 'denied',
        lastUpdated: prev.isLiveFix ? prev.lastUpdated : null,
        isLiveFix: Boolean(prev.isLiveFix),
        error: isGeolocationBlockedByPolicy() ? 'GPS permission is blocked in browser settings.' : undefined,
      }));
      return;
    }

    setGpsState(prev => ({
      ...prev,
      status: prev.isLiveFix ? 'locked' : 'searching',
      error: undefined,
    }));

    if (watchIdRef.current !== null) {
      try {
        navigator.geolocation.clearWatch(watchIdRef.current);
      } catch {
        // ignore
      }
      watchIdRef.current = null;
    }

    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const curLat = pos.coords.latitude;
          const curLon = pos.coords.longitude;

          // Persist verified satellite position as last known location
          saveLastKnownLocation(curLat, curLon);

          setGpsState({
            lat: curLat,
            lon: curLon,
            accuracy: pos.coords.accuracy,
            heading: pos.coords.heading,
            speedMph: pos.coords.speed ? Math.round(pos.coords.speed * 2.23694) : null,
            status: 'locked',
            lastUpdated: Date.now(),
            isLiveFix: true,
            error: undefined,
          });
        },
        (err) => {
          // Only cancel watcher if user explicitly denied permission (err.code === 1).
          // For timeouts (code 3) or position unavailable (code 2), KEEP watcher running
          // so that GPS satellite signals continue acquiring in the background on mobile.
          if (err.code === 1) {
            if (watchIdRef.current !== null) {
              try {
                navigator.geolocation.clearWatch(watchIdRef.current);
              } catch {
                // ignore
              }
              watchIdRef.current = null;
            }

            markGeolocationBlocked();

            setGpsState(prev => ({
              lat: prev.lat ?? fallbackLat,
              lon: prev.lon ?? fallbackLon,
              accuracy: prev.accuracy ?? null,
              heading: prev.heading,
              speedMph: prev.speedMph,
              status: prev.isLiveFix ? 'locked' : 'denied',
              lastUpdated: prev.isLiveFix ? prev.lastUpdated : null,
              isLiveFix: Boolean(prev.isLiveFix),
              error: 'Location access was denied in browser settings.',
            }));
          } else {
            // Transient timeout or acquiring satellites: never fake 'locked' from stale cached coords
            setGpsState(prev => ({
              ...prev,
              status: prev.isLiveFix ? 'locked' : 'searching',
              error: err.code === 3 ? 'Acquiring satellite fix...' : err.message,
            }));
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 5000,
        }
      );
    } catch {
      markGeolocationBlocked();
      setGpsState(prev => ({
        lat: prev.lat ?? fallbackLat,
        lon: prev.lon ?? fallbackLon,
        accuracy: null,
        heading: null,
        speedMph: null,
        status: prev.isLiveFix ? 'locked' : 'denied',
        lastUpdated: prev.isLiveFix ? prev.lastUpdated : null,
        isLiveFix: Boolean(prev.isLiveFix),
      }));
    }
  }, []);

  useEffect(() => {
    if (!isDemoMode && !isAuthorizedBetaUser) {
      return;
    }
    startGpsWatch();
    return () => {
      if (watchIdRef.current !== null) {
        try {
          navigator.geolocation.clearWatch(watchIdRef.current);
        } catch {
          // ignore
        }
      }
    };
  }, [startGpsWatch, isDemoMode, isAuthorizedBetaUser]);

  // Resume or refresh GPS watch when mobile phone screen turns on, unlocks, or tab is resumed
  useEffect(() => {
    if (!isDemoMode && !isAuthorizedBetaUser) {
      return;
    }
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        startGpsWatch();
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('focus', handleResume);

    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
      window.removeEventListener('focus', handleResume);
    };
  }, [startGpsWatch, isDemoMode, isAuthorizedBetaUser]);

  // Quantize coordinates to ~0.05° (~3.5 miles) to prevent continuous re-fetches from GPS micro-jitter
  const quantizedLat = gpsState.lat !== null ? Math.round(gpsState.lat * 20) / 20 : null;
  const quantizedLon = gpsState.lon !== null ? Math.round(gpsState.lon * 20) / 20 : null;
  const firstCatchLat = catches[0]?.lat != null ? Math.round(catches[0].lat * 20) / 20 : null;
  const firstCatchLon = catches[0]?.lon != null ? Math.round(catches[0].lon * 20) / 20 : null;

  // Fetch Live Weather & USGS Water Stage when GPS is active or vessel moves to a new river pool
  useEffect(() => {
    if (!isDemoMode && !isAuthorizedBetaUser) {
      return;
    }
    const latestCatch = catches[0];
    // In Demo Mode without a live visitor GPS fix, anchor telemetry to the real demo river pool
    const targetLat =
      isDemoMode && !gpsState.isLiveFix && latestCatch?.lat != null
        ? latestCatch.lat
        : gpsState.lat ?? (latestCatch?.lat ?? 32.4610);
    const targetLon =
      isDemoMode && !gpsState.isLiveFix && latestCatch?.lon != null
        ? latestCatch.lon
        : gpsState.lon ?? (latestCatch?.lon ?? -84.9877);

    setSolunar(calculateSolunar(new Date(), targetLat, targetLon));

    let isMounted = true;
    getLiveEnvironmentalSnapshot(targetLat, targetLon, !navigator.onLine)
      .then(snapshot => {
        if (isMounted) setLiveWeather(snapshot);
      })
      .catch(() => {});

    // Polling interval every 5 minutes for live environmental changes
    const interval = setInterval(() => {
      getLiveEnvironmentalSnapshot(targetLat, targetLon, !navigator.onLine)
        .then(snapshot => {
          if (isMounted) setLiveWeather(snapshot);
        })
        .catch(() => {});
      setSolunar(calculateSolunar(new Date(), targetLat, targetLon));
    }, 5 * 60 * 1000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [quantizedLat, quantizedLon, firstCatchLat, firstCatchLon, isDemoMode, isAuthorizedBetaUser, gpsState.isLiveFix]);

  // Auto-bank 50-mile radius around launch location when online (e.g. at boat ramp).
  // CRITICAL: Only auto-bank AFTER GPS has achieved a verified 'locked' status for the current session!
  // This completely prevents banking stale or hardcoded startup coordinates.
  useEffect(() => {
    if (isDemoMode || !isAuthorizedBetaUser || !navigator.onLine) return;
    if (
      gpsState.status !== 'locked' ||
      !gpsState.isLiveFix ||
      gpsState.lat === null ||
      gpsState.lon === null
    ) {
      return;
    }

    const targetLat = gpsState.lat;
    const targetLon = gpsState.lon;

    const timer = setTimeout(() => {
      offlineMapService.checkAndAutoBank(targetLat, targetLon).catch(() => {});
    }, 1200);

    return () => clearTimeout(timer);
  }, [quantizedLat, quantizedLon, gpsState.status, gpsState.isLiveFix, isDemoMode, isAuthorizedBetaUser]);

  // Catch Operations
  const handleSaveNewCatch = async (newLog: CatchLog, photoBlob?: Blob | null) => {
    if (isDemoMode) {
      setDemoInterceptAction('Log Catch');
      return;
    }
    // Remember the angler's Boat/Bank selection for the next catch
    if (newLog.mode && newLog.mode !== mode) {
      handleModeChange(newLog.mode);
    }

    // 1. Immediately update UI state with isSynced: false (no network lag)
    setCatches((prev) => [newLog, ...prev.filter((c) => c.id !== newLog.id)]);

    // 2. Show immediate tactical confirmation toast
    setSaveSuccessToast(
      `Catch "${newLog.species}" saved locally to device ✓`
    );
    setTimeout(() => {
      setSaveSuccessToast(null);
    }, 3500);

    // 3. Persist to local IndexedDB & trigger background sync if online
    try {
      await offlineSyncService.saveCatchOfflineFirst(newLog, photoBlob);
    } catch (err) {
      console.warn('Error saving to offline store:', err);
    }
  };

  const handleUpdateCatch = async (id: string, updates: Partial<CatchLog>, photoBlob?: Blob | null) => {
    if (isDemoMode) {
      setDemoInterceptAction('Edit Catch');
      return;
    }
    // Always mark updates as unsynced with a fresh updatedAt so newer local edits never get overwritten by cloud
    const enrichedUpdates: Partial<CatchLog> = {
      ...updates,
      isSynced: false,
      syncedAt: undefined,
      updatedAt: updates.updatedAt || new Date().toISOString(),
    };

    // Optimistically update React state immediately so UI feels instant
    setCatches((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...enrichedUpdates } : item))
    );
    if (selectedCatch && selectedCatch.id === id) {
      setSelectedCatch({ ...selectedCatch, ...enrichedUpdates });
    }
    if (trophyCardCatch && trophyCardCatch.id === id) {
      setTrophyCardCatch({ ...trophyCardCatch, ...enrichedUpdates });
    }

    try {
      // Await persistence to both localStorage and IndexedDB
      const updated = await updateCatch(id, enrichedUpdates, photoBlob);
      setCatches(updated);

      // Now safe to trigger background sync without stale read races
      offlineSyncService.triggerSync().catch(() => {});
    } catch (err) {
      console.warn('Error updating catch persistence:', err);
    }
  };

  const handleDeleteCatch = async (id: string) => {
    if (isDemoMode) {
      setDemoInterceptAction('Delete Catch');
      return;
    }
    setCatches((prev) => prev.filter((item) => item.id !== id));
    if (selectedCatch && selectedCatch.id === id) {
      setSelectedCatch(null);
    }
    if (trophyCardCatch && trophyCardCatch.id === id) {
      setTrophyCardCatch(null);
    }
    try {
      const updated = await deleteCatch(id);
      setCatches(updated);
      offlineSyncService.deleteCatchEverywhere(id).catch(() => {});
    } catch (err) {
      console.warn('Error deleting catch:', err);
    }
  };

  const handleResetCatches = () => {
    if (isDemoMode) {
      setDemoInterceptAction('Load Sample Catches');
      return;
    }
    saveCatches(SAMPLE_CATCHES);
    setCatches(SAMPLE_CATCHES);
  };

  const handleClearAllCatches = () => {
    if (isDemoMode) {
      setDemoInterceptAction('Clear All Logs');
      return;
    }
    clearAllCatches();
    setCatches([]);
    setSelectedCatch(null);
  };

  const handleImportCatches = (imported: CatchLog[]) => {
    if (isDemoMode) {
      setDemoInterceptAction('Import Catch Backup');
      return;
    }
    saveCatches(imported);
    setCatches(imported);
  };

  // Center on Map Trigger
  const handleCenterOnMap = useCallback((lat: number, lon: number) => {
    setActiveView('map');
    setMapFocusTarget({ lat, lon, zoom: 17, timestamp: Date.now() });
  }, []);

  const handleClearFocusTarget = useCallback(() => {
    setMapFocusTarget(null);
  }, []);

  // Open Rapid Catch Logging Modal
  const handleTriggerDropPin = (
    coords?: { lat: number; lon: number },
    prefillData?: any
  ) => {
    if (isDemoMode) {
      setDemoInterceptAction(coords ? 'Drop Catch Pin' : 'Log Catch');
      return;
    }
    setCatchModalPrefill(prefillData);
    const hasFreshLiveGps = Boolean(
      gpsState.status === 'locked' &&
        gpsState.isLiveFix &&
        gpsState.lat !== null &&
        gpsState.lon !== null &&
        gpsState.lastUpdated &&
        Date.now() - gpsState.lastUpdated < 5 * 60 * 1000
    );

    if (coords) {
      setCatchModalInitialCoords({
        lat: coords.lat,
        lon: coords.lon,
        accuracy: undefined,
        source: 'map',
      });
    } else if (hasFreshLiveGps && gpsState.lat !== null && gpsState.lon !== null) {
      setCatchModalInitialCoords({
        lat: gpsState.lat,
        lon: gpsState.lon,
        accuracy: gpsState.accuracy ?? 5,
        source: 'gps',
      });
    } else {
      // Leave undefined so CatchModal actively requests fresh hardware GPS & warns if unavailable
      setCatchModalInitialCoords(undefined);
    }
    setIsCatchModalOpen(true);
  };

  // Start Interactive Map Reposition Mode for an existing catch pin
  const handleStartRepositionCatch = (catchLog: CatchLog) => {
    if (isDemoMode) {
      setDemoInterceptAction('Move Catch Pin');
      return;
    }
    setSelectedCatch(null);
    setActiveView('map');
    setMapLocationPicker({
      mode: 'reposition_catch',
      catchId: catchLog.id,
      label: `Move Pin: ${catchLog.species}${catchLog.weightLbs ? ` (${catchLog.weightLbs} lbs)` : ''}`,
      initialLat: catchLog.lat,
      initialLon: catchLog.lon,
    });
  };

  // Start Interactive Map Picker while logging a new catch (preserves form state)
  const handlePickLocationForNewCatch = (currentCoords: { lat: number; lon: number }) => {
    if (isDemoMode) {
      setDemoInterceptAction('Pick Catch Location');
      return;
    }
    setActiveView('map');
    setMapLocationPicker({
      mode: 'pick_for_new_catch',
      label: 'Pick Exact Catch Spot on Map',
      initialLat: currentCoords.lat,
      initialLon: currentCoords.lon,
    });
  };

  const handleConfirmLocationPicker = async (coords: { lat: number; lon: number }) => {
    if (isDemoMode) {
      setMapLocationPicker(null);
      setDemoInterceptAction('Move Catch Pin');
      return;
    }
    if (!mapLocationPicker) return;

    if (mapLocationPicker.mode === 'reposition_catch' && mapLocationPicker.catchId) {
      const targetId = mapLocationPicker.catchId;
      setMapLocationPicker(null);
      await handleUpdateCatch(targetId, {
        lat: coords.lat,
        lon: coords.lon,
      });
      setMapFocusTarget({ lat: coords.lat, lon: coords.lon, zoom: 16, timestamp: Date.now() });
      setSaveSuccessToast('Catch pin relocated & queued for cloud sync ✓');
      setTimeout(() => {
        setSaveSuccessToast(null);
      }, 3500);
    } else if (mapLocationPicker.mode === 'pick_for_new_catch') {
      setCatchModalInitialCoords({
        lat: coords.lat,
        lon: coords.lon,
        accuracy: undefined,
        source: 'map',
      });
      setMapLocationPicker(null);
    }
  };

  const handleCancelLocationPicker = () => {
    setMapLocationPicker(null);
  };

  // Log Successive Fish at an established waypoint/spot
  const handleLogAnotherAtSpot = (sourceCatch: CatchLog) => {
    if (isDemoMode) {
      setDemoInterceptAction('Log Catch at Waypoint');
      return;
    }
    setCatchModalInitialCoords({
      lat: sourceCatch.lat,
      lon: sourceCatch.lon,
      accuracy: sourceCatch.accuracyMeters ?? 5,
      source: 'map',
    });
    setCatchModalPrefill({
      waterDepthFeet: sourceCatch.waterDepthFeet,
      current: sourceCatch.current,
      bottomStructure: sourceCatch.bottomStructure,
      waterClarity: sourceCatch.waterClarity,
      presentation: sourceCatch.presentation,
      mode: sourceCatch.mode,
      baitRig: sourceCatch.baitRig,
      species: sourceCatch.species,
      sourceSpotName: `Waypoint (${sourceCatch.lat.toFixed(4)}°, ${sourceCatch.lon.toFixed(4)}°)`,
    });
    setIsCatchModalOpen(true);
  };

  // Pre-fill log directly from Live Tactical Gameplan Recommendation
  const handleDeployTacticalSetup = (setup: {
    species?: any;
    presentation?: string;
    baitRig?: string;
    waterDepthFeet?: number;
    bottomStructure?: any;
    current?: any;
  }) => {
    if (isDemoMode) {
      setDemoInterceptAction('Deploy Tactical Setup');
      return;
    }
    const hasFreshLiveGps = Boolean(
      gpsState.status === 'locked' &&
        gpsState.isLiveFix &&
        gpsState.lat !== null &&
        gpsState.lon !== null &&
        gpsState.lastUpdated &&
        Date.now() - gpsState.lastUpdated < 5 * 60 * 1000
    );
    if (hasFreshLiveGps && gpsState.lat !== null && gpsState.lon !== null) {
      setCatchModalInitialCoords({
        lat: gpsState.lat,
        lon: gpsState.lon,
        accuracy: gpsState.accuracy ?? 5,
        source: 'gps',
      });
    } else {
      setCatchModalInitialCoords(undefined);
    }
    setCatchModalPrefill({
      ...setup,
      sourceSpotName: 'Tactical Gameplan Recommendation',
    });
    setIsCatchModalOpen(true);
  };

  // Invite-Only Closed Beta Auth Gate (when not in Public Read-Only Demo Mode)
  if (!isDemoMode && !authReady) {
    return (
      <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 gap-4">
        <div className="p-1.5 rounded-full bg-[#F97316] shadow-[0_0_25px_rgba(249,115,22,0.35)]">
          <LogoGraphic size="lg" />
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-slate-300 tracking-wider uppercase">
          <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
          <span>Verifying Beta Access...</span>
        </div>
      </div>
    );
  }

  if (!isDemoMode && authReady && !isAuthorizedBetaUser) {
    return (
      <ClosedBetaGate
        onEnterDemo={handleEnterDemo}
        deniedEmail={deniedBetaEmail}
        onClearDeniedEmail={() => offlineSyncService.clearBetaDenied()}
      />
    );
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col overflow-hidden antialiased selection:bg-orange-500 selection:text-white">
      
      {/* Tactical Header with Brand & GPS */}
      <Header
        gpsState={gpsState}
        onRefreshGps={startGpsWatch}
        activeView={activeView}
        onViewChange={setActiveView}
        onLogCatchClick={() => handleTriggerDropPin()}
        onDropPinClick={() => handleTriggerDropPin()}
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
        isStandalone={isStandalone}
        isAnyModalOpen={isAnyModalOpen}
        isDemoMode={isDemoMode}
        onDemoIntercept={setDemoInterceptAction}
        onOpenBetaSignIn={() => setDemoInterceptAction('Beta Tester Sign In')}
        onOpenBetaRequest={() => setBetaRequestModalState({ isOpen: true, initialEmail: null })}
        onStartTour={handleStartWalkthroughTour}
        pendingBetaRequestCount={pendingBetaRequestCount}
      />

      {/* Live Environmental Ticker */}
      <LiveTicker
        weather={liveWeather}
        solunar={solunar}
        lat={isDemoMode && !gpsState.isLiveFix && catches[0]?.lat != null ? catches[0].lat : gpsState.lat}
        lon={isDemoMode && !gpsState.isLiveFix && catches[0]?.lon != null ? catches[0].lon : gpsState.lon}
        isMapView={activeView === 'map'}
        mapBezelControls={{
          heatActive: showHeatMap,
          onToggleHeat: handleToggleHeatFromBezel,
          activeFiltersCount:
            (filterState.species.length > 0 ? 1 : 0) +
            (filterState.mode !== 'all' ? 1 : 0) +
            (typeof filterState.month === 'number' || typeof filterState.year === 'number' ? 1 : 0) +
            ((filterState.minSpotFish ?? 0) >= 2 || filterState.multiDaySpotsOnly ? 1 : 0),
          filterOpen: showFilterDrawer,
          onToggleFilters: handleToggleFiltersFromBezel,
          offlineOpen: showOfflineMapCard,
          onToggleOffline: handleToggleOfflineFromBezel,
        }}
        onOpenMoonGuide={() => setIsMoonModalOpen(true)}
        onOpenPressureGuide={() => setIsPressureModalOpen(true)}
        onOpenRiverGuide={() => setIsRiverModalOpen(true)}
      />

      {/* Main Viewport Router */}
      <main className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
        {isDemoMode && (isDemoLoading || demoLoadError) && (
          <div className="pointer-events-auto absolute top-2 left-1/2 -translate-x-1/2 z-[1200] px-3.5 py-2 rounded-xl bg-slate-900/95 border border-orange-500/60 shadow-xl flex items-center gap-2.5 text-xs font-mono">
            {isDemoLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-400 shrink-0" />
                <span className="text-slate-200">Loading live public demo catches...</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-amber-200">{demoLoadError}</span>
                <button
                  type="button"
                  onClick={loadPublicDemoSnapshot}
                  className="px-2 py-0.5 rounded bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </>
            )}
          </div>
        )}

        <div className={`flex-1 min-h-0 relative flex flex-col ${activeView === 'map' ? 'block' : 'hidden'}`}>
          <MapView
            catches={catches}
            selectedCatch={selectedCatch}
            onSelectCatch={setSelectedCatch}
            gpsState={gpsState}
            onRefreshGps={startGpsWatch}
            onDropPin={handleTriggerDropPin}
            filterState={filterState}
            onUpdateFilters={(f) => setFilterState(prev => ({ ...prev, ...f }))}
            focusTarget={mapFocusTarget}
            onClearFocusTarget={handleClearFocusTarget}
            isVisible={activeView === 'map'}
            isAnyModalOpen={isAnyModalOpen}
            locationPicker={mapLocationPicker}
            onConfirmLocationPicker={handleConfirmLocationPicker}
            onCancelLocationPicker={handleCancelLocationPicker}
            showHeatMap={showHeatMap}
            setShowHeatMap={setShowHeatMap}
            showHeatMapSettings={showHeatMapSettings}
            setShowHeatMapSettings={setShowHeatMapSettings}
            showFilterDrawer={showFilterDrawer}
            setShowFilterDrawer={setShowFilterDrawer}
            showOfflineMapCard={showOfflineMapCard}
            setShowOfflineMapCard={setShowOfflineMapCard}
            isDemoMode={isDemoMode}
            onDemoIntercept={setDemoInterceptAction}
          />
        </div>

        {activeView === 'logs' && (
          <div className="flex-1 min-h-0 overflow-y-auto w-full p-2 sm:p-4">
            <LogTable
              catches={catches}
              onSelectCatch={setSelectedCatch}
              onCenterOnMap={handleCenterOnMap}
              onDeleteCatch={handleDeleteCatch}
              onOpenTrophyCard={(log) => setTrophyCardCatch(log)}
              isDemoMode={isDemoMode}
              onDemoIntercept={setDemoInterceptAction}
            />
          </div>
        )}

        {activeView === 'insights' && (
          <div className="flex-1 min-h-0 overflow-y-auto w-full p-2 sm:p-4">
            <PatternInsights
              catches={catches}
              gpsState={gpsState}
              liveWeather={liveWeather}
              onDeploySetup={handleDeployTacticalSetup}
              onSelectCatch={setSelectedCatch}
              onViewOnMap={({ month, year, species }) => {
                setFilterState((prev) => ({
                  ...prev,
                  dateRange: 'all',
                  month,
                  year,
                  species: species ? [species] : [],
                  minSpotFish: 0,
                  multiDaySpotsOnly: false,
                }));
                // Focus map on the newest catch matching that period so the user lands right on the water
                const matching = catches
                  .filter((c) => {
                    const d = new Date(c.timestamp);
                    if (typeof month === 'number' && d.getMonth() !== month) return false;
                    if (typeof year === 'number' && d.getFullYear() !== year) return false;
                    if (species && c.species !== species) return false;
                    return typeof c.lat === 'number' && typeof c.lon === 'number';
                  })
                  .sort((a, b) => b.timestamp - a.timestamp);
                if (matching.length > 0) {
                  setMapFocusTarget({
                    lat: matching[0].lat,
                    lon: matching[0].lon,
                    timestamp: Date.now(),
                  });
                }
                setActiveView('map');
              }}
              onViewSpotOnMap={({ spotId, lat, lon, minSpotFish, multiDaySpotsOnly, spotRadiusYards, species }) => {
                setFilterState((prev) => ({
                  ...prev,
                  dateRange: 'all',
                  month: null,
                  year: null,
                  species: species ? [species] : [],
                  minSpotFish,
                  multiDaySpotsOnly,
                  spotRadiusYards,
                }));
                setMapFocusTarget({
                  lat,
                  lon,
                  zoom: 16,
                  spotId,
                  timestamp: Date.now(),
                });
                setActiveView('map');
              }}
            />
          </div>
        )}

        {activeView === 'settings' && (
          <div className="flex-1 min-h-0 overflow-y-auto w-full p-2 sm:p-4">
            <SettingsView
              catches={catches}
              onImportCatches={handleImportCatches}
              onResetCatches={handleResetCatches}
              onClearAllCatches={handleClearAllCatches}
              onOpenInstallModal={() => setIsInstallModalOpen(true)}
              isStandalone={isStandalone}
              gpsState={gpsState}
              onReturnToMap={() => setActiveView('map')}
              isDemoMode={isDemoMode}
              onDemoIntercept={setDemoInterceptAction}
              onOpenBetaRequest={(prefill) =>
                setBetaRequestModalState({ isOpen: true, initialEmail: prefill || null })
              }
              onStartTour={handleStartWalkthroughTour}
            />
          </div>
        )}
      </main>

      {/* Immersive UI Tactical Status Footer (shown on list/detail screens) */}
      {activeView !== 'map' && (
        <footer
          id="app-tactical-footer"
          className="min-h-12 bg-slate-900 border-t border-slate-700 flex flex-wrap items-center justify-between px-4 sm:px-6 py-2 text-slate-400 text-xs select-none z-20 gap-3 shrink-0"
        >
          {/* Offline Cache Indicator */}
          <div className="flex items-center space-x-2">
            <span className={`w-2 h-2 rounded-full ${isDemoMode ? 'bg-orange-400' : 'bg-[#84CC16]'} animate-pulse`}></span>
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-300">
              {isDemoMode
                ? 'STORAGE: READ-ONLY PUBLIC DEMO (NO LOCAL WRITES)'
                : 'STORAGE: OFFLINE-FIRST INDEXEDDB'}
            </span>
          </div>

          {/* Astronomical & Stage Metrics */}
          <div className="flex items-center space-x-4 sm:space-x-8">
            <div className="flex flex-col text-right">
              <span className="text-[10px] text-[#84CC16] leading-none mb-1 font-bold uppercase tracking-wider">
                Sunrise
              </span>
              <span className="text-xs font-mono font-bold text-white">
                {liveWeather?.sunriseTime || solunar.sunriseTime || '06:30 AM'}
              </span>
            </div>
            <div className="flex flex-col text-right">
              <span className="text-[10px] text-[#F97316] leading-none mb-1 font-bold uppercase tracking-wider">
                Sunset
              </span>
              <span className="text-xs font-mono font-bold text-white">
                {liveWeather?.sunsetTime || solunar.sunsetTime || '05:15 PM'}
              </span>
            </div>
            <div className="flex flex-col text-right hidden sm:flex">
              <span className="text-[10px] text-blue-400 leading-none mb-1 font-bold uppercase tracking-wider">
                Water Level
              </span>
              <span className="text-xs font-mono font-bold text-white">
                {liveWeather?.usgsStageFt ? `${liveWeather.usgsStageFt} FT` : '+1.4 FT (STEADY)'}
              </span>
            </div>
          </div>

          {/* Tactical Version Tag */}
          <div className="font-mono text-[10px] text-slate-500 hidden md:block">
            v2.8.0-PROD // LEDGEr by BIGGUY_littleboat
          </div>
        </footer>
      )}

      {/* Instant Offline-First Local Save Confirmation Toast */}
      {saveSuccessToast && (
        <div
          id="catch-saved-offline-toast"
          className="fixed bottom-14 sm:bottom-6 left-1/2 -translate-x-1/2 z-[4000] px-4 py-2.5 rounded-xl bg-slate-900/95 border-2 border-emerald-500/80 text-emerald-300 font-mono text-xs font-bold shadow-[0_10px_25px_rgba(0,0,0,0.8)] flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveSuccessToast}</span>
        </div>
      )}

      {/* Rapid Catch Logging Modal */}
      {isCatchModalOpen && !isDemoMode && (
        <CatchModal
          isOpen={isCatchModalOpen}
          isHiddenForMapPick={mapLocationPicker?.mode === 'pick_for_new_catch'}
          onClose={() => {
            setIsCatchModalOpen(false);
            setCatchModalPrefill(undefined);
            setCatchModalInitialCoords(undefined);
            if (mapLocationPicker?.mode === 'pick_for_new_catch') {
              setMapLocationPicker(null);
            }
          }}
          onSave={handleSaveNewCatch}
          onPickOnMap={handlePickLocationForNewCatch}
          currentMode={mode}
          initialCoords={catchModalInitialCoords}
          prefill={catchModalPrefill}
        />
      )}

      {/* Detailed Catch Review Modal */}
      {selectedCatch && (
        <CatchDetailModal
          catchLog={selectedCatch}
          onClose={() => setSelectedCatch(null)}
          onDelete={handleDeleteCatch}
          onUpdate={handleUpdateCatch}
          onCenterOnMap={handleCenterOnMap}
          onRepositionOnMap={handleStartRepositionCatch}
          onOpenTrophyCard={(log) => setTrophyCardCatch(log)}
          onLogAnother={handleLogAnotherAtSpot}
          isDemoMode={isDemoMode}
          onDemoIntercept={setDemoInterceptAction}
        />
      )}

      {/* Collectible Baseball / Trophy Card Studio Modal */}
      {trophyCardCatch && (
        <TrophyCardModal
          isOpen={Boolean(trophyCardCatch)}
          onClose={() => setTrophyCardCatch(null)}
          catchLog={trophyCardCatch}
          allCatches={catches}
          isDemoMode={isDemoMode}
          onDemoIntercept={setDemoInterceptAction}
          onUpdatePhoto={(id, photoUrl, photoBlob, framing) =>
            handleUpdateCatch(
              id,
              {
                photoUrl,
                isSynced: false,
                syncedAt: undefined,
                ...(framing || {}),
              },
              photoBlob
            )
          }
          onToggleCardDownloaded={(id, downloaded) =>
            handleUpdateCatch(id, {
              cardDownloaded: downloaded,
              cardDownloadedAt: downloaded ? new Date().toISOString() : null,
            })
          }
        />
      )}

      {/* Read-Only Demo Mode Write-Action Interception Modal */}
      <DemoInterceptModal
        isOpen={Boolean(demoInterceptAction)}
        actionLabel={demoInterceptAction || ''}
        onClose={() => setDemoInterceptAction(null)}
        onAuthorizedSignIn={handleAuthorizedSignInFromDemo}
        onOpenBetaRequest={(prefill) =>
          setBetaRequestModalState({ isOpen: true, initialEmail: prefill || null })
        }
      />

      {/* Catfish-First Closed Beta Access Request Modal (reachable from Demo & Settings) */}
      <BetaRequestModal
        isOpen={betaRequestModalState.isOpen}
        onClose={() => setBetaRequestModalState({ isOpen: false, initialEmail: null })}
        initialEmail={betaRequestModalState.initialEmail}
      />

      {/* PWA Phone Installation Guide / Action Modal */}
      <PwaInstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
        deferredPrompt={deferredPrompt}
        onInstallSuccess={() => setDeferredPrompt(null)}
      />

      {/* Sun & Lunar Fishing Master Guide Modal (Phase Deep Dive + Sky Weather) */}
      {isMoonModalOpen && (
        <MoonCycleModal
          isOpen={isMoonModalOpen}
          onClose={() => setIsMoonModalOpen(false)}
          solunar={solunar}
          weather={liveWeather}
          lat={isDemoMode && !gpsState.isLiveFix && catches[0]?.lat != null ? catches[0].lat : gpsState.lat}
          lon={isDemoMode && !gpsState.isLiveFix && catches[0]?.lon != null ? catches[0].lon : gpsState.lon}
        />
      )}

      {/* Barometric Pressure Master Guide & Graphic Modal */}
      {isPressureModalOpen && (
        <PressureGuideModal
          isOpen={isPressureModalOpen}
          onClose={() => setIsPressureModalOpen(false)}
          weather={liveWeather}
        />
      )}

      {/* Plain-English River Current & Nearby USGS Gauge Picker Modal */}
      {isRiverModalOpen && (
        <RiverFlowModal
          isOpen={isRiverModalOpen}
          onClose={() => setIsRiverModalOpen(false)}
          weather={liveWeather}
          lat={
            isDemoMode && !gpsState.isLiveFix && catches[0]?.lat != null
              ? catches[0].lat
              : gpsState.lat ?? 32.461
          }
          lon={
            isDemoMode && !gpsState.isLiveFix && catches[0]?.lon != null
              ? catches[0].lon
              : gpsState.lon ?? -84.9877
          }
          onSelectGauge={(gauge) => {
            setLiveWeather((prev) => {
              if (!prev) return prev;
              const target =
                gauge ??
                selectActiveGauge(
                  prev.usgsNearbyGauges || [],
                  null,
                  prev.usgsHomeWatersGauge ?? null
                );
              return target ? applyUsgsGaugeToSnapshot(prev, target) : prev;
            });
          }}
          onHomeWatersChanged={(homeGauge, config) => {
            setLiveWeather((prev) => {
              if (!prev) return prev;
              const nextHomeGauge = config ? (homeGauge ?? prev.usgsHomeWatersGauge ?? null) : null;
              const updatedBase = {
                ...prev,
                usgsHomeWatersGauge: nextHomeGauge,
              };
              const target = selectActiveGauge(
                updatedBase.usgsNearbyGauges || [],
                undefined,
                nextHomeGauge,
                config
              );
              if (target) {
                return applyUsgsGaugeToSnapshot(updatedBase, target);
              }
              return {
                ...updatedBase,
                usgsFlowCfs: undefined,
                usgsStageFt: undefined,
                usgsStageDeltaFt: undefined,
                usgsFlowChangePercent: undefined,
                usgsFlowTrend: undefined,
                usgsFlowLevel: undefined,
                usgsFlowPlainLabel: undefined,
                usgsSiteName: undefined,
                usgsSiteId: undefined,
                usgsDistanceMiles: undefined,
                usgsBearingCompass: undefined,
                usgsIsHomeWaters: false,
              };
            });
          }}
          onRefreshData={() => {
            const targetLat =
              isDemoMode && !gpsState.isLiveFix && catches[0]?.lat != null
                ? catches[0].lat
                : gpsState.lat ?? 32.461;
            const targetLon =
              isDemoMode && !gpsState.isLiveFix && catches[0]?.lon != null
                ? catches[0].lon
                : gpsState.lon ?? -84.9877;
            getLiveEnvironmentalSnapshot(targetLat, targetLon, !navigator.onLine, true)
              .then((snapshot) => setLiveWeather(snapshot))
              .catch(() => {});
          }}
        />
      )}

      {/* Interactive First-Visit Welcome Prompt & Guided Multi-Tab Walkthrough */}
      <AppWalkthrough
        mode={walkthroughMode}
        isDemoMode={isDemoMode}
        activeView={activeView}
        onChangeView={setActiveView}
        onStartTour={handleStartWalkthroughTour}
        onClose={handleCloseWalkthrough}
        onOpenBetaRequest={() => setBetaRequestModalState({ isOpen: true, initialEmail: null })}
        onOpenRiverGuide={() => setIsRiverModalOpen(true)}
      />
    </div>
  );
}
