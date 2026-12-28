/// <reference types="vite/client" />
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
  Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  collection,
  query,
  limit,
  setDoc,
  updateDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  Firestore,
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject,
  FirebaseStorage,
} from 'firebase/storage';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  setTokenAutoRefreshEnabled,
  AppCheck,
} from 'firebase/app-check';
import { CatchLog } from '../types';
import {
  ADMIN_EMAIL,
  BETA_INVITES_COLLECTION,
  BETA_REQUESTS_COLLECTION,
  BetaInviteRecord,
  BetaRequestInput,
  BetaRequestRecord,
  clearRuntimeBetaApproved,
  getCachedBetaApproval,
  isAdminEmail,
  isBetaAllowedEmail,
  isDemoModeActive,
  isHardcodedBetaEmail,
  isValidEmailAddress,
  markRuntimeBetaApproved,
  normalizeEmail,
  applyDemoGpsMask,
  PUBLIC_DEMO_COLLECTION,
  PUBLIC_DEMO_PHOTOS_PREFIX,
} from '../config/betaConfig';

export class BetaNotInvitedError extends Error {
  public readonly code = 'auth/beta-not-invited';
  public readonly attemptedEmail: string;

  constructor(email?: string | null) {
    const normalized = (email || '').trim();
    super(
      normalized
        ? `Closed Beta — Invite Only. "${normalized}" is not on the invited beta tester list.`
        : 'Closed Beta — Invite Only. This account is not on the invited beta tester list.'
    );
    this.name = 'BetaNotInvitedError';
    this.attemptedEmail = normalized;
  }
}

export function isBetaNotInvitedError(err: unknown): err is BetaNotInvitedError {
  return Boolean(
    err &&
      typeof err === 'object' &&
      ((err as { code?: string }).code === 'auth/beta-not-invited' ||
        err instanceof BetaNotInvitedError)
  );
}

interface FirebaseAppletConfig {
  projectId?: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
  appCheckAllowedHosts?: string[];
}

// Load firebase-applet-config.json if present (bundled statically by Vite when file exists;
// falls back gracefully to offline-only mode if omitted from git workspace).
const firebaseConfigModules = import.meta.glob<{ default: FirebaseAppletConfig }>(
  '../../firebase-applet-config.json',
  { eager: true }
);
const firebaseConfig: FirebaseAppletConfig =
  Object.values(firebaseConfigModules)[0]?.default ?? {};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    firebaseConfig.projectId !== 'your-project-id'
);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Initialize Firebase App directly from firebase-applet-config.json (strip empty string keys such as measurementId)
const cleanFirebaseConfig = Object.fromEntries(
  Object.entries(firebaseConfig).filter(
    ([k, v]) =>
      v !== '' &&
      v !== null &&
      v !== undefined &&
      k !== 'firestoreDatabaseId' &&
      k !== 'recaptchaSiteKey' &&
      k !== 'appCheckAllowedHosts' &&
      k !== 'oAuthClientId'
  )
);

export const app: FirebaseApp | null = isFirebaseConfigured
  ? getApps().length > 0
    ? getApp()
    : initializeApp(cleanFirebaseConfig)
  : null;

// Public reCAPTCHA Enterprise Site Key for Firebase App Check (Fraud Defense)
const RECAPTCHA_ENTERPRISE_SITE_KEY =
  firebaseConfig.recaptchaSiteKey || '6LfjIjUuAAAAAJCMA2TIQViDfJcPTsRwcuKO-7un';

// Only activate reCAPTCHA Enterprise App Check on production hostnames that are
// allowlisted on the reCAPTCHA Enterprise key (or when an App Check debug token is explicitly set).
// Running ReCaptchaEnterpriseProvider on preview/dev origins (*.run.app, localhost) causes HTTP 400
// on www.google.com/recaptcha/enterprise/clr and spams appCheck/recaptcha-error.
const DEFAULT_APP_CHECK_ALLOWED_HOSTS = ['ledgerfishing.com', 'www.ledgerfishing.com'];

function isAppCheckAllowedHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  const hasDebugToken = Boolean(
    typeof self !== 'undefined' &&
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown })
        .FIREBASE_APPCHECK_DEBUG_TOKEN
  );
  if (hasDebugToken) return true;

  const allowedHosts = new Set(
    [
      ...DEFAULT_APP_CHECK_ALLOWED_HOSTS,
      ...(Array.isArray(firebaseConfig.appCheckAllowedHosts)
        ? firebaseConfig.appCheckAllowedHosts
        : []),
    ].map((h) => h.trim().toLowerCase())
  );

  return allowedHosts.has(normalized);
}

// Initialize Firebase App Check only when configured, online, and on an allowlisted hostname.
// Defers initialization until online if launched in Airplane Mode, and pauses token auto-refresh
// whenever the device goes offline to eliminate ERR_NAME_NOT_RESOLVED retry noise.
export let appCheck: AppCheck | null = null;

function activateAppCheckIfEligible(): void {
  if (
    appCheck ||
    !app ||
    typeof window === 'undefined' ||
    !RECAPTCHA_ENTERPRISE_SITE_KEY ||
    !navigator.onLine ||
    !isAppCheckAllowedHost(window.location.hostname)
  ) {
    return;
  }

  try {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('Firebase App Check initialization skipped:', err);
  }
}

if (typeof window !== 'undefined' && app && RECAPTCHA_ENTERPRISE_SITE_KEY) {
  if (isAppCheckAllowedHost(window.location.hostname)) {
    if (navigator.onLine) {
      activateAppCheckIfEligible();
    }

    window.addEventListener('online', () => {
      if (!appCheck) {
        activateAppCheckIfEligible();
      } else {
        try {
          setTokenAutoRefreshEnabled(appCheck, true);
        } catch {
          // ignore
        }
      }
    });

    window.addEventListener('offline', () => {
      if (appCheck) {
        try {
          setTokenAutoRefreshEnabled(appCheck, false);
        } catch {
          // ignore
        }
      }
    });
  }
}

// CRITICAL: getFirestore must pass firestoreDatabaseId when configured
export const db: Firestore | null = app
  ? firebaseConfig.firestoreDatabaseId
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app)
  : null;
export const auth: Auth | null = app ? getAuth(app) : null;
export const storage: FirebaseStorage | null = app ? getStorage(app) : null;

const QUOTA_STORAGE_KEY = 'firestore_quota_exhausted_until';

