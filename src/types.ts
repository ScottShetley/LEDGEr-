export type FishingMode = 'boat' | 'bank';

export type SpeciesCategory =
  | 'Blue Catfish'
  | 'Flathead Catfish'
  | 'Channel Catfish'
  | 'Bullhead'
  | 'Gar'
  | 'Freshwater Drum'
  | 'Other';

export type BaitRigType =
  | 'Cut Skipjack Head'
  | 'Cut Skipjack Chunk'
  | 'Cut Bluegill'
  | 'Live Shad'
  | 'Live Gizzard Shad'
  | 'Cut Gizzard Shad'
  | 'Live Threadfin Shad'
  | 'Cut Threadfin Shad'
  | 'Live Bluegill'
  | 'Largemouth Bass (Live / Cut)'
  | 'Cut Carp / Carp Chunk'
  | 'Crappie (Live / Cut)'
  | 'White Bass (Cut / Live)'
  | 'Dip / Prepared Bait'
  | 'Nightcrawler'
  | 'Custom';

// Unified Catfish Presentations for both Boat and Bank
export type UnifiedPresentation =
  | 'Santee Cooper Rig'
  | 'Bumping Bottom'
  | 'Drifting / Dragging Boards'
  | 'Carolina Slip-Sinker'
  | 'Suspended / Down-Rod'
  | '3-Way Swivel Drop Rig'
  | 'Slip Bobber / Float'
  | 'Anchored Bottom Spread';

export type CurrentCondition =
  | 'Slack'
  | 'Gentle'
  | 'Moderate'
  | 'Heavy / Boiled'
  | 'Eddy / Seam';

export type BottomStructure =
  | 'Ledge / Channel Edge'
  | 'Deep Hole'
  | 'Logjam / Timber'
  | 'Hump / Sandbar'
  | 'Mud Flat';

export type WaterClarity = 'Muddy' | 'Stained' | 'Clear';

export type SolunarPeriodType = 'Major' | 'Minor' | 'Inactive';

export interface SolunarPeriod {
  type: 'Major' | 'Minor';
  start: string; // HH:mm
  end: string;   // HH:mm
  description: string;
  isActiveNow: boolean;
}

export interface SolunarData {
  moonPhaseName: string;
  moonIlluminationPercent: number;
  moonAgeDays: number;
  majorPeriods: SolunarPeriod[];
  minorPeriods: SolunarPeriod[];
  currentRating: SolunarPeriodType;
  currentWindowDesc: string;
  dayRating: 'Excellent' | 'Good' | 'Fair' | 'Poor';
  sunriseTime?: string;
  sunsetTime?: string;
  solarNoonTime?: string;
}

export type SkyWeatherCondition =
  | 'clear'
  | 'partly_cloudy'
  | 'overcast'
  | 'rain'
  | 'storm'
  | 'snow';

export type RiverFlowTrend = 'rising' | 'falling' | 'steady';
export type RiverFlowLevel = 'low' | 'normal' | 'pushing' | 'high';

export interface UsgsGaugeSummary {
  siteId: string;
  siteName: string;
  lat: number;
  lon: number;
  distanceMiles: number;
  bearingCompass: string;
  flowCfs?: number;
  flow6hAgoCfs?: number;
  flowChangePercent?: number;
  stageFt?: number;
  stage6hAgoFt?: number;
  stageDeltaFt?: number;
  waterTempF?: number;
  trend: RiverFlowTrend;
  level: RiverFlowLevel;
  plainLabel: string;
  updatedAt?: string;
  isHomeWaters?: boolean;
}

export interface HomeWatersGaugeConfig {
  siteId: string;
  siteName: string;
  lat: number;
  lon: number;
  alwaysUse?: boolean;
}

