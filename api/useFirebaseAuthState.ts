import { initAuthCreds, BufferJSON, proto } from '@whiskeysockets/baileys';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { dbNode as db } from './firebase-node.js';

const SHARDED_CATEGORIES = new Set(['session', 'sender-key', 'sender-key-memory']);
const SHARD_COUNT = 4;

const hashKeyId = (id: string): number => {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % SHARD_COUNT;
};

const getBundleDocName = (sessionId: string, category: string): string => {
  const safeCategory = category.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${sessionId}__bundle_${safeCategory}`;
};

const getBucketId = (sessionId: string, category: string, id: string): string => {
  const base = getBundleDocName(sessionId, category);
  if (SHARDED_CATEGORIES.has(category)) {
    return `${base}_${hashKeyId(id)}`;
  }
  return base;
};

const revivePayload = (raw: any) => {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'string') {
    return JSON.parse(raw, BufferJSON.reviver);
  }
  return JSON.parse(JSON.stringify(raw), BufferJSON.reviver);
};

export const useFirebaseAuthState = async (sessionId: string) => {
  const collectionName = 'whatsapp_auth';
  const prefix = `${sessionId}_`;
  const bundlePrefix = `${sessionId}__bundle_`;

  // In-memory store: category -> Map<id, value>
  const categoryStore = new Map<string, Map<string, any>>();
  let credsData: any = null;

  const dirtyBundles = new Set<string>(); // bundleDocId -> (category, bucketIds)
  const bundleMeta = new Map<string, { category: string; ids: Set<string> }>();
  const pendingWrites = new Set<Promise<void>>();
  const writeChains = new Map<string, Promise<void>>();
  const queuedBundles = new Set<string>();
  const legacyRefsToCleanup: DocumentReference[] = [];

  const getCategoryMap = (category: string): Map<string, any> => {
    let map = categoryStore.get(category);
    if (!map) {
      map = new Map<string, any>();
      categoryStore.set(category, map);
    }
    return map;
  };

  const track = (p: Promise<void>) => {
    pendingWrites.add(p);
    p.finally(() => {
      pendingWrites.delete(p);
    });
    return p;
  };

  const enqueueWrite = (docId: string, task: () => Promise<void>) => {
    const prev = writeChains.get(docId) || Promise.resolve();
    const next = prev.then(task, task).catch((err) => {
      console.error(`Failed WhatsApp Firestore write for ${docId}:`, err);
    });
    writeChains.set(docId, next);
    return track(next);
  };

  // Fetch only docs belonging to this sessionId via prefix range query
  try {
    const colRef = collection(db, collectionName);
    const q = query(
      colRef,
      where(documentId(), '>=', prefix),
      where(documentId(), '<', `${sessionId}` + '`') // ASCII '`' (96) follows '_' (95)
    );
    const snap = await getDocs(q);

    snap.forEach((d) => {
      const docId = d.id;
      const rawData = d.data()?.data;

      if (docId === `${sessionId}_creds`) {
        try {
          credsData = revivePayload(rawData);
        } catch {
          credsData = null;
        }
        return;
      }

      if (docId.startsWith(bundlePrefix)) {
        // Bundled category document (stored in single atomic JSON payload string)
        const dData = d.data();
        const docCategory = dData?.category as string | undefined;
        let rawItems: Record<string, any> | null = null;
        if (typeof dData?.payload === 'string') {
          try {
            rawItems = JSON.parse(dData.payload);
          } catch {
            rawItems = null;
          }
        } else if (dData?.items && typeof dData.items === 'object') {
          rawItems = dData.items;
        }
        if (docCategory && rawItems && typeof rawItems === 'object') {
          const catMap = getCategoryMap(docCategory);
          const idsSet = new Set<string>();
          for (const [k, v] of Object.entries(rawItems)) {
            try {
              const revived = revivePayload(v);
              if (revived !== null && revived !== undefined) {
                catMap.set(k, revived);
                idsSet.add(k);
              }
            } catch {
              // skip malformed item
            }
          }
          bundleMeta.set(docId, { category: docCategory, ids: idsSet });
        }
        return;
      }

      // Legacy single-key doc: `${sessionId}_${type}-${id}`
      if (docId.startsWith(prefix)) {
        const keyFull = docId.slice(prefix.length);
        const dashMatch = keyFull.match(
          /^(pre-key|session|sender-key|sender-key-memory|app-state-sync-key|app-state-sync-version|lid-mapping|device-list|tctoken)-(.+)$/
        );
        if (dashMatch) {
          const [, cat, id] = dashMatch;
          try {
            const revived = revivePayload(rawData);
            if (revived !== null && revived !== undefined) {
              getCategoryMap(cat).set(id, revived);
              const bId = getBucketId(sessionId, cat, id);
              dirtyBundles.add(bId);
              const meta = bundleMeta.get(bId) || { category: cat, ids: new Set<string>() };
              meta.ids.add(id);
              bundleMeta.set(bId, meta);
            }
            legacyRefsToCleanup.push(d.ref);
          } catch {
            // ignore corrupted legacy key
          }
        }
      }
    });
  } catch (err) {
    console.error('Failed to load WhatsApp auth state from Firestore:', err);
  }

  const persistBundle = (bundleDocId: string) => {
    const meta = bundleMeta.get(bundleDocId);
    if (!meta) return Promise.resolve();
    if (queuedBundles.has(bundleDocId)) {
      return writeChains.get(bundleDocId) || Promise.resolve();
    }
    queuedBundles.add(bundleDocId);

    return enqueueWrite(bundleDocId, async () => {
      queuedBundles.delete(bundleDocId);
      const currentMeta = bundleMeta.get(bundleDocId);
      if (!currentMeta) return;
      const { category, ids } = currentMeta;
      const catMap = getCategoryMap(category);
      const itemsObj: Record<string, string> = {};
      for (const id of ids) {
        if (catMap.has(id)) {
          itemsObj[id] = JSON.stringify(catMap.get(id), BufferJSON.replacer);
        }
      }
      const docRef = doc(db, collectionName, bundleDocId);
      if (Object.keys(itemsObj).length === 0) {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, {
          category,
          payload: JSON.stringify(itemsObj),
          updatedAt: Date.now(),
        });
      }
    });
  };

  // Auto-consolidate any old legacy fragmented docs into fast bundles cleanly once
  if (dirtyBundles.size > 0 && credsData?.me?.id) {
    track(
      Promise.allSettled(Array.from(dirtyBundles).map((bId) => persistBundle(bId))).then(async () => {
        for (let i = 0; i < legacyRefsToCleanup.length; i += 400) {
          const batch = writeBatch(db);
          legacyRefsToCleanup.slice(i, i + 400).forEach((ref) => batch.delete(ref));
          await batch.commit().catch(() => {});
        }
      })
    );
  }

  const creds = credsData || initAuthCreds();

  const saveCreds = () => {
    const docId = `${sessionId}_creds`;
    return enqueueWrite(docId, async () => {
      const serialized = JSON.parse(JSON.stringify(creds, BufferJSON.replacer));
      await setDoc(doc(db, collectionName, docId), { data: serialized, updatedAt: Date.now() });
    });
  };

  const flush = async () => {
    while (pendingWrites.size > 0) {
      await Promise.allSettled(Array.from(pendingWrites));
    }
  };

  const clearSession = async () => {
    await flush();
    categoryStore.clear();
    bundleMeta.clear();
    dirtyBundles.clear();
    try {
      const colRef = collection(db, collectionName);
      const q = query(
        colRef,
        where(documentId(), '>=', prefix),
        where(documentId(), '<', `${sessionId}` + '`')
      );
      const snap = await getDocs(q);
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) {
      console.error('Failed to clear WhatsApp session:', err);
    }
  };

  return {
    state: {
      creds,
      keys: {
        get: async (type: string, ids: string[]) => {
          const data: { [key: string]: any } = {};
          const catMap = categoryStore.get(type);
          if (!catMap) return data;
          for (const id of ids) {
            let value = catMap.get(id);
            if (type === 'app-state-sync-key' && value) {
              value = proto.Message.AppStateSyncKeyData.fromObject(value);
            }
            if (value !== null && value !== undefined) {
              data[id] = value;
            }
          }
          return data;
        },
        set: async (data: any) => {
          const touchedBundles = new Set<string>();
          for (const category in data) {
            const catMap = getCategoryMap(category);
            for (const id in data[category]) {
              const value = data[category][id];
              const bundleId = getBucketId(sessionId, category, id);
              let meta = bundleMeta.get(bundleId);
              if (!meta) {
                meta = { category, ids: new Set<string>() };
                bundleMeta.set(bundleId, meta);
              }
              if (value) {
                catMap.set(id, value);
                meta.ids.add(id);
              } else {
                catMap.delete(id);
                meta.ids.delete(id);
              }
              touchedBundles.add(bundleId);
            }
          }
          await Promise.allSettled(Array.from(touchedBundles).map((bId) => persistBundle(bId)));
        },
      },
    },
    saveCreds,
    flush,
    clearSession,
  };
};
