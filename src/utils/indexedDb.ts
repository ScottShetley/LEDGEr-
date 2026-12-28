import { CatchLog, StoredPhotoRecord } from '../types';
import { normalizeBaitName } from './baitNormalizer';
import { isDemoModeActive } from '../config/betaConfig';

const DB_NAME = 'ledger_river_log_v2';
const DB_VERSION = 1;

const STORES = {
  CATCHES: 'catches',
  PHOTOS: 'photos',
} as const;

// Known SHA-256 digests and sizes of static app logos that older Service Workers
// could mistakenly return as HTTP 200 fallbacks when an image fetch failed.
const APP_ICON_SHA256_SET = new Set<string>([
  'bc7ceb8910fcc20326396082cdd04a71beb7e50be1ce01a7cff2f5f17df2f3f3', // /icon-192.png (10141 B)
  'b9c7243310ec5d34a2bc0116077402100840cff7aca02b12c898e3165f54d122', // /icon-512.png (32352 B)
  'a4c12e9e0fbec594444c6328493d6b475ea8f71cf3f2ca2091b2dfb4e560018e', // /icon-maskable-192.png (9025 B)
  '1112e0ed4da0fd089ccb472076e708c73301bc1990f4bfd7364e91b0daefc37b', // /apple-touch-icon.png
]);
const APP_ICON_SIZES = new Set<number>([10141, 32352, 9025]);

function isLikelyPoisonedBlobSync(blob?: Blob | null): boolean {
  if (!blob || blob.size === 0) return true;
  if (blob.type && !blob.type.startsWith('image/')) return true;
  if (blob.type === 'image/png' && APP_ICON_SIZES.has(blob.size)) return true;
  return false;
}

export async function isPoisonedPhotoBlob(blob?: Blob | null): Promise<boolean> {
  if (!blob || blob.size === 0) return true;
  if (blob.type && !blob.type.startsWith('image/')) return true;
  // Fast path for non-matching sizes (normal photos are JPEGs or larger/different-sized PNGs)
  if (blob.type === 'image/png' && APP_ICON_SIZES.has(blob.size)) {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const buf = await blob.arrayBuffer();
        const digest = await crypto.subtle.digest('SHA-256', buf);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        return APP_ICON_SHA256_SET.has(hex);
      }
      return true;
    } catch {
      return true;
    }
  }
  return false;
}

/**
 * Scan IndexedDB STORES.PHOTOS and purge any poisoned app-logo fallback blobs
 * or non-image HTML responses accidentally cached by older Service Workers.
 * Restores the underlying permanent cloud photoUrl on the catch record when available.
 */
