import { collection, addDoc, getDocs, query, where, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion, cachedFetch, invalidateCachePrefix } from '../lib/erpCache';

const TIMETABLE_COLLECTION = 'timetables';
const STRUCTURE_COLLECTION = 'timetable_structures';

export interface TimetableEntry {
  id?: string;
  classId: string;
  day: string;
  periodIndex: number;
  subject: string;
  teacher: string;
  teacherId?: string;
}

export interface TimetableStructure {
  classId?: string;
  days: { name: string; isHoliday: boolean }[];
  periods: { name: string; isBreak: boolean }[];
}

export const DEFAULT_TIMETABLE_DAYS: { name: string; isHoliday: boolean }[] = [
  { name: 'Monday', isHoliday: false },
  { name: 'Tuesday', isHoliday: false },
  { name: 'Wednesday', isHoliday: false },
  { name: 'Thursday', isHoliday: false },
  { name: 'Friday', isHoliday: false },
  { name: 'Saturday', isHoliday: false },
];

export const DEFAULT_LECTURE_SLOTS: { name: string; isBreak: boolean }[] = [
  { name: 'Lecture 1 (08:00)', isBreak: false },
  { name: 'Lecture 2 (08:45)', isBreak: false },
  { name: 'Lecture 3 (09:30)', isBreak: false },
  { name: 'Break', isBreak: true },
  { name: 'Lecture 4 (10:30)', isBreak: false },
  { name: 'Lecture 5 (11:15)', isBreak: false },
  { name: 'Lecture 6 (12:00)', isBreak: false },
];

export const formatLectureLabel = (rawName: string, index?: number): string => {
  const clean = (rawName || '').trim();
  if (!clean) return typeof index === 'number' ? `Lecture ${index + 1}` : 'Lecture';
  return clean
    .replace(/^P(\d+)\b/i, 'Lecture $1')
    .replace(/\bPeriods?\b/gi, 'Lecture');
};

