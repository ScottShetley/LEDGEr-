/**
 * Closed Beta Live Invite Allowlist, Inbound Request Types,
 * Public Read-Only Demo Mode Guard, and GPS Privacy Mask Configuration for LEDGEr.
 */

export const ADMIN_EMAIL = 'davidscottshetley@gmail.com';

/**
 * Permanent bootstrapped allowlist (fallback so the verified admin can never be locked out,
 * even offline). Additional testers are managed live in Firestore under `beta_invites/{email}`
 * via Settings -> Admin Invite Manager.
 */
export const BETA_ALLOWLIST_EMAILS: readonly string[] = [
  'davidscottshetley@gmail.com',
];

export const BETA_INVITES_COLLECTION = 'beta_invites';
export const BETA_REQUESTS_COLLECTION = 'beta_requests';

/**
 * Single boolean flag to optionally turn on a slight GPS privacy offset
 * when syncing catches into the Public Read-Only Demo collection.
 * Keep `false` by default so real map locations remain visible.
 */
export const MASK_DEMO_GPS = false;

export const BETA_REQUEST_ACCESS_MAILTO =
  'mailto:davidscottshetley@gmail.com?subject=LEDGEr%20Beta%20Access';

export const PUBLIC_DEMO_COLLECTION = 'public_demo_catches';
export const PUBLIC_DEMO_PHOTOS_PREFIX = 'demo-photos';

export type BetaFishingStyle = 'boat' | 'bank' | 'kayak' | 'mix';
export type BetaPhoneType = 'iphone' | 'android';
export type BetaFishingFrequency = 'occasional' | 'weekly' | 'frequent' | 'guide_tournament';
export type BetaRequestStatus = 'pending' | 'approved' | 'dismissed';

export interface BetaInviteRecord {
  email: string;
  name?: string;
  homeWaters?: string;
  fishingSocial?: string;
  notes?: string;
  approvedBy: string;
  approvedAt: string;
  updatedAt?: string;
}

