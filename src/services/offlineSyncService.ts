import { CatchLog, SyncStatusInfo, StoredPhotoRecord } from '../types';
import {
  getUnsyncedCatchesFromIndexedDB,
  loadCatchesFromIndexedDB,
  markCatchAsSyncedInIndexedDB,
  getStoredPhotoFromIndexedDB,
  saveCatchToIndexedDB,
  saveAllCatchesToIndexedDB,
  deleteCatchFromIndexedDB,
  cacheRemotePhotoToIndexedDB,
  hydrateCatchesWithStoredPhotos,
  purgePoisonedPhotosFromIndexedDB,
  isPoisonedPhotoBlob,
} from '../utils/indexedDb';
import {
  auth,
  uploadCatchToFirestore,
  fetchCatchesFromFirestoreWithMeta,
  subscribeToUserCatches,
  deleteCatchFromFirestore,
  uploadCatchPhotoToStorage,
  getCatchPhotoUrlFromStorage,
  deleteCatchPhotoFromStorage,
  isFirestoreQuotaExhausted,
  markFirestoreQuotaExhausted,
  disableFirestoreNetwork,
  enableFirestoreNetwork,
} from './firebase';
import { User, onAuthStateChanged } from 'firebase/auth';
import { compressForCloudSync } from '../utils/imageCompressor';

type SyncListener = (status: SyncStatusInfo) => void;
type CatchesUpdateListener = (updatedCatches: CatchLog[]) => void;
type AuthUserListener = (user: User | null) => void;

export interface SyncDetailedProgress {
  isSyncing: boolean;
  stage: 'idle' | 'uploading' | 'downloading' | 'complete' | 'error';
  current: number;
  total: number;
  species: string;
  pushedCount: number;
  failedCount: number;
  message: string;
}

type DetailedProgressListener = (prog: SyncDetailedProgress) => void;

class OfflineSyncService {
  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private isSyncing: boolean = false;
  private lastSyncedAt: number | null = null;
  private currentUser: User | null = null;
  private listeners: Set<SyncListener> = new Set();
  private catchesListeners: Set<CatchesUpdateListener> = new Set();
  private authListeners: Set<AuthUserListener> = new Set();
  private progressListeners: Set<DetailedProgressListener> = new Set();
  private lastDetailedProgress: SyncDetailedProgress = {
    isSyncing: false,
    stage: 'idle',
    current: 0,
    total: 0,
    species: '',
    pushedCount: 0,
    failedCount: 0,
    message: '',
  };
  private firestoreUnsubscribe: (() => void) | null = null;
  private photoStorageBackend: 'firebase_storage' | 'firestore_inline' | 'unknown' = 'unknown';
  private probedMissingStorageIds: Set<string> = new Set();

  public getPhotoStorageBackend(): 'firebase_storage' | 'firestore_inline' | 'unknown' {
    return this.photoStorageBackend;
  }

