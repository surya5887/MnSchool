import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

export type SyncDomain =
  | 'students'
  | 'studentsDelete'
  | 'staff'
  | 'staffDelete'
  | 'classes'
  | 'classesDelete'
  | 'transactions'
  | 'transactionsDelete'
  | 'settings'
  | 'transport'
  | 'timetables'
  | 'timetableStructures'
  | 'examMarks'
  | 'examSchedules'
  | 'questionPapers'
  | 'attendance'
  | 'library'
  | 'reportCardMeta';

export type SyncVersionsMap = Partial<Record<SyncDomain, number>>;

interface CacheRecord<T = unknown> {
  key: string;
  value: T;
  version: number;
  deleteVersion?: number;
  cachedAt: number;
  lastSyncAt?: number;
}

const DB_NAME = 'mn_public_school_erp_cache';
const DB_VERSION = 1;
const STORE_NAME = 'cache_entries';

// L1 fast in-memory cache + in-flight request deduplication
const memCache = new Map<string, CacheRecord<any>>();
const inFlightRequests = new Map<string, Promise<any>>();

// Check syncVersions at most once per 30 seconds across SPA navigations
const SYNC_VERSION_TTL_MS = 30_000;
const DEFAULT_MAX_STALE_MS = 12 * 60 * 60 * 1000; // 12 hours safety net

let cachedSyncVersions: SyncVersionsMap | null = null;
let cachedSyncVersionsAt = 0;
let lastKnownServerTimeMs = 0;
let cacheEpoch = 0;
let syncVersionsInFlight: Promise<SyncVersionsMap> | null = null;
let idbPromise: Promise<IDBDatabase | null> | null = null;

export const getServerClockMs = (): number => lastKnownServerTimeMs;

const openCacheDb = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;

  idbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        idbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        idbPromise = null;
        resolve(null);
      };
    } catch {
      idbPromise = null;
      resolve(null);
    }
  });
  return idbPromise;
};