export async function purgePoisonedPhotosFromIndexedDB(): Promise<number> {
  if (isDemoModeActive()) return 0;
  try {
    const db = await getIndexedDB();
    const allPhotos = await getAllStoredPhotosFromIndexedDB();
    const poisonedIds: string[] = [];
    const restoreUrlByCatchId = new Map<string, string>();

    for (const rec of allPhotos) {
      const poisoned = await isPoisonedPhotoBlob(rec.blob);
      if (poisoned) {
        poisonedIds.push(rec.id);
        if (
          rec.catchId &&
          rec.permanentUrl &&
          (rec.permanentUrl.startsWith('https://') || rec.permanentUrl.startsWith('data:image/'))
        ) {
          restoreUrlByCatchId.set(rec.catchId, rec.permanentUrl);
        }
      }
    }

    if (poisonedIds.length === 0) return 0;

    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORES.PHOTOS, STORES.CATCHES], 'readwrite');
      const photoStore = tx.objectStore(STORES.PHOTOS);
      const catchStore = tx.objectStore(STORES.CATCHES);

      for (const pid of poisonedIds) {
        photoStore.delete(pid);
      }

      for (const [catchId, permUrl] of restoreUrlByCatchId.entries()) {
        const getReq = catchStore.get(catchId);
        getReq.onsuccess = () => {
          const item = getReq.result as CatchLog | undefined;
          if (item && (!item.photoUrl || item.photoUrl.startsWith('blob:'))) {
            item.photoUrl = permUrl;
            catchStore.put(item);
          }
        };
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });

    console.info(
      `[PhotoRepair] Purged ${poisonedIds.length} corrupted/logo fallback blob(s) from local photo cache.`
    );
    return poisonedIds.length;
  } catch (err) {
    console.warn('Could not scan/purge poisoned photos from IndexedDB:', err);
    return 0;
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

/**
 * Open and initialize IndexedDB with object stores and indexes
 */
export function getIndexedDB(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(new Error('IndexedDB is not supported in this environment.'));
  }

  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Catches store
        if (!db.objectStoreNames.contains(STORES.CATCHES)) {
          const catchStore = db.createObjectStore(STORES.CATCHES, { keyPath: 'id' });
          catchStore.createIndex('isSynced', 'isSynced', { unique: false });
          catchStore.createIndex('timestamp', 'timestamp', { unique: false });
          catchStore.createIndex('species', 'species', { unique: false });
        }

        // Photos store for raw Blobs
        if (!db.objectStoreNames.contains(STORES.PHOTOS)) {
          const photoStore = db.createObjectStore(STORES.PHOTOS, { keyPath: 'id' });
          photoStore.createIndex('catchId', 'catchId', { unique: false });
          photoStore.createIndex('isSynced', 'isSynced', { unique: false });
        }
      };

      request.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        resolve(db);
      };

      request.onerror = (event) => {
        console.error('IndexedDB open error:', (event.target as IDBOpenDBRequest).error);
        reject((event.target as IDBOpenDBRequest).error);
      };
    });
  }

  return dbPromise;
}

/**
 * Save or update a single catch in IndexedDB, optionally storing the raw photo Blob
 */
export async function saveCatchToIndexedDB(
  catchLog: CatchLog,
  photoBlob?: Blob | null
): Promise<void> {
  if (isDemoModeActive()) return;
  const db = await getIndexedDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.CATCHES, STORES.PHOTOS], 'readwrite');
    const catchStore = transaction.objectStore(STORES.CATCHES);
    const photoStore = transaction.objectStore(STORES.PHOTOS);

    transaction.oncomplete = () => {
      resolve();
    };

    transaction.onerror = (e) => {
      console.error('Transaction error saving catch to IndexedDB:', (e.target as IDBTransaction).error);
      reject((e.target as IDBTransaction).error);
    };

    // Save photo blob if present
    if (photoBlob) {
      const photoId = catchLog.photoBlobId || `photo-${catchLog.id}`;
      const photoRecord: StoredPhotoRecord = {
        id: photoId,
        catchId: catchLog.id,
        blob: photoBlob,
        mimeType: photoBlob.type || 'image/jpeg',
        sizeBytes: photoBlob.size,
        createdAt: Date.now(),
        isSynced: Boolean(catchLog.isSynced),
        permanentUrl: catchLog.photoUrl?.startsWith('http') ? catchLog.photoUrl : undefined,
      };

      photoStore.put(photoRecord);
      catchLog.photoBlobId = photoId;
      catchLog.photoSizeBytes = photoBlob.size;
    }

    // Save catch log record
    catchStore.put(catchLog);
  });
}

/**
 * Save multiple catches in batch (e.g. migration from localStorage or sample data)
 */
export async function saveAllCatchesToIndexedDB(catches: CatchLog[]): Promise<void> {
  if (isDemoModeActive()) return;
  const db = await getIndexedDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.CATCHES], 'readwrite');
    const catchStore = transaction.objectStore(STORES.CATCHES);

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as IDBTransaction).error);

    for (const c of catches) {
      catchStore.put(c);
    }
  });
}

/**
 * Hydrate catches with active live object URLs from IndexedDB STORES.PHOTOS.
 * This guarantees offline persistence across app restarts without dead blob: URLs.
 */
