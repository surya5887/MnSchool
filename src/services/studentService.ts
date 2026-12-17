import { autoLog } from './auditService';
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  where,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import bcrypt from 'bcryptjs';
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

const STUDENTS_COLLECTION = 'students';
const getStudentsCacheKey = (session: string | null) => `students:${session || 'ALL'}`;

const cleanStudentWrite = <T extends Record<string, any>>(obj: T): Record<string, any> => {
  const out: Record<string, any> = {};
  Object.keys(obj).forEach((k) => {
    if (k !== 'id' && obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
};

export interface SessionHistoryEntry {
  session: string;
  classId: string;
  className?: string;
  sectionId: string;
  rollNumber?: number;
  outcome: 'Promoted' | 'Graduated' | 'Left';
  recordedAt: string;
}

export interface StudentData {
  id?: string;
  admissionNo?: string;
  rollNumber?: number;
  classId: string;
  sectionId: string;
  firstName: string;
  lastName: string;
  gender?: string;
  dob?: string;
  category?: string;
  bloodGroup?: string;
  religion?: string;
  nationalIdNumber?: string;
  phone?: string;
  email?: string;
  password?: string;
  parentAccountId?: string;
  parentName?: string;
  parentPhone?: string;
  assignedFeeGroups?: string[];
  photoUrl?: string;
  documents?: { name: string; url: string }[];
  status?: 'Active' | 'Inactive';
  alumniStatus?: 'Graduated' | 'Left';
  leftSession?: string;
  sessionHistory?: SessionHistoryEntry[];
  createdAt?: string;
  updatedAt?: number;
  aadharNumber?: string;
  feeGroup?: string;
  transportRoute?: string;
  admissionDate?: string;
  address?: string;
  motherName?: string;
  emergencyContact?: string;
  admissionType?: 'New' | 'Old';
  originalAdmissionDate?: string;
  previousDues?: number;
  previousPaidAmount?: number;
  previousSession?: string;
  billedMonths?: string[];
  lateFeesApplied?: string[];
  session?: string;
  caste?: string;
  fatherAadhar?: string;
  fatherQualification?: string;
  fatherOccupation?: string;
  motherAadhar?: string;
  motherQualification?: string;
  motherOccupation?: string;
  motherPhone?: string;
  discountPercent?: number;
}

export const addStudent = async (studentData: StudentData) => {
  try {
    const payload: StudentData = {
      ...studentData,
      ...(typeof studentData.email === 'string' ? { email: studentData.email.trim().toLowerCase() } : {}),
      createdAt: studentData.createdAt || new Date().toISOString(),
      updatedAt: Date.now(),
      status: studentData.status || 'Active',
    };

    // Auto-generate password: NAMEYYYY (First Name + Birth Year)
    if (!payload.password) {
      const firstName = payload.firstName ? payload.firstName.trim().toUpperCase() : 'STUDENT';
      let year = '0000';
      if (payload.dob) {
        const yMatch = String(payload.dob).trim().match(/^(\d{4})/);
        if (yMatch) {
          year = yMatch[1];
        } else {
          const d = new Date(payload.dob);
          if (!isNaN(d.getFullYear())) {
            year = d.getFullYear().toString();
          }
        }
      }
      payload.password = `${firstName}${year}`;
    }

    // Hash the password securely
    payload.password = bcrypt.hashSync(payload.password, 10);

    const activeSession = await resolveActiveSession();
    if (activeSession && !payload.session) {
      payload.session = activeSession;
    }

    const prevVersions = await getSyncVersions();
    const sanitizedPayload = cleanStudentWrite(payload);
    const docRef = await addDoc(collection(db, STUDENTS_COLLECTION), {
      ...sanitizedPayload,
      serverUpdatedAt: serverTimestamp(),
    } as any);
    const created: StudentData = { ...payload, id: docRef.id };
    const newVer = await bumpSyncVersion('students');
    const sessionKey = getStudentsCacheKey(created.session || null);
    const cached = await getCacheEntry<StudentData[]>(sessionKey);
    if (
      cached &&
      cached.version === (prevVersions.students ?? 0) &&
      (cached.deleteVersion ?? 0) === (prevVersions.studentsDelete ?? 0)
    ) {
      await patchCachedArray<StudentData>(
        sessionKey,
        'students',
        newVer,
        (list) => [created, ...list]
      );
    } else {
      await invalidateCachePrefix('students:');
    }
    await invalidateCachePrefix('students:alumni');
    await autoLog(`Admitted new student: ${payload.firstName} ${payload.lastName}`);
    return docRef.id;
  } catch (error) {
    console.error("Error adding student: ", error);
    throw error;
  }
};

const normalizeStudentDoc = (docSnap: any): StudentData => {
  const raw = docSnap.data() as Record<string, any>;
  const serverMs = raw.serverUpdatedAt?.toMillis?.() ?? raw.updatedAt ?? 0;
  const copy = { ...raw };
  delete copy.serverUpdatedAt;
  return { id: docSnap.id, ...copy, updatedAt: serverMs } as unknown as StudentData;
};

export const getStudents = async (
  filters?: { classId?: string; sectionId?: string; session?: string },
  forceRefresh = false
): Promise<StudentData[]> => {
  try {
    const activeSession = filters?.session || (await resolveActiveSession());

    const sessionStudents = await deltaSyncSessionList<StudentData>({
      cacheKey: getStudentsCacheKey(activeSession),
      domain: 'students',
      deleteDomain: 'studentsDelete',
      activeSession,
      forceRefresh,
      fetchFullSession: async () => {
        const baseCol = collection(db, STUDENTS_COLLECTION);
        const q = activeSession ? query(baseCol, where("session", "==", activeSession)) : query(baseCol);
        const snap = await getDocs(q);
        return snap.docs.map(normalizeStudentDoc);
      },
      fetchUpdatedSince: async (sinceMs: number) => {
        const q = query(
          collection(db, STUDENTS_COLLECTION),
          where("serverUpdatedAt", ">", Timestamp.fromMillis(sinceMs))
        );
        const snap = await getDocs(q);
        return snap.docs.map(normalizeStudentDoc);
      },
    });

    let result = sessionStudents;
    if (filters?.classId) result = result.filter((s) => s.classId === filters.classId);
    if (filters?.sectionId) result = result.filter((s) => s.sectionId === filters.sectionId);
    return result;
  } catch (error) {
    console.error("Error fetching students: ", error);
    throw error;
  }
};

/**
 * Fetches archived/inactive alumni & left students across ALL historical sessions on demand.
 * Never loaded automatically in Dashboard/Attendance so active Spark reads stay near 0.
 */
export const getAlumniStudents = async (forceRefresh = false): Promise<StudentData[]> => {
  try {
    return await cachedFetch<StudentData[]>(
      'students:alumni',
      'students',
      async () => {
        const q = query(collection(db, STUDENTS_COLLECTION), where("status", "==", "Inactive"));
        const snap = await getDocs(q);
        return snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as object) } as unknown as StudentData)
        );
      },
      { forceRefresh, deleteDomain: 'studentsDelete' }
    );
  } catch (error) {
    console.error("Error fetching alumni students: ", error);
    throw error;
  }
};