export function isQuotaExhaustedError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('resource-exhausted') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('Free daily write units per project')
  );
}

export function isFirestoreQuotaExhausted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(QUOTA_STORAGE_KEY);
    if (!raw) return false;
    const expiry = parseInt(raw, 10);
    if (isNaN(expiry)) {
      localStorage.removeItem(QUOTA_STORAGE_KEY);
      return false;
    }
    if (Date.now() < expiry) {
      return true;
    }
    // Expired - clear it
    localStorage.removeItem(QUOTA_STORAGE_KEY);
    return false;
  } catch {
    return false;
  }
}

export function markFirestoreQuotaExhausted(): void {
  if (typeof window === 'undefined') return;
  try {
    // Next midnight Pacific Time (UTC-7/UTC-8) + 1 hour grace period
    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setUTCHours(8, 5, 0, 0); // 00:05 PT is ~07:05/08:05 UTC
    if (nextMidnight.getTime() <= now.getTime()) {
      nextMidnight.setUTCDate(nextMidnight.getUTCDate() + 1);
    }
    localStorage.setItem(QUOTA_STORAGE_KEY, String(nextMidnight.getTime()));
  } catch {}
}

export async function disableFirestoreNetwork(): Promise<void> {
  if (!db) return;
  try {
    const { disableNetwork } = await import('firebase/firestore');
    await disableNetwork(db);
    console.info('Firestore network disabled (offline mode active)');
  } catch (err) {
    console.warn('Could not disable Firestore network:', err);
  }
}

export async function enableFirestoreNetwork(): Promise<void> {
  if (!db) return;
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(QUOTA_STORAGE_KEY);
    }
    const { enableNetwork } = await import('firebase/firestore');
    await enableNetwork(db);
    console.info('Firestore network re-enabled');
  } catch (err) {
    console.warn('Could not enable Firestore network:', err);
  }
}

// If quota is already marked as exhausted on startup, immediately disable network to halt retry loop
if (typeof window !== 'undefined' && isFirestoreQuotaExhausted()) {
  disableFirestoreNetwork().catch(() => {});
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Test initial connection as required by Firestore integration skill
export async function testFirestoreConnection() {
  if (!db) return;
  if (isFirestoreQuotaExhausted()) {
    console.info('Firestore test connection skipped: daily free quota limit reached. Running offline.');
    return;
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      console.warn('Firestore daily quota limit reached during test. Disabling network background retries.');
    } else if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline or test connection notice:', error.message);
    }
  }
}
testFirestoreConnection();

/**
 * Verifies whether a signed-in Google user is authorized for the Closed Beta
 * against the permanent admin fallback OR the live Firestore `beta_invites/{email}` collection.
 * Preserves offline river-deck usability via a cached verification fallback when truly offline.
 */
export async function checkLiveBetaAccess(user: User | null | undefined): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) {
    return false;
  }

  const normalized = normalizeEmail(user.email);
  if (!isValidEmailAddress(normalized)) {
    return false;
  }

  // Permanent bootstrapped admin/hardcoded fallback (zero DB reads, works offline)
  if (isHardcodedBetaEmail(normalized)) {
    markRuntimeBetaApproved(normalized);
    return true;
  }

  // If offline or Firestore unavailable/quota-exhausted, honor prior verified approval cache
  if (
    !db ||
    isFirestoreQuotaExhausted() ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    const cached = getCachedBetaApproval(normalized);
    if (cached) {
      markRuntimeBetaApproved(normalized);
    }
    return cached;
  }

  try {
    const inviteRef = doc(db, BETA_INVITES_COLLECTION, normalized);
    const snap = await Promise.race([
      getDoc(inviteRef),
      new Promise<any>((_, reject) =>
        setTimeout(() => reject(new Error('Beta invite lookup timed out')), 7000)
      ),
    ]);

    if (snap && snap.exists()) {
      markRuntimeBetaApproved(normalized);
      return true;
    }

    // Authoritative server answer: not invited (or revoked)
    if (!snap?.metadata?.fromCache) {
      clearRuntimeBetaApproved(normalized);
      return false;
    }

    // From local cache only and missing: double-check cached offline approval
    const cached = getCachedBetaApproval(normalized);
    if (cached) {
      markRuntimeBetaApproved(normalized);
      return true;
    }
    return false;
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
    }
    const msg = String(err?.message || err?.code || '').toLowerCase();
    const isOfflineErr =
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('timed out') ||
      msg.includes('network');
    if (isOfflineErr) {
      const cached = getCachedBetaApproval(normalized);
      if (cached) {
        markRuntimeBetaApproved(normalized);
        return true;
      }
    }
    console.warn('Live beta invite verification failed:', err);
    return false;
  }
}

/**
 * Sign in using Google popup (iframe-safe in AI Studio Build)
 */
export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error('Cloud sync is not configured in this build (firebase-applet-config.json missing).');
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const user = cred.user;

    // Enforce live Closed Beta invite-only allowlist immediately before any profile write
    const allowed = await checkLiveBetaAccess(user);
    if (!user || !user.emailVerified || !allowed) {
      const attemptedEmail = user?.email || '';
      await signOut(auth).catch(() => {});
      throw new BetaNotInvitedError(attemptedEmail);
    }

    // Sync user profile document if quota is not exhausted and not in Demo Mode
    if (!isFirestoreQuotaExhausted() && !isDemoModeActive()) {
      await saveUserProfile(user).catch((e) => {
        console.warn('Could not save user profile to cloud (continuing locally):', e);
      });
    }
    return user;
  } catch (err: any) {
    if (isBetaNotInvitedError(err)) {
      throw err;
    }
    if (err?.code === 'auth/unauthorized-domain') {
      const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'ledgerfishing.com';
      const friendlyErr = new Error(
        `Domain "${currentHost}" must be authorized in Firebase. Add "${currentHost}" in Firebase Console (Project: ${firebaseConfig.projectId}) -> Authentication -> Settings -> Authorized domains.`
      );
      (friendlyErr as any).code = 'auth/unauthorized-domain';
      console.error('Google sign-in unauthorized domain:', friendlyErr.message);
      throw friendlyErr;
    }
    console.error('Google sign-in failed:', err);
    throw err;
  }
}

/**
 * Sign out current user
 */
export async function logOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

/**
 * Upsert User Profile in Firestore
 */