export async function hydrateCatchesWithStoredPhotos(catches: CatchLog[]): Promise<CatchLog[]> {
  try {
    const db = await getIndexedDB();
    return new Promise((resolve) => {
      const transaction = db.transaction([STORES.PHOTOS], 'readonly');
      const photoStore = transaction.objectStore(STORES.PHOTOS);
      const allPhotosReq = photoStore.getAll();

      allPhotosReq.onsuccess = () => {
        const photoRecords = (allPhotosReq.result as StoredPhotoRecord[]) || [];
        const photoMapByCatchId = new Map<string, StoredPhotoRecord>();
        const photoMapById = new Map<string, StoredPhotoRecord>();

        for (const pr of photoRecords) {
          if (pr.catchId) photoMapByCatchId.set(pr.catchId, pr);
          if (pr.id) photoMapById.set(pr.id, pr);
        }

        const hydrated = catches.map((c) => {
          const rec = photoMapByCatchId.get(c.id) || (c.photoBlobId ? photoMapById.get(c.photoBlobId) : undefined);
          if (rec && rec.blob && rec.blob.size > 0 && !isLikelyPoisonedBlobSync(rec.blob)) {
            // Always prefer active live object URL from IndexedDB for zero-lag offline display
            try {
              const freshUrl = URL.createObjectURL(rec.blob);
              return {
                ...c,
                photoUrl: freshUrl,
                photoBlobId: rec.id,
                photoSizeBytes: rec.sizeBytes || rec.blob.size,
              };
            } catch (e) {
              console.warn('Could not create Object URL for photo:', e);
            }
          }
          // If local blob was poisoned, fall back to any durable https:// or data:image/ URL
          if (
            rec &&
            isLikelyPoisonedBlobSync(rec.blob) &&
            rec.permanentUrl &&
            (rec.permanentUrl.startsWith('https://') || rec.permanentUrl.startsWith('data:image/'))
          ) {
            return {
              ...c,
              photoUrl: rec.permanentUrl,
            };
          }
          return c;
        });

        resolve(hydrated);
      };

      allPhotosReq.onerror = () => resolve(catches);
    });
  } catch {
    return catches;
  }
}

/**
 * Resolve a fresh object URL for a given catch or photo ID from IndexedDB with server backup recovery
 */