const readIdbRecord = async <T>(key: string): Promise<CacheRecord<T> | null> => {
  const database = await openCacheDb();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as CacheRecord<T> | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

const writeIdbRecord = async <T>(record: CacheRecord<T>): Promise<void> => {
  const database = await openCacheDb();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

const deleteIdbRecord = async (key: string): Promise<void> => {
  const database = await openCacheDb();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

export const clearAllErpCache = async (): Promise<void> => {
  cacheEpoch++;
  memCache.clear();
  cachedSyncVersions = null;
  cachedSyncVersionsAt = 0;
  lastKnownServerTimeMs = 0;
  inFlightRequests.clear();
  const database = await openCacheDb();
  if (!database) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

export const getSyncVersions = async (forceRefresh = false): Promise<SyncVersionsMap> => {
  const now = Date.now();
  if (!forceRefresh && cachedSyncVersions && now - cachedSyncVersionsAt < SYNC_VERSION_TTL_MS) {
    return cachedSyncVersions;
  }
  if (syncVersionsInFlight && !forceRefresh) {
    return syncVersionsInFlight;
  }

  const promise = (async (): Promise<SyncVersionsMap> => {
    try {
      const snap = await getDoc(doc(db, 'schoolSettings', 'syncVersions'));
      const raw = snap.exists() ? (snap.data() as Record<string, any>) : {};
      const serverTs = raw?.lastServerTime;
      if (serverTs && typeof serverTs.toMillis === 'function') {
        lastKnownServerTimeMs = serverTs.toMillis();
      }
      const cleanVersions: SyncVersionsMap = {};
      for (const k of Object.keys(raw)) {
        if (k !== 'lastServerTime' && typeof raw[k] === 'number') {
          cleanVersions[k as SyncDomain] = raw[k];
        }
      }
      cachedSyncVersions = cleanVersions;
      cachedSyncVersionsAt = Date.now();
      return cachedSyncVersions;
    } catch (err) {
      // Offline / transient network error fallback to last known L1 map
      if (cachedSyncVersions) return cachedSyncVersions;
      console.warn('Could not fetch syncVersions:', err);
      return {};
    } finally {
      syncVersionsInFlight = null;
    }
  })();

  syncVersionsInFlight = promise;
  return promise;
};

export const bumpSyncVersion = async (...domains: SyncDomain[]): Promise<number> => {
  const now = Date.now();
  const patch: Record<string, any> = {};
  for (const domain of domains) {
    patch[domain] = now;
  }

  try {
    await setDoc(
      doc(db, 'schoolSettings', 'syncVersions'),
      { ...patch, lastServerTime: serverTimestamp() },
      { merge: true }
    );
    cachedSyncVersions = { ...(cachedSyncVersions || {}), ...(patch as SyncVersionsMap) };
    cachedSyncVersionsAt = now;
  } catch (err) {
    cachedSyncVersions = null;
    cachedSyncVersionsAt = 0;
    console.warn('Failed to bump Firestore syncVersions:', err);
  }
  return now;
};

export const getCacheEntry = async <T>(key: string): Promise<CacheRecord<T> | null> => {
  const l1 = memCache.get(key) as CacheRecord<T> | undefined;
  if (l1) return l1;
  const l2 = await readIdbRecord<T>(key);
  if (l2) {
    memCache.set(key, l2);
    return l2;
  }
  return null;
};

export const setCacheEntry = async <T>(
  key: string,
  value: T,
  version: number,
  options?: { deleteVersion?: number; lastSyncAt?: number }
): Promise<void> => {
  const record: CacheRecord<T> = {
    key,
    value,
    version,
    deleteVersion: options?.deleteVersion,
    cachedAt: Date.now(),
    lastSyncAt: options?.lastSyncAt,
  };
  memCache.set(key, record);
  await writeIdbRecord(record);
};

export const invalidateCacheKey = async (key: string): Promise<void> => {
  memCache.delete(key);
  await deleteIdbRecord(key);
};

export const invalidateCachePrefix = async (prefix: string): Promise<void> => {
  for (const k of Array.from(memCache.keys())) {
    if (k.startsWith(prefix)) memCache.delete(k);
  }
  const database = await openCacheDb();
  if (!database) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
            cursor.delete();
          }
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
};

export const cachedFetch = async <T>(
  cacheKey: string,
  domain: SyncDomain,
  fetcher: () => Promise<T>,
  options?: {
    forceRefresh?: boolean;
    maxStaleMs?: number;
    deleteDomain?: SyncDomain;
    skipEmptyArrayCache?: boolean;
  }
): Promise<T> => {
  const forceRefresh = options?.forceRefresh ?? false;
  const maxStaleMs = options?.maxStaleMs ?? DEFAULT_MAX_STALE_MS;

  if (!forceRefresh) {
    const versions = await getSyncVersions();
    const serverVer = versions[domain] ?? 0;
    const serverDelVer = options?.deleteDomain ? (versions[options.deleteDomain] ?? 0) : undefined;
    const existing = await getCacheEntry<T>(cacheKey);

    if (
      existing &&
      existing.version === serverVer &&
      (serverDelVer === undefined || existing.deleteVersion === serverDelVer) &&
      Date.now() - existing.cachedAt < maxStaleMs
    ) {
      return existing.value;
    }
  }

  const inflightKey = forceRefresh ? `${cacheKey}__force` : cacheKey;
  const inflight = inFlightRequests.get(inflightKey);
  if (inflight) return inflight as Promise<T>;

  const startEpoch = cacheEpoch;
  const promise = (async () => {
    try {
      const versions = await getSyncVersions(forceRefresh);
      const serverVer = versions[domain] ?? 0;
      const serverDelVer = options?.deleteDomain ? (versions[options.deleteDomain] ?? 0) : undefined;
      const result = await fetcher();
      const shouldCache =
        startEpoch === cacheEpoch &&
        !(options?.skipEmptyArrayCache && Array.isArray(result) && result.length === 0);
      if (shouldCache) {
        await setCacheEntry(cacheKey, result, serverVer, {
          deleteVersion: serverDelVer,
          lastSyncAt: Date.now(),
        });
      }
      return result;
    } finally {
      inFlightRequests.delete(inflightKey);
    }
  })();

  inFlightRequests.set(inflightKey, promise);
  return promise;
};

/**
 * Incremental Delta-Sync engine for large growing session collections (students, transactions).
 * - When cache version matches server: 0 Firestore collection reads.
 * - When writes occurred without deletes: fetches ONLY docs with updatedAt > lastSyncAt - 10s
 *   (single-field query = ZERO composite index needed) and merges into cached session list.
 * - When a delete occurred or cache is cold/expired: performs one clean session fetch.
 */
export const deltaSyncSessionList = async <
  T extends { id?: string; session?: string; updatedAt?: number }
>(params: {
  cacheKey: string;
  domain: SyncDomain;
  deleteDomain: SyncDomain;
  activeSession: string | null;
  fetchFullSession: () => Promise<T[]>;
  fetchUpdatedSince: (sinceMs: number) => Promise<T[]>;
  forceRefresh?: boolean;
  maxFullStaleMs?: number;
}): Promise<T[]> => {
  const {
    cacheKey,
    domain,
    deleteDomain,
    activeSession,
    fetchFullSession,
    fetchUpdatedSince,
    forceRefresh = false,
    maxFullStaleMs = 7 * 24 * 60 * 60 * 1000, // full resync safety cap: 7 days
  } = params;

  const versions = await getSyncVersions(forceRefresh);
  const serverVer = versions[domain] ?? 0;
  const serverDelVer = versions[deleteDomain] ?? 0;
  const existing = forceRefresh ? null : await getCacheEntry<T[]>(cacheKey);

  // Fast hit: versions & deleteVersion match!
  if (
    existing &&
    Array.isArray(existing.value) &&
    existing.version === serverVer &&
    existing.deleteVersion === serverDelVer &&
    Date.now() - existing.cachedAt < maxFullStaleMs
  ) {
    return existing.value;
  }

  // Deduplicate concurrent fetches for the same cacheKey
  const inflightKey = forceRefresh ? `${cacheKey}__delta_force` : `${cacheKey}__delta`;
  const inflight = inFlightRequests.get(inflightKey);
  if (inflight) return inflight as Promise<T[]>;

  const startEpoch = cacheEpoch;
  const promise = (async () => {
    try {
      const canDeltaSync =
        Boolean(existing) &&
        Array.isArray(existing?.value) &&
        existing!.deleteVersion === serverDelVer &&
        Boolean(existing!.lastSyncAt && existing!.lastSyncAt > 0) &&
        getServerClockMs() > 0 &&
        Date.now() - existing!.cachedAt < maxFullStaleMs;

      if (canDeltaSync && existing?.lastSyncAt) {
        try {
          const cursorMs = Math.max(0, existing.lastSyncAt - 30_000);
          const syncServerTime = getServerClockMs();
          const changedDocs = await fetchUpdatedSince(cursorMs);

          // Safety guard: if server version changed yet 0 changedDocs came back, fall back cleanly to full fetch
          if (changedDocs.length > 0) {
            const byId = new Map<string, T>();
            for (const item of existing.value) {
              if (item.id) byId.set(item.id, item);
            }
            let maxDocUpdatedAt = syncServerTime;
            for (const updated of changedDocs) {
              if (typeof updated.updatedAt === 'number' && updated.updatedAt > maxDocUpdatedAt) {
                maxDocUpdatedAt = updated.updatedAt;
              }
              if (!updated.id) continue;
              const matchesSession = !activeSession || updated.session === activeSession;
              if (matchesSession) {
                byId.set(updated.id, updated);
              } else {
                // Document was promoted/moved out of this session
                byId.delete(updated.id);
              }
            }
            const merged = Array.from(byId.values());
            if (startEpoch === cacheEpoch) {
              await setCacheEntry(cacheKey, merged, serverVer, {
                deleteVersion: serverDelVer,
                lastSyncAt: maxDocUpdatedAt,
              });
            }
            return merged;
          }
        } catch (deltaErr) {
          console.warn('Delta sync fallback to full session fetch:', deltaErr);
        }
      }

      // Full session fetch
      const fresh = await fetchFullSession();
      let syncCursor = getServerClockMs();
      for (const item of fresh) {
        if (typeof item.updatedAt === 'number' && item.updatedAt > syncCursor) {
          syncCursor = item.updatedAt;
        }
      }
      if (startEpoch === cacheEpoch) {
        await setCacheEntry(cacheKey, fresh, serverVer, {
          deleteVersion: serverDelVer,
          lastSyncAt: syncCursor,
        });
      }
      return fresh;
    } finally {
      inFlightRequests.delete(inflightKey);
    }
  })();

  inFlightRequests.set(inflightKey, promise);
  return promise;
};

export const patchCachedArray = async <T extends { id?: string }>(
  cacheKey: string,
  _domain: SyncDomain,
  newVersion: number,
  mutator: (current: T[]) => T[],
  deleteVersion?: number,
  options?: { expectedVersion?: number; expectedDeleteVersion?: number }
): Promise<void> => {
  const existing = await getCacheEntry<T[]>(cacheKey);
  if (!existing || !Array.isArray(existing.value)) return;
  if (
    (options?.expectedVersion !== undefined && existing.version !== options.expectedVersion) ||
    (options?.expectedDeleteVersion !== undefined &&
      (existing.deleteVersion ?? 0) !== options.expectedDeleteVersion)
  ) {
    await invalidateCacheKey(cacheKey);
    return;
  }
  const nextList = mutator([...existing.value]);
  await setCacheEntry(cacheKey, nextList, newVersion, {
    deleteVersion: deleteVersion ?? existing.deleteVersion,
    lastSyncAt: existing.lastSyncAt ?? 0,
  });
};