export async function saveUserProfile(user: User): Promise<void> {
  if (!db || isFirestoreQuotaExhausted() || isDemoModeActive()) {
    return;
  }
  if (!user.emailVerified || !isBetaAllowedEmail(user.email)) {
    return;
  }

  const userRef = doc(db, 'users', user.uid);
  const data = {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    photoURL: user.photoURL || '',
    lastActiveAt: new Date().toISOString(),
  };
  try {
    await setDoc(userRef, data, { merge: true });
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

/**
 * Recursively strips `undefined` properties from objects and `undefined` items from arrays
 * so Firestore `setDoc()` never throws "Unsupported field value: undefined" on nested telemetry.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefinedDeep(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

function sanitizeFiniteNumber(
  value: unknown,
  options?: { min?: number; max?: number }
): number | null {
  if (value == null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  let result = num;
  if (options?.min !== undefined && result < options.min) result = options.min;
  if (options?.max !== undefined && result > options.max) result = options.max;
  return result;
}

/**
 * Push an individual catch to Firestore under users/{uid}/catches/{catchId}
 */
export async function uploadCatchToFirestore(userId: string, catchLog: CatchLog): Promise<void> {
  if (isDemoModeActive()) {
    throw new Error('Read-Only Demo Mode: cloud writes are disabled.');
  }
  if (!db) {
    throw new Error('Firebase is not configured in this build.');
  }
  if (!auth?.currentUser || !isBetaAllowedEmail(auth.currentUser.email)) {
    throw new BetaNotInvitedError(auth?.currentUser?.email);
  }
  if (isFirestoreQuotaExhausted()) {
    throw new Error('Firestore daily free write quota limit reached. Catches are safely preserved offline.');
  }

  const catchDocRef = doc(db, 'users', userId, 'catches', catchLog.id);

  // Recursively clean environmentalSnapshot (including nested USGS gauge arrays/objects)
  const cleanEnvSnapshot: Record<string, any> =
    catchLog.environmentalSnapshot && typeof catchLog.environmentalSnapshot === 'object'
      ? stripUndefinedDeep(catchLog.environmentalSnapshot as Record<string, any>)
      : {};

  const safeLat = sanitizeFiniteNumber(catchLog.lat, { min: -90, max: 90 }) ?? 0;
  const safeLon = sanitizeFiniteNumber(catchLog.lon, { min: -180, max: 180 }) ?? 0;
  const safeRotation = sanitizeFiniteNumber(catchLog.photoRotation, { min: 0, max: 360 }) ?? 0;

  const data: Record<string, any> = stripUndefinedDeep({
    id: String(catchLog.id),
    userId,
    timestamp:
      typeof catchLog.timestamp === 'number' && Number.isFinite(catchLog.timestamp)
        ? catchLog.timestamp
        : Date.now(),
    lat: safeLat,
    lon: safeLon,
    accuracyMeters: sanitizeFiniteNumber(catchLog.accuracyMeters, { min: 0, max: 50000 }),
    mode: catchLog.mode === 'bank' ? 'bank' : 'boat',
    species: (catchLog.species || 'Other').slice(0, 150),
    baitRig: (catchLog.baitRig || '').slice(0, 200),
    presentation: (catchLog.presentation || '').slice(0, 200),
    waterDepthFeet: sanitizeFiniteNumber(catchLog.waterDepthFeet, { min: 0, max: 500 }),
    current: (catchLog.current || 'Moderate').slice(0, 100),
    bottomStructure: (catchLog.bottomStructure || 'Ledge / Channel Edge').slice(0, 100),
    waterClarity: (catchLog.waterClarity || 'Muddy').slice(0, 100),
    weightLbs: sanitizeFiniteNumber(catchLog.weightLbs, { min: 0, max: 500 }),
    lengthInches: sanitizeFiniteNumber(catchLog.lengthInches, { min: 0, max: 200 }),
    notes: (catchLog.notes || '').slice(0, 10000),
    ...(catchLog.photoUrl !== undefined ? { photoUrl: catchLog.photoUrl } : {}),
    photoFit: (catchLog.photoFit || 'cover').slice(0, 20),
    photoPosition: (catchLog.photoPosition || 'center').slice(0, 20),
    photoRotation: safeRotation,
    title: (catchLog.title || '').slice(0, 200),
    ...(catchLog.cardDownloaded !== undefined
      ? {
          cardDownloaded: Boolean(catchLog.cardDownloaded),
          cardDownloadedAt:
            catchLog.cardDownloaded && typeof catchLog.cardDownloadedAt === 'string'
              ? catchLog.cardDownloadedAt.slice(0, 64)
              : null,
        }
      : {}),
    environmentalSnapshot: cleanEnvSnapshot,
    updatedAt:
      typeof catchLog.updatedAt === 'string' && catchLog.updatedAt.trim()
        ? catchLog.updatedAt.slice(0, 64)
        : typeof catchLog.updatedAt === 'number' && !isNaN(catchLog.updatedAt)
        ? new Date(catchLog.updatedAt).toISOString()
        : new Date().toISOString(),
  });

  try {
    await Promise.race([
      setDoc(catchDocRef, data, { merge: true }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Firestore write request timed out (weak connection or quota limit)')), 15000)
      ),
    ]);
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      throw new Error('Firestore daily free write quota limit reached. Catches are safely preserved offline.');
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}/catches/${catchLog.id}`);
  }
}

/**
 * Fetch all cloud catches for user from Firestore with authoritative-source metadata
 * so callers never prune local catches on offline/quota-skipped empty results.
 */
export async function fetchCatchesFromFirestoreWithMeta(
  userId: string
): Promise<{ catches: CatchLog[]; authoritative: boolean }> {
  if (
    !db ||
    isFirestoreQuotaExhausted() ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return { catches: [], authoritative: false };
  }

  const collRef = collection(db, 'users', userId, 'catches');
  try {
    const snap = await Promise.race([
      getDocs(collRef),
      new Promise<any>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore read request timed out')), 8000)
      ),
    ]);
    const results: CatchLog[] = [];
    snap.forEach((d: any) => {
      const data = d.data() as any;
      results.push({
        ...data,
        isSynced: true,
      });
    });
    const authoritative = !Boolean(snap.metadata?.fromCache);
    return { catches: results, authoritative };
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      return { catches: [], authoritative: false };
    }
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/catches`);
  }
}

/**
 * Fetch all cloud catches for user from Firestore
 */
