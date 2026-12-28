import { collection, addDoc, getDocs, getDoc, query, deleteDoc, doc, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  bumpSyncVersion,
  cachedFetch,
  getCacheEntry,
  getSyncVersions,
  invalidateCachePrefix,
  patchCachedArray,
} from '../lib/erpCache';
import { resolveActiveSession } from './settingsService';

const CLASSES_COLLECTION = 'school_classes';
const getClassesCacheKey = (session: string | null) => `classes:${session || 'ALL'}`;

export interface ClassData {
  id?: string;
  className: string;       // e.g. "Class 1", "Class 10"
  order: number;
  sections: string[];
  subjects: string[];       // e.g. ["English", "Hindi", "Maths"]
  classTeacher: string;     // e.g. "Aditi Sharma"
  monthlyBaseFee?: number;
  fees?: { feeName: string; amount: number }[]; // Dynamic fee structure
  session?: string;
}

// Logical ordering for classes
export const CLASS_ORDER = [
  "Play", "Nursery", "L.K.G.", "U.K.G.", 
  "1st", "2nd", "3rd", "4th", "5th", "6th", 
  "7th", "8th", "9th", "10th", "11th", "12th"
];

export const getSequenceIndex = (className: string) => {
  if (!className) return 999;
  const name = className.toUpperCase();
  if (name.includes('PLAY')) return -4;
  if (name.includes('NURSERY')) return -3;
  if (name.includes('L.K.G') || name === 'LKG') return -2;
  if (name.includes('U.K.G') || name === 'UKG') return -1;
  const match = name.match(/\d+/);
  if (match) return parseInt(match[0], 10);
  
  const index = CLASS_ORDER.findIndex(c => c.toUpperCase() === name);
  return index === -1 ? 999 : index;
};

const sortClassesList = (classes: ClassData[]) => {
  classes.forEach(c => {
    if (c.className) c.className = c.className.trim();
  });
  classes.sort((a, b) => {
    const diff = getSequenceIndex(a.className) - getSequenceIndex(b.className);
    if (diff !== 0) return diff;
    const secA = (Array.isArray(a.sections) && a.sections.length > 0) ? String(a.sections[0]) : '';
    const secB = (Array.isArray(b.sections) && b.sections.length > 0) ? String(b.sections[0]) : '';
    return secA.localeCompare(secB);
  });
  return classes;
};

const cleanClassWrite = <T extends Record<string, any>>(obj: T): Record<string, any> => {
  const out: Record<string, any> = {};
  Object.keys(obj).forEach((k) => {
    if (k !== 'id' && obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
};

export const addClass = async (data: Omit<ClassData, 'id'>) => {
  try {
    const prevVersions = await getSyncVersions();
    const activeSession = await resolveActiveSession();
    const payload = cleanClassWrite(activeSession && !data.session ? { ...data, session: activeSession } : { ...data });
    const docRef = await addDoc(collection(db, CLASSES_COLLECTION), payload);
    const created: ClassData = { ...(payload as Omit<ClassData, 'id'>), id: docRef.id };
    const newVer = await bumpSyncVersion('classes');
    await patchCachedArray<ClassData>(
      getClassesCacheKey(created.session || null),
      'classes',
      newVer,
      (list) => sortClassesList([...list, created]),
      undefined,
      {
        expectedVersion: prevVersions.classes ?? 0,
        expectedDeleteVersion: prevVersions.classesDelete ?? 0,
      }
    );
    return docRef.id;
  } catch (error) {
    console.error("Error adding class: ", error);
    throw error;
  }
};

export const getClasses = async (sessionOverride?: string, forceRefresh = false): Promise<ClassData[]> => {
  try {
    const activeSession =
      sessionOverride === 'ALL'
        ? null
        : sessionOverride || (await resolveActiveSession());
    return await cachedFetch<ClassData[]>(
      getClassesCacheKey(activeSession),
      'classes',
      async () => {
        let q = query(collection(db, CLASSES_COLLECTION));
        if (activeSession) {
          q = query(collection(db, CLASSES_COLLECTION), where("session", "==", activeSession));
        }
        const querySnapshot = await getDocs(q);
        const classes = querySnapshot.docs.map(
          d => ({ id: d.id, ...(d.data() as object) } as unknown as ClassData)
        );
        return sortClassesList(classes);
      },
      { forceRefresh, deleteDomain: 'classesDelete' }
    );
  } catch (error) {
    console.error("Error fetching classes: ", error);
    throw error;
  }
};

export const deleteClass = async (docId: string) => {
  try {
    const versions = await getSyncVersions();
    await deleteDoc(doc(db, CLASSES_COLLECTION, docId));
    const newDelVer = await bumpSyncVersion('classesDelete');
    const activeSession = await resolveActiveSession();
    await patchCachedArray<ClassData>(
      getClassesCacheKey(activeSession),
      'classes',
      versions.classes ?? 0,
      (list) => list.filter(c => c.id !== docId),
      newDelVer,
      {
        expectedVersion: versions.classes ?? 0,
        expectedDeleteVersion: versions.classesDelete ?? 0,
      }
    );
  } catch (error) {
    console.error("Error deleting class: ", error);
    throw error;
  }
};

export const updateClass = async (id: string, data: Partial<ClassData>) => {
  try {
    const prevVersions = await getSyncVersions();
    const docRef = doc(db, CLASSES_COLLECTION, id);
    const cleanUpdate = cleanClassWrite(data);
    await updateDoc(docRef, cleanUpdate);
    const newVer = await bumpSyncVersion('classes');
    const activeSession = await resolveActiveSession();
    const cacheKey = getClassesCacheKey(activeSession);
    const cached = await getCacheEntry<ClassData[]>(cacheKey);
    const cacheSynced =
      cached &&
      cached.version === (prevVersions.classes ?? 0) &&
      (cached.deleteVersion ?? 0) === (prevVersions.classesDelete ?? 0);
    if (cacheSynced && cached.value.some((c) => c.id === id)) {
      await patchCachedArray<ClassData>(cacheKey, 'classes', newVer, (list) =>
        sortClassesList(list.map(c => (c.id === id ? { ...c, ...data } : c)))
      );
    } else {
      await invalidateCachePrefix('classes:');
    }
  } catch (error) {
    console.error("Error updating class: ", error);
    throw error;
  }
};

export const getClassById = async (id: string): Promise<ClassData | null> => {
  try {
    const activeSession = await resolveActiveSession();
    const versions = await getSyncVersions();
    const cached = await getCacheEntry<ClassData[]>(getClassesCacheKey(activeSession));
    if (
      cached &&
      cached.version === (versions.classes ?? 0) &&
      (cached.deleteVersion ?? 0) === (versions.classesDelete ?? 0)
    ) {
      const hit = cached.value.find(c => c.id === id);
      if (hit) return hit;
    }

    const docRef = doc(db, CLASSES_COLLECTION, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { id: docSnap.id, ...(docSnap.data() as object) } as unknown as ClassData;
    }
    return null;
  } catch (error) {
    console.error("Error fetching class: ", error);
    throw error;
  }
};