export const getStudentById = async (id: string, forceRefresh = false): Promise<StudentData | null> => {
  try {
    if (!forceRefresh) {
      const activeSession = await resolveActiveSession();
      const versions = await getSyncVersions();
      const cached = await getCacheEntry<StudentData[]>(getStudentsCacheKey(activeSession));
      if (
        cached &&
        Array.isArray(cached.value) &&
        cached.version === (versions.students ?? 0) &&
        (cached.deleteVersion ?? 0) === (versions.studentsDelete ?? 0)
      ) {
        const hit = cached.value.find((s) => s.id === id);
        if (hit) return hit;
      }
    }

    const docRef = doc(db, STUDENTS_COLLECTION, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() } as StudentData;
    }
    return null;
  } catch (error) {
    console.error("Error fetching student: ", error);
    throw error;
  }
};

export const updateStudent = async (id: string, updateData: Partial<StudentData>) => {
  try {
    const payload = {
      ...updateData,
      ...(typeof updateData.email === 'string' ? { email: updateData.email.trim().toLowerCase() } : {}),
      updatedAt: Date.now()
    };
    if (payload.password && !payload.password.startsWith('$2a$') && !payload.password.startsWith('$2b$')) {
      payload.password = bcrypt.hashSync(payload.password, 10);
    }
    const prevVersions = await getSyncVersions();
    const docRef = doc(db, STUDENTS_COLLECTION, id);
    const sanitizedUpdate = cleanStudentWrite(payload);
    await updateDoc(docRef, { ...sanitizedUpdate, serverUpdatedAt: serverTimestamp() } as any);
    const newVer = await bumpSyncVersion('students');
    const activeSession = await resolveActiveSession();
    const sessionKey = getStudentsCacheKey(activeSession);
    const cached = await getCacheEntry<StudentData[]>(sessionKey);
    const movedSession = Boolean(payload.session && activeSession && payload.session !== activeSession);
    const cacheUpToDate =
      cached &&
      cached.version === (prevVersions.students ?? 0) &&
      (cached.deleteVersion ?? 0) === (prevVersions.studentsDelete ?? 0);
    if (!movedSession && cacheUpToDate && cached.value.some((s) => s.id === id)) {
      await patchCachedArray<StudentData>(
        sessionKey,
        'students',
        newVer,
        (list) => list.map((s) => (s.id === id ? { ...s, ...payload } : s))
      );
      await invalidateCachePrefix('students:alumni');
    } else {
      await invalidateCachePrefix('students:');
    }
  } catch (error) {
    console.error("Error updating student: ", error);
    throw error;
  }
};

