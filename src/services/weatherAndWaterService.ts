import {
  EnvironmentalSnapshot,
  HomeWatersGaugeConfig,
  RiverFlowLevel,
  RiverFlowTrend,
  SkyWeatherCondition,
  UsgsGaugeSummary,
} from '../types';
import { calculateSolunar } from '../utils/solunar';

export const PINNED_USGS_GAUGE_STORAGE_KEY = 'bglb_pinned_usgs_gauge_v1';
export const HOME_WATERS_GAUGE_STORAGE_KEY = 'bglb_home_waters_gauge_v1';
const LAST_USGS_CACHE_STORAGE_KEY = 'bglb_last_usgs_cache_v1';

const USGS_OGC_BASE = 'https://api.waterdata.usgs.gov/ogcapi/v0';

function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

function normalizeSiteId(raw: string): string {
  return raw.trim().toUpperCase().replace(/^USGS-/, '');
}

export function degreesToCompass(degrees: number): string {
  const sectors = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(((degrees %= 360) < 0 ? degrees + 360 : degrees) / 22.5) % 16;
  return sectors[index];
}

export function hpaToInHg(hpa: number): number {
  return Math.round(hpa * 0.0295299830714 * 100) / 100;
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Translate Open-Meteo WMO weather_code + cloud cover + precipitation into
 * a crisp SkyWeatherCondition for the live Sky Arc bezel.
 */
export function classifySkyWeather(
  weatherCode?: number,
  cloudCoverPercent?: number,
  precipitationIn?: number
): { condition: SkyWeatherCondition; label: string } {
  const code = typeof weatherCode === 'number' ? weatherCode : -1;
  const clouds = typeof cloudCoverPercent === 'number' ? cloudCoverPercent : 0;
  const precip = typeof precipitationIn === 'number' ? precipitationIn : 0;

  // Thunderstorms (WMO 95, 96, 99)
  if (code === 95 || code === 96 || code === 99) {
    return { condition: 'storm', label: 'Thunderstorm' };
  }
  // Snow / Sleet (WMO 71-77, 85-86)
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', label: 'Snow' };
  }
  // Drizzle, Rain, Freezing Rain, Showers (WMO 51-67, 80-82) or active precipitation
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || precip >= 0.01) {
    if (code >= 51 && code <= 57) return { condition: 'rain', label: 'Light Drizzle' };
    if (code === 65 || code === 82) return { condition: 'rain', label: 'Heavy Rain' };
    return { condition: 'rain', label: 'Rain Showers' };
  }
  // Fog / Overcast (WMO 3, 45, 48) or dense cloud cover
  if (code === 45 || code === 48) {
    return { condition: 'overcast', label: 'Foggy / Misty' };
  }
  if (code === 3 || clouds >= 78) {
    return { condition: 'overcast', label: 'Overcast Clouds' };
  }
  // Partly Cloudy (WMO 1, 2) or scattered clouds
  if (code === 1 || code === 2 || clouds >= 30) {
    return { condition: 'partly_cloudy', label: 'Partly Cloudy' };
  }
  return { condition: 'clear', label: 'Clear Sky' };
}

/**
 * Translate live USGS gauge discharge & stage 6h trend into plain-English fishing flow language.
 */
export function classifyRiverFlow(params: {
  flowCfs?: number;
  flow6hAgoCfs?: number;
  stageFt?: number;
  stage6hAgoFt?: number;
}): {
  trend: RiverFlowTrend;
  level: RiverFlowLevel;
  plainLabel: string;
  stageDeltaFt?: number;
  flowChangePercent?: number;
} {
  const { flowCfs, flow6hAgoCfs, stageFt, stage6hAgoFt } = params;

  const stageDeltaFt =
    typeof stageFt === 'number' && typeof stage6hAgoFt === 'number'
      ? Math.round((stageFt - stage6hAgoFt) * 100) / 100
      : undefined;

  const flowChangePercent =
    typeof flowCfs === 'number' && typeof flow6hAgoCfs === 'number' && flow6hAgoCfs > 10
      ? Math.round(((flowCfs - flow6hAgoCfs) / flow6hAgoCfs) * 100)
      : undefined;

  let trend: RiverFlowTrend = 'steady';
  if (
    (stageDeltaFt !== undefined && stageDeltaFt >= 0.12) ||
    (flowChangePercent !== undefined && flowChangePercent >= 10)
  ) {
    trend = 'rising';
  } else if (
    (stageDeltaFt !== undefined && stageDeltaFt <= -0.12) ||
    (flowChangePercent !== undefined && flowChangePercent <= -10)
  ) {
    trend = 'falling';
  }

  let level: RiverFlowLevel = 'normal';
  let plainLabel = 'Steady';

  if (
    (stageDeltaFt !== undefined && stageDeltaFt >= 1.1) ||
    (flowChangePercent !== undefined && flowChangePercent >= 40)
  ) {
    level = 'high';
    plainLabel = 'Surging';
  } else if (trend === 'rising') {
    level = 'pushing';
    plainLabel = 'Pushing · Rising';
  } else if (
    (stageDeltaFt !== undefined && stageDeltaFt <= -0.6) ||
    (flowChangePercent !== undefined && flowChangePercent <= -25)
  ) {
    level = 'low';
    plainLabel = 'Dropping Fast';
  } else if (trend === 'falling') {
    level = 'low';
    plainLabel = 'Falling';
  } else if (typeof flowCfs === 'number' && flowCfs < 350) {
    level = 'low';
    plainLabel = 'Light · Steady';
  } else {
    level = 'normal';
    plainLabel = 'Normal · Steady';
  }

  return { trend, level, plainLabel, stageDeltaFt, flowChangePercent };
}