export async function fetchCatchesFromFirestore(userId: string): Promise<CatchLog[]> {
  const { catches } = await fetchCatchesFromFirestoreWithMeta(userId);
  return catches;
}

/**
 * Upload a compressed catch photo Blob to Firebase Cloud Storage under users/{uid}/catches/{catchId}.jpg
 * Returns the permanent HTTPS download URL.
 */
export async function uploadCatchPhotoToStorage(
  userId: string,
  catchId: string,
  photoBlob: Blob
): Promise<string> {
  if (isDemoModeActive()) {
    throw new Error('Read-Only Demo Mode: photo uploads are disabled.');
  }
  if (!storage) {
    throw new Error('Firebase Storage is not configured in this build.');
  }
  if (!auth?.currentUser || !isBetaAllowedEmail(auth.currentUser.email)) {
    throw new BetaNotInvitedError(auth?.currentUser?.email);
  }
  const safeId = String(catchId).replace(/[^a-zA-Z0-9_-]/g, '');
  const objectRef = storageRef(storage, `users/${userId}/catches/${safeId}.jpg`);

  await Promise.race([
    uploadBytes(objectRef, photoBlob, {
      contentType: photoBlob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    }),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Firebase Storage upload timed out')), 20000)
    ),
  ]);

  const downloadUrl = await getDownloadURL(objectRef);
  return downloadUrl;
}

export type StoragePhotoProbeResult =
  | { status: 'found'; url: string }
  | { status: 'not_found' }
  | { status: 'error' };

/**
 * Probe Firebase Cloud Storage for a catch photo, distinguishing a definitive
 * storage/object-not-found from transient network/auth errors.
 */
export async function probeCatchPhotoInStorage(
  userId: string,
  catchId: string
): Promise<StoragePhotoProbeResult> {
  if (!storage || !userId || !catchId) return { status: 'error' };
  const safeId = String(catchId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return { status: 'error' };
  const objectRef = storageRef(storage, `users/${userId}/catches/${safeId}.jpg`);
  try {
    const url = await getDownloadURL(objectRef);
    return { status: 'found', url };
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'storage/object-not-found') {
      return { status: 'not_found' };
    }
    return { status: 'error' };
  }
}

/**
 * Clear dead legacy photo references (/uploads/... or stale photoBlobId) on a catch
 * in Firestore after confirming no photo exists in Cloud Storage or local IndexedDB.
 */
export async function clearDeadLegacyPhotoInFirestore(
  userId: string,
  catchId: string
): Promise<void> {
  if (isDemoModeActive() || !db || isFirestoreQuotaExhausted()) return;
  if (!auth?.currentUser || !isBetaAllowedEmail(auth.currentUser.email)) return;
  if (auth.currentUser.uid !== userId) return;

  const catchDocRef = doc(db, 'users', userId, 'catches', catchId);
  try {
    await updateDoc(catchDocRef, {
      photoUrl: '',
      photoBlobId: null,
      photoSizeBytes: null,
      updatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      return;
    }
    console.warn(`Could not clear dead legacy photo metadata for catch ${catchId}:`, err);
  }
}

/**
 * Look up a catch photo's permanent download URL directly in Firebase Cloud Storage
 * (used to recover photos when local IndexedDB or Firestore photoUrl is missing/stale).
 */
export async function getCatchPhotoUrlFromStorage(
  userId: string,
  catchId: string
): Promise<string | null> {
  const res = await probeCatchPhotoInStorage(userId, catchId);
  return res.status === 'found' ? res.url : null;
}

/**
 * Delete a catch photo from Firebase Cloud Storage (silently ignores missing objects)
 */
export async function deleteCatchPhotoFromStorage(
  userId: string,
  catchId: string
): Promise<void> {
  if (!storage || isDemoModeActive()) return;
  if (!auth?.currentUser || !isBetaAllowedEmail(auth.currentUser.email)) return;
  const safeId = String(catchId).replace(/[^a-zA-Z0-9_-]/g, '');
  const objectRef = storageRef(storage, `users/${userId}/catches/${safeId}.jpg`);
  try {
    await deleteObject(objectRef);
  } catch (err: any) {
    const code = err?.code || '';
    if (
      code !== 'storage/object-not-found' &&
      code !== 'storage/bucket-not-found' &&
      code !== 'storage/unauthorized'
    ) {
      console.warn(`Could not delete catch photo ${safeId} from Cloud Storage:`, err);
    }
  }
}

/**
 * Delete a catch from Firestore
 */
export async function deleteCatchFromFirestore(userId: string, catchId: string): Promise<void> {
  if (!db || isFirestoreQuotaExhausted() || isDemoModeActive()) {
    return;
  }
  if (!auth?.currentUser || !isBetaAllowedEmail(auth.currentUser.email)) {
    return;
  }

  const docRef = doc(db, 'users', userId, 'catches', catchId);
  try {
    await Promise.race([
      deleteDoc(docRef),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Firestore delete timed out')), 8000)
      ),
    ]);
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}/catches/${catchId}`);
  }
}

/**
 * Real-time listener for user catches
 */
export function subscribeToUserCatches(
  userId: string,
  onUpdate: (catches: CatchLog[], meta?: { fromCache: boolean }) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || isFirestoreQuotaExhausted()) {
    return () => {};
  }

  const collRef = collection(db, 'users', userId, 'catches');
  return onSnapshot(
    collRef,
    (snapshot) => {
      const items: CatchLog[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as any;
        items.push({
          ...d,
          isSynced: true,
        });
      });
      onUpdate(items, { fromCache: snapshot.metadata.fromCache });
    },
    (err) => {
      if (isQuotaExhaustedError(err)) {
        markFirestoreQuotaExhausted();
        disableFirestoreNetwork().catch(() => {});
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${userId}/catches`);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

/**
 * Upload a public demo catch photo Blob to Firebase Storage under demo-photos/{safeId}.jpg.
 * Admin-only (davidscottshetley@gmail.com).
 */
export async function uploadDemoPhotoToStorage(
  catchId: string,
  photoBlob: Blob
): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage is not configured in this build.');
  }
  if (!auth?.currentUser?.emailVerified || !isAdminEmail(auth.currentUser.email)) {
    throw new Error('Admin authorization required to publish public demo photos.');
  }
  const safeId = String(catchId).replace(/[^a-zA-Z0-9_-]/g, '');
  const objectRef = storageRef(storage, `${PUBLIC_DEMO_PHOTOS_PREFIX}/${safeId}.jpg`);

  await Promise.race([
    uploadBytes(objectRef, photoBlob, {
      contentType: photoBlob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    }),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Demo photo upload timed out')), 15000)
    ),
  ]);

  return await getDownloadURL(objectRef);
}