export const deleteStudent = async (id: string) => {
  try {
    const versions = await getSyncVersions();
    await deleteDoc(doc(db, STUDENTS_COLLECTION, id));
    const newDelVer = await bumpSyncVersion('studentsDelete');
    const activeSession = await resolveActiveSession();
    const sessionKey = getStudentsCacheKey(activeSession);
    const cached = await getCacheEntry<StudentData[]>(sessionKey);
    const cacheUpToDate =
      cached &&
      cached.version === (versions.students ?? 0) &&
      (cached.deleteVersion ?? 0) === (versions.studentsDelete ?? 0);
    if (cacheUpToDate && cached.value.some((s) => s.id === id)) {
      await patchCachedArray<StudentData>(
        sessionKey,
        'students',
        versions.students ?? 0,
        (list) => list.filter((s) => s.id !== id),
        newDelVer
      );
      await invalidateCachePrefix('students:alumni');
    } else {
      await invalidateCachePrefix('students:');
    }
  } catch (error) {
    console.error("Error deleting student: ", error);
    throw error;
  }
};

export const deleteStudentsBatch = async (ids: string[]) => {
  if (ids.length === 0) return;
  try {
    const versions = await getSyncVersions();
    const CHUNK = 400;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const batch = writeBatch(db);
      ids.slice(i, i + CHUNK).forEach((id) => batch.delete(doc(db, STUDENTS_COLLECTION, id)));
      await batch.commit();
    }
    const newDelVer = await bumpSyncVersion('studentsDelete');
    const idSet = new Set(ids);
    const activeSession = await resolveActiveSession();
    const sessionKey = getStudentsCacheKey(activeSession);
    const cached = await getCacheEntry<StudentData[]>(sessionKey);
    const cachedIds = new Set((cached?.value || []).map((s) => s.id).filter(Boolean));
    const cacheUpToDate =
      cached &&
      cached.version === (versions.students ?? 0) &&
      (cached.deleteVersion ?? 0) === (versions.studentsDelete ?? 0);
    if (cacheUpToDate && ids.every((id) => cachedIds.has(id))) {
      await patchCachedArray<StudentData>(
        sessionKey,
        'students',
        versions.students ?? 0,
        (list) => list.filter((s) => !s.id || !idSet.has(s.id)),
        newDelVer
      );
      await invalidateCachePrefix('students:alumni');
    } else {
      await invalidateCachePrefix('students:');
    }
  } catch (error) {
    console.error("Error batch deleting students: ", error);
    throw error;
  }
};

export const updateStudentPassword = async (id: string, password: string) => {
  const prevVersions = await getSyncVersions();
  const hashed =
    password && !password.startsWith('$2a$') && !password.startsWith('$2b$')
      ? bcrypt.hashSync(password, 10)
      : password;
  const updatedAt = Date.now();
  await updateDoc(doc(db, STUDENTS_COLLECTION, id), {
    password: hashed,
    updatedAt,
    serverUpdatedAt: serverTimestamp(),
  });
  const newVer = await bumpSyncVersion('students');
  const activeSession = await resolveActiveSession();
  const sessionKey = getStudentsCacheKey(activeSession);
  const cached = await getCacheEntry<StudentData[]>(sessionKey);
  const cacheUpToDate =
    cached &&
    cached.version === (prevVersions.students ?? 0) &&
    (cached.deleteVersion ?? 0) === (prevVersions.studentsDelete ?? 0);
  if (cacheUpToDate && cached.value.some((s) => s.id === id)) {
    await patchCachedArray<StudentData>(
      sessionKey,
      'students',
      newVer,
      (list) => list.map((s) => (s.id === id ? { ...s, password: hashed, updatedAt } : s))
    );
  } else {
    await invalidateCachePrefix('students:');
  }
};

export interface PromotionMappingItem {
  sourceClassName: string;
  targetClassName: string; // '__GRADUATED__' means archive/alumni
}

