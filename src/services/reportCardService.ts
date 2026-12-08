import { collection, addDoc, getDocs, query, where, updateDoc, doc } from 'firebase/firestore';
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
      where("studentId", "==", data.studentId),
      where("session", "==", data.session)
    );
    const querySnapshot = await getDocs(q);

    let savedId: string;
    if (!querySnapshot.empty) {
      const existingDoc = querySnapshot.docs[0];
      const docRef = doc(db, REPORT_CARD_META_COLLECTION, existingDoc.id);
      await updateDoc(docRef, data as any);
      savedId = existingDoc.id;
    } else {
      const docRef = await addDoc(collection(db, REPORT_CARD_META_COLLECTION), data as any);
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
          .filter(m => !m.session || m.session === session);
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
        const q = query(
          collection(db, REPORT_CARD_META_COLLECTION),
          where("session", "==", session)
        );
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