/**
 * Delete a stale photo from demo-photos/{safeId}.jpg (silently ignores missing objects).
 */
export async function deleteDemoPhotoFromStorage(catchId: string): Promise<void> {
  if (!storage) return;
  if (!auth?.currentUser?.emailVerified || !isAdminEmail(auth.currentUser.email)) return;
  const safeId = String(catchId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return;
  const objectRef = storageRef(storage, `${PUBLIC_DEMO_PHOTOS_PREFIX}/${safeId}.jpg`);
  try {
    await deleteObject(objectRef);
  } catch (err: any) {
    const code = err?.code || '';
    if (
      code !== 'storage/object-not-found' &&
      code !== 'storage/bucket-not-found' &&
      code !== 'storage/unauthorized'
    ) {
      console.warn(`Could not delete demo photo ${safeId}:`, err);
    }
  }
}

/**
 * Fetch the public read-only demo snapshot from Firestore (public_demo_catches).
 * Unauthenticated visitors can read this collection without signing in.
 * Returns only catches with permanent HTTPS photo URLs, stripped of any private userId.
 */
export async function fetchPublicDemoCatches(): Promise<CatchLog[]> {
  if (!db) {
    return [];
  }
  if (isFirestoreQuotaExhausted()) {
    return [];
  }

  const collRef = collection(db, PUBLIC_DEMO_COLLECTION);
  try {
    const snap = await Promise.race([
      getDocs(collRef),
      new Promise<any>((_, reject) =>
        setTimeout(() => reject(new Error('Public demo fetch timed out')), 10000)
      ),
    ]);

    const results: CatchLog[] = [];
    snap.forEach((docSnap: any) => {
      const raw = docSnap.data() as Record<string, any>;
      const photoUrl = typeof raw.photoUrl === 'string' ? raw.photoUrl.trim() : '';
      if (!photoUrl.startsWith('https://')) {
        return;
      }
      // Explicitly omit userId or local blob metadata
      const { userId: _ignoredUserId, photoBlobId: _ignoredBlobId, ...clean } = raw;
      results.push({
        ...(clean as CatchLog),
        id: String(raw.id || docSnap.id),
        photoUrl,
        isSynced: true,
      });
    });

    results.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    return results;
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, PUBLIC_DEMO_COLLECTION);
  }
}

export interface PublicDemoSyncProgress {
  current: number;
  total: number;
  species: string;
  message: string;
}

export interface PublicDemoSyncResult {
  syncedCount: number;
  skippedNoPhoto: number;
  removedStale: number;
  failedCount: number;
  demoStorageCopiedCount: number;
  fallbackUrlCount: number;
  errors: string[];
}

/**
 * Admin-only utility: Copies photo-logged catches from the admin's private logbook
 * into the read-only `public_demo_catches` collection, stripping `userId`, ensuring
 * permanent Firebase Storage HTTPS URLs (preferring `demo-photos/{id}.jpg`), and pruning
 * removed/photo-less catches from the public snapshot.
 */