  private getUpdatedAtMs(catchLog: CatchLog): number {
    if (typeof catchLog.updatedAt === 'number' && !isNaN(catchLog.updatedAt)) {
      return catchLog.updatedAt;
    }
    if (typeof catchLog.updatedAt === 'string' && catchLog.updatedAt.trim()) {
      const parsed = Date.parse(catchLog.updatedAt);
      if (!isNaN(parsed)) return parsed;
    }
    if (typeof catchLog.syncedAt === 'number' && !isNaN(catchLog.syncedAt)) {
      return catchLog.syncedAt;
    }
    return typeof catchLog.timestamp === 'number' ? catchLog.timestamp : 0;
  }

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline = true;
        this.notifyStatus();
        // Only trigger sync on reconnect if not quota exhausted
        if (!isFirestoreQuotaExhausted()) {
          this.triggerSync();
        }
      });

      window.addEventListener('offline', () => {
        this.isOnline = false;
        this.notifyStatus();
      });

      // Listen to Firebase Auth state (skip when Firebase config is absent)
      if (auth) {
        onAuthStateChanged(auth, async (user) => {
          this.currentUser = user;
          this.authListeners.forEach((fn) => {
            try {
              fn(user);
            } catch (e) {
              console.error('Error in auth listener:', e);
            }
          });

        // Detach previous firestore listener if user changed
        if (this.firestoreUnsubscribe) {
          this.firestoreUnsubscribe();
          this.firestoreUnsubscribe = null;
        }
        this.probedMissingStorageIds.clear();

        if (user) {
          // If Firestore quota is exhausted, do not attempt cloud writes; keep app safely offline
          if (isFirestoreQuotaExhausted()) {
            this.notifyStatus();
            return;
          }

          // Immediately perform two-way reconciliation:
          // 1. Upload local unsynced catches to Firestore
          // 2. Download cloud catches from Firestore and merge
          await this.syncWithCloudNow();

          // Attach real-time Firestore listener for live updates across devices
          this.firestoreUnsubscribe = subscribeToUserCatches(
            user.uid,
            async (cloudCatches, meta) => {
              if (cloudCatches) {
                const isAuthoritative = Boolean(
                  !meta?.fromCache && this.isOnline && !isFirestoreQuotaExhausted()
                );
                await this.mergeCloudCatchesIntoLocal(cloudCatches, {
                  pruneDeletedSynced: isAuthoritative,
                });
              }
            },
            (err) => {
              console.warn('Real-time cloud subscription error:', err);
            }
          );
        } else {
          this.notifyStatus();
        }
        });
      }
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    // Emit immediate current state
    this.getSyncStatus().then((status) => listener(status));
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeCatchesUpdate(listener: CatchesUpdateListener): () => void {
    this.catchesListeners.add(listener);
    return () => {
      this.catchesListeners.delete(listener);
    };
  }

  public subscribeAuthUser(listener: AuthUserListener): () => void {
    this.authListeners.add(listener);
    listener(this.currentUser);
    return () => {
      this.authListeners.delete(listener);
    };
  }

  public subscribeDetailedProgress(listener: DetailedProgressListener): () => void {
    this.progressListeners.add(listener);
    listener(this.lastDetailedProgress);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  public notifyDetailedProgress(prog: SyncDetailedProgress): void {
    this.lastDetailedProgress = prog;
    this.progressListeners.forEach((fn) => {
      try {
        fn(prog);
      } catch (err) {
        console.error('Error in progress listener:', err);
      }
    });
  }

  public getCurrentUser(): User | null {
    return this.currentUser;
  }

  public async getSyncStatus(): Promise<SyncStatusInfo> {
    try {
      const unsynced = await getUnsyncedCatchesFromIndexedDB();
      const all = await loadCatchesFromIndexedDB();
      const unsyncedCount = unsynced.length;

      let state: SyncStatusInfo['state'] = 'synced';
      if (this.isSyncing) {
        state = 'syncing';
      } else if (!this.isOnline || unsyncedCount > 0) {
        state = 'offline_pending';
      }

      return {
        state,
        isOnline: this.isOnline,
        unsyncedCount,
        totalCount: all.length,
        lastSyncedAt: this.lastSyncedAt,
        isSyncing: this.isSyncing,
      };
    } catch {
      return {
        state: this.isOnline ? 'synced' : 'offline_pending',
        isOnline: this.isOnline,
        unsyncedCount: 0,
        totalCount: 0,
        lastSyncedAt: this.lastSyncedAt,
        isSyncing: this.isSyncing,
      };
    }
  }

  public async notifyStatus(): Promise<void> {
    const status = await this.getSyncStatus();
    this.listeners.forEach((listener) => {
      try {
        listener(status);
      } catch (err) {
        console.error('Error in sync status listener:', err);
      }
    });
  }

  /**
   * Reconcile Cloud Firestore catches into local IndexedDB and React state.
   * - Timestamp-safe: never lets an older cloud copy overwrite a newer local edit.
   * - Delete-safe: when given an authoritative online cloud snapshot, prunes local catches
   *   that were previously cloud-synced (isSynced === true) and deleted on another device,
   *   while strictly protecting unsynced (isSynced === false) local/offline catches.
   */
  public async mergeCloudCatchesIntoLocal(
    cloudCatches: CatchLog[],
    options?: { pruneDeletedSynced?: boolean }
  ): Promise<CatchLog[]> {
    try {
      // First purge any poisoned app-logo fallback blobs from IndexedDB so real cloud URLs take effect
      const purgedCount = await purgePoisonedPhotosFromIndexedDB();

      const localCatches = await loadCatchesFromIndexedDB();
      const localMap = new Map<string, CatchLog>(localCatches.map((c) => [c.id, c]));

      let hasNewData = purgedCount > 0;
      const catchesToRecoverFromStorage: CatchLog[] = [];
      const diagCounts = { storage: 0, inlineData: 0, legacyUploads: 0, empty: 0 };

      for (const cloudCatch of cloudCatches) {
        let photoUrlToUse = cloudCatch.photoUrl || '';
        const existingLocalPhoto = await getStoredPhotoFromIndexedDB(cloudCatch.id);
        const hasValidLocalBlob =
          Boolean(existingLocalPhoto?.blob) && !(await isPoisonedPhotoBlob(existingLocalPhoto?.blob));

        // Diagnostic breakdown of cloud photo URLs
        if (photoUrlToUse.startsWith('https://')) {
          diagCounts.storage++;
        } else if (photoUrlToUse.startsWith('data:image/')) {
          diagCounts.inlineData++;
        } else if (photoUrlToUse.startsWith('/uploads/')) {
          diagCounts.legacyUploads++;
        } else {
          diagCounts.empty++;
        }

        const hasPhotoEvidence = Boolean(
          cloudCatch.photoBlobId ||
            (typeof cloudCatch.photoSizeBytes === 'number' && cloudCatch.photoSizeBytes > 0)
        );

        // If cloud catch contains a data:image base64 photo, cache its Blob in local IndexedDB
        if (photoUrlToUse.startsWith('data:image/')) {
          if (!hasValidLocalBlob) {
            try {
              const res = await fetch(photoUrlToUse);
              const blob = await res.blob();
              if (!(await isPoisonedPhotoBlob(blob))) {
                await saveCatchToIndexedDB(cloudCatch, blob);
              }
            } catch {}
          }
        } else if (photoUrlToUse.startsWith('https://')) {
          // Permanent Firebase Cloud Storage URL: cache Blob locally in background so it works offline later
          if (!hasValidLocalBlob || existingLocalPhoto?.permanentUrl !== photoUrlToUse) {
            cacheRemotePhotoToIndexedDB(cloudCatch.id, photoUrlToUse).catch(() => {});
          }
        } else if (photoUrlToUse.startsWith('blob:') || photoUrlToUse.startsWith('/uploads/')) {
          // Ephemeral /uploads/ or another device's blob: URL will not exist after container restart or on another origin
          if (!hasValidLocalBlob) {
            photoUrlToUse = '';
            if (!this.probedMissingStorageIds.has(cloudCatch.id)) {
              catchesToRecoverFromStorage.push(cloudCatch);
            }
          }
        } else if (!photoUrlToUse && !hasValidLocalBlob && hasPhotoEvidence) {
          // Only probe Cloud Storage when metadata shows a photo existed (never spam 404s for photo-less catches)
          if (!this.probedMissingStorageIds.has(cloudCatch.id)) {
            catchesToRecoverFromStorage.push(cloudCatch);
          }
        }

        const isPermanentUrl = (url?: string) =>
          Boolean(url && (url.startsWith('https://') || url.startsWith('data:image/')));

        const existing = localMap.get(cloudCatch.id);
        if (!existing) {
          localMap.set(cloudCatch.id, {
            ...cloudCatch,
            photoUrl: photoUrlToUse,
            isSynced: true,
            syncedAt: Date.now(),
          });
          hasNewData = true;
        } else {
          // If the local catch has pending unsynced changes (e.g. freshly replaced photo or unpushed edit),
          // do NOT let the stale cloud copy overwrite it!
          if (existing.isSynced === false) {
            continue;
          }

          // Timestamp-safe merge: never let an older cloud copy overwrite a newer local edit
          const localUpdatedMs = this.getUpdatedAtMs(existing);
          const cloudUpdatedMs = this.getUpdatedAtMs(cloudCatch);
          if (existing.updatedAt !== undefined && localUpdatedMs > cloudUpdatedMs + 1000) {
            continue;
          }

          // Prefer permanent cloud URL (https:// or data:image/) for durable storage;
          // never let a dead /uploads/... or stale blob: URL shadow a valid cloud photo!
          let durablePhotoUrl = '';
          if (isPermanentUrl(photoUrlToUse)) {
            durablePhotoUrl = photoUrlToUse;
          } else if (isPermanentUrl(existing.photoUrl)) {
            durablePhotoUrl = existing.photoUrl!;
          } else if (existingLocalPhoto?.permanentUrl && isPermanentUrl(existingLocalPhoto.permanentUrl)) {
            durablePhotoUrl = existingLocalPhoto.permanentUrl;
          } else {
            durablePhotoUrl = photoUrlToUse || (existing.photoUrl?.startsWith('/uploads/') ? '' : existing.photoUrl || '');
          }

          localMap.set(cloudCatch.id, {
            ...existing,
            ...cloudCatch,
            photoBlobId: existing.photoBlobId || cloudCatch.photoBlobId || existingLocalPhoto?.id,
            photoUrl: durablePhotoUrl,
            photoRotation: existing.photoRotation !== undefined ? existing.photoRotation : cloudCatch.photoRotation,
            isSynced: true,
            syncedAt: existing.syncedAt ?? Date.now(),
          });
          hasNewData = true;
        }
      }

      // Cross-device delete sync: prune previously synced local ghosts absent from an authoritative cloud snapshot.
      // Unsynced local catches (isSynced === false) are NEVER pruned so offline river logs stay 100% protected.
      if (options?.pruneDeletedSynced && this.isOnline && !isFirestoreQuotaExhausted()) {
        const cloudIds = new Set(cloudCatches.map((c) => c.id));
        const deletedIds: string[] = [];

        for (const localCatch of localCatches) {
          if (!cloudIds.has(localCatch.id) && localCatch.isSynced === true) {
            localMap.delete(localCatch.id);
            deletedIds.push(localCatch.id);
          }
        }

        if (deletedIds.length > 0) {
          for (const delId of deletedIds) {
            await deleteCatchFromIndexedDB(delId).catch(() => {});
          }
          hasNewData = true;
          console.info(
            `[CloudSync] Pruned ${deletedIds.length} catch(es) deleted on another device.`
          );
        }
      }

      if (cloudCatches.length > 0) {
        console.info(
          `[CloudSync] Loaded ${cloudCatches.length} catches — Photos: ${diagCounts.storage} Firebase Storage, ${diagCounts.inlineData} inline, ${diagCounts.legacyUploads} legacy /uploads, ${diagCounts.empty} none.`
        );
      }

      const merged = Array.from(localMap.values()).sort(
        (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
      );

      if (hasNewData) {
        await saveAllCatchesToIndexedDB(merged);
        const hydrated = await hydrateCatchesWithStoredPhotos(merged);

        this.catchesListeners.forEach((fn) => {
          try {
            fn(hydrated);
          } catch (e) {
            console.error('Error updating catches listeners:', e);
          }
        });

        this.notifyStatus().catch(() => {});

        // In background, attempt to recover any missing or legacy /uploads/ photos from Firebase Cloud Storage
        if (this.currentUser && this.isOnline && catchesToRecoverFromStorage.length > 0) {
          this.recoverMissingPhotosFromStorage(this.currentUser.uid, catchesToRecoverFromStorage).catch(
            () => {}
          );
        }

        return hydrated;
      }

      if (this.currentUser && this.isOnline && catchesToRecoverFromStorage.length > 0) {
        this.recoverMissingPhotosFromStorage(this.currentUser.uid, catchesToRecoverFromStorage).catch(
          () => {}
        );
      }

      return merged;
    } catch (err) {
      console.error('Error merging cloud catches:', err);
      return [];
    }
  }

  /**
   * Background recovery pass: checks Firebase Cloud Storage at users/{uid}/catches/{catchId}.jpg
   * once per session for catches whose Firestore photoUrl points to a wiped ephemeral /uploads/ path
   * or whose metadata indicates a missing photo.
   */
  private async recoverMissingPhotosFromStorage(
    userId: string,
    candidates: CatchLog[]
  ): Promise<void> {
    let recoveredAny = false;

    for (const c of candidates) {
      if (this.probedMissingStorageIds.has(c.id)) continue;
      this.probedMissingStorageIds.add(c.id);

      try {
        const storageUrl = await getCatchPhotoUrlFromStorage(userId, c.id);
        if (storageUrl) {
          await markCatchAsSyncedInIndexedDB(c.id, storageUrl);
          cacheRemotePhotoToIndexedDB(c.id, storageUrl).catch(() => {});
          if (!isFirestoreQuotaExhausted()) {
            uploadCatchToFirestore(userId, { ...c, photoUrl: storageUrl }).catch(() => {});
          }
          recoveredAny = true;
        }
      } catch {
        // ignore missing objects
      }
    }

    if (recoveredAny) {
      const refreshed = await loadCatchesFromIndexedDB();
      this.catchesListeners.forEach((fn) => {
        try {
          fn(refreshed);
        } catch (e) {
          console.error('Error updating catches listeners after storage recovery:', e);
        }
      });
    }
  }

  /**
   * Two-Way Cloud Sync:
   * 1. Push all local un-synced catches to Firestore
   * 2. Pull all cloud catches from Firestore to local
   */
  public async syncWithCloudNow(forceAll: boolean = false): Promise<{
    success: boolean;
    pushedCount: number;
    pulledCount: number;
    error?: string;
  }> {
    if (!this.currentUser) {
      // If not logged in, trigger regular offline sync
      const res = await this.triggerSync();
      return { success: res.success, pushedCount: res.syncedCount, pulledCount: 0 };
    }

    if (!this.isOnline) {
      return { success: false, pushedCount: 0, pulledCount: 0, error: 'Offline' };
    }

    // Circuit breaker: If Google Cloud daily write quota is exhausted, operate safely in 100% offline mode
    if (isFirestoreQuotaExhausted()) {
      this.isSyncing = false;
      this.notifyStatus();
      this.notifyDetailedProgress({
        isSyncing: false,
        stage: 'idle',
        current: 0,
        total: 0,
        species: '',
        pushedCount: 0,
        failedCount: 0,
        message: 'Cloud Sync Paused: Daily free quota limit reached (resets daily at midnight PT). Local catches remain 100% saved offline.',
      });
      return {
        success: false,
        pushedCount: 0,
        pulledCount: 0,
        error: 'Cloud Sync Paused: Daily free write quota reached (resets at midnight PT). Catches are safely stored offline on this device.',
      };
    }

    this.isSyncing = true;
    this.notifyStatus();

    try {
      const userId = this.currentUser.uid;

      // 1. Get catches that actually need uploading
      const localCatches = await loadCatchesFromIndexedDB();
      const catchesToPush = forceAll
        ? localCatches
        : localCatches.filter(
            (c) => !c.isSynced || typeof c.syncedAt !== 'number'
          );

      let pushedCount = 0;
      const failedErrors: string[] = [];

      if (catchesToPush.length === 0) {
        this.notifyDetailedProgress({
          isSyncing: true,
          stage: 'downloading',
          current: 0,
          total: 0,
          species: '',
          pushedCount: 0,
          failedCount: 0,
          message: 'Local catches up to date. Fetching latest cloud catches...',
        });
      }

      for (let i = 0; i < catchesToPush.length; i++) {
        const catchLog = catchesToPush[i];
        let permanentPhotoUrl = catchLog.photoUrl;

        this.notifyDetailedProgress({
          isSyncing: true,
          stage: 'uploading',
          current: i + 1,
          total: catchesToPush.length,
          species: catchLog.species || 'Catfish',
          pushedCount,
          failedCount: failedErrors.length,
          message: `Syncing catch ${i + 1} of ${catchesToPush.length}: ${catchLog.species || 'Catfish'}...`,
        });

        // Upload photo to Firebase Cloud Storage (permanent GCS bucket) when available,
        // with automatic fallback to compressed inline data URL if Storage isn't enabled yet.
        try {
          const photoRecord = await getStoredPhotoFromIndexedDB(catchLog.id);
          const alreadyPermanentUrl =
            photoRecord?.isSynced &&
            photoRecord.permanentUrl &&
            photoRecord.permanentUrl.startsWith('https://');

          if (alreadyPermanentUrl && photoRecord?.permanentUrl) {
            permanentPhotoUrl = photoRecord.permanentUrl;
            this.photoStorageBackend = 'firebase_storage';
          } else {
            let blobToUpload: Blob | null = photoRecord?.blob ?? null;

            if (
              !blobToUpload &&
              catchLog.photoUrl &&
              (catchLog.photoUrl.startsWith('data:image/') || catchLog.photoUrl.startsWith('blob:'))
            ) {
              try {
                const res = await fetch(catchLog.photoUrl);
                blobToUpload = await res.blob();
              } catch {
                // ignore
              }
            }

            if (blobToUpload && blobToUpload.size > 0 && !(await isPoisonedPhotoBlob(blobToUpload))) {
              try {
                const downloadUrl = await uploadCatchPhotoToStorage(userId, catchLog.id, blobToUpload);
                permanentPhotoUrl = downloadUrl;
                this.photoStorageBackend = 'firebase_storage';
              } catch (storageErr: any) {
                // Firebase Storage not enabled yet or temporarily unavailable — gracefully fall back
                console.warn(
                  `Firebase Cloud Storage unavailable for ${catchLog.id} (falling back to inline Firestore sync):`,
                  storageErr?.code || storageErr?.message || storageErr
                );
                this.photoStorageBackend = 'firestore_inline';
                const cloudDataUrl = await compressForCloudSync(blobToUpload);
                if (cloudDataUrl) {
                  permanentPhotoUrl = cloudDataUrl;
                }
              }
            }
          }
        } catch (photoErr) {
          console.warn(`Photo cloud sync skipped for ${catchLog.id}:`, photoErr);
        }

        // Never persist ephemeral blob: URLs to Firestore — and NEVER wipe an existing cloud photo
        // if a local blob couldn't be resolved (leave photoUrl undefined so Firestore merge keeps it).
        let photoUrlForFirestore: string | undefined = permanentPhotoUrl;
        if (photoUrlForFirestore && photoUrlForFirestore.startsWith('blob:')) {
          const existingPhotoRec = await getStoredPhotoFromIndexedDB(catchLog.id).catch(() => null);
          if (
            existingPhotoRec?.permanentUrl &&
            (existingPhotoRec.permanentUrl.startsWith('https://') ||
              existingPhotoRec.permanentUrl.startsWith('data:image/'))
          ) {
            photoUrlForFirestore = existingPhotoRec.permanentUrl;
          } else {
            photoUrlForFirestore = undefined;
          }
        }

        try {
          const preparedCatch: CatchLog = {
            ...catchLog,
            photoUrl: photoUrlForFirestore,
            isSynced: true,
            syncedAt: Date.now(),
            updatedAt: catchLog.updatedAt || new Date().toISOString(),
          };

          // Upload catch document to Firestore under users/{userId}/catches/{catchId}
          await uploadCatchToFirestore(userId, preparedCatch);
          await markCatchAsSyncedInIndexedDB(catchLog.id, photoUrlForFirestore);
          pushedCount++;
        } catch (uploadErr: any) {
          const errString = uploadErr?.message || String(uploadErr);
          console.warn(`Failed to push catch ${catchLog.id} (${catchLog.species}) to Firestore:`, uploadErr);
          
          if (
            errString.includes('resource-exhausted') ||
            errString.includes('Quota limit exceeded') ||
            isFirestoreQuotaExhausted()
          ) {
            markFirestoreQuotaExhausted();
            disableFirestoreNetwork().catch(() => {});
            failedErrors.push('Firebase daily free write quota limit reached (resets daily at midnight PT). Local catches remain 100% saved offline.');
            // Stop attempting further writes today to prevent repeated errors
            break;
          } else {
            failedErrors.push(`${catchLog.species}: ${errString}`);
          }
        }
      }

      // 2. Fetch all cloud catches from Firestore
      this.notifyDetailedProgress({
        isSyncing: true,
        stage: 'downloading',
        current: localCatches.length,
        total: localCatches.length,
        species: '',
        pushedCount,
        failedCount: failedErrors.length,
        message: 'Synchronizing latest cloud catches to this device...',
      });

      const { catches: cloudCatches, authoritative } = await fetchCatchesFromFirestoreWithMeta(userId);
      await this.mergeCloudCatchesIntoLocal(cloudCatches, {
        pruneDeletedSynced: authoritative && this.isOnline && !isFirestoreQuotaExhausted(),
      });

      this.lastSyncedAt = Date.now();
      this.isSyncing = false;
      this.notifyStatus();

      const finalMessage = failedErrors.length > 0
        ? `Uploaded ${pushedCount} of ${localCatches.length} catches (${failedErrors.length} failed). Pulled ${cloudCatches.length} cloud records.`
        : `Successfully synced all ${pushedCount} catches with Google Cloud!`;

      this.notifyDetailedProgress({
        isSyncing: false,
        stage: failedErrors.length > 0 ? 'error' : 'complete',
        current: localCatches.length,
        total: localCatches.length,
        species: '',
        pushedCount,
        failedCount: failedErrors.length,
        message: finalMessage,
      });

      return {
        success: failedErrors.length === 0,
        pushedCount,
        pulledCount: cloudCatches.length,
        error: failedErrors.length > 0 ? failedErrors.join('; ') : undefined,
      };
    } catch (err: any) {
      console.error('Cloud sync failed:', err);
      this.isSyncing = false;
      this.notifyStatus();
      this.notifyDetailedProgress({
        isSyncing: false,
        stage: 'error',
        current: 0,
        total: 0,
        species: '',
        pushedCount: 0,
        failedCount: 1,
        message: err.message || 'Cloud sync failed',
      });
      return {
        success: false,
        pushedCount: 0,
        pulledCount: 0,
        error: err.message || 'Cloud sync failed',
      };
    }
  }

  /**
   * Run background sync for all unsynced catches and attached photos
   */
  public async triggerSync(): Promise<{ success: boolean; syncedCount: number }> {
    if (this.isSyncing) {
      return { success: false, syncedCount: 0 };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.isOnline = false;
      this.notifyStatus();
      return { success: false, syncedCount: 0 };
    }

    if (this.currentUser) {
      const res = await this.syncWithCloudNow();
      return { success: res.success, syncedCount: res.pushedCount };
    }

    this.isSyncing = true;
    this.notifyStatus();

    try {
      const unsyncedCatches = await getUnsyncedCatchesFromIndexedDB();

      if (unsyncedCatches.length === 0) {
        this.isSyncing = false;
        this.notifyStatus();
        return { success: true, syncedCount: 0 };
      }

      let totalSynced = 0;
      const catchesToPush: CatchLog[] = [];

      for (const catchLog of unsyncedCatches) {
        let permanentPhotoUrl = catchLog.photoUrl;
        let photoUploadFailed = false;

        // Check if there is an unsynced photo blob or base64 data to upload
        try {
          const photoRecord = await getStoredPhotoFromIndexedDB(catchLog.id);
          const hasLocalPhotoData = Boolean(
            photoRecord?.blob ||
            (catchLog.photoUrl && (catchLog.photoUrl.startsWith('data:image/') || catchLog.photoUrl.startsWith('blob:')))
          );

          const needsPhotoUpload =
            hasLocalPhotoData &&
            (!photoRecord?.isSynced || !permanentPhotoUrl?.startsWith('/uploads/'));

          if (needsPhotoUpload) {
            let photoDataToUpload: string | null = null;

            if (catchLog.photoUrl && catchLog.photoUrl.startsWith('data:image/')) {
              photoDataToUpload = catchLog.photoUrl;
            } else if (photoRecord?.blob) {
              photoDataToUpload = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                const timer = setTimeout(() => reject(new Error('FileReader timeout')), 10000);
                reader.onloadend = () => {
                  clearTimeout(timer);
                  resolve(reader.result as string);
                };
                reader.onerror = (err) => {
                  clearTimeout(timer);
                  reject(err);
                };
                reader.readAsDataURL(photoRecord.blob);
              });
            }

            if (photoDataToUpload) {
              const photoRes = await fetch('/api/upload-photo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  photoData: photoDataToUpload,
                  catchId: catchLog.id,
                  fileName: `catch_${catchLog.id}.jpg`,
                }),
              });

              if (photoRes.ok) {
                const photoResult = await photoRes.json();
                if (photoResult.success && photoResult.photoUrl) {
                  permanentPhotoUrl = photoResult.photoUrl;
                } else {
                  photoUploadFailed = true;
                }
              } else {
                photoUploadFailed = true;
              }
            } else {
              photoUploadFailed = true;
            }
          }
        } catch (photoErr) {
          console.warn(`Could not upload photo for catch ${catchLog.id}, queuing for retry:`, photoErr);
          photoUploadFailed = true;
        }

        const isCatchReadyForSynced = !photoUploadFailed;

        const preparedCatch: CatchLog = {
          ...catchLog,
          photoUrl: permanentPhotoUrl,
          isSynced: isCatchReadyForSynced,
          syncedAt: isCatchReadyForSynced ? Date.now() : undefined,
          syncError: photoUploadFailed ? 'Photo upload queued for retry' : undefined,
        };

        catchesToPush.push(preparedCatch);
      }

      // Push to server endpoint as fallback
      if (catchesToPush.length > 0) {
        const syncRes = await fetch('/api/sync-catches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ catches: catchesToPush }),
        });

        if (syncRes.ok) {
          const syncResult = await syncRes.json();
          if (syncResult.success) {
            for (const c of catchesToPush) {
              if (c.isSynced) {
                await markCatchAsSyncedInIndexedDB(c.id, c.photoUrl);
              } else {
                await saveCatchToIndexedDB(c);
              }
            }
            totalSynced = catchesToPush.filter((c) => c.isSynced).length;
            this.lastSyncedAt = Date.now();
          }
        }
      }

      const allUpdated = await loadCatchesFromIndexedDB();

      this.catchesListeners.forEach((fn) => {
        try {
          fn(allUpdated);
        } catch (err) {
          console.error('Error notifying catches listeners:', err);
        }
      });

      this.isSyncing = false;
      this.notifyStatus();

      return { success: true, syncedCount: totalSynced };
    } catch (err) {
      console.error('Background sync failed:', err);
      this.isSyncing = false;
      this.notifyStatus();
      return { success: false, syncedCount: 0 };
    }
  }

  public async repairLocalCatches(): Promise<{
    success: boolean;
    repairedCount: number;
    totalPhotosFound: number;
  }> {
    try {
      await purgePoisonedPhotosFromIndexedDB();
      const { repairAndResyncLocalCatches } = await import('../utils/indexedDb');

      const result = await repairAndResyncLocalCatches();

      this.catchesListeners.forEach((fn) => {
        try {
          fn(result.catches);
        } catch (err) {
          console.error('Error notifying catches listeners during repair:', err);
        }
      });

      await this.notifyStatus();

      if (this.isOnline && !isFirestoreQuotaExhausted()) {
        await this.triggerSync();
      }

      return {
        success: true,
        repairedCount: result.repairedCount,
        totalPhotosFound: result.totalPhotosFound,
      };
    } catch (err) {
      console.error('Failed to repair local catches:', err);
      return { success: false, repairedCount: 0, totalPhotosFound: 0 };
    }
  }

  public async saveCatchOfflineFirst(
    catchLog: CatchLog,
    photoBlob?: Blob | null
  ): Promise<CatchLog> {
    const isOnlineNow = typeof navigator !== 'undefined' && navigator.onLine;

    const preparedLog: CatchLog = {
      ...catchLog,
      isSynced: false,
      updatedAt: catchLog.updatedAt || new Date().toISOString(),
    };

    // 1. Save immediately to IndexedDB (offline-first instant write)
    await saveCatchToIndexedDB(preparedLog, photoBlob);

    // 2. Notify sync status listeners
    this.notifyStatus();

    // 3. If online and cloud write quota is available, trigger background sync
    if (isOnlineNow && !isFirestoreQuotaExhausted()) {
      setTimeout(() => {
        this.triggerSync();
      }, 100);
    }

    return preparedLog;
  }

  public async deleteCatchPhotoFromCloud(catchId: string): Promise<void> {
    if (this.currentUser && !isFirestoreQuotaExhausted()) {
      await deleteCatchPhotoFromStorage(this.currentUser.uid, catchId).catch(() => {});
    }
  }

  public async deleteCatchEverywhere(catchId: string): Promise<void> {
    if (this.currentUser && !isFirestoreQuotaExhausted()) {
      await Promise.allSettled([
        deleteCatchFromFirestore(this.currentUser.uid, catchId).catch((err) => {
          console.warn('Could not delete catch from Firestore:', err);
        }),
        deleteCatchPhotoFromStorage(this.currentUser.uid, catchId).catch(() => {}),
      ]);
    }
  }

  public isCloudQuotaExhausted(): boolean {
    return isFirestoreQuotaExhausted();
  }

  public async retryCloudConnection(): Promise<void> {
    await enableFirestoreNetwork();
    if (this.currentUser) {
      await this.syncWithCloudNow();
    }
  }
}

export const offlineSyncService = new OfflineSyncService();
