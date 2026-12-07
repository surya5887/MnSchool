import { initAuthCreds, BufferJSON } from '@whiskeysockets/baileys';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { dbNode as db } from './firebase-node.js';

export const useFirebaseAuthState = async (sessionId: string) => {
  const collectionName = 'whatsapp_auth';
  const prefix = `${sessionId}_`;
  const cache = new Map<string, any>();
  const pendingWrites = new Set<Promise<void>>();

  // Preload all existing session keys in ONE Firestore batch read (saves 20-50 roundtrips per request)
  try {
    const snap = await getDocs(collection(db, collectionName));
    snap.forEach((d) => {
      if (d.id.startsWith(prefix)) {
        const key = d.id.slice(prefix.length);
        const raw = d.data()?.data;
        if (raw !== undefined && raw !== null) {
          try {
            cache.set(key, JSON.parse(JSON.stringify(raw), BufferJSON.reviver));
          } catch {
            // ignore corrupted entry
          }
        }
      }
    });
  } catch (err) {
    console.error('Failed to preload WhatsApp auth state:', err);
  }

  const track = (p: Promise<void>) => {
    pendingWrites.add(p);
    p.finally(() => {
      pendingWrites.delete(p);
    });
    return p;
  };

  const writeData = (data: any, id: string) => {
    cache.set(id, data);
    const serialized = JSON.parse(JSON.stringify(data, BufferJSON.replacer));
    const docRef = doc(db, collectionName, `${prefix}${id}`);
    return track(
      setDoc(docRef, { data: serialized }).catch((err) => {
        console.error(`Failed to persist WhatsApp key "${id}":`, err);
      })
    );
  };

  const removeData = (id: string) => {
    cache.delete(id);
    const docRef = doc(db, collectionName, `${prefix}${id}`);
    return track(
      deleteDoc(docRef).catch((err) => {
        console.error(`Failed to delete WhatsApp key "${id}":`, err);
      })
    );
  };

  const flush = async () => {
    while (pendingWrites.size > 0) {
      await Promise.allSettled(Array.from(pendingWrites));
    }
  };

  const clearSession = async () => {
    await flush();
    cache.clear();
    try {
      const snap = await getDocs(collection(db, collectionName));
      const deletes = snap.docs
        .filter((d) => d.id.startsWith(prefix))
        .map((d) => deleteDoc(d.ref));
      await Promise.allSettled(deletes);
    } catch (err) {
      console.error('Failed to clear WhatsApp session:', err);
    }
  };

  const creds = cache.get('creds') || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type: string, ids: string[]) => {
          const data: { [key: string]: any } = {};
          for (const id of ids) {
            let value = cache.get(`${type}-${id}`) ?? null;
            if (type === 'app-state-sync-key' && value) {
              value = typeof value === 'object' && value !== null ? value : null;
            }
            if (value !== null && value !== undefined) {
              data[id] = value;
            }
          }
          return data;
        },
        set: async (data: any) => {
          const tasks: Promise<void>[] = [];
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const key = `${category}-${id}`;
              tasks.push(value ? writeData(value, key) : removeData(key));
            }
          }
          await Promise.allSettled(tasks);
        },
      },
    },
    saveCreds: () => writeData(creds, 'creds'),
    flush,
    clearSession,
  };
};