export async function syncCatchesToPublicDemo(
  userId: string,
  localCatches: CatchLog[] = [],
  onProgress?: (progress: PublicDemoSyncProgress) => void
): Promise<PublicDemoSyncResult> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured in this build.');
  }
  if (isDemoModeActive()) {
    throw new Error('Cannot sync to Public Demo while viewing Read-Only Demo Mode.');
  }
  const currentUser = auth?.currentUser;
  if (!currentUser || !currentUser.emailVerified || !isAdminEmail(currentUser.email)) {
    throw new Error('Only the verified admin account can sync the Public Demo snapshot.');
  }
  if (isFirestoreQuotaExhausted()) {
    throw new Error('Firestore daily free write quota limit reached. Try again after midnight PT.');
  }

  onProgress?.({
    current: 0,
    total: 0,
    species: '',
    message: 'Loading your photo-logged catches...',
  });

  // 1. Gather authoritative cloud catches and merge with any local catches
  const { catches: cloudCatches } = await fetchCatchesFromFirestoreWithMeta(userId);
  const combinedMap = new Map<string, CatchLog>();
  for (const c of localCatches) {
    if (c.id && !c.id.startsWith('sample-')) {
      combinedMap.set(c.id, c);
    }
  }
  for (const c of cloudCatches) {
    if (c.id && !c.id.startsWith('sample-')) {
      const localMatch = combinedMap.get(c.id);
      combinedMap.set(c.id, {
        ...(localMatch || {}),
        ...c,
        photoUrl:
          c.photoUrl && c.photoUrl.startsWith('https://')
            ? c.photoUrl
            : localMatch?.photoUrl || c.photoUrl,
      });
    }
  }

  const allCatches = Array.from(combinedMap.values()).sort(
    (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
  );

  const {
    getStoredPhotoFromIndexedDB,
    isPoisonedPhotoBlob,
    getSameOriginPhotoFetchUrl,
  } = await import('../utils/indexedDb');

  // 2. Identify catches that actually have a real photo
  interface EligibleEntry {
    catchLog: CatchLog;
    localBlob: Blob | null;
    existingHttpsUrl: string | null;
    dataUrl: string | null;
  }

  const eligible: EligibleEntry[] = [];
  let skippedNoPhoto = 0;

  for (const c of allCatches) {
    const storedPhoto = await getStoredPhotoFromIndexedDB(c.id).catch(() => null);
    const validLocalBlob =
      storedPhoto?.blob && !(await isPoisonedPhotoBlob(storedPhoto.blob))
        ? storedPhoto.blob
        : null;

    let existingHttpsUrl: string | null = null;
    if (c.photoUrl && c.photoUrl.startsWith('https://')) {
      existingHttpsUrl = c.photoUrl;
    } else if (storedPhoto?.permanentUrl && storedPhoto.permanentUrl.startsWith('https://')) {
      existingHttpsUrl = storedPhoto.permanentUrl;
    }

    const dataUrl =
      c.photoUrl && c.photoUrl.startsWith('data:image/') ? c.photoUrl : null;

    if (!validLocalBlob && !existingHttpsUrl && !dataUrl) {
      // One last check in user's Cloud Storage if metadata indicates a photo existed
      if (c.photoBlobId || c.photoUrl?.startsWith('/uploads/') || c.photoUrl?.startsWith('blob:')) {
        const recovered = await getCatchPhotoUrlFromStorage(userId, c.id).catch(() => null);
        if (recovered && recovered.startsWith('https://')) {
          existingHttpsUrl = recovered;
        }
      }
    }

    if (!validLocalBlob && !existingHttpsUrl && !dataUrl) {
      skippedNoPhoto++;
      continue;
    }

    eligible.push({
      catchLog: c,
      localBlob: validLocalBlob,
      existingHttpsUrl,
      dataUrl,
    });
  }

  const syncedIds = new Set<string>();
  const errors: string[] = [];
  let syncedCount = 0;
  let failedCount = 0;
  let demoStorageCopiedCount = 0;
  let fallbackUrlCount = 0;

  // 3. Ensure permanent Storage HTTPS photo URL (preferring demo-photos/{id}.jpg) & upsert sanitized doc
  for (let i = 0; i < eligible.length; i++) {
    const { catchLog, localBlob, existingHttpsUrl, dataUrl } = eligible[i];
    const safeId = String(catchLog.id).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId) {
      failedCount++;
      errors.push(`Skipped catch with invalid ID: ${catchLog.id}`);
      continue;
    }

    onProgress?.({
      current: i + 1,
      total: eligible.length,
      species: catchLog.species || 'Catch',
      message: `Publishing ${i + 1} of ${eligible.length}: ${catchLog.species || 'Catch'}...`,
    });

    try {
      let blobToPublish: Blob | null = localBlob;

      if (!blobToPublish && dataUrl) {
        try {
          const res = await fetch(dataUrl);
          const b = await res.blob();
          if (b && b.size > 0 && !(await isPoisonedPhotoBlob(b))) {
            blobToPublish = b;
          }
        } catch {
          // ignore
        }
      }

      if (!blobToPublish && existingHttpsUrl) {
        try {
          const proxyUrl = getSameOriginPhotoFetchUrl(existingHttpsUrl);
          const res = await fetch(proxyUrl, { cache: 'no-store' });
          if (res.ok) {
            const ct = res.headers.get('content-type') || '';
            if (ct.startsWith('image/')) {
              const b = await res.blob();
              if (b && b.size > 0 && !(await isPoisonedPhotoBlob(b))) {
                blobToPublish = b;
              }
            }
          }
        } catch {
          // Will fall back to existing permanent HTTPS Storage URL below
        }
      }

      let finalPublicPhotoUrl: string | null = null;

      if (blobToPublish && blobToPublish.size > 0) {
        try {
          finalPublicPhotoUrl = await uploadDemoPhotoToStorage(safeId, blobToPublish);
          demoStorageCopiedCount++;
        } catch (storageErr: any) {
          console.warn(
            `Could not upload demo-photos/${safeId}.jpg (falling back to existing Storage URL if present):`,
            storageErr?.code || storageErr?.message || storageErr
          );
          if (existingHttpsUrl && existingHttpsUrl.startsWith('https://')) {
            finalPublicPhotoUrl = existingHttpsUrl;
            fallbackUrlCount++;
          } else {
            throw storageErr;
          }
        }
      } else if (existingHttpsUrl && existingHttpsUrl.startsWith('https://')) {
        finalPublicPhotoUrl = existingHttpsUrl;
        fallbackUrlCount++;
      }

      if (!finalPublicPhotoUrl || !finalPublicPhotoUrl.startsWith('https://')) {
        failedCount++;
        errors.push(`${catchLog.species || safeId}: No permanent HTTPS photo URL available`);
        continue;
      }

      // Recursively clean environmentalSnapshot (including nested USGS gauge arrays/objects)
      const cleanEnvSnapshot: Record<string, any> =
        catchLog.environmentalSnapshot && typeof catchLog.environmentalSnapshot === 'object'
          ? stripUndefinedDeep(catchLog.environmentalSnapshot as Record<string, any>)
          : {};

      const rawLat = sanitizeFiniteNumber(catchLog.lat, { min: -90, max: 90 }) ?? 0;
      const rawLon = sanitizeFiniteNumber(catchLog.lon, { min: -180, max: 180 }) ?? 0;
      const { lat, lon } = applyDemoGpsMask(rawLat, rawLon, safeId);

      // Build strictly sanitized public demo document (NO userId, NO blob: URLs)
      const demoDoc: Record<string, any> = stripUndefinedDeep({
        id: safeId,
        timestamp:
          typeof catchLog.timestamp === 'number' && Number.isFinite(catchLog.timestamp)
            ? catchLog.timestamp
            : Date.now(),
        lat,
        lon,
        accuracyMeters: sanitizeFiniteNumber(catchLog.accuracyMeters, { min: 0, max: 50000 }),
        mode: catchLog.mode === 'bank' ? 'bank' : 'boat',
        species: (catchLog.species || 'Other').slice(0, 150),
        baitRig: (catchLog.baitRig || '').slice(0, 200),
        presentation: (catchLog.presentation || '').slice(0, 200),
        waterDepthFeet: sanitizeFiniteNumber(catchLog.waterDepthFeet, { min: 0, max: 500 }),
        current: (catchLog.current || 'Moderate').slice(0, 100),
        bottomStructure: (catchLog.bottomStructure || 'Ledge / Channel Edge').slice(0, 100),
        waterClarity: (catchLog.waterClarity || 'Muddy').slice(0, 100),
        weightLbs: sanitizeFiniteNumber(catchLog.weightLbs, { min: 0, max: 500 }),
        lengthInches: sanitizeFiniteNumber(catchLog.lengthInches, { min: 0, max: 200 }),
        notes: (catchLog.notes || '').slice(0, 10000),
        photoUrl: finalPublicPhotoUrl,
        photoFit: (catchLog.photoFit || 'cover').slice(0, 20),
        photoPosition: (catchLog.photoPosition || 'center').slice(0, 20),
        photoRotation: sanitizeFiniteNumber(catchLog.photoRotation, { min: 0, max: 360 }) ?? 0,
        title: (catchLog.title || '').slice(0, 200),
        environmentalSnapshot: cleanEnvSnapshot,
        updatedAt:
          typeof catchLog.updatedAt === 'string' && catchLog.updatedAt.trim()
            ? catchLog.updatedAt.slice(0, 64)
            : new Date().toISOString(),
        demoSyncedAt: new Date().toISOString(),
      });

      const targetRef = doc(db, PUBLIC_DEMO_COLLECTION, safeId);
      try {
        await setDoc(targetRef, demoDoc);
      } catch (writeErr) {
        if (isQuotaExhaustedError(writeErr)) {
          markFirestoreQuotaExhausted();
          disableFirestoreNetwork().catch(() => {});
          throw new Error('Firestore daily free write quota limit reached.');
        }
        handleFirestoreError(writeErr, OperationType.WRITE, `${PUBLIC_DEMO_COLLECTION}/${safeId}`);
      }

      syncedIds.add(safeId);
      syncedCount++;
    } catch (err: any) {
      failedCount++;
      let readable = err?.message || String(err);
      try {
        const parsed = JSON.parse(readable);
        if (parsed && typeof parsed.error === 'string') {
          readable = parsed.error;
        }
      } catch {
        // Not a JSON-wrapped Firestore error
      }
      errors.push(`${catchLog.species || safeId}: ${readable}`);
    }
  }

  // 4. Prune stale catches from public_demo_catches that were deleted or no longer have photos
  let removedStale = 0;
  try {
    onProgress?.({
      current: eligible.length,
      total: eligible.length,
      species: '',
      message: 'Cleaning up removed demo records...',
    });
    const existingDemoSnap = await getDocs(collection(db, PUBLIC_DEMO_COLLECTION));
    for (const d of existingDemoSnap.docs) {
      if (!syncedIds.has(d.id)) {
        try {
          await deleteDoc(doc(db, PUBLIC_DEMO_COLLECTION, d.id));
          await deleteDemoPhotoFromStorage(d.id).catch(() => {});
          removedStale++;
        } catch (delErr) {
          console.warn(`Could not prune stale demo doc ${d.id}:`, delErr);
        }
      }
    }
  } catch (pruneErr) {
    console.warn('Could not inspect existing public_demo_catches for cleanup:', pruneErr);
  }

  return {
    syncedCount,
    skippedNoPhoto,
    removedStale,
    failedCount,
    demoStorageCopiedCount,
    fallbackUrlCount,
    errors,
  };
}

