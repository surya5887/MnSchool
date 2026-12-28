import { collection, addDoc, getDocs, query, where, updateDoc, doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion, cachedFetch, invalidateCachePrefix } from '../lib/erpCache';

const REPORT_CARD_META_COLLECTION = 'report_card_meta';

export interface ReportCardMetaData {
  id?: string;
  studentId: string;
  session: string;
  workEducation: string;
  artEducation: string;
  healthEducation: string;
  teacherRemarks: string;
  issueDate: string;
  attendance: string;
}

export const saveReportCardMeta = async (data: ReportCardMetaData) => {
  try {
    const q = query(
      collection(db, REPORT_CARD_META_COLLECTION),
      where("studentId", "==", data.studentId)
    );
    const querySnapshot = await getDocs(q);
    const existingDoc = querySnapshot.docs.find((d) => d.data().session === data.session);

    const { id: _ignoredId, ...rest } = data;
    const cleanPayload: Record<string, any> = {};
    Object.entries(rest).forEach(([k, v]) => {
      if (v !== undefined) cleanPayload[k] = v;
    });

    let savedId: string;
    if (existingDoc) {
      const docRef = doc(db, REPORT_CARD_META_COLLECTION, existingDoc.id);
      await updateDoc(docRef, cleanPayload);
      savedId = existingDoc.id;
    } else {
      const docRef = await addDoc(collection(db, REPORT_CARD_META_COLLECTION), cleanPayload);
      savedId = docRef.id;
    }
    await invalidateCachePrefix('report_meta:');
    await bumpSyncVersion('reportCardMeta');
    return savedId;
  } catch (error) {
    console.error("Error saving report card meta: ", error);
    throw error;
  }
};

export const batchSaveReportCardMeta = async (
  metaList: ReportCardMetaData[],
  existingMeta?: ReportCardMetaData[]
): Promise<ReportCardMetaData[]> => {
  if (metaList.length === 0) return existingMeta || [];
  const known = existingMeta ?? [];
  const existingByKey = new Map<string, string>();
  const savedById = new Map<string, ReportCardMetaData>();

  known.forEach((m) => {
    if (!m.id) return;
    existingByKey.set(`${m.studentId}__${m.session || ''}`, m.id);
    savedById.set(m.id, m);
  });

  if (existingMeta === undefined) {
    const uniqueStudentIds = Array.from(new Set(metaList.map((m) => m.studentId).filter(Boolean)));
    const CHUNK_IN = 30;
    for (let i = 0; i < uniqueStudentIds.length; i += CHUNK_IN) {
      const snap = await getDocs(
        query(collection(db, REPORT_CARD_META_COLLECTION), where("studentId", "in", uniqueStudentIds.slice(i, i + CHUNK_IN)))
      );
      snap.docs.forEach((d) => {
        const row = { id: d.id, ...(d.data() as object) } as unknown as ReportCardMetaData;
        existingByKey.set(`${row.studentId}__${row.session || ''}`, d.id);
        savedById.set(d.id, row);
      });
    }
  }

  const CHUNK = 400;
  for (let i = 0; i < metaList.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const item of metaList.slice(i, i + CHUNK)) {
      const key = `${item.studentId}__${item.session || ''}`;
      const existingId = existingByKey.get(key);
      const { id: _ignored, ...restItem } = item;
      const payload: Record<string, any> = {};
      Object.entries(restItem).forEach(([k, v]) => {
        if (v !== undefined) payload[k] = v;
      });
      if (existingId) {
        batch.update(doc(db, REPORT_CARD_META_COLLECTION, existingId), payload);
        savedById.set(existingId, { ...item, ...payload, id: existingId });
      } else {
        const ref = doc(collection(db, REPORT_CARD_META_COLLECTION));
        batch.set(ref, payload);
        existingByKey.set(key, ref.id);
        savedById.set(ref.id, { ...item, ...payload, id: ref.id });
      }
    }
    await batch.commit();
  }

  await invalidateCachePrefix('report_meta:');
  await bumpSyncVersion('reportCardMeta');
  return Array.from(savedById.values());
};

export const getReportCardMetaByStudent = async (
  studentId: string,
  session: string,
  forceRefresh = false
): Promise<ReportCardMetaData[]> => {
  try {
    return await cachedFetch<ReportCardMetaData[]>(
      `report_meta:student:${studentId}:${session}`,
      'reportCardMeta',
      async () => {
        const q = query(
          collection(db, REPORT_CARD_META_COLLECTION),
          where("studentId", "==", studentId)
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs
          .map(d => ({ id: d.id, ...(d.data() as object) } as unknown as ReportCardMetaData))
          .filter(m => m.session === session);
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching student report card meta: ", error);
    throw error;
  }
};

export const getAllReportCardMeta = async (session: string, forceRefresh = false) => {
  try {
    return await cachedFetch<ReportCardMetaData[]>(
      `report_meta:session:${session}`,
      'reportCardMeta',
      async () => {
        const q = session
          ? query(collection(db, REPORT_CARD_META_COLLECTION), where("session", "==", session))
          : query(collection(db, REPORT_CARD_META_COLLECTION));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ReportCardMetaData));
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching report card meta: ", error);
    throw error;
  }
};