export interface SessionRolloverParams {
  sourceSession: string;
  targetSession: string;
  mappings: PromotionMappingItem[];
  carryForwardDues?: boolean;
  excludedStudentIds?: string[]; // Students who left mid/end-year (kept permanently in sourceSession)
}

/**
 * Lifetime Annual Session Rollover:
 * 1. Copies class structure from sourceSession -> targetSession (if targetSession has none yet).
 * 2. Promotes continuing Active students to targetSession & next class, appending their old year into `sessionHistory`.
 * 3. Preserves Graduated & Left students permanently with `status: 'Inactive'` in `sourceSession` (never deleted).
 * 4. Optionally creates 1 Opening Dues Charge in targetSession for students with unpaid sourceSession balances.
 */
export const promoteAndRolloverSession = async (params: SessionRolloverParams): Promise<{
  classesCreated: number;
  promotedCount: number;
  graduatedCount: number;
  duesCarriedCount: number;
}> => {
  const {
    sourceSession,
    targetSession,
    mappings,
    carryForwardDues = false,
    excludedStudentIds = [],
  } = params;

  const excludedSet = new Set(excludedStudentIds);

  // 1. Fetch source & target classes directly
  const [srcClassSnap, tgtClassSnap, srcStudentSnap] = await Promise.all([
    getDocs(query(collection(db, 'school_classes'), where('session', '==', sourceSession))),
    getDocs(query(collection(db, 'school_classes'), where('session', '==', targetSession))),
    getDocs(query(collection(db, STUDENTS_COLLECTION), where('session', '==', sourceSession))),
  ]);

  const targetClassMap = new Map<string, string>(); // key: className__section OR className -> target doc id
  tgtClassSnap.docs.forEach((d) => {
    const dData = d.data();
    const cName = String(dData.className || '').trim().toLowerCase();
    const secs = Array.isArray(dData.sections) ? dData.sections : (dData.sections ? [String(dData.sections)] : []);
    if (cName) {
      if (!targetClassMap.has(cName)) targetClassMap.set(cName, d.id);
      secs.forEach((sec: any) => {
        const sLower = String(sec || '').trim().toLowerCase();
        if (sLower) targetClassMap.set(`${cName}__${sLower}`, d.id);
      });
    }
  });

  let classesCreated = 0;
  if (!srcClassSnap.empty) {
    const classBatch = writeBatch(db);
    srcClassSnap.docs.forEach((d) => {
      const cData = d.data();
      const cName = String(cData.className || '').trim();
      const cLower = cName.toLowerCase();
      const secs = Array.isArray(cData.sections) ? cData.sections : (cData.sections ? [String(cData.sections)] : []);
      const firstSec = String(secs[0] || '').trim().toLowerCase();
      const exactKey = firstSec ? `${cLower}__${firstSec}` : cLower;
      if (!targetClassMap.has(exactKey) && (!firstSec || !targetClassMap.has(cLower))) {
        const newRef = doc(collection(db, 'school_classes'));
        classBatch.set(newRef, { ...cData, session: targetSession });
        if (cLower) {
          if (!targetClassMap.has(cLower)) targetClassMap.set(cLower, newRef.id);
          secs.forEach((sec: any) => {
            const sLower = String(sec || '').trim().toLowerCase();
            if (sLower) targetClassMap.set(`${cLower}__${sLower}`, newRef.id);
          });
        }
        classesCreated++;
      }
    });
    if (classesCreated > 0) {
      await classBatch.commit();
    }
  }

  // Map old classId & className -> source class name
  const sourceClassIdToName = new Map<string, string>();
  srcClassSnap.docs.forEach((d) => {
    sourceClassIdToName.set(d.id, String(d.data().className || '').trim());
  });

  const mappingBySource = new Map<string, string>();
  mappings.forEach((m) => {
    mappingBySource.set(m.sourceClassName.trim().toLowerCase(), m.targetClassName.trim());
  });

  // Optionally precompute source session balances if carryForwardDues is enabled
  const dueByStudent = new Map<string, number>();
  if (carryForwardDues) {
    const srcTxnSnap = await getDocs(
      query(collection(db, 'transactions'), where('session', '==', sourceSession))
    );
    srcTxnSnap.docs.forEach((d) => {
      const t = d.data();
      if (!t.studentId) return;
      const prev = dueByStudent.get(t.studentId) || 0;
      if (t.type === 'Charge') dueByStudent.set(t.studentId, prev + Number(t.amount || 0));
      else if (t.type === 'Income' || t.type === 'Discount') {
        dueByStudent.set(t.studentId, prev - Number(t.amount || 0));
      }
    });
  }

  const ops: Array<{ type: 'updateStudent' | 'updateMark' | 'addTxn'; ref: any; data: Record<string, any> }> = [];
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  let promotedCount = 0;
  let graduatedCount = 0;
  let duesCarriedCount = 0;

  // Tag any legacy untagged exam_marks for sourceSession students so past year marks stay isolated forever
  const srcStudentIds = srcStudentSnap.docs.map((d) => d.id);
  for (let i = 0; i < srcStudentIds.length; i += 30) {
    const slice = srcStudentIds.slice(i, i + 30);
    const marksSnap = await getDocs(query(collection(db, 'exam_marks'), where('studentId', 'in', slice)));
    marksSnap.docs.forEach((mDoc) => {
      if (!mDoc.data().session) {
        ops.push({ type: 'updateMark', ref: mDoc.ref, data: { session: sourceSession } });
      }
    });
  }

  for (const sDoc of srcStudentSnap.docs) {
    const s = { id: sDoc.id, ...(sDoc.data() as StudentData) };
    if (s.status === 'Inactive') continue; // Already archived earlier

    const resolvedSourceClassName =
      sourceClassIdToName.get(s.classId) || String(s.classId || '').trim();
    const mappedTargetName =
      mappingBySource.get(resolvedSourceClassName.toLowerCase()) || resolvedSourceClassName;

    const historyEntry: SessionHistoryEntry = {
      session: sourceSession,
      classId: s.classId,
      className: resolvedSourceClassName,
      sectionId: s.sectionId || 'A',
      rollNumber: s.rollNumber,
      outcome:
        excludedSet.has(sDoc.id)
          ? 'Left'
          : mappedTargetName === '__GRADUATED__'
            ? 'Graduated'
            : 'Promoted',
      recordedAt: nowIso,
    };
    const nextHistory = [...(s.sessionHistory || []), historyEntry];

    if (excludedSet.has(sDoc.id) || mappedTargetName === '__GRADUATED__') {
      ops.push({
        type: 'updateStudent',
        ref: sDoc.ref,
        data: {
          status: 'Inactive',
          alumniStatus: excludedSet.has(sDoc.id) ? 'Left' : 'Graduated',
          leftSession: sourceSession,
          sessionHistory: nextHistory,
          updatedAt: nowMs,
          serverUpdatedAt: serverTimestamp(),
        },
      });
      graduatedCount++;
      continue;
    }

    const secLower = String(s.sectionId || '').trim().toLowerCase();
    const mappedLower = mappedTargetName.toLowerCase();
    const nextClassId =
      (secLower ? targetClassMap.get(`${mappedLower}__${secLower}`) : undefined) ||
      targetClassMap.get(mappedLower) ||
      mappedTargetName ||
      s.classId;
    const unpaid = carryForwardDues ? Math.round(dueByStudent.get(sDoc.id) || 0) : 0;

    ops.push({
      type: 'updateStudent',
      ref: sDoc.ref,
      data: {
        session: targetSession,
        classId: nextClassId,
        previousSession: sourceSession,
        billedMonths: [],
        sessionHistory: nextHistory,
        updatedAt: nowMs,
        serverUpdatedAt: serverTimestamp(),
      },
    });
    promotedCount++;

    if (unpaid > 0) {
      ops.push({
        type: 'addTxn',
        ref: doc(collection(db, 'transactions')),
        data: {
          type: 'Charge',
          category: 'Previous Session Dues',
          chargeType: 'Previous Session Balance',
          amount: unpaid,
          date: nowIso,
          description: `Opening Pending Dues carried from Session ${sourceSession}`,
          studentId: sDoc.id,
          session: targetSession,
          createdAt: nowIso,
          updatedAt: nowMs,
          serverUpdatedAt: serverTimestamp(),
        },
      });
      duesCarriedCount++;
    }
  }

  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    ops.slice(i, i + CHUNK).forEach((op) => {
      if (op.type === 'updateStudent' || op.type === 'updateMark') batch.update(op.ref, op.data);
      else batch.set(op.ref, op.data);
    });
    await batch.commit();
  }

  await bumpSyncVersion('students', 'classes', 'transactions', 'examMarks');
  await invalidateCachePrefix('students:');
  await invalidateCachePrefix('classes:');
  await invalidateCachePrefix('transactions:');
  await invalidateCachePrefix('txn_entity:');
  await invalidateCachePrefix('exam_marks:');

  await autoLog(
    `Session rollover ${sourceSession} -> ${targetSession}: ${promotedCount} promoted, ${graduatedCount} archived`
  );

  return { classesCreated, promotedCount, graduatedCount, duesCarriedCount };
};