// ============================================================================
// CLOSED BETA REQUESTS & ADMIN INVITE MANAGER (LIVE FIRESTORE ALLOWLIST)
// ============================================================================

/**
 * Publicly callable by prospective anglers: submits a strictly validated Closed Beta
 * access request to Firestore `beta_requests/{requestId}` and triggers the server email alert.
 */
export async function submitBetaAccessRequest(
  input: BetaRequestInput
): Promise<{ requestId: string; emailSent: boolean }> {
  if (!db) {
    throw new Error('Beta request queue is unavailable because Firebase is not configured.');
  }
  if (isFirestoreQuotaExhausted()) {
    throw new Error('Daily cloud request quota is temporarily full. Please use the email button below.');
  }

  const email = normalizeEmail(input.email);
  if (!isValidEmailAddress(email)) {
    throw new Error('Please enter a valid Google email address.');
  }

  const name = (input.name || '').trim().slice(0, 100);
  const homeWaters = (input.homeWaters || '').trim().slice(0, 150);
  const noFishingSocial = Boolean(input.noFishingSocial);
  const fishingSocial = (input.fishingSocial || '').trim().slice(0, 300);
  const referralSource = (input.referralSource || '').trim().slice(0, 300);
  const futureSpecies = (input.futureSpecies || '').trim().slice(0, 200);
  const notes = (input.notes || '').trim().slice(0, 1000);
  const targetSpecies = Array.isArray(input.targetSpecies)
    ? input.targetSpecies
        .map((s) => String(s || '').trim().slice(0, 50))
        .filter(Boolean)
        .slice(0, 6)
    : [];

  if (!name) {
    throw new Error('Please enter your name or angler handle.');
  }
  if (homeWaters.length < 2) {
    throw new Error('Please enter your home waters (river, lake, or state).');
  }
  if (!noFishingSocial && fishingSocial.length < 2) {
    throw new Error('Please share your fishing social media link/handle, or check "I don\'t have a fishing social page".');
  }
  if (noFishingSocial && referralSource.length < 2) {
    throw new Error('Please let us know how you heard about LEDGEr or who referred you.');
  }

  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const requestId = `req_${Date.now()}_${randomSuffix}`;
  const createdAt = new Date().toISOString();

  const payload: Record<string, any> = {
    id: requestId,
    email,
    name,
    homeWaters,
    fishingStyle: input.fishingStyle,
    phoneType: input.phoneType,
    noFishingSocial,
    status: 'pending',
    createdAt,
  };

  if (input.fishingFrequency) {
    payload.fishingFrequency = input.fishingFrequency;
  }
  if (fishingSocial) {
    payload.fishingSocial = fishingSocial;
  }
  if (referralSource) {
    payload.referralSource = referralSource;
  }
  if (targetSpecies.length > 0) {
    payload.targetSpecies = targetSpecies;
  }
  if (futureSpecies) {
    payload.futureSpecies = futureSpecies;
  }
  if (notes) {
    payload.notes = notes;
  }

  try {
    await Promise.race([
      setDoc(doc(db, BETA_REQUESTS_COLLECTION, requestId), payload),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Request submission timed out. Please try again.')), 10000)
      ),
    ]);
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      throw new Error('Daily cloud request quota is temporarily full. Please use the email button below.');
    }
    handleFirestoreError(err, OperationType.CREATE, `${BETA_REQUESTS_COLLECTION}/${requestId}`);
  }

  // Trigger optional server-side email notification to David (never fails the saved request)
  let emailSent = false;
  try {
    const res = await fetch('/api/beta-request-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        name,
        homeWaters,
        fishingStyle: input.fishingStyle,
        phoneType: input.phoneType,
        fishingFrequency: input.fishingFrequency || '',
        noFishingSocial,
        fishingSocial,
        referralSource,
        targetSpecies,
        futureSpecies,
        notes,
      }),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      emailSent = Boolean(json?.emailSent);
    }
  } catch {
    // Email notification is best-effort; Firestore queue already succeeded
  }

  return { requestId, emailSent };
}

/**
 * Admin-only real-time listener for inbound Beta Access Requests (bounded to 100 docs).
 */