export const doesEntryMatchTeacher = (
  entry: TimetableEntry,
  teacherName: string,
  teacherId?: string,
  aliasFilter?: string
): boolean => {
  if (teacherId && entry.teacherId && entry.teacherId === teacherId) return true;

  const entryRaw = (entry.teacher || '').trim();
  if (!entryRaw) return false;

  const cleanStr = (s: string) =>
    s
      .toLowerCase()
      .replace(/\b(mr|mrs|ms|miss|dr|prof|sir|madam|mam)\b\.?/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const entryClean = cleanStr(entryRaw);
  if (!entryClean) return false;

  if (aliasFilter && aliasFilter.trim()) {
    const aliasClean = cleanStr(aliasFilter);
    if (aliasClean && (entryClean === aliasClean || entryClean.includes(aliasClean))) return true;
  }

  const targetClean = cleanStr(teacherName);
  if (!targetClean) return false;

  if (entryClean === targetClean) return true;

  const targetWords = targetClean.split(' ').filter(Boolean);
  const entryNoSpace = entryClean.replace(/\s+/g, '');

  // Match initials (e.g. "M.A." / "MA" for "Mohd Arif")
  if (targetWords.length >= 2) {
    const initials = targetWords.map((w) => w[0]).join('');
    if (entryNoSpace === initials) return true;
  }

  // Match distinct first/full name if at least 4 chars or multi-word overlap
  if (entryClean.length >= 4 && targetClean.includes(entryClean)) return true;
  if (entryWordsOverlap(entryClean, targetWords)) return true;

  return false;
};

const entryWordsOverlap = (entryClean: string, targetWords: string[]): boolean => {
  const entryWords = entryClean.split(' ').filter(Boolean);
  if (entryWords.length === 1 && targetWords.length >= 1) {
    return entryWords[0].length >= 3 && entryWords[0] === targetWords[0];
  }
  return false;
};

export const assignPeriod = async (data: Omit<TimetableEntry, 'id'>) => {
  try {
    const q = query(
      collection(db, TIMETABLE_COLLECTION),
      where("classId", "==", data.classId)
    );
    const querySnapshot = await getDocs(q as any);
    const existingDoc = (querySnapshot.docs as any[]).find(
      (d) => d.data()?.day === data.day && Number(d.data()?.periodIndex) === Number(data.periodIndex)
    );
    const payload: Record<string, any> = {
      subject: data.subject,
      teacher: data.teacher,
      teacherId: data.teacherId || '',
    };

    if (existingDoc) {
      const docRef = doc(db, TIMETABLE_COLLECTION, existingDoc.id);
      await updateDoc(docRef, payload);
    } else {
      await addDoc(collection(db, TIMETABLE_COLLECTION), {
        classId: data.classId,
        day: data.day,
        periodIndex: data.periodIndex,
        ...payload,
      } as any);
    }
    await invalidateCachePrefix('timetables:');
    await bumpSyncVersion('timetables');
  } catch (error) {
    console.error("Error assigning lecture: ", error);
    throw error;
  }
};

export const getTimetable = async (classId: string, forceRefresh = false) => {
  try {
    return await cachedFetch<TimetableEntry[]>(
      `timetables:class:${classId}`,
      'timetables',
      async () => {
        const q = query(
          collection(db, TIMETABLE_COLLECTION),
          where("classId", "==", classId)
        );
        const querySnapshot = await getDocs(q as any);
        return querySnapshot.docs.map(d => ({ id: d.id, ...(d.data() as object) } as unknown as TimetableEntry));
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching timetable: ", error);
    throw error;
  }
};

export const getAllTimetables = async (forceRefresh = false): Promise<TimetableEntry[]> => {
  try {
    return await cachedFetch<TimetableEntry[]>(
      'timetables:all',
      'timetables',
      async () => {
        const snap = await getDocs(collection(db, TIMETABLE_COLLECTION));
        return snap.docs.map(d => ({ id: d.id, ...(d.data() as object) } as unknown as TimetableEntry));
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching all timetables: ", error);
    return [];
  }
};

export const removePeriod = async (classId: string, day: string, periodIndex: number) => {
  try {
    const q = query(
      collection(db, TIMETABLE_COLLECTION),
      where("classId", "==", classId)
    );
    const querySnapshot = await getDocs(q as any);
    const existingDoc = (querySnapshot.docs as any[]).find(
      (d) => d.data()?.day === day && Number(d.data()?.periodIndex) === Number(periodIndex)
    );

    if (existingDoc) {
      const docRef = doc(db, TIMETABLE_COLLECTION, existingDoc.id);
      await deleteDoc(docRef);
      await invalidateCachePrefix('timetables:');
      await bumpSyncVersion('timetables');
    }
  } catch (error) {
    console.error("Error removing lecture: ", error);
    throw error;
  }
};

export const getTimetableStructure = async (classId: string, forceRefresh = false): Promise<TimetableStructure | null> => {
  try {
    return await cachedFetch<TimetableStructure | null>(
      `tt_structures:class:${classId}`,
      'timetableStructures',
      async () => {
        const q = query(collection(db, STRUCTURE_COLLECTION), where("classId", "==", classId));
        const querySnapshot = await getDocs(q as any);
        if (!querySnapshot.empty) {
          const data = querySnapshot.docs[0].data() as any;
          return { classId, days: data.days, periods: data.periods };
        }
        return null;
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching timetable structure: ", error);
    throw error;
  }
};

export const getAllTimetableStructures = async (forceRefresh = false): Promise<Record<string, TimetableStructure>> => {
  try {
    return await cachedFetch<Record<string, TimetableStructure>>(
      'tt_structures:all',
      'timetableStructures',
      async () => {
        const snap = await getDocs(collection(db, STRUCTURE_COLLECTION));
        const map: Record<string, TimetableStructure> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as any;
          if (data.classId) {
            map[data.classId] = {
              classId: data.classId,
              days: Array.isArray(data.days)
                ? data.days.map((day: any) => (typeof day === 'string' ? { name: day, isHoliday: false } : day))
                : DEFAULT_TIMETABLE_DAYS,
              periods: Array.isArray(data.periods) ? data.periods : DEFAULT_LECTURE_SLOTS,
            };
          }
        });
        return map;
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching all timetable structures: ", error);
    return {};
  }
};

export const saveTimetableStructure = async (classId: string, structure: TimetableStructure) => {
  try {
    const cleanStructure: Record<string, any> = {
      days: structure.days,
      periods: structure.periods,
    };
    const q = query(collection(db, STRUCTURE_COLLECTION), where("classId", "==", classId));
    const querySnapshot = await getDocs(q as any);

    if (!querySnapshot.empty) {
      const docRef = doc(db, STRUCTURE_COLLECTION, querySnapshot.docs[0].id);
      await updateDoc(docRef, cleanStructure);
    } else {
      await addDoc(collection(db, STRUCTURE_COLLECTION), { classId, ...cleanStructure });
    }
    await invalidateCachePrefix('tt_structures:');
    await bumpSyncVersion('timetableStructures');
  } catch (error) {
    console.error("Error saving timetable structure: ", error);
    throw error;
  }
};
