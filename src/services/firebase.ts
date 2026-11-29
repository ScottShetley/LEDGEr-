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
  getDocFromServer,
  collection,
  setDoc,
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
  firebaseConfig.recaptchaSiteKey || '6LfJljUuAAAAAJCMA2TIQViDFjcPTsRwcuKO-7un';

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
 * Sign in using Google popup (iframe-safe in AI Studio Build)
 */
export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error('Cloud sync is not configured in this build (firebase-applet-config.json missing).');
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    // Sync user profile document if quota is not exhausted
    if (cred.user && !isFirestoreQuotaExhausted()) {
      await saveUserProfile(cred.user).catch((e) => {
        console.warn('Could not save user profile to cloud (continuing locally):', e);
      });
    }
    return cred.user;
  } catch (err: any) {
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
  if (!db || isFirestoreQuotaExhausted()) {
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
 * Push an individual catch to Firestore under users/{uid}/catches/{catchId}
 */
export async function uploadCatchToFirestore(userId: string, catchLog: CatchLog): Promise<void> {
  if (!db) {
    throw new Error('Firebase is not configured in this build.');
  }
  if (isFirestoreQuotaExhausted()) {
    throw new Error('Firestore daily free write quota limit reached. Catches are safely preserved offline.');
  }

  const catchDocRef = doc(db, 'users', userId, 'catches', catchLog.id);
  
  // Clean environmentalSnapshot to remove any undefined properties
  const cleanEnvSnapshot: Record<string, any> = {};
  if (catchLog.environmentalSnapshot && typeof catchLog.environmentalSnapshot === 'object') {
    Object.entries(catchLog.environmentalSnapshot).forEach(([k, v]) => {
      if (v !== undefined) {
        cleanEnvSnapshot[k] = v;
      }
    });
  }

  const data: Record<string, any> = {
    id: String(catchLog.id),
    userId,
    timestamp: typeof catchLog.timestamp === 'number' ? catchLog.timestamp : Date.now(),
    lat: Number(catchLog.lat) || 0,
    lon: Number(catchLog.lon) || 0,
    accuracyMeters: catchLog.accuracyMeters != null ? Number(catchLog.accuracyMeters) : null,
    mode: catchLog.mode || 'boat',
    species: catchLog.species || 'Other',
    isBait: Boolean(catchLog.isBait),
    baitRig: catchLog.baitRig || '',
    presentation: catchLog.presentation || '',
    waterDepthFeet: catchLog.waterDepthFeet != null ? Number(catchLog.waterDepthFeet) : null,
    current: catchLog.current || 'Moderate',
    bottomStructure: catchLog.bottomStructure || 'Ledge / Channel Edge',
    waterClarity: catchLog.waterClarity || 'Muddy',
    weightLbs: catchLog.weightLbs != null ? Number(catchLog.weightLbs) : null,
    lengthInches: catchLog.lengthInches != null ? Number(catchLog.lengthInches) : null,
    notes: catchLog.notes || '',
    ...(catchLog.photoUrl !== undefined ? { photoUrl: catchLog.photoUrl } : {}),
    photoFit: catchLog.photoFit || 'cover',
    photoPosition: catchLog.photoPosition || 'center',
    photoRotation: catchLog.photoRotation || 0,
    title: catchLog.title || '',
    environmentalSnapshot: cleanEnvSnapshot,
    updatedAt:
      typeof catchLog.updatedAt === 'string' && catchLog.updatedAt.trim()
        ? catchLog.updatedAt
        : typeof catchLog.updatedAt === 'number' && !isNaN(catchLog.updatedAt)
        ? new Date(catchLog.updatedAt).toISOString()
        : new Date().toISOString(),
  };

  // Strip any accidental undefined values
  Object.keys(data).forEach((k) => {
    if (data[k] === undefined) {
      delete data[k];
    }
  });

  try {
    await Promise.race([
      setDoc(catchDocRef, data, { merge: true }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Firestore write request timed out (possible quota limit)')), 8000)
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
  if (!storage) {
    throw new Error('Firebase Storage is not configured in this build.');
  }
  const safeId = String(catchId).replace(/[^a-zA-Z0-9_-]/g, '');
  const objectRef = storageRef(storage, `users/${userId}/catches/${safeId}.jpg`);

  await Promise.race([
    uploadBytes(objectRef, photoBlob, {
      contentType: photoBlob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    }),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Firebase Storage upload timed out')), 12000)
    ),
  ]);

  const downloadUrl = await getDownloadURL(objectRef);
  return downloadUrl;
}

/**
 * Look up a catch photo's permanent download URL directly in Firebase Cloud Storage
 * (used to recover photos when local IndexedDB or Firestore photoUrl is missing/stale).
 */
export async function getCatchPhotoUrlFromStorage(
  userId: string,
  catchId: string
): Promise<string | null> {
  if (!storage || !userId || !catchId) return null;
  const safeId = String(catchId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  const objectRef = storageRef(storage, `users/${userId}/catches/${safeId}.jpg`);
  try {
    return await getDownloadURL(objectRef);
  } catch {
    return null;
  }
}

/**
 * Delete a catch photo from Firebase Cloud Storage (silently ignores missing objects)
 */
export async function deleteCatchPhotoFromStorage(
  userId: string,
  catchId: string
): Promise<void> {
  if (!storage) return;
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
  if (!db || isFirestoreQuotaExhausted()) {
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
