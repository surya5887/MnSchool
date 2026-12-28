import { doc, setDoc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion, cachedFetch, invalidateCachePrefix } from '../lib/erpCache';

export type AttendanceStatus = 'Present' | 'Absent' | 'Holiday' | 'Unmarked';

export interface AttendanceRecord {
  id?: string;
  date: string; // YYYY-MM-DD
  classId: string;
  sectionId: string;
  session: string;
  records: {
    [studentId: string]: AttendanceStatus;
  };
}

const COLLECTION_NAME = 'attendance';

// Helper to generate a deterministic ID
const normSec = (sec?: string) => String(sec || '').trim() || 'Default';
const generateDocId = (session: string, classId: string, sectionId: string, date: string) => {
  return `${session}_${classId}_${normSec(sectionId)}_${date}`.replace(/[/ ]/g, '_');
};

export const getAttendance = async (
  date: string,
  classId: string,
  sectionId: string,
  session: string,
  forceRefresh = false
): Promise<AttendanceRecord | null> => {
  try {
    const docId = generateDocId(session, classId, sectionId, date);
    return await cachedFetch<AttendanceRecord | null>(
      `attendance_doc:${docId}`,
      'attendance',
      async () => {
        const docRef = doc(db, COLLECTION_NAME, docId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          return { id: docSnap.id, ...(docSnap.data() as Omit<AttendanceRecord, 'id'>) };
        }
        return null;
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching attendance: ", error);
    return null;
  }
};

export const getAttendanceForDate = async (
  date: string,
  forceRefresh = false,
  session?: string
): Promise<AttendanceRecord[]> => {
  try {
    const rows = await cachedFetch<AttendanceRecord[]>(
      `attendance_date:${date}`,
      'attendance',
      async () => {
        const q = query(collection(db, COLLECTION_NAME), where('date', '==', date));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
      },
      { forceRefresh }
    );
    return session ? rows.filter((r) => !r.session || r.session === session) : rows;
  } catch (error) {
    console.error("Error fetching daily attendance: ", error);
    return [];
  }
};

export const getAllAttendanceForClass = async (
  classId: string,
  sectionId: string,
  session: string,
  forceRefresh = false
): Promise<AttendanceRecord[]> => {
  try {
    const targetSec = normSec(sectionId).toLowerCase();
    return await cachedFetch<AttendanceRecord[]>(
      `attendance_class:${session}:${classId}:${normSec(sectionId)}`,
      'attendance',
      async () => {
        const q = query(
          collection(db, COLLECTION_NAME),
          where("classId", "==", classId)
        );
        const snap = await getDocs(q);
        return snap.docs
          .map(d => ({ id: d.id, ...d.data() } as AttendanceRecord))
          .filter(r => normSec(r.sectionId).toLowerCase() === targetSec && (!session || r.session === session));
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching class attendance: ", error);
    return [];
  }
};

export const saveAttendance = async (data: AttendanceRecord): Promise<void> => {
  try {
    const normalizedSec = normSec(data.sectionId);
    const docId = generateDocId(data.session, data.classId, normalizedSec, data.date);
    const docRef = doc(db, COLLECTION_NAME, docId);
    const cleanData: Record<string, any> = {};
    Object.entries({ ...data, sectionId: normalizedSec }).forEach(([k, v]) => {
      if (k !== 'id' && v !== undefined) cleanData[k] = v;
    });
    await setDoc(docRef, cleanData, { merge: true });
    await invalidateCachePrefix('attendance_');
    await bumpSyncVersion('attendance');
  } catch (error) {
    console.error("Error saving attendance: ", error);
    throw error;
  }
};