export interface EnvironmentalSnapshot {
  airTempF?: number;
  waterTempF?: number;
  pressureInHg?: number;
  pressureHpa?: number;
  pressure3hAgoInHg?: number;
  pressureDelta3hInHg?: number;
  pressureTrend?: 'rising' | 'falling' | 'steady';
  windSpeedMph?: number;
  windDirectionDeg?: number;
  windDirectionCompass?: string;
  humidityPercent?: number;
  cloudCoverPercent?: number;
  weatherCode?: number;
  weatherCondition?: SkyWeatherCondition;
  weatherLabel?: string;
  precipitationIn?: number;
  usgsFlowCfs?: number;
  usgsStageFt?: number;
  usgsStageDeltaFt?: number;
  usgsFlowChangePercent?: number;
  usgsFlowTrend?: RiverFlowTrend;
  usgsFlowLevel?: RiverFlowLevel;
  usgsFlowPlainLabel?: string;
  usgsSiteName?: string;
  usgsSiteId?: string;
  usgsDistanceMiles?: number;
  usgsBearingCompass?: string;
  usgsIsHomeWaters?: boolean;
  usgsHomeWatersGauge?: UsgsGaugeSummary | null;
  usgsNearbyGauges?: UsgsGaugeSummary[];
  solunarRating?: SolunarPeriodType;
  moonPhaseName?: string;
  moonIlluminationPercent?: number;
  sunriseTime?: string;
  sunsetTime?: string;
  solarNoonTime?: string;
  isOfflineQueued?: boolean;
  fetchedAt?: number;
}

export interface CatchLog {
  id: string;
  timestamp: number; // Date.now()
  lat: number;
  lon: number;
  accuracyMeters?: number;
  mode: FishingMode;
  species: SpeciesCategory;
  baitRig: BaitRigType | string;
  presentation: string;
  waterDepthFeet: number;
  current: CurrentCondition;
  bottomStructure: BottomStructure;
  waterClarity: WaterClarity;
  weightLbs?: number;
  lengthInches?: number;
  notes?: string;
  photoUrl?: string;
  photoBlobId?: string;
  photoFit?: 'cover' | 'contain';
  photoPosition?: 'top' | 'center' | 'bottom';
  photoRotation?: number;
  isSynced?: boolean;
  syncedAt?: number;
  updatedAt?: string | number;
  syncError?: string;
  photoSizeBytes?: number;
  environmentalSnapshot: EnvironmentalSnapshot;
  title?: string;
  cardDownloaded?: boolean;
  cardDownloadedAt?: string | null;
}

export type SyncState = 'synced' | 'offline_pending' | 'syncing' | 'error';

export interface SyncStatusInfo {
  state: SyncState;
  isOnline: boolean;
  unsyncedCount: number;
  totalCount: number;
  lastSyncedAt: number | null;
  isSyncing: boolean;
}

export interface StoredPhotoRecord {
  id: string;
  catchId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  isSynced: boolean;
  permanentUrl?: string;
}

export interface MapFilterState {
  species: string[];
  baitType: string[];
  mode: 'all' | 'boat' | 'bank';
  dateRange: 'all' | 'today' | '7days' | '30days' | 'thisYear';
  month?: number | null; // 0-11 (Jan-Dec)
  year?: number | null;
  minWeightLbs: number;
  searchQuery: string;
  minSpotFish?: number; // 0 = all, 2, 3, 5+
  multiDaySpotsOnly?: boolean;
  spotRadiusYards?: 50 | 100 | 250;
}

export interface LiveGpsState {
  lat: number | null;
  lon: number | null;
  accuracy: number | null;
  heading: number | null;
  speedMph: number | null;
  status: 'searching' | 'locked' | 'denied' | 'idle' | 'simulated';
  lastUpdated: number | null;
  isLiveFix?: boolean;
  error?: string;
}

export interface BankedMapInfo {
  centerLat: number;
  centerLon: number;
  radiusMiles: number;
  timestamp: number;
  tileCount: number;
  status: 'idle' | 'banking' | 'ready' | 'error';
  autoBankEnabled: boolean;
  lastBankedLat?: number;
  lastBankedLon?: number;
  gpsChangeThresholdMiles?: number;
}

export interface GpsChangeStatus {
  hasGpsChanged: boolean;
  distanceMiles: number;
  thresholdMiles: number;
  lastBankedLat: number | null;
  lastBankedLon: number | null;
  currentLat: number | null;
  currentLon: number | null;
  statusText: string;
}

export interface BankingProgress {
  isBanking: boolean;
  downloaded: number;
  total: number;
  percent: number;
  currentZoom?: number;
  error?: string;
}