export async function resolvePhotoBlobUrl(idOrCatchId: string): Promise<string | null> {
  if (isDemoModeActive()) return null;
  if (!idOrCatchId) return null;
  const cleanId = idOrCatchId.replace(/^(photo-|catch-)/, '');
  const record =
    (await getStoredPhotoFromIndexedDB(idOrCatchId)) ||
    (await getStoredPhotoFromIndexedDB(`photo-${cleanId}`)) ||
    (await getStoredPhotoFromIndexedDB(`catch-${cleanId}`)) ||
    (await getStoredPhotoFromIndexedDB(cleanId));

  if (record && record.blob && !(await isPoisonedPhotoBlob(record.blob))) {
    try {
      return URL.createObjectURL(record.blob);
    } catch {
      // fallback
    }
  }
  if (
    record?.permanentUrl &&
    (record.permanentUrl.startsWith('https://') || record.permanentUrl.startsWith('data:image/'))
  ) {
    return record.permanentUrl;
  }

  // Self-heal: fetch from server photo backup and persist to IndexedDB
  if (typeof window !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch(`/api/photo-backup/${encodeURIComponent(idOrCatchId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.found && data.dataUrl) {
          const blobRes = await fetch(data.dataUrl);
          const blob = await blobRes.blob();
          const db = await getIndexedDB();
          const photoId = `photo-${cleanId}`;
          const photoRecord: StoredPhotoRecord = {
            id: photoId,
            catchId: idOrCatchId,
            blob,
            mimeType: blob.type || 'image/jpeg',
            sizeBytes: blob.size,
            createdAt: Date.now(),
            isSynced: true,
            permanentUrl: data.photoUrl,
          };
          await new Promise<void>((resPut) => {
            const tx = db.transaction([STORES.PHOTOS], 'readwrite');
            tx.oncomplete = () => resPut();
            tx.onerror = () => resPut();
            tx.objectStore(STORES.PHOTOS).put(photoRecord);
          });
          return URL.createObjectURL(blob);
        }
      }
    } catch {
      // Offline fallback
    }
  }

  return null;
}

/**
 * Retrieve all stored photo records from IndexedDB
 */
export async function getAllStoredPhotosFromIndexedDB(): Promise<StoredPhotoRecord[]> {
  try {
    const db = await getIndexedDB();
    return new Promise((resolve) => {
      const transaction = db.transaction([STORES.PHOTOS], 'readonly');
      const photoStore = transaction.objectStore(STORES.PHOTOS);
      const req = photoStore.getAll();
      req.onsuccess = () => resolve((req.result as StoredPhotoRecord[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

/**
 * Load all catches from IndexedDB, ordered newest first and hydrated with live photo object URLs
 */
export async function loadCatchesFromIndexedDB(): Promise<CatchLog[]> {
  try {
    const db = await getIndexedDB();

    const rawCatches = await new Promise<CatchLog[]>((resolve, reject) => {
      const transaction = db.transaction([STORES.CATCHES], 'readonly');
      const catchStore = transaction.objectStore(STORES.CATCHES);
      const request = catchStore.getAll();

      request.onsuccess = () => {
        resolve((request.result as CatchLog[]) || []);
      };

      request.onerror = (e) => reject((e.target as IDBRequest).error);
    });

    const realResults = rawCatches.filter((c) => !c.id.startsWith('sample-'));
    if (realResults.length !== rawCatches.length) {
      // Clean up demo sample catches in background
      for (const c of rawCatches) {
        if (c.id.startsWith('sample-')) {
          deleteCatchFromIndexedDB(c.id).catch(() => {});
        }
      }
    }
    // Sort by timestamp descending
    realResults.sort((a, b) => b.timestamp - a.timestamp);

    // Normalize any bait names (e.g. legacy 'Cutbait Gizzard Shad' -> 'Cut Gizzard Shad')
    for (const c of realResults) {
      if (c.baitRig) {
        const normalized = normalizeBaitName(c.baitRig);
        if (normalized !== c.baitRig) {
          c.baitRig = normalized;
          updateCatchInIndexedDB(c.id, { baitRig: normalized }).catch(() => {});
        }
      }
    }

    // Hydrate photo URLs with fresh session object URLs from STORES.PHOTOS
    return await hydrateCatchesWithStoredPhotos(realResults);
  } catch (err) {
    console.warn('Could not read from IndexedDB, returning empty array:', err);
    return [];
  }
}

/**
 * Retrieve all records where isSynced === false or syncedAt is missing
 */
export async function getUnsyncedCatchesFromIndexedDB(): Promise<CatchLog[]> {
  try {
    const all = await loadCatchesFromIndexedDB();
    return all.filter((c) => {
      // Catch is considered synced if isSynced is true and syncedAt is recorded
      if (c.isSynced === true && typeof c.syncedAt === 'number') {
        return false;
      }
      return true;
    });
  } catch (err) {
    console.error('Error fetching unsynced catches:', err);
    return [];
  }
}

/**
 * Repair existing catches: recovers all orphaned photo blobs, re-links them to their catch records,
 * and resets sync status for any records that need cloud upload.
 */
export async function repairAndResyncLocalCatches(): Promise<{
  repairedCount: number;
  totalPhotosFound: number;
  catches: CatchLog[];
}> {
  if (isDemoModeActive()) {
    return { repairedCount: 0, totalPhotosFound: 0, catches: [] };
  }
  try {
    const db = await getIndexedDB();
    const allCatches = await loadCatchesFromIndexedDB();
    const existingPhotos = await getAllStoredPhotosFromIndexedDB();

    const photoMap = new Map<string, StoredPhotoRecord>();
    for (const p of existingPhotos) {
      if (p.catchId) photoMap.set(p.catchId, p);
      if (p.id) photoMap.set(p.id, p);
    }

    // Check if any catches are missing their photo blob, and fetch server backups if online
    let serverBackups: Record<string, string> = {};
    const hasMissingPhotos = allCatches.some(
      (c) => c.photoUrl && !photoMap.get(c.id) && !(c.photoBlobId && photoMap.get(c.photoBlobId))
    );

    if (hasMissingPhotos && typeof window !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch('/api/all-photos-backup');
        if (res.ok) {
          const data = await res.json();
          if (data.photos) serverBackups = data.photos;
        }
      } catch {
        // Offline fallback
      }
    }

    // Prepare all restored photo records and updated catches in memory BEFORE starting write transaction
    const newPhotosToSave: StoredPhotoRecord[] = [];
    const catchesToUpdate: CatchLog[] = [];
    const updatedCatches: CatchLog[] = [];
    let repairedCount = 0;

    for (const c of allCatches) {
      let photoRecord = photoMap.get(c.id) || (c.photoBlobId ? photoMap.get(c.photoBlobId) : undefined);
      let wasRepaired = false;
      let freshUrl = c.photoUrl;

      // If missing local blob, try to reconstruct from server backup
      if ((!photoRecord || !photoRecord.blob) && Object.keys(serverBackups).length > 0) {
        const matchedKey = Object.keys(serverBackups).find(
          (k) => k.includes(c.id) || (c.photoUrl && c.photoUrl.includes(k))
        );
        if (matchedKey && serverBackups[matchedKey]) {
          try {
            const b64 = serverBackups[matchedKey];
            const blobRes = await fetch(`data:image/jpeg;base64,${b64}`);
            const blob = await blobRes.blob();
            const photoId = c.photoBlobId || `photo-${c.id}`;
            photoRecord = {
              id: photoId,
              catchId: c.id,
              blob,
              mimeType: 'image/jpeg',
              sizeBytes: blob.size,
              createdAt: Date.now(),
              isSynced: true,
              permanentUrl: `/uploads/${matchedKey}`,
            };
            newPhotosToSave.push(photoRecord);
            photoMap.set(c.id, photoRecord);
            photoMap.set(photoId, photoRecord);
            wasRepaired = true;
          } catch (healErr) {
            console.warn(`Could not restore photo for ${c.id}:`, healErr);
          }
        }
      }

      const isPermanentUrl = (u?: string) =>
        Boolean(u && (u.startsWith('https://') || u.startsWith('data:image/')));

      if (photoRecord && photoRecord.blob && !isLikelyPoisonedBlobSync(photoRecord.blob)) {
        try {
          freshUrl = URL.createObjectURL(photoRecord.blob);
          wasRepaired = true;
        } catch {}
      }

      const durablePhotoUrl = isPermanentUrl(photoRecord?.permanentUrl)
        ? photoRecord!.permanentUrl
        : isPermanentUrl(c.photoUrl)
        ? c.photoUrl
        : freshUrl;

      const updatedForUi: CatchLog = {
        ...c,
        photoUrl: freshUrl,
        photoBlobId: photoRecord?.id || c.photoBlobId,
        photoSizeBytes: photoRecord?.sizeBytes || c.photoSizeBytes,
      };

      const updatedForDb: CatchLog = {
        ...updatedForUi,
        photoUrl: durablePhotoUrl,
      };

      if (wasRepaired) {
        repairedCount++;
        catchesToUpdate.push(updatedForDb);
      }

      updatedCatches.push(updatedForUi);
    }

    // Now execute all writes in a single, focused, synchronous IndexedDB transaction
    if (newPhotosToSave.length > 0 || catchesToUpdate.length > 0) {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction([STORES.CATCHES, STORES.PHOTOS], 'readwrite');
        const catchStore = transaction.objectStore(STORES.CATCHES);
        const photoStore = transaction.objectStore(STORES.PHOTOS);

        transaction.oncomplete = () => resolve();
        transaction.onerror = (e) => reject((e.target as IDBTransaction).error);

        for (const p of newPhotosToSave) {
          photoStore.put(p);
        }
        for (const c of catchesToUpdate) {
          catchStore.put(c);
        }
      });
    }

    return {
      repairedCount,
      totalPhotosFound: existingPhotos.length + newPhotosToSave.length,
      catches: updatedCatches,
    };
  } catch (err) {
    console.error('Error in repairAndResyncLocalCatches:', err);
    return {
      repairedCount: 0,
      totalPhotosFound: 0,
      catches: [],
    };
  }
}

/**
 * Get stored photo record and blob by photoId or catchId
 */
export async function getStoredPhotoFromIndexedDB(
  idOrCatchId: string
): Promise<StoredPhotoRecord | null> {
  try {
    const db = await getIndexedDB();

    return new Promise((resolve) => {
      const transaction = db.transaction([STORES.PHOTOS], 'readonly');
      const photoStore = transaction.objectStore(STORES.PHOTOS);

      // Try direct id get
      const request = photoStore.get(idOrCatchId);

      request.onsuccess = () => {
        if (request.result) {
          resolve(request.result as StoredPhotoRecord);
          return;
        }

        // Try query by catchId index
        try {
          const index = photoStore.index('catchId');
          const catchRequest = index.get(idOrCatchId);
          catchRequest.onsuccess = () => {
            resolve((catchRequest.result as StoredPhotoRecord) || null);
          };
          catchRequest.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };

      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Update specific fields of a catch in IndexedDB, optionally replacing the photo blob
 */
export async function updateCatchInIndexedDB(
  id: string,
  updates: Partial<CatchLog>,
  photoBlob?: Blob | null
): Promise<CatchLog | null> {
  if (isDemoModeActive()) return null;
  const db = await getIndexedDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.CATCHES, STORES.PHOTOS], 'readwrite');
    const catchStore = transaction.objectStore(STORES.CATCHES);
    const photoStore = transaction.objectStore(STORES.PHOTOS);

    let updatedResult: CatchLog | null = null;
    const getReq = catchStore.get(id);

    getReq.onsuccess = () => {
      const existing = getReq.result as CatchLog | undefined;
      const photoId = existing?.photoBlobId || updates.photoBlobId || `photo-${id}`;

      if (photoBlob) {
        const photoRecord: StoredPhotoRecord = {
          id: photoId,
          catchId: id,
          blob: photoBlob,
          mimeType: photoBlob.type || 'image/jpeg',
          sizeBytes: photoBlob.size,
          createdAt: Date.now(),
          isSynced: false,
          permanentUrl: (updates.photoUrl || existing?.photoUrl)?.startsWith('http')
            ? (updates.photoUrl || existing?.photoUrl)
            : undefined,
        };
        photoStore.put(photoRecord);
      } else if (photoBlob === null && updates.photoUrl === '') {
        photoStore.delete(photoId);
        photoStore.delete(`photo-${id}`);
        photoStore.delete(id);
      }

      if (existing) {
        updatedResult = { ...existing, ...updates };
        if (photoBlob) {
          updatedResult.photoBlobId = photoId;
          updatedResult.photoSizeBytes = photoBlob.size;
        } else if (photoBlob === null && updates.photoUrl === '') {
          updatedResult.photoBlobId = undefined;
          updatedResult.photoSizeBytes = undefined;
        }
        catchStore.put(updatedResult);
      } else {
        // If catch doesn't exist in IndexedDB store yet, return null so storage.ts does full saveCatchToIndexedDB
        resolve(null);
        return;
      }
    };

    getReq.onerror = (e) => reject((e.target as IDBRequest).error);
    transaction.oncomplete = () => resolve(updatedResult);
    transaction.onerror = (e) => reject((e.target as IDBTransaction).error);
  });
}

function parseUpdatedAtMs(val?: string | number): number {
  if (typeof val === 'number' && !isNaN(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (!isNaN(parsed)) return parsed;
  }
  return 0;
}

/**
 * Mark a catch as synced and update permanent photo URL if returned.
 * If `syncedUpdatedAt` is supplied and the record in IndexedDB has already been
 * edited more recently (e.g. user edited weight/notes while photo upload was in flight),
 * keep `isSynced = false` so the queued follow-up sync uploads the newer edit.
 */
export async function markCatchAsSyncedInIndexedDB(
  id: string,
  permanentPhotoUrl?: string,
  syncedUpdatedAt?: string | number
): Promise<void> {
  if (isDemoModeActive()) return;
  const db = await getIndexedDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.CATCHES, STORES.PHOTOS], 'readwrite');
    const catchStore = transaction.objectStore(STORES.CATCHES);
    const photoStore = transaction.objectStore(STORES.PHOTOS);

    const getReq = catchStore.get(id);

    getReq.onsuccess = () => {
      const item = getReq.result as CatchLog | undefined;
      if (!item) return;

      const syncedMs = parseUpdatedAtMs(syncedUpdatedAt);
      const localMs = parseUpdatedAtMs(item.updatedAt);
      const hasNewerLocalEdit = syncedMs > 0 && localMs > syncedMs;

      if (hasNewerLocalEdit) {
        // Preserve isSynced = false so follow-up pass uploads the newer fields.
        // Only attach a permanent https:// photo URL if the user didn't also swap in a newer local photo.
        if (
          permanentPhotoUrl &&
          permanentPhotoUrl.startsWith('https://') &&
          (!item.photoUrl || !item.photoUrl.startsWith('data:image/'))
        ) {
          item.photoUrl = permanentPhotoUrl;
          catchStore.put(item);
        }
        return;
      }

      item.isSynced = true;
      item.syncedAt = Date.now();
      item.syncError = undefined;
      if (permanentPhotoUrl) {
        item.photoUrl = permanentPhotoUrl;
      }
      catchStore.put(item);

      // Also update photo record
      const photoId = item.photoBlobId || `photo-${id}`;
      const photoReq = photoStore.get(photoId);
      photoReq.onsuccess = () => {
        const p = photoReq.result as StoredPhotoRecord | undefined;
        if (p) {
          p.isSynced = true;
          if (permanentPhotoUrl) p.permanentUrl = permanentPhotoUrl;
          photoStore.put(p);
        }
      };
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as IDBTransaction).error);
  });
}

/**
 * Clear unrecoverable legacy photo references (e.g. wiped ephemeral /uploads/ URLs)
 * on a local catch record so sync no longer probes Cloud Storage for missing objects.
 */
export async function clearDeadCatchPhotoInIndexedDB(id: string): Promise<void> {
  if (isDemoModeActive()) return;
  const db = await getIndexedDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.CATCHES], 'readwrite');
    const catchStore = transaction.objectStore(STORES.CATCHES);
    const getReq = catchStore.get(id);

    getReq.onsuccess = () => {
      const item = getReq.result as CatchLog | undefined;
      if (item) {
        item.photoUrl = '';
        item.photoBlobId = undefined;
        item.photoSizeBytes = undefined;
        catchStore.put(item);
      }
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as IDBTransaction).error);
  });
}

/**
 * Delete a catch and its associated photo blob from IndexedDB
 */
export async function deleteCatchFromIndexedDB(id: string): Promise<void> {
  if (isDemoModeActive()) return;
  const db = await getIndexedDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.CATCHES, STORES.PHOTOS], 'readwrite');
    const catchStore = transaction.objectStore(STORES.CATCHES);
    const photoStore = transaction.objectStore(STORES.PHOTOS);

    catchStore.delete(id);

    // Delete photo
    const photoId = `photo-${id}`;
    photoStore.delete(photoId);
    photoStore.delete(id);

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as IDBTransaction).error);
  });
}

/**
 * Clear all catches and photos from IndexedDB
 */
export async function clearAllIndexedDB(): Promise<void> {
  if (isDemoModeActive()) return;
  const db = await getIndexedDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.CATCHES, STORES.PHOTOS], 'readwrite');
    transaction.objectStore(STORES.CATCHES).clear();
    transaction.objectStore(STORES.PHOTOS).clear();

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as IDBTransaction).error);
  });
}

/**
 * Request persistent browser storage so Android/Chrome will not automatically evict
 * offline catches, photos, or 50-mile banked satellite tiles under low disk pressure.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return false;
  }
  try {
    if (navigator.storage.persisted) {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) return true;
    }
    if (navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch (err) {
    console.warn('Could not request persistent storage:', err);
  }
  return false;
}

export interface DeviceStorageHealth {
  usageBytes: number;
  quotaBytes: number;
  isPersisted: boolean;
  photoCount: number;
  photoBytes: number;
}

/**
 * Inspect real browser storage quota, current usage, persistence protection, and cached photos
 */
export async function getDeviceStorageInfo(): Promise<DeviceStorageHealth> {
  let usageBytes = 0;
  let quotaBytes = 0;
  let isPersisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        usageBytes = est.usage ?? 0;
        quotaBytes = est.quota ?? 0;
      }
      if (navigator.storage.persisted) {
        isPersisted = await navigator.storage.persisted();
      }
    } catch {
      // ignore unsupported browser APIs
    }
  }

  let photoCount = 0;
  let photoBytes = 0;
  try {
    const photos = await getAllStoredPhotosFromIndexedDB();
    photoCount = photos.length;
    photoBytes = photos.reduce((sum, p) => sum + (p.sizeBytes || p.blob?.size || 0), 0);
  } catch {
    // ignore
  }

  return {
    usageBytes,
    quotaBytes,
    isPersisted,
    photoCount,
    photoBytes,
  };
}

const inFlightRemoteCacheUrls = new Map<string, Promise<string | null>>();
const failedRemoteCacheUrls = new Set<string>();

/**
 * Resolve a same-origin proxy URL when fetching Firebase Cloud Storage photos
 * via JS fetch() or <canvas> so browser CORS rules never block offline caching or exports.
 */
export function getSameOriginPhotoFetchUrl(remoteUrl: string): string {
  if (remoteUrl.startsWith('https://firebasestorage.googleapis.com/')) {
    return `/api/proxy-photo?url=${encodeURIComponent(remoteUrl)}`;
  }
  return remoteUrl;
}

/**
 * Download a remote Firebase Cloud Storage photo and cache its Blob in IndexedDB
 * so catches synced from another device stay viewable 100% offline on future trips.
 */
export async function cacheRemotePhotoToIndexedDB(
  catchId: string,
  remoteUrl: string
): Promise<string | null> {
  if (isDemoModeActive()) return null;
  if (!catchId || !remoteUrl || !remoteUrl.startsWith('http')) return null;
  if (typeof window === 'undefined' || !navigator.onLine) return null;
  if (failedRemoteCacheUrls.has(remoteUrl)) return null;

  const existingInFlight = inFlightRemoteCacheUrls.get(remoteUrl);
  if (existingInFlight) {
    return existingInFlight;
  }

  const run = (async (): Promise<string | null> => {
    try {
      const existing = await getStoredPhotoFromIndexedDB(catchId);
      if (
        existing?.blob &&
        existing.permanentUrl === remoteUrl &&
        !(await isPoisonedPhotoBlob(existing.blob))
      ) {
        return URL.createObjectURL(existing.blob);
      }

      const fetchUrl = getSameOriginPhotoFetchUrl(remoteUrl);
      const res = await fetch(fetchUrl, { cache: 'no-store' });
      if (!res.ok) {
        failedRemoteCacheUrls.add(remoteUrl);
        return null;
      }
      if (res.url && res.url.includes('/icon-192.png')) {
        failedRemoteCacheUrls.add(remoteUrl);
        return null;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) {
        failedRemoteCacheUrls.add(remoteUrl);
        return null;
      }

      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        failedRemoteCacheUrls.add(remoteUrl);
        return null;
      }
      if (await isPoisonedPhotoBlob(blob)) {
        failedRemoteCacheUrls.add(remoteUrl);
        return null;
      }

      const db = await getIndexedDB();
      const photoId = `photo-${catchId}`;
      const photoRecord: StoredPhotoRecord = {
        id: photoId,
        catchId,
        blob,
        mimeType: blob.type || 'image/jpeg',
        sizeBytes: blob.size,
        createdAt: Date.now(),
        isSynced: true,
        permanentUrl: remoteUrl,
      };

      await new Promise<void>((resolve) => {
        const tx = db.transaction([STORES.PHOTOS], 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.objectStore(STORES.PHOTOS).put(photoRecord);
      });

      return URL.createObjectURL(blob);
    } catch {
      failedRemoteCacheUrls.add(remoteUrl);
      return null;
    } finally {
      inFlightRemoteCacheUrls.delete(remoteUrl);
    }
  })();

  inFlightRemoteCacheUrls.set(remoteUrl, run);
  return run;
}
