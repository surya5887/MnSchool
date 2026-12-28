import { autoLog } from './auditService';
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  doc,
  updateDoc,
  deleteDoc,
  runTransaction,
  writeBatch,
  getDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  bumpSyncVersion,
  cachedFetch,
  deltaSyncSessionList,
  getCacheEntry,
  getSyncVersions,
  invalidateCachePrefix,
  patchCachedArray,
} from '../lib/erpCache';
import { resolveActiveSession } from './settingsService';

const TRANSACTIONS_COLLECTION = 'transactions';
const getTxnSessionKey = (session: string | null) => `transactions:${session || 'ALL'}`;

const cleanTxnPayload = <T extends Record<string, any>>(obj: T): Record<string, any> => {
  const out: Record<string, any> = {};
  Object.keys(obj).forEach((k) => {
    if (k !== 'id' && obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
};

const parseTxnMs = (raw?: string): number => {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  return new Date(s).getTime() || 0;
};

export interface TransactionData {
  id?: string;
  type: 'Income' | 'Expense' | 'Charge' | 'Discount';
  category: string; // 'Fee Collection', 'Salary', 'Maintenance', etc.
  amount: number;
  date: string;
  description: string;
  paymentMethod?: 'Cash' | 'Bank Transfer' | 'UPI' | string;
  referenceId?: string; // Student ID or Staff ID if applicable
  studentId?: string; // Explicitly link to a student
  staffId?: string; // Explicitly link to a staff member
  chargeType?: string; // Custom charge type name e.g. "Exam Fee", "Lab Fee"
  createdAt?: string;
  editedAt?: string;
  updatedAt?: number;
  session?: string;
  receiptNo?: number;
}

const getNextReceiptNumber = async (session: string): Promise<number> => {
  const safeSession = session.replace(/[^a-zA-Z0-9_-]/g, '_');
  const counterRef = doc(db, 'schoolSettings', `counter_receipt_${safeSession}`);
  const seededStorageKey = `rcpt_counter_seeded_${safeSession}`;
  let isAlreadySeeded = false;
  try {
    isAlreadySeeded = localStorage.getItem(seededStorageKey) === 'true';
  } catch { /* ignore */ }

  // Skip pre-flight getDoc read once we know this session's atomic counter doc exists
  const readSeedMaxFromFirestore = async (): Promise<number> => {
    let maxNo = 0;
    const q = query(
      collection(db, TRANSACTIONS_COLLECTION),
      where("session", "==", session)
    );
    const snapshot = await getDocs(q);
    snapshot.forEach((d) => {
      const row = d.data();
      if (row.type === 'Income' && row.category === 'Fee Collection') {
        const rNo = Number(row.receiptNo) || 0;
        if (rNo > maxNo) maxNo = rNo;
      }
    });
    return maxNo;
  };

  let seedMax = 0;
  if (!isAlreadySeeded) {
    const snap = await getDoc(counterRef);
    if (snap.exists()) {
      try { localStorage.setItem(seededStorageKey, 'true'); } catch { /* ignore */ }
    } else {
      seedMax = await readSeedMaxFromFirestore();
    }
  }

  let nextNo = await runTransaction(db, async (tx) => {
    const cSnap = await tx.get(counterRef);
    if (!cSnap.exists() && isAlreadySeeded) {
      return -1;
    }
    const current = cSnap.exists() ? Number(cSnap.data()?.lastReceiptNo || 0) : seedMax;
    const next = current + 1;
    tx.set(counterRef, { lastReceiptNo: next, session, updatedAt: Date.now() }, { merge: true });
    return next;
  });

  if (nextNo === -1) {
    try { localStorage.removeItem(seededStorageKey); } catch { /* ignore */ }
    seedMax = await readSeedMaxFromFirestore();
    nextNo = await runTransaction(db, async (tx) => {
      const cSnap = await tx.get(counterRef);
      const current = cSnap.exists() ? Number(cSnap.data()?.lastReceiptNo || 0) : seedMax;
      const next = current + 1;
      tx.set(counterRef, { lastReceiptNo: next, session, updatedAt: Date.now() }, { merge: true });
      return next;
    });
    try { localStorage.setItem(seededStorageKey, 'true'); } catch { /* ignore */ }
  }
  try { localStorage.setItem(seededStorageKey, 'true'); } catch { /* ignore */ }
  return nextNo;
};

export const addTransaction = async (data: TransactionData, isAuto: boolean = false) => {
  try {
    const prevVersions = await getSyncVersions();
    const payload: TransactionData = {
      ...data,
      createdAt: data.createdAt || new Date().toISOString(),
      updatedAt: Date.now(),
    };
    const activeSession = await resolveActiveSession();
    if (activeSession && !payload.session) {
      payload.session = activeSession;
    }

    // Atomic O(1) receipt number generator for Fee Collection payments
    if (payload.type === 'Income' && payload.category === 'Fee Collection' && payload.session) {
      payload.receiptNo = await getNextReceiptNumber(payload.session);
    }

    const cleanWrite = cleanTxnPayload(payload);
    const docRef = await addDoc(collection(db, TRANSACTIONS_COLLECTION), {
      ...cleanWrite,
      serverUpdatedAt: serverTimestamp(),
    } as any);
    const created: TransactionData = { ...payload, id: docRef.id };
    const newVer = await bumpSyncVersion('transactions');
    await patchCachedArray<TransactionData>(
      getTxnSessionKey(created.session || null),
      'transactions',
      newVer,
      (list) => [created, ...list],
      undefined,
      {
        expectedVersion: prevVersions.transactions ?? 0,
        expectedDeleteVersion: prevVersions.transactionsDelete ?? 0,
      }
    );
    await invalidateCachePrefix('transactions:ALL');
    await invalidateCachePrefix('txn_entity:');
    await autoLog(
      payload.type === "Charge"
        ? `Generated Due/Charge of ₹${payload.amount}`
        : `Processed ${payload.type} of ₹${payload.amount}`,
      'Success',
      isAuto
    );
    return docRef.id;
  } catch (error) {
    console.error("Error adding transaction: ", error);
    throw error;
  }
};

export const batchAddTransactions = async (items: TransactionData[]): Promise<string[]> => {
  if (items.length === 0) return [];
  const prevVersions = await getSyncVersions();
  const activeSession = await resolveActiveSession();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const createdList: TransactionData[] = [];
  const CHUNK = 400;

  try {
    for (let i = 0; i < items.length; i += CHUNK) {
      const slice = items.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      const sliceCreated: TransactionData[] = [];
      for (const item of slice) {
        const ref = doc(collection(db, TRANSACTIONS_COLLECTION));
        const resolvedSess = item.session || activeSession || '';
        const payload: TransactionData = {
          ...item,
          createdAt: item.createdAt || nowIso,
          updatedAt: nowMs,
          ...(resolvedSess ? { session: resolvedSess } : {}),
        };
        const cleanWrite = cleanTxnPayload(payload);
        batch.set(ref, {
          ...cleanWrite,
          serverUpdatedAt: serverTimestamp(),
        } as any);
        sliceCreated.push({ ...cleanWrite, id: ref.id } as TransactionData);
      }
      await batch.commit();
      createdList.push(...sliceCreated);
    }
    return createdList.map((c) => c.id!).filter(Boolean);
  } finally {
    if (createdList.length > 0) {
      const newVer = await bumpSyncVersion('transactions').catch(() => 0);
      const uniqueSessions = new Set(createdList.map((c) => c.session || ''));
      if (uniqueSessions.size === 1 && newVer > 0) {
        const sessionKey = getTxnSessionKey(createdList[0]?.session || activeSession || null);
        await patchCachedArray<TransactionData>(
          sessionKey,
          'transactions',
          newVer,
          (list) => [...createdList, ...list],
          undefined,
          {
            expectedVersion: prevVersions.transactions ?? 0,
            expectedDeleteVersion: prevVersions.transactionsDelete ?? 0,
          }
        ).catch(() => {});
        await invalidateCachePrefix('transactions:ALL').catch(() => {});
      } else {
        await invalidateCachePrefix('transactions:').catch(() => {});
      }
      await invalidateCachePrefix('txn_entity:').catch(() => {});
    }
  }
};

export const updateTransaction = async (id: string, updateData: Partial<TransactionData>) => {
  try {
    const prevVersions = await getSyncVersions();
    const docRef = doc(db, TRANSACTIONS_COLLECTION, id);
    const payload = cleanTxnPayload({
      ...updateData,
      editedAt: new Date().toISOString(),
      updatedAt: Date.now(),
    });
    await updateDoc(docRef, {
      ...payload,
      serverUpdatedAt: serverTimestamp(),
    } as any);
    const newVer = await bumpSyncVersion('transactions');
    const activeSession = await resolveActiveSession();
    const sessionKey = getTxnSessionKey(activeSession);
    const cached = await getCacheEntry<TransactionData[]>(sessionKey);
    const cacheSynced =
      cached &&
      cached.version === (prevVersions.transactions ?? 0) &&
      (cached.deleteVersion ?? 0) === (prevVersions.transactionsDelete ?? 0);
    const movedToDifferentSession = Boolean(payload.session && activeSession && payload.session !== activeSession);
    if (!movedToDifferentSession && cacheSynced && cached.value.some((t) => t.id === id)) {
      await patchCachedArray<TransactionData>(
        sessionKey,
        'transactions',
        newVer,
        (list) => list.map((t) => (t.id === id ? { ...t, ...payload } : t))
      );
      await invalidateCachePrefix('transactions:ALL');
    } else {
      await invalidateCachePrefix('transactions:');
    }
    await invalidateCachePrefix('txn_entity:');
    await autoLog(`Edited transaction #${id.slice(-6)} (${payload.category || payload.description || 'Updated'})`).catch(() => {});
  } catch (error) {
    console.error("Error updating transaction: ", error);
    throw error;
  }
};

export const deleteTransaction = async (id: string) => {
  try {
    const versions = await getSyncVersions();
    await deleteDoc(doc(db, TRANSACTIONS_COLLECTION, id));
    const newDelVer = await bumpSyncVersion('transactionsDelete');
    const activeSession = await resolveActiveSession();
    const sessionKey = getTxnSessionKey(activeSession);
    const cached = await getCacheEntry<TransactionData[]>(sessionKey);
    const cacheSynced =
      cached &&
      cached.version === (versions.transactions ?? 0) &&
      (cached.deleteVersion ?? 0) === (versions.transactionsDelete ?? 0);
    if (cacheSynced && cached.value.some((t) => t.id === id)) {
      await patchCachedArray<TransactionData>(
        sessionKey,
        'transactions',
        versions.transactions ?? 0,
        (list) => list.filter((t) => t.id !== id),
        newDelVer
      );
      await invalidateCachePrefix('transactions:ALL');
    } else {
      await invalidateCachePrefix('transactions:');
    }
    await invalidateCachePrefix('txn_entity:');
    await autoLog(`Deleted transaction #${id.slice(-6)}`).catch(() => {});
  } catch (error) {
    console.error("Error deleting transaction: ", error);
    throw error;
  }
};

export const deleteTransactionsBatch = async (ids: string[]) => {
  if (ids.length === 0) return;
  try {
    const versions = await getSyncVersions();
    const CHUNK = 400;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const batch = writeBatch(db);
      ids.slice(i, i + CHUNK).forEach((id) => batch.delete(doc(db, TRANSACTIONS_COLLECTION, id)));
      await batch.commit();
    }
    const newDelVer = await bumpSyncVersion('transactionsDelete');
    const idSet = new Set(ids);
    const activeSession = await resolveActiveSession();
    const sessionKey = getTxnSessionKey(activeSession);
    const cached = await getCacheEntry<TransactionData[]>(sessionKey);
    const cachedIds = new Set((cached?.value || []).map((t) => t.id).filter(Boolean));
    const cacheSynced =
      cached &&
      cached.version === (versions.transactions ?? 0) &&
      (cached.deleteVersion ?? 0) === (versions.transactionsDelete ?? 0);
    if (cacheSynced && ids.every((id) => cachedIds.has(id))) {
      await patchCachedArray<TransactionData>(
        sessionKey,
        'transactions',
        versions.transactions ?? 0,
        (list) => list.filter((t) => !t.id || !idSet.has(t.id)),
        newDelVer
      );
      await invalidateCachePrefix('transactions:ALL');
    } else {
      await invalidateCachePrefix('transactions:');
    }
    await invalidateCachePrefix('txn_entity:');
    await autoLog(`Bulk deleted ${ids.length} ledger transactions`).catch(() => {});
  } catch (error) {
    console.error("Error batch deleting transactions: ", error);
    throw error;
  }
};

const filterAndSortTxns = (
  txns: TransactionData[],
  filters?: { type?: string; category?: string; studentId?: string; staffId?: string; session?: string }
) => {
  let result = txns;
  if (filters?.type) result = result.filter((t) => t.type === filters.type);
  if (filters?.category) result = result.filter((t) => t.category === filters.category);
  if (filters?.studentId) result = result.filter((t) => t.studentId === filters.studentId);
  if (filters?.staffId) result = result.filter((t) => t.staffId === filters.staffId);
  if (filters?.session && filters.session !== 'ALL') {
    result = result.filter((t) => t.session === filters.session);
  }
  return [...result].sort((a, b) => {
    const diff = parseTxnMs(b.date) - parseTxnMs(a.date);
    if (diff !== 0) return diff;
    const cDiff = parseTxnMs(b.createdAt) - parseTxnMs(a.createdAt);
    if (cDiff !== 0) return cDiff;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
};

export const getTransactions = async (
  filters?: {
    type?: 'Income' | 'Expense' | 'Charge' | 'Discount';
    category?: string;
    studentId?: string;
    staffId?: string;
    session?: string;
  },
  forceRefresh = false
): Promise<TransactionData[]> => {
  try {
    const requestedAllSessions = filters?.session === 'ALL';
    const targetSession = requestedAllSessions
      ? null
      : filters?.session || (await resolveActiveSession());

    const normalizeTxnDoc = (d: any): TransactionData => {
      const raw = d.data() as Record<string, any>;
      const serverMs = raw.serverUpdatedAt?.toMillis?.() ?? raw.updatedAt ?? 0;
      const copy = { ...raw };
      delete copy.serverUpdatedAt;
      return { id: d.id, ...copy, updatedAt: serverMs } as unknown as TransactionData;
    };

    // Targeted per-student or per-staff lookup:
    // 1. If session list is already cached & synced, slice locally at 0 reads!
    // 2. Otherwise query ONLY that studentId/staffId so parent/teacher phones never download whole school ledger.
    if (filters?.studentId || filters?.staffId) {
      if (!forceRefresh && !requestedAllSessions && targetSession) {
        const versions = await getSyncVersions();
        const cached = await getCacheEntry<TransactionData[]>(getTxnSessionKey(targetSession));
        if (
          cached &&
          Array.isArray(cached.value) &&
          cached.version === (versions.transactions ?? 0) &&
          (cached.deleteVersion ?? 0) === (versions.transactionsDelete ?? 0)
        ) {
          return filterAndSortTxns(cached.value, filters);
        }
      }

      const entityKey = filters.studentId
        ? `txn_entity:student:${filters.studentId}:${targetSession || 'ALL'}`
        : `txn_entity:staff:${filters.staffId}:${targetSession || 'ALL'}`;

      const entityTxns = await cachedFetch<TransactionData[]>(
        entityKey,
        'transactions',
        async () => {
          const baseCol = collection(db, TRANSACTIONS_COLLECTION);
          const q = filters.studentId
            ? query(baseCol, where("studentId", "==", filters.studentId))
            : query(baseCol, where("staffId", "==", filters.staffId!));
          const snap = await getDocs(q);
          return snap.docs.map(normalizeTxnDoc);
        },
        { forceRefresh, deleteDomain: 'transactionsDelete' }
      );

      return filterAndSortTxns(entityTxns, {
        ...filters,
        session: requestedAllSessions ? 'ALL' : targetSession || undefined,
      });
    }

    // Session-level delta-synced collection
    const sessionTxns = await deltaSyncSessionList<TransactionData>({
      cacheKey: getTxnSessionKey(targetSession),
      domain: 'transactions',
      deleteDomain: 'transactionsDelete',
      activeSession: targetSession,
      forceRefresh,
      fetchFullSession: async () => {
        const baseCol = collection(db, TRANSACTIONS_COLLECTION);
        const q = targetSession
          ? query(baseCol, where("session", "==", targetSession))
          : query(baseCol);
        const snap = await getDocs(q);
        return snap.docs.map(normalizeTxnDoc);
      },
      fetchUpdatedSince: async (sinceMs: number) => {
        const q = query(
          collection(db, TRANSACTIONS_COLLECTION),
          where("serverUpdatedAt", ">", Timestamp.fromMillis(sinceMs))
        );
        const snap = await getDocs(q);
        return snap.docs.map(normalizeTxnDoc);
      },
    });

    return filterAndSortTxns(sessionTxns, filters);
  } catch (error) {
    console.error("Error fetching transactions: ", error);
    throw error;
  }
};