export function getPinnedUsgsGaugeId(): string | null {
  try {
    return localStorage.getItem(PINNED_USGS_GAUGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setPinnedUsgsGaugeId(siteId: string | null): void {
  try {
    if (siteId) {
      localStorage.setItem(PINNED_USGS_GAUGE_STORAGE_KEY, normalizeSiteId(siteId));
    } else {
      localStorage.removeItem(PINNED_USGS_GAUGE_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent('bglb_usgs_gauge_changed', { detail: { siteId } }));
  } catch {
    // ignore storage failures
  }
}

export function getHomeWatersGauge(): HomeWatersGaugeConfig | null {
  try {
    const raw = localStorage.getItem(HOME_WATERS_GAUGE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.siteId === 'string' &&
      parsed.siteId.trim() &&
      typeof parsed.siteName === 'string' &&
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number'
    ) {
      return {
        siteId: normalizeSiteId(parsed.siteId),
        siteName: parsed.siteName,
        lat: parsed.lat,
        lon: parsed.lon,
        alwaysUse: Boolean(parsed.alwaysUse),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setHomeWatersGauge(config: HomeWatersGaugeConfig | null): void {
  try {
    if (config && config.siteId) {
      const normalized: HomeWatersGaugeConfig = {
        siteId: normalizeSiteId(config.siteId),
        siteName: config.siteName,
        lat: config.lat,
        lon: config.lon,
        alwaysUse: Boolean(config.alwaysUse),
      };
      localStorage.setItem(HOME_WATERS_GAUGE_STORAGE_KEY, JSON.stringify(normalized));
    } else {
      localStorage.removeItem(HOME_WATERS_GAUGE_STORAGE_KEY);
    }
    // Clear in-memory USGS cache so next fetch immediately reflects Home Waters change
    lastUsgsCache = null;
    window.dispatchEvent(new CustomEvent('bglb_home_waters_changed', { detail: { config } }));
  } catch {
    // ignore storage failures
  }
}

export interface WeatherDataResult {
  airTempF: number;
  pressureInHg: number;
  pressureHpa: number;
  pressure3hAgoInHg?: number;
  pressureDelta3hInHg?: number;
  pressureTrend: 'rising' | 'falling' | 'steady';
  windSpeedMph: number;
  windDirectionDeg: number;
  windDirectionCompass: string;
  humidityPercent: number;
  cloudCoverPercent: number;
  weatherCode?: number;
  weatherCondition: SkyWeatherCondition;
  weatherLabel: string;
  precipitationIn?: number;
}

export interface UsgsDataResult {
  activeGauge: UsgsGaugeSummary | null;
  nearbyGauges: UsgsGaugeSummary[];
  homeWatersGauge: UsgsGaugeSummary | null;
}

/**
 * In-memory caches & promise deduplication
 */
let lastUsgsCache: {
  lat: number;
  lon: number;
  timestamp: number;
  data: UsgsDataResult;
} | null = null;

let lastWeatherCache: {
  lat: number;
  lon: number;
  timestamp: number;
  data: WeatherDataResult;
} | null = null;

let lastSnapshotCache: {
  lat: number;
  lon: number;
  timestamp: number;
  usgsAttemptedAt: number;
  data: EnvironmentalSnapshot;
} | null = null;

let inFlightSnapshot: {
  lat: number;
  lon: number;
  promise: Promise<EnvironmentalSnapshot>;
} | null = null;

function loadPersistedUsgsCache(): {
  lat: number;
  lon: number;
  timestamp: number;
  data: UsgsDataResult;
} | null {
  try {
    const raw = localStorage.getItem(LAST_USGS_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const MAX_PERSISTED_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours
    if (
      parsed &&
      typeof parsed.timestamp === 'number' &&
      Date.now() - parsed.timestamp < MAX_PERSISTED_AGE_MS &&
      parsed.data &&
      (parsed.data.activeGauge || (Array.isArray(parsed.data.nearbyGauges) && parsed.data.nearbyGauges.length > 0))
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function persistUsgsCache(entry: {
  lat: number;
  lon: number;
  timestamp: number;
  data: UsgsDataResult;
}): void {
  try {
    if (!entry.data.activeGauge && entry.data.nearbyGauges.length === 0 && !entry.data.homeWatersGauge) {
      return;
    }
    localStorage.setItem(LAST_USGS_CACHE_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage quota failures
  }
}

/**
 * Select the active USGS gauge, honoring:
 * 1. Home Waters locked mode (alwaysUse === true)
 * 2. User-pinned nearby gauge
 * 3. Best nearby river gauge (preferring main river volume within 12 mi)
 * 4. Automatic fallback to Home Waters gauge when out of range of any nearby gauge
 */
export function selectActiveGauge(
  nearbyGauges: UsgsGaugeSummary[],
  pinnedSiteId: string | null = getPinnedUsgsGaugeId(),
  homeWatersGauge: UsgsGaugeSummary | null = null,
  homeWatersConfig: HomeWatersGaugeConfig | null = getHomeWatersGauge()
): UsgsGaugeSummary | null {
  const normalizedHomeId = homeWatersConfig?.siteId ? normalizeSiteId(homeWatersConfig.siteId) : null;
  const resolvedHomeGauge =
    homeWatersGauge ??
    (normalizedHomeId
      ? nearbyGauges.find((g) => normalizeSiteId(g.siteId) === normalizedHomeId) ?? null
      : null);

  // 1. Always-lock Home Waters mode
  if (homeWatersConfig?.alwaysUse && resolvedHomeGauge) {
    return { ...resolvedHomeGauge, isHomeWaters: true };
  }

  // 2. User-pinned local gauge
  if (pinnedSiteId && nearbyGauges.length > 0) {
    const normPin = normalizeSiteId(pinnedSiteId);
    const pinned = nearbyGauges.find((g) => normalizeSiteId(g.siteId) === normPin);
    if (pinned) {
      return {
        ...pinned,
        isHomeWaters: normalizedHomeId ? normalizeSiteId(pinned.siteId) === normalizedHomeId : false,
      };
    }
  }

  // 3. Best nearby gauge within GPS range
  if (nearbyGauges && nearbyGauges.length > 0) {
    const withFlow = nearbyGauges.filter((g) => typeof g.flowCfs === 'number');
    let chosen: UsgsGaugeSummary;
    if (withFlow.length > 0) {
      const closeMainRiver = withFlow.find(
        (g) => g.distanceMiles <= 12 && (g.flowCfs ?? 0) >= 400
      );
      chosen = closeMainRiver ?? withFlow[0];
    } else {
      chosen = nearbyGauges[0];
    }
    return {
      ...chosen,
      isHomeWaters: normalizedHomeId ? normalizeSiteId(chosen.siteId) === normalizedHomeId : false,
    };
  }

  // 4. Out of range of nearby gauges -> automatic Home Waters fallback
  if (resolvedHomeGauge) {
    return { ...resolvedHomeGauge, isHomeWaters: true };
  }

  return null;
}

/**
 * Fetch real-time weather from free Open-Meteo REST API (cached for 15 minutes within ~12 miles)
 */
export async function fetchOpenMeteo(
  lat: number,
  lon: number,
  forceRefresh: boolean = false
): Promise<WeatherDataResult | null> {
  const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
  if (
    !forceRefresh &&
    lastWeatherCache &&
    Date.now() - lastWeatherCache.timestamp < WEATHER_CACHE_TTL_MS &&
    Math.abs(lastWeatherCache.lat - lat) < 0.2 &&
    Math.abs(lastWeatherCache.lon - lon) < 0.2
  ) {
    return lastWeatherCache.data;
  }

  try {
    // past_days=1 guarantees the previous 24 UTC hours are always included so the 3-hour
    // lookback never fails between 00:00–02:59 UTC (prime US evening fishing hours).
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,relative_humidity_2m,surface_pressure,pressure_msl,wind_speed_10m,wind_direction_10m,cloud_cover,weather_code,precipitation&hourly=surface_pressure,pressure_msl&past_days=1&forecast_days=1&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=UTC`;

    const res = await fetchWithTimeout(url, 9000);
    if (!res.ok) throw new Error(`Open-Meteo HTTP error: ${res.status}`);

    const data = await res.json();
    const current = data.current;
    if (!current) return lastWeatherCache?.data ?? null;

    // Sea Level Pressure (MSL) matches standard weather stations & phone apps
    const rawHpa = current.pressure_msl ?? current.surface_pressure ?? 1013.25;
    const pressureInHg = hpaToInHg(rawHpa);
    const pressureHpa = Math.round(rawHpa * 10) / 10;

    // Determine 3-hour pressure trend from raw hPa (before 2-decimal rounding) to avoid float drift.
    // Threshold is ±0.05 inHg over 3h (~1.7 hPa) to filter out normal 0.02–0.04 afternoon diurnal tides
    // and trigger only on true pre-frontal drops or post-frontal rises that move catfish.
    let pressureTrend: 'rising' | 'falling' | 'steady' = 'steady';
    let pressure3hAgoInHg: number | undefined;
    let pressureDelta3hInHg: number | undefined;
    const hourlyPressures = data.hourly?.pressure_msl || data.hourly?.surface_pressure;
    if (hourlyPressures && data.hourly?.time) {
      const currentTimeISO = current.time;
      const hourIndex = data.hourly.time.findIndex(
        (t: string) => t === currentTimeISO || t.startsWith(currentTimeISO.slice(0, 13))
      );
      if (hourIndex >= 3) {
        const pastPressureHpa = hourlyPressures[hourIndex - 3];
        if (typeof pastPressureHpa === 'number' && !Number.isNaN(pastPressureHpa)) {
          pressure3hAgoInHg = hpaToInHg(pastPressureHpa);
          const rawDeltaInHg = (rawHpa - pastPressureHpa) * 0.0295299830714;
          pressureDelta3hInHg = Math.round(rawDeltaInHg * 100) / 100;
          if (pressureDelta3hInHg >= 0.05) pressureTrend = 'rising';
          else if (pressureDelta3hInHg <= -0.05) pressureTrend = 'falling';
        }
      }
    }

    const windDir = current.wind_direction_10m ?? 0;
    const cloudCoverPercent = Math.round(current.cloud_cover ?? 20);
    const weatherCode = typeof current.weather_code === 'number' ? current.weather_code : undefined;
    const precipitationIn = typeof current.precipitation === 'number' ? current.precipitation : 0;
    const sky = classifySkyWeather(weatherCode, cloudCoverPercent, precipitationIn);

    const result: WeatherDataResult = {
      airTempF: Math.round(current.temperature_2m ?? 72),
      pressureInHg,
      pressureHpa,
      pressure3hAgoInHg,
      pressureDelta3hInHg,
      pressureTrend,
      windSpeedMph: Math.round(current.wind_speed_10m ?? 5),
      windDirectionDeg: windDir,
      windDirectionCompass: degreesToCompass(windDir),
      humidityPercent: Math.round(current.relative_humidity_2m ?? 50),
      cloudCoverPercent,
      weatherCode,
      weatherCondition: sky.condition,
      weatherLabel: sky.label,
      precipitationIn,
    };

    lastWeatherCache = {
      lat,
      lon,
      timestamp: Date.now(),
      data: result,
    };

    return result;
  } catch {
    return lastWeatherCache?.data ?? null;
  }
}

interface GaugeAccumulator {
  siteId: string;
  siteName: string;
  lat: number;
  lon: number;
  flowCfs?: number;
  flow6hAgoCfs?: number;
  stageFt?: number;
  stage6hAgoFt?: number;
  waterTempF?: number;
  updatedAt?: string;
}

function finalizeGaugeSummaries(
  accumulators: GaugeAccumulator[],
  refLat: number,
  refLon: number,
  maxCount: number = 8
): UsgsGaugeSummary[] {
  return accumulators
    .filter((g) => g.flowCfs !== undefined || g.stageFt !== undefined)
    .map((g) => {
      const dist = Math.round(haversineMiles(refLat, refLon, g.lat, g.lon) * 10) / 10;
      const brg = bearingDeg(refLat, refLon, g.lat, g.lon);
      const flowInfo = classifyRiverFlow({
        flowCfs: g.flowCfs,
        flow6hAgoCfs: g.flow6hAgoCfs,
        stageFt: g.stageFt,
        stage6hAgoFt: g.stage6hAgoFt,
      });

      const summary: UsgsGaugeSummary = {
        siteId: g.siteId,
        siteName: g.siteName,
        lat: g.lat,
        lon: g.lon,
        distanceMiles: dist,
        bearingCompass: degreesToCompass(brg),
        trend: flowInfo.trend,
        level: flowInfo.level,
        plainLabel: flowInfo.plainLabel,
      };
      if (g.flowCfs !== undefined) summary.flowCfs = g.flowCfs;
      if (g.flow6hAgoCfs !== undefined) summary.flow6hAgoCfs = g.flow6hAgoCfs;
      if (flowInfo.flowChangePercent !== undefined) summary.flowChangePercent = flowInfo.flowChangePercent;
      if (g.stageFt !== undefined) summary.stageFt = g.stageFt;
      if (g.stage6hAgoFt !== undefined) summary.stage6hAgoFt = g.stage6hAgoFt;
      if (flowInfo.stageDeltaFt !== undefined) summary.stageDeltaFt = flowInfo.stageDeltaFt;
      if (g.waterTempF !== undefined) summary.waterTempF = g.waterTempF;
      if (g.updatedAt !== undefined) summary.updatedAt = g.updatedAt;
      return summary;
    })
    .sort((a, b) => a.distanceMiles - b.distanceMiles)
    .slice(0, maxCount);
}

/**
 * Hydrate specific USGS stations (station names + last 12h continuous readings for 6h trend)
 * using the fast modern USGS Water Data OGC API (~0.3-0.6s response).
 */
async function fetchUsgsOgcBySiteIds(
  rawSiteIds: string[],
  refLat: number,
  refLon: number
): Promise<UsgsGaugeSummary[]> {
  const uniqueSiteIds = Array.from(
    new Set(rawSiteIds.map(normalizeSiteId).filter((id) => /^\d{6,15}$/.test(id)))
  );
  if (uniqueSiteIds.length === 0) return [];

  const ogcIds = uniqueSiteIds.map((id) => `USGS-${id}`).join(',');
  const start12hIso = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

  const locUrl = `${USGS_OGC_BASE}/collections/monitoring-locations/items?id=${encodeURIComponent(ogcIds)}&limit=${Math.max(uniqueSiteIds.length + 4, 20)}&f=json`;
  const contUrl = `${USGS_OGC_BASE}/collections/continuous/items?monitoring_location_id=${encodeURIComponent(ogcIds)}&parameter_code=00060,00065,00010&time=${encodeURIComponent(start12hIso)}/..&limit=3500&f=json`;
  const latestUrl = `${USGS_OGC_BASE}/collections/latest-continuous/items?monitoring_location_id=${encodeURIComponent(ogcIds)}&parameter_code=00060,00065,00010&limit=100&f=json`;

  const [locRes, contRes] = await Promise.all([
    fetchWithTimeout(locUrl, 10000),
    fetchWithTimeout(contUrl, 12000),
  ]);

  if (!locRes.ok && !contRes.ok) {
    throw new Error(`USGS OGC HTTP error: loc=${locRes.status}, cont=${contRes.status}`);
  }

  const locJson = locRes.ok ? await locRes.json() : { features: [] };
  const contJson = contRes.ok ? await contRes.json() : { features: [] };

  const metaMap = new Map<string, { siteName: string; lat: number; lon: number }>();
  for (const f of locJson?.features || []) {
    const props = f?.properties;
    const coords = f?.geometry?.coordinates;
    const siteId = normalizeSiteId(props?.monitoring_location_number || props?.id || '');
    if (!siteId || !Array.isArray(coords) || coords.length < 2) continue;
    metaMap.set(siteId, {
      siteName: props?.monitoring_location_name || `USGS Gauge ${siteId}`,
      lon: Number(coords[0]),
      lat: Number(coords[1]),
    });
  }

  // Group continuous readings by siteId -> parameter_code -> samples[]
  type Sample = { num: number; ts: number; iso: string };
  const seriesBySite = new Map<string, Map<string, Sample[]>>();
  const fallbackCoords = new Map<string, { lat: number; lon: number }>();

  const ingestFeatures = (features: any[], maxAgeMs?: number) => {
    const now = Date.now();
    for (const f of features || []) {
      const props = f?.properties;
      if (!props) continue;
      const siteId = normalizeSiteId(props.monitoring_location_id || '');
      const paramCode = String(props.parameter_code || '');
      const num = parseFloat(props.value);
      const iso = String(props.time || '');
      const ts = Date.parse(iso);
      if (!siteId || !paramCode || isNaN(num) || num <= -900 || isNaN(ts)) continue;
      if (maxAgeMs && now - ts > maxAgeMs) continue;

      const coords = f?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2 && !fallbackCoords.has(siteId)) {
        fallbackCoords.set(siteId, { lon: Number(coords[0]), lat: Number(coords[1]) });
      }

      let paramMap = seriesBySite.get(siteId);
      if (!paramMap) {
        paramMap = new Map();
        seriesBySite.set(siteId, paramMap);
      }
      let arr = paramMap.get(paramCode);
      if (!arr) {
        arr = [];
        paramMap.set(paramCode, arr);
      }
      arr.push({ num, ts, iso });
    }
  };

  ingestFeatures(contJson?.features || []);

  // If any requested site had no 12h continuous readings, check latest-continuous (within last 72h)
  const missingSiteIds = uniqueSiteIds.filter((id) => !seriesBySite.has(id));
  if (missingSiteIds.length > 0) {
    try {
      const latestRes = await fetchWithTimeout(latestUrl, 8000);
      if (latestRes.ok) {
        const latestJson = await latestRes.json();
        ingestFeatures(latestJson?.features || [], 72 * 60 * 60 * 1000);
      }
    } catch {
      // non-fatal
    }
  }

  const accumulators: GaugeAccumulator[] = [];

  for (const [siteId, paramMap] of seriesBySite.entries()) {
    const meta = metaMap.get(siteId);
    const coords = meta ?? fallbackCoords.get(siteId);
    if (!coords) continue;

    const acc: GaugeAccumulator = {
      siteId,
      siteName: meta?.siteName || `USGS Gauge ${siteId}`,
      lat: coords.lat,
      lon: coords.lon,
    };

    for (const [paramCode, samples] of paramMap.entries()) {
      if (samples.length === 0) continue;
      samples.sort((a, b) => a.ts - b.ts);

      const latest = samples[samples.length - 1];
      const targetTs = latest.ts - 6 * 60 * 60 * 1000;
      let pastSample = samples[0];
      let bestDiff = Math.abs(pastSample.ts - targetTs);
      for (const s of samples) {
        const diff = Math.abs(s.ts - targetTs);
        if (diff < bestDiff) {
          bestDiff = diff;
          pastSample = s;
        }
      }

      if (!acc.updatedAt || Date.parse(acc.updatedAt) < latest.ts) {
        acc.updatedAt = latest.iso;
      }

      if (paramCode === '00060') {
        acc.flowCfs = Math.round(latest.num);
        if (samples.length > 1 && latest.ts - pastSample.ts >= 45 * 60 * 1000) {
          acc.flow6hAgoCfs = Math.round(pastSample.num);
        }
      } else if (paramCode === '00065') {
        acc.stageFt = Math.round(latest.num * 100) / 100;
        if (samples.length > 1 && latest.ts - pastSample.ts >= 45 * 60 * 1000) {
          acc.stage6hAgoFt = Math.round(pastSample.num * 100) / 100;
        }
      } else if (paramCode === '00010') {
        acc.waterTempF = Math.round((latest.num * 9) / 5 + 32);
      }
    }

    accumulators.push(acc);
  }

  return finalizeGaugeSummaries(accumulators, refLat, refLon, Math.max(uniqueSiteIds.length, 8));
}

/**
 * Discover active USGS gauges near (lat, lon) via the fast USGS Water Data OGC API (~0.6s total).
 */
async function fetchUsgsOgcNearby(
  lat: number,
  lon: number,
  delta: number = 0.4,
  maxSites: number = 8
): Promise<UsgsGaugeSummary[]> {
  const minLon = (lon - delta).toFixed(4);
  const minLat = (lat - delta).toFixed(4);
  const maxLon = (lon + delta).toFixed(4);
  const maxLat = (lat + delta).toFixed(4);

  // Look back 24h on latest-continuous so even less-frequent telemetry sites are discovered
  const start24hIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const discoverUrl = `${USGS_OGC_BASE}/collections/latest-continuous/items?bbox=${minLon},${minLat},${maxLon},${maxLat}&parameter_code=00060,00065,00010&time=${encodeURIComponent(start24hIso)}/..&limit=250&f=json`;

  const res = await fetchWithTimeout(discoverUrl, 10000);
  if (!res.ok) throw new Error(`USGS OGC discover HTTP error: ${res.status}`);

  const json = await res.json();
  const candidateMap = new Map<string, { siteId: string; dist: number; hasFlowOrStage: boolean }>();

  for (const f of json?.features || []) {
    const props = f?.properties;
    const coords = f?.geometry?.coordinates;
    if (!props || !Array.isArray(coords) || coords.length < 2) continue;

    const siteId = normalizeSiteId(props.monitoring_location_id || '');
    const paramCode = String(props.parameter_code || '');
    const num = parseFloat(props.value);
    if (!siteId || isNaN(num) || num <= -900) continue;

    const isFlowOrStage = paramCode === '00060' || paramCode === '00065';
    const existing = candidateMap.get(siteId);
    if (existing) {
      if (isFlowOrStage) existing.hasFlowOrStage = true;
    } else {
      const dist = haversineMiles(lat, lon, Number(coords[1]), Number(coords[0]));
      candidateMap.set(siteId, { siteId, dist, hasFlowOrStage: isFlowOrStage });
    }
  }

  const topSiteIds = Array.from(candidateMap.values())
    .filter((c) => c.hasFlowOrStage)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, maxSites)
    .map((c) => c.siteId);

  if (topSiteIds.length === 0) return [];
  return fetchUsgsOgcBySiteIds(topSiteIds, lat, lon);
}

/**
 * Legacy USGS NWIS IV fallback (with generous 28s timeout and Stream + Lake site types).
 */
async function fetchUsgsLegacyNwis(params: {
  lat: number;
  lon: number;
  siteIds?: string[];
  delta?: number;
  maxSites?: number;
}): Promise<UsgsGaugeSummary[]> {
  const { lat, lon, siteIds, delta = 0.4, maxSites = 8 } = params;
  let url: string;
  if (siteIds && siteIds.length > 0) {
    const cleanIds = siteIds.map(normalizeSiteId).filter(Boolean).join(',');
    url = `https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${encodeURIComponent(cleanIds)}&parameterCd=00060,00065,00010&period=PT12H`;
  } else {
    const minLon = (lon - delta).toFixed(4);
    const minLat = (lat - delta).toFixed(4);
    const maxLon = (lon + delta).toFixed(4);
    const maxLat = (lat + delta).toFixed(4);
    url = `https://waterservices.usgs.gov/nwis/iv/?format=json&bBox=${minLon},${minLat},${maxLon},${maxLat}&parameterCd=00060,00065,00010&period=PT12H&siteType=ST,LK`;
  }

  const res = await fetchWithTimeout(url, 28000);
  if (!res.ok) throw new Error(`USGS Legacy NWIS HTTP error: ${res.status}`);

  const data = await res.json();
  const timeSeriesList = data?.value?.timeSeries;
  if (!timeSeriesList || timeSeriesList.length === 0) return [];

  const gaugeMap = new Map<string, GaugeAccumulator>();

  for (const ts of timeSeriesList) {
    const paramCode = ts.variable?.variableCode?.[0]?.value;
    const rawValues: Array<{ value: string; dateTime: string }> = ts.values?.[0]?.value || [];
    if (rawValues.length === 0) continue;

    const validSamples = rawValues
      .map((v) => ({
        num: parseFloat(v.value),
        ts: Date.parse(v.dateTime),
        iso: v.dateTime,
      }))
      .filter((s) => !isNaN(s.num) && s.num > -900);

    if (validSamples.length === 0) continue;

    const siteId = normalizeSiteId(ts.sourceInfo?.siteCode?.[0]?.value || '');
    const siteName = ts.sourceInfo?.siteName;
    const geo = ts.sourceInfo?.geoLocation?.geogLocation;
    if (!siteId || !siteName || !geo) continue;

    let acc = gaugeMap.get(siteId);
    if (!acc) {
      acc = {
        siteId,
        siteName,
        lat: Number(geo.latitude),
        lon: Number(geo.longitude),
      };
      gaugeMap.set(siteId, acc);
    }

    const latest = validSamples[validSamples.length - 1];
    const targetTs = latest.ts - 6 * 60 * 60 * 1000;
    let pastSample = validSamples[0];
    let bestDiff = Math.abs(pastSample.ts - targetTs);
    for (const s of validSamples) {
      const diff = Math.abs(s.ts - targetTs);
      if (diff < bestDiff) {
        bestDiff = diff;
        pastSample = s;
      }
    }

    if (!acc.updatedAt) acc.updatedAt = latest.iso;

    if (paramCode === '00060') {
      acc.flowCfs = Math.round(latest.num);
      if (validSamples.length > 1) acc.flow6hAgoCfs = Math.round(pastSample.num);
    } else if (paramCode === '00065') {
      acc.stageFt = Math.round(latest.num * 100) / 100;
      if (validSamples.length > 1) acc.stage6hAgoFt = Math.round(pastSample.num * 100) / 100;
    } else if (paramCode === '00010') {
      acc.waterTempF = Math.round((latest.num * 9) / 5 + 32);
    }
  }

  return finalizeGaugeSummaries(Array.from(gaugeMap.values()), lat, lon, maxSites);
}

/**
 * Fetch a single USGS gauge directly by its 8-digit Site ID from anywhere (used for Home Waters).
 */
export async function fetchUsgsGaugeById(
  siteId: string,
  refLat: number,
  refLon: number
): Promise<UsgsGaugeSummary | null> {
  const cleanId = normalizeSiteId(siteId);
  if (!/^\d{6,15}$/.test(cleanId)) return null;

  try {
    const gauges = await fetchUsgsOgcBySiteIds([cleanId], refLat, refLon);
    if (gauges.length > 0) return gauges[0];
  } catch {
    // fallback to legacy NWIS
  }

  try {
    const legacy = await fetchUsgsLegacyNwis({ lat: refLat, lon: refLon, siteIds: [cleanId], maxSites: 1 });
    return legacy[0] ?? null;
  } catch {
    return null;
  }
}

const US_STATE_ABBR: Record<string, string> = {
  AL: 'alabama', AK: 'alaska', AZ: 'arizona', AR: 'arkansas', CA: 'california',
  CO: 'colorado', CT: 'connecticut', DE: 'delaware', FL: 'florida', GA: 'georgia',
  HI: 'hawaii', ID: 'idaho', IL: 'illinois', IN: 'indiana', IA: 'iowa',
  KS: 'kansas', KY: 'kentucky', LA: 'louisiana', ME: 'maine', MD: 'maryland',
  MA: 'massachusetts', MI: 'michigan', MN: 'minnesota', MS: 'mississippi', MO: 'missouri',
  MT: 'montana', NE: 'nebraska', NV: 'nevada', NH: 'new hampshire', NJ: 'new jersey',
  NM: 'new mexico', NY: 'new york', NC: 'north carolina', ND: 'north dakota', OH: 'ohio',
  OK: 'oklahoma', OR: 'oregon', PA: 'pennsylvania', RI: 'rhode island', SC: 'south carolina',
  SD: 'south dakota', TN: 'tennessee', TX: 'texas', UT: 'utah', VT: 'vermont',
  VA: 'virginia', WA: 'washington', WV: 'west virginia', WI: 'wisconsin', WY: 'wyoming',
};

/**
 * Search active USGS river/lake gauges by City, Zip Code, "City, ST", Coordinates, or USGS Site ID.
 * Enables users to find & save their Home Waters gauge even when miles away from the river.
 */
export async function searchUsgsGaugesByQuery(
  rawQuery: string,
  refLat: number,
  refLon: number
): Promise<{ gauges: UsgsGaugeSummary[]; resolvedLocation?: string }> {
  const trimmed = rawQuery.trim();
  if (!trimmed) return { gauges: [] };

  // 1. Direct USGS Site ID (e.g. "02341460" or "USGS-02341460")
  const maybeSiteId = normalizeSiteId(trimmed);
  if (/^\d{7,15}$/.test(maybeSiteId)) {
    const gauge = await fetchUsgsGaugeById(maybeSiteId, refLat, refLon);
    return {
      gauges: gauge ? [gauge] : [],
      resolvedLocation: gauge ? `Station #${maybeSiteId}` : undefined,
    };
  }

  // 2. Direct lat, lon coordinates (e.g. "32.461, -84.987")
  const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lon = parseFloat(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      let gauges: UsgsGaugeSummary[] = [];
      try {
        gauges = await fetchUsgsOgcNearby(lat, lon, 0.5, 10);
      } catch {
        gauges = await fetchUsgsLegacyNwis({ lat, lon, delta: 0.5, maxSites: 10 });
      }
      return {
        gauges: gauges.map((g) => ({
          ...g,
          distanceMiles: Math.round(haversineMiles(refLat, refLon, g.lat, g.lon) * 10) / 10,
          bearingCompass: degreesToCompass(bearingDeg(refLat, refLon, g.lat, g.lon)),
        })),
        resolvedLocation: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
      };
    }
  }

  // 3. City / Zip / "City, ST" lookup via Open-Meteo Geocoding (filtered to US)
  let searchTerm = trimmed;
  let stateFilter: string | null = null;
  const commaParts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    searchTerm = commaParts[0];
    const rawState = commaParts[1].toUpperCase();
    stateFilter = US_STATE_ABBR[rawState] || commaParts[1].toLowerCase();
  }

  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchTerm)}&count=10&language=en&format=json&countryCode=US`;
  const geoRes = await fetchWithTimeout(geoUrl, 8000);
  if (!geoRes.ok) {
    throw new Error('Could not look up that city or zip code right now.');
  }
  const geoJson = await geoRes.json();
  const results: Array<{ name: string; admin1?: string; latitude: number; longitude: number }> =
    geoJson?.results || [];

  if (results.length === 0) {
    return { gauges: [] };
  }

  const chosen =
    (stateFilter
      ? results.find((r) => (r.admin1 || '').toLowerCase().includes(stateFilter!))
      : null) || results[0];

  const resolvedLocation = chosen.admin1 ? `${chosen.name}, ${chosen.admin1}` : chosen.name;

  let gauges: UsgsGaugeSummary[] = [];
  try {
    gauges = await fetchUsgsOgcNearby(chosen.latitude, chosen.longitude, 0.55, 10);
  } catch {
    gauges = await fetchUsgsLegacyNwis({
      lat: chosen.latitude,
      lon: chosen.longitude,
      delta: 0.55,
      maxSites: 10,
    });
  }

  // Keep sort order closest to the searched city, while displaying distance from user's current GPS
  const hydrated = gauges.map((g) => ({
    ...g,
    distanceMiles: Math.round(haversineMiles(refLat, refLon, g.lat, g.lon) * 10) / 10,
    bearingCompass: degreesToCompass(bearingDeg(refLat, refLon, g.lat, g.lon)),
  }));

  return { gauges: hydrated, resolvedLocation };
}

/**
 * Fetch real-time USGS River Current, Stage Height (last 12 hours for rising/falling delta),
 * and Water Temperature across all nearby stream/lake gauges within ~25 miles,
 * plus the user's configured Home Waters gauge as an always-available fallback.
 */
export async function fetchUsgsWaterData(
  lat: number,
  lon: number,
  forceRefresh: boolean = false
): Promise<UsgsDataResult | null> {
  const CACHE_TTL_MS = 15 * 60 * 1000;
  const homeConfig = getHomeWatersGauge();

  if (
    !forceRefresh &&
    lastUsgsCache &&
    Date.now() - lastUsgsCache.timestamp < CACHE_TTL_MS &&
    Math.abs(lastUsgsCache.lat - lat) < 0.25 &&
    Math.abs(lastUsgsCache.lon - lon) < 0.25 &&
    (lastUsgsCache.data.activeGauge !== null || lastUsgsCache.data.nearbyGauges.length > 0)
  ) {
    const activeGauge = selectActiveGauge(
      lastUsgsCache.data.nearbyGauges,
      getPinnedUsgsGaugeId(),
      lastUsgsCache.data.homeWatersGauge,
      homeConfig
    );
    return {
      ...lastUsgsCache.data,
      activeGauge,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const cached = lastUsgsCache ?? loadPersistedUsgsCache();
    if (cached) {
      return {
        ...cached.data,
        activeGauge: selectActiveGauge(
          cached.data.nearbyGauges,
          getPinnedUsgsGaugeId(),
          cached.data.homeWatersGauge,
          homeConfig
        ),
      };
    }
    return null;
  }

  try {
    let nearbyGauges: UsgsGaugeSummary[] = [];
    let nearbySucceeded = false;

    // 1. Primary fast USGS OGC API lookup (~0.5s)
    try {
      nearbyGauges = await fetchUsgsOgcNearby(lat, lon, 0.4, 8);
      nearbySucceeded = true;
    } catch {
      // 2. Fallback to legacy USGS NWIS IV endpoint with generous 28s timeout
      try {
        nearbyGauges = await fetchUsgsLegacyNwis({ lat, lon, delta: 0.4, maxSites: 8 });
        nearbySucceeded = true;
      } catch {
        nearbySucceeded = false;
      }
    }

    // 3. Always hydrate Home Waters gauge if configured (reusing if already in nearby list)
    let homeWatersGauge: UsgsGaugeSummary | null = null;
    if (homeConfig?.siteId) {
      const matchInNearby = nearbyGauges.find(
        (g) => normalizeSiteId(g.siteId) === normalizeSiteId(homeConfig.siteId)
      );
      if (matchInNearby) {
        homeWatersGauge = { ...matchInNearby, isHomeWaters: true };
      } else {
        const fetchedHome = await fetchUsgsGaugeById(homeConfig.siteId, lat, lon);
        if (fetchedHome) {
          homeWatersGauge = { ...fetchedHome, isHomeWaters: true };
        }
      }
    }

    if (!nearbySucceeded && !homeWatersGauge) {
      const cached = lastUsgsCache ?? loadPersistedUsgsCache();
      if (cached) {
        return {
          ...cached.data,
          activeGauge: selectActiveGauge(
            cached.data.nearbyGauges,
            getPinnedUsgsGaugeId(),
            cached.data.homeWatersGauge,
            homeConfig
          ),
        };
      }
      return null;
    }

    const activeGauge = selectActiveGauge(
      nearbyGauges,
      getPinnedUsgsGaugeId(),
      homeWatersGauge,
      homeConfig
    );

    const result: UsgsDataResult = {
      activeGauge,
      nearbyGauges,
      homeWatersGauge,
    };

    // Only cache when we actually retrieved at least one gauge (never negative-cache failures)
    if (activeGauge || nearbyGauges.length > 0 || homeWatersGauge) {
      const cacheEntry = {
        lat,
        lon,
        timestamp: Date.now(),
        data: result,
      };
      lastUsgsCache = cacheEntry;
      persistUsgsCache(cacheEntry);
    }

    return result;
  } catch {
    const cached = lastUsgsCache ?? loadPersistedUsgsCache();
    if (cached) {
      return {
        ...cached.data,
        activeGauge: selectActiveGauge(
          cached.data.nearbyGauges,
          getPinnedUsgsGaugeId(),
          cached.data.homeWatersGauge,
          homeConfig
        ),
      };
    }
    return null;
  }
}

/**
 * Apply a chosen USGS gauge onto an existing EnvironmentalSnapshot (instant UI switch when user pins a gauge).
 */
export function applyUsgsGaugeToSnapshot(
  snapshot: EnvironmentalSnapshot,
  gauge: UsgsGaugeSummary | null
): EnvironmentalSnapshot {
  if (!gauge) return snapshot;
  const homeConfig = getHomeWatersGauge();
  const isHome =
    Boolean(gauge.isHomeWaters) ||
    Boolean(homeConfig && normalizeSiteId(homeConfig.siteId) === normalizeSiteId(gauge.siteId));
  return {
    ...snapshot,
    usgsFlowCfs: gauge.flowCfs,
    usgsStageFt: gauge.stageFt,
    usgsStageDeltaFt: gauge.stageDeltaFt,
    usgsFlowChangePercent: gauge.flowChangePercent,
    usgsFlowTrend: gauge.trend,
    usgsFlowLevel: gauge.level,
    usgsFlowPlainLabel: gauge.plainLabel,
    usgsSiteName: gauge.siteName,
    usgsSiteId: gauge.siteId,
    usgsDistanceMiles: gauge.distanceMiles,
    usgsBearingCompass: gauge.bearingCompass,
    usgsIsHomeWaters: isHome,
    waterTempF: gauge.waterTempF ?? snapshot.waterTempF,
  };
}

/**
 * Composite Environmental Snapshot generator (Weather + USGS + Solunar)
 * Features a 15-minute TTL cache (never negative-caching missing USGS readings),
 * 0.05° (~3.5 mile) geographic deadband, and concurrent in-flight promise deduplication.
 */
export async function getLiveEnvironmentalSnapshot(
  lat: number,
  lon: number,
  isOffline: boolean = false,
  forceRefresh: boolean = false
): Promise<EnvironmentalSnapshot> {
  const SNAPSHOT_CACHE_TTL_MS = 15 * 60 * 1000;
  const MISSING_USGS_RETRY_COOLDOWN_MS = 45 * 1000;
  const DEADBAND_DEG = 0.05;

  const hasValidCachedUsgs = Boolean(lastSnapshotCache?.data.usgsSiteId);
  const usgsRetryCooldownActive =
    lastSnapshotCache !== null &&
    Date.now() - lastSnapshotCache.usgsAttemptedAt < MISSING_USGS_RETRY_COOLDOWN_MS;

  if (
    !forceRefresh &&
    !isOffline &&
    lastSnapshotCache &&
    Date.now() - lastSnapshotCache.timestamp < SNAPSHOT_CACHE_TTL_MS &&
    Math.abs(lastSnapshotCache.lat - lat) < DEADBAND_DEG &&
    Math.abs(lastSnapshotCache.lon - lon) < DEADBAND_DEG &&
    (hasValidCachedUsgs || usgsRetryCooldownActive)
  ) {
    const active = selectActiveGauge(
      lastSnapshotCache.data.usgsNearbyGauges || [],
      getPinnedUsgsGaugeId(),
      lastSnapshotCache.data.usgsHomeWatersGauge ?? null
    );
    return active ? applyUsgsGaugeToSnapshot(lastSnapshotCache.data, active) : lastSnapshotCache.data;
  }

  if (
    !forceRefresh &&
    inFlightSnapshot &&
    Math.abs(inFlightSnapshot.lat - lat) < DEADBAND_DEG &&
    Math.abs(inFlightSnapshot.lon - lon) < DEADBAND_DEG
  ) {
    return inFlightSnapshot.promise;
  }

  const fetchPromise = (async () => {
    const solunar = calculateSolunar(new Date(), lat, lon);

    let snapshot: EnvironmentalSnapshot = {
      solunarRating: solunar.currentRating,
      moonPhaseName: solunar.moonPhaseName,
      moonIlluminationPercent: solunar.moonIlluminationPercent,
      sunriseTime: solunar.sunriseTime,
      sunsetTime: solunar.sunsetTime,
      solarNoonTime: solunar.solarNoonTime,
      fetchedAt: Date.now(),
      isOfflineQueued: isOffline,
    };

    if (isOffline) {
      if (lastSnapshotCache) {
        return {
          ...lastSnapshotCache.data,
          solunarRating: solunar.currentRating,
          moonPhaseName: solunar.moonPhaseName,
          moonIlluminationPercent: solunar.moonIlluminationPercent,
          sunriseTime: solunar.sunriseTime,
          sunsetTime: solunar.sunsetTime,
          solarNoonTime: solunar.solarNoonTime,
          isOfflineQueued: true,
        };
      }
      const persistedUsgs = loadPersistedUsgsCache();
      if (persistedUsgs?.data.activeGauge) {
        snapshot.usgsNearbyGauges = persistedUsgs.data.nearbyGauges;
        snapshot.usgsHomeWatersGauge = persistedUsgs.data.homeWatersGauge;
        snapshot = applyUsgsGaugeToSnapshot(snapshot, persistedUsgs.data.activeGauge);
      }
      snapshot.pressureInHg = 29.92;
      snapshot.pressureTrend = 'steady';
      snapshot.airTempF = 75;
      snapshot.windSpeedMph = 6;
      snapshot.windDirectionCompass = 'S';
      snapshot.weatherCondition = 'clear';
      snapshot.weatherLabel = 'Offline';
      return snapshot;
    }

    const usgsAttemptedAt = Date.now();
    const [weatherRes, usgsRes] = await Promise.allSettled([
      fetchOpenMeteo(lat, lon, forceRefresh),
      fetchUsgsWaterData(lat, lon, forceRefresh),
    ]);

    if (weatherRes.status === 'fulfilled' && weatherRes.value) {
      const w = weatherRes.value;
      snapshot.airTempF = w.airTempF;
      snapshot.pressureInHg = w.pressureInHg;
      snapshot.pressureHpa = w.pressureHpa;
      snapshot.pressure3hAgoInHg = w.pressure3hAgoInHg;
      snapshot.pressureDelta3hInHg = w.pressureDelta3hInHg;
      snapshot.pressureTrend = w.pressureTrend;
      snapshot.windSpeedMph = w.windSpeedMph;
      snapshot.windDirectionDeg = w.windDirectionDeg;
      snapshot.windDirectionCompass = w.windDirectionCompass;
      snapshot.humidityPercent = w.humidityPercent;
      snapshot.cloudCoverPercent = w.cloudCoverPercent;
      snapshot.weatherCode = w.weatherCode;
      snapshot.weatherCondition = w.weatherCondition;
      snapshot.weatherLabel = w.weatherLabel;
      snapshot.precipitationIn = w.precipitationIn;
      snapshot.isOfflineQueued = false;
    } else if (lastSnapshotCache?.data.pressureInHg) {
      const c = lastSnapshotCache.data;
      snapshot.airTempF = c.airTempF;
      snapshot.pressureInHg = c.pressureInHg;
      snapshot.pressureHpa = c.pressureHpa;
      snapshot.pressure3hAgoInHg = c.pressure3hAgoInHg;
      snapshot.pressureDelta3hInHg = c.pressureDelta3hInHg;
      snapshot.pressureTrend = c.pressureTrend;
      snapshot.windSpeedMph = c.windSpeedMph;
      snapshot.windDirectionDeg = c.windDirectionDeg;
      snapshot.windDirectionCompass = c.windDirectionCompass;
      snapshot.humidityPercent = c.humidityPercent;
      snapshot.cloudCoverPercent = c.cloudCoverPercent;
      snapshot.weatherCode = c.weatherCode;
      snapshot.weatherCondition = c.weatherCondition;
      snapshot.weatherLabel = c.weatherLabel;
      snapshot.precipitationIn = c.precipitationIn;
    } else {
      snapshot.pressureInHg = 29.92;
      snapshot.pressureHpa = 1013.2;
      snapshot.pressure3hAgoInHg = 29.92;
      snapshot.pressureDelta3hInHg = 0;
      snapshot.pressureTrend = 'steady';
      snapshot.airTempF = 74;
      snapshot.windSpeedMph = 7;
      snapshot.windDirectionCompass = 'SE';
      snapshot.weatherCondition = 'clear';
      snapshot.weatherLabel = 'Clear Sky';
      snapshot.isOfflineQueued = true;
    }

    if (usgsRes.status === 'fulfilled' && usgsRes.value) {
      snapshot.usgsNearbyGauges = usgsRes.value.nearbyGauges;
      snapshot.usgsHomeWatersGauge = usgsRes.value.homeWatersGauge;
      if (usgsRes.value.activeGauge) {
        snapshot = applyUsgsGaugeToSnapshot(snapshot, usgsRes.value.activeGauge);
      }
    } else if (lastSnapshotCache?.data.usgsSiteId) {
      snapshot.usgsNearbyGauges = lastSnapshotCache.data.usgsNearbyGauges;
      snapshot.usgsHomeWatersGauge = lastSnapshotCache.data.usgsHomeWatersGauge;
      snapshot.usgsFlowCfs = lastSnapshotCache.data.usgsFlowCfs;
      snapshot.usgsStageFt = lastSnapshotCache.data.usgsStageFt;
      snapshot.usgsStageDeltaFt = lastSnapshotCache.data.usgsStageDeltaFt;
      snapshot.usgsFlowChangePercent = lastSnapshotCache.data.usgsFlowChangePercent;
      snapshot.usgsFlowTrend = lastSnapshotCache.data.usgsFlowTrend;
      snapshot.usgsFlowLevel = lastSnapshotCache.data.usgsFlowLevel;
      snapshot.usgsFlowPlainLabel = lastSnapshotCache.data.usgsFlowPlainLabel;
      snapshot.usgsSiteName = lastSnapshotCache.data.usgsSiteName;
      snapshot.usgsSiteId = lastSnapshotCache.data.usgsSiteId;
      snapshot.usgsDistanceMiles = lastSnapshotCache.data.usgsDistanceMiles;
      snapshot.usgsBearingCompass = lastSnapshotCache.data.usgsBearingCompass;
      snapshot.usgsIsHomeWaters = lastSnapshotCache.data.usgsIsHomeWaters;
      snapshot.waterTempF = lastSnapshotCache.data.waterTempF;
    } else {
      const persisted = loadPersistedUsgsCache();
      if (persisted?.data.activeGauge) {
        snapshot.usgsNearbyGauges = persisted.data.nearbyGauges;
        snapshot.usgsHomeWatersGauge = persisted.data.homeWatersGauge;
        snapshot = applyUsgsGaugeToSnapshot(snapshot, persisted.data.activeGauge);
      }
    }

    lastSnapshotCache = {
      lat,
      lon,
      timestamp: Date.now(),
      usgsAttemptedAt,
      data: snapshot,
    };

    return snapshot;
  })();

  inFlightSnapshot = {
    lat,
    lon,
    promise: fetchPromise,
  };

  try {
    return await fetchPromise;
  } finally {
    if (inFlightSnapshot?.promise === fetchPromise) {
      inFlightSnapshot = null;
    }
  }
}