export interface BetaRequestRecord {
  id: string;
  email: string;
  name: string;
  homeWaters: string;
  fishingStyle: BetaFishingStyle;
  phoneType: BetaPhoneType;
  fishingFrequency?: BetaFishingFrequency;
  fishingSocial?: string;
  noFishingSocial?: boolean;
  referralSource?: string;
  targetSpecies?: string[];
  futureSpecies?: string;
  notes?: string;
  status: BetaRequestStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface BetaRequestInput {
  email: string;
  name: string;
  homeWaters: string;
  fishingStyle: BetaFishingStyle;
  phoneType: BetaPhoneType;
  fishingFrequency?: BetaFishingFrequency;
  fishingSocial?: string;
  noFishingSocial: boolean;
  referralSource?: string;
  targetSpecies?: string[];
  futureSpecies?: string;
  notes?: string;
}

const EMAIL_DOC_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
const OFFLINE_BETA_CACHE_KEY = 'ledger_beta_approved_cache_v1';

// In-memory set of emails verified live against Firestore `beta_invites` in this session
const runtimeApprovedBetaEmails = new Set<string>();

export function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isValidEmailAddress(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  return norm.length >= 5 && norm.length <= 120 && EMAIL_DOC_REGEX.test(norm);
}

export function isAdminEmail(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  return norm !== '' && norm === normalizeEmail(ADMIN_EMAIL);
}

export function isHardcodedBetaEmail(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  if (!norm) return false;
  return BETA_ALLOWLIST_EMAILS.some((allowed) => normalizeEmail(allowed) === norm);
}

export function markRuntimeBetaApproved(email?: string | null): void {
  const norm = normalizeEmail(email);
  if (!norm) return;
  runtimeApprovedBetaEmails.add(norm);
  setCachedBetaApproval(norm);
}

export function clearRuntimeBetaApproved(email?: string | null): void {
  const norm = normalizeEmail(email);
  if (!norm) return;
  runtimeApprovedBetaEmails.delete(norm);
  clearCachedBetaApproval(norm);
}

export function getCachedBetaApproval(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  if (!norm || typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(OFFLINE_BETA_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, number>;
    const verifiedAt = parsed?.[norm];
    if (typeof verifiedAt !== 'number') return false;
    // Allow offline grace period up to 30 days for river trips without cell signal
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    return Date.now() - verifiedAt < thirtyDaysMs;
  } catch {
    return false;
  }
}

export function setCachedBetaApproval(email?: string | null): void {
  const norm = normalizeEmail(email);
  if (!norm || typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(OFFLINE_BETA_CACHE_KEY);
    const parsed: Record<string, number> = raw ? JSON.parse(raw) : {};
    parsed[norm] = Date.now();
    localStorage.setItem(OFFLINE_BETA_CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

export function clearCachedBetaApproval(email?: string | null): void {
  const norm = normalizeEmail(email);
  if (!norm || typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(OFFLINE_BETA_CACHE_KEY);
    if (!raw) return;
    const parsed: Record<string, number> = JSON.parse(raw);
    if (norm in parsed) {
      delete parsed[norm];
      localStorage.setItem(OFFLINE_BETA_CACHE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // ignore storage errors
  }
}

export function isBetaAllowedEmail(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  if (!norm) return false;
  return isHardcodedBetaEmail(norm) || runtimeApprovedBetaEmails.has(norm);
}

/**
 * Safely normalizes a user-supplied fishing social link into an https:// or http:// URL.
 * Returns null for dangerous schemes (javascript:, data:, etc.) or bare @handles without a domain.
 */
export function getSafeExternalUrl(raw?: string | null): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 300) return null;
  if (/[\s<>'"`]/.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return null;
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    // Only auto-prefix https:// if it looks like a real domain (contains a dot and doesn't start with @)
    if (candidate.startsWith('@') || !/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(candidate)) {
      return null;
    }
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Builds a pre-filled mailto: draft addressed to an approved tester with onboarding instructions.
 */
export function buildBetaApprovalMailto(email: string, name?: string): string {
  const appUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ledgerfishing.com';
  const greeting = name?.trim() ? `Hey ${name.trim()},` : 'Hey there,';
  const subject = encodeURIComponent("You're In! LEDGEr Closed Beta Access Approved");
  const body = encodeURIComponent(
    `${greeting}\n\n` +
      `Your Google account (${normalizeEmail(email)}) has been approved for the LEDGEr Closed Beta!\n\n` +
      `How to get started:\n` +
      `1. Open ${appUrl} directly in Safari (iPhone) or Google Chrome (Android).\n` +
      `2. Tap "Sign In with Google" using ${normalizeEmail(email)}.\n` +
      `3. Install it to your Home Screen (Share -> Add to Home Screen on iPhone, or Menu -> Install App on Android) so GPS, camera, and offline river maps work smoothly on the water.\n\n` +
      `LEDGEr is currently focused on catfishing (Blue, Flathead, and Channel) with more freshwater species coming later. Tight lines — let me know any feedback or bugs you spot on the river!\n\n` +
      `- David (BIGGUY_littleboat)`
  );
  return `mailto:${encodeURIComponent(normalizeEmail(email))}?subject=${subject}&body=${body}`;
}

/**
 * Builds a plain-text welcome/invite SMS or DM message for an approved tester.
 */
export function buildBetaApprovalCopyText(email: string, name?: string): string {
  const appUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ledgerfishing.com';
  const greeting = name?.trim() ? `Hey ${name.trim()}!` : 'Hey!';
  return (
    `${greeting} You're approved for the LEDGEr Closed Beta.\n\n` +
    `Open ${appUrl} directly in Safari (iPhone) or Chrome (Android) and tap "Sign In with Google" using ${normalizeEmail(email)}.\n\n` +
    `Tip: Add it to your Home Screen for full offline river map & camera support. Tight lines!`
  );
}

/**
 * Builds a pre-filled fallback mailto: link for a prospective tester to also email David directly.
 */
export function buildBetaRequestSummaryMailto(input: BetaRequestInput): string {
  const subject = encodeURIComponent(`LEDGEr Beta Access Request - ${input.name.trim()}`);
  const lines = [
    `Hi David,`,
    ``,
    `I just submitted a LEDGEr Closed Beta access request:`,
    `- Google Email: ${normalizeEmail(input.email)}`,
    `- Name / Handle: ${input.name.trim()}`,
    `- Home Waters: ${input.homeWaters.trim()}`,
    `- Fishing Style: ${input.fishingStyle}`,
    `- Phone: ${input.phoneType === 'iphone' ? 'iPhone (Safari)' : 'Android (Chrome)'}`,
    input.fishingFrequency ? `- Frequency: ${input.fishingFrequency}` : '',
    input.noFishingSocial
      ? `- Referral / How I Heard: ${(input.referralSource || '').trim()}`
      : `- Fishing Social: ${(input.fishingSocial || '').trim()}`,
    input.targetSpecies && input.targetSpecies.length > 0
      ? `- Target Catfish: ${input.targetSpecies.join(', ')}`
      : '',
    input.futureSpecies?.trim() ? `- Future Species Wish: ${input.futureSpecies.trim()}` : '',
    input.notes?.trim() ? `- Notes: ${input.notes.trim()}` : '',
  ].filter(Boolean);
  return `mailto:${ADMIN_EMAIL}?subject=${subject}&body=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Deterministic slight GPS privacy offset (approx. 0.4–0.7 miles) when MASK_DEMO_GPS is true.
 * Returns exact real coordinates when MASK_DEMO_GPS is false.
 */
export function applyDemoGpsMask(
  lat: number,
  lon: number,
  catchId: string
): { lat: number; lon: number } {
  if (!MASK_DEMO_GPS) {
    return { lat, lon };
  }
  // Deterministic hash based on catchId so repeated syncs remain consistent
  let hash = 2166136261;
  for (let i = 0; i < catchId.length; i++) {
    hash ^= catchId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const angle = ((hash >>> 0) % 360) * (Math.PI / 180);
  const radiusDeg = 0.0055 + (((hash >>> 8) % 100) / 100) * 0.0035; // ~0.4 to 0.6 miles
  const maskedLat = Math.max(-89.9, Math.min(89.9, Number((lat + Math.sin(angle) * radiusDeg).toFixed(5))));
  const maskedLon = Math.max(-179.9, Math.min(179.9, Number((lon + Math.cos(angle) * radiusDeg).toFixed(5))));
  return { lat: maskedLat, lon: maskedLon };
}

/**
 * Detects whether the current URL requested Public Read-Only Demo Mode (/?demo=true or /?demo=1).
 */
export function isDemoModeUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = (params.get('demo') || '').trim().toLowerCase();
    return val === 'true' || val === '1' || val === 'yes';
  } catch {
    return false;
  }
}

/**
 * Runtime defense-in-depth flag so IndexedDB, localStorage, and Firebase write helpers
 * strictly refuse to write or overwrite real user data while Public Read-Only Demo Mode is active.
 */
let demoModeRuntimeFlag = isDemoModeUrl();

export function isDemoModeActive(): boolean {
  return demoModeRuntimeFlag;
}

export function setDemoModeActive(active: boolean): void {
  demoModeRuntimeFlag = Boolean(active);
}

/**
 * Builds the shareable Public Demo URL for linking from davidscottshetley.com.
 */
export function getPublicDemoUrl(): string {
  if (typeof window === 'undefined') return '/?demo=true';
  try {
    const url = new URL(window.location.origin);
    url.searchParams.set('demo', 'true');
    return url.toString();
  } catch {
    return '/?demo=true';
  }
}