export function subscribeToBetaRequests(
  onUpdate: (requests: BetaRequestRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || isFirestoreQuotaExhausted() || !isAdminEmail(auth?.currentUser?.email)) {
    return () => {};
  }

  const q = query(collection(db, BETA_REQUESTS_COLLECTION), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: BetaRequestRecord[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as BetaRequestRecord;
        items.push({ ...d, id: d.id || docSnap.id });
      });
      items.sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      onUpdate(items);
    },
    (err) => {
      if (isQuotaExhaustedError(err)) {
        markFirestoreQuotaExhausted();
        disableFirestoreNetwork().catch(() => {});
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, BETA_REQUESTS_COLLECTION);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

/**
 * Admin-only real-time listener for approved Beta Invites (bounded to 200 docs).
 */
export function subscribeToBetaInvites(
  onUpdate: (invites: BetaInviteRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || isFirestoreQuotaExhausted() || !isAdminEmail(auth?.currentUser?.email)) {
    return () => {};
  }

  const q = query(collection(db, BETA_INVITES_COLLECTION), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: BetaInviteRecord[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as BetaInviteRecord;
        items.push({ ...d, email: d.email || docSnap.id });
      });
      items.sort((a, b) => Date.parse(b.approvedAt || '') - Date.parse(a.approvedAt || ''));
      onUpdate(items);
    },
    (err) => {
      if (isQuotaExhaustedError(err)) {
        markFirestoreQuotaExhausted();
        disableFirestoreNetwork().catch(() => {});
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, BETA_INVITES_COLLECTION);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

/**
 * Admin-only: Approve a beta tester email (writes live `beta_invites/{email}` and optionally
 * marks the corresponding `beta_requests/{requestId}` as approved).
 */
export async function approveBetaInvite(params: {
  email: string;
  name?: string;
  homeWaters?: string;
  fishingSocial?: string;
  notes?: string;
  requestId?: string;
}): Promise<void> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  const currentUser = auth?.currentUser;
  if (!currentUser || !currentUser.emailVerified || !isAdminEmail(currentUser.email)) {
    throw new Error('Admin authorization required to approve beta testers.');
  }
  if (isFirestoreQuotaExhausted()) {
    throw new Error('Firestore daily write quota limit reached.');
  }

  const email = normalizeEmail(params.email);
  if (!isValidEmailAddress(email)) {
    throw new Error('Please enter a valid Google email address.');
  }

  const nowIso = new Date().toISOString();
  const adminEmail = normalizeEmail(currentUser.email);

  const invitePayload: Record<string, any> = {
    email,
    approvedBy: adminEmail,
    approvedAt: nowIso,
    updatedAt: nowIso,
  };
  if (params.name?.trim()) invitePayload.name = params.name.trim().slice(0, 100);
  if (params.homeWaters?.trim()) invitePayload.homeWaters = params.homeWaters.trim().slice(0, 150);
  if (params.fishingSocial?.trim()) invitePayload.fishingSocial = params.fishingSocial.trim().slice(0, 300);
  if (params.notes?.trim()) invitePayload.notes = params.notes.trim().slice(0, 500);

  try {
    await setDoc(doc(db, BETA_INVITES_COLLECTION, email), invitePayload);
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      throw new Error('Firestore daily write quota limit reached.');
    }
    handleFirestoreError(err, OperationType.WRITE, `${BETA_INVITES_COLLECTION}/${email}`);
  }

  if (params.requestId) {
    try {
      await updateDoc(doc(db, BETA_REQUESTS_COLLECTION, params.requestId), {
        status: 'approved',
        reviewedAt: nowIso,
        reviewedBy: adminEmail,
      });
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        markFirestoreQuotaExhausted();
        disableFirestoreNetwork().catch(() => {});
        return;
      }
      handleFirestoreError(err, OperationType.UPDATE, `${BETA_REQUESTS_COLLECTION}/${params.requestId}`);
    }
  }
}

/**
 * Admin-only: Dismiss a pending beta access request.
 */
export async function dismissBetaRequest(requestId: string): Promise<void> {
  if (!db) throw new Error('Firebase Firestore is not configured.');
  const currentUser = auth?.currentUser;
  if (!currentUser || !currentUser.emailVerified || !isAdminEmail(currentUser.email)) {
    throw new Error('Admin authorization required.');
  }
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, BETA_REQUESTS_COLLECTION, requestId), {
      status: 'dismissed',
      reviewedAt: nowIso,
      reviewedBy: normalizeEmail(currentUser.email),
    });
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      throw new Error('Firestore daily write quota limit reached.');
    }
    handleFirestoreError(err, OperationType.UPDATE, `${BETA_REQUESTS_COLLECTION}/${requestId}`);
  }
}

/**
 * Admin-only: Permanently delete a beta request record.
 */
export async function deleteBetaRequest(requestId: string): Promise<void> {
  if (!db) throw new Error('Firebase Firestore is not configured.');
  const currentUser = auth?.currentUser;
  if (!currentUser || !currentUser.emailVerified || !isAdminEmail(currentUser.email)) {
    throw new Error('Admin authorization required.');
  }
  try {
    await deleteDoc(doc(db, BETA_REQUESTS_COLLECTION, requestId));
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      throw new Error('Firestore daily write quota limit reached.');
    }
    handleFirestoreError(err, OperationType.DELETE, `${BETA_REQUESTS_COLLECTION}/${requestId}`);
  }
}

/**
 * Admin-only: Revoke a beta tester's access by deleting their `beta_invites/{email}` document.
 */
export async function revokeBetaInvite(emailInput: string): Promise<void> {
  if (!db) throw new Error('Firebase Firestore is not configured.');
  const currentUser = auth?.currentUser;
  if (!currentUser || !currentUser.emailVerified || !isAdminEmail(currentUser.email)) {
    throw new Error('Admin authorization required.');
  }
  const email = normalizeEmail(emailInput);
  if (email === normalizeEmail(ADMIN_EMAIL)) {
    throw new Error('The permanent admin account cannot be revoked.');
  }
  try {
    await deleteDoc(doc(db, BETA_INVITES_COLLECTION, email));
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted();
      disableFirestoreNetwork().catch(() => {});
      throw new Error('Firestore daily write quota limit reached.');
    }
    handleFirestoreError(err, OperationType.DELETE, `${BETA_INVITES_COLLECTION}/${email}`);
  }
}


