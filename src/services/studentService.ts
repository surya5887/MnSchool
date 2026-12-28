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
import { getClassById } from './classService';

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

export interface IssuedDocumentRecord {
  key: string;
  label: string;
  issued: boolean;
  issuedDate?: string;
  remarks?: string;
  updatedBy?: string;
}

export const DEFAULT_ISSUED_DOCUMENT_ITEMS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'result', label: 'Result / Report Card' },
  { key: 'tc', label: 'Transfer Certificate (TC)' },
  { key: 'cc', label: 'Character Certificate (CC)' },
  { key: 'bc', label: 'Birth Certificate (School Record - BC)' },
];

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
  issuedDocuments?: IssuedDocumentRecord[];
  status?: 'Active' | 'Inactive';
  alumniStatus?: 'Graduated' | 'Left' | '';
  leftSession?: string;
  leftDate?: string;
  leavingReason?: string;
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
  billedTuitionMonths?: string[];
  billedTransportMonths?: string[];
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

    // Check duplicate admissionNo & rollNumber in same session before saving
    const existingSessionStudents = await getStudents({ session: payload.session });
    const trimmedAdm = (payload.admissionNo || '').trim();
    if (trimmedAdm) {
      const dupAdm = existingSessionStudents.find(
        (s) => (s.admissionNo || '').trim().toLowerCase() === trimmedAdm.toLowerCase()
      );
      if (dupAdm) {
        throw new Error(`Admission Number "${trimmedAdm}" is already assigned to ${dupAdm.firstName} ${dupAdm.lastName || ''}.`);
      }
      payload.admissionNo = trimmedAdm;
    } else {
      const yr = String(payload.session || new Date().getFullYear()).slice(0, 4);
      const usedNums = new Set(existingSessionStudents.map((s) => (s.admissionNo || '').trim().toLowerCase()));
      let seq = existingSessionStudents.length + 1;
      let generatedAdm = `MNPS-${yr}-${String(seq).padStart(4, '0')}`;
      while (usedNums.has(generatedAdm.toLowerCase())) {
        seq++;
        generatedAdm = `MNPS-${yr}-${String(seq).padStart(4, '0')}`;
      }
      payload.admissionNo = generatedAdm;
    }

    const trimmedRoll = String(payload.rollNumber ?? '').trim();
    if (trimmedRoll && payload.classId) {
      const secNorm = String(payload.sectionId ?? '').trim().toLowerCase();
      const dupRoll = existingSessionStudents.find(
        (s) =>
          s.status !== 'Inactive' &&
          s.classId === payload.classId &&
          (!secNorm || String(s.sectionId ?? '').trim().toLowerCase() === secNorm) &&
          String(s.rollNumber ?? '').trim().toLowerCase() === trimmedRoll.toLowerCase()
      );
      if (dupRoll) {
        throw new Error(`Roll Number "${trimmedRoll}" is already assigned to ${dupRoll.firstName} ${dupRoll.lastName || ''} in this class/section.`);
      }
      const parsedRoll = Number(trimmedRoll);
      if (Number.isFinite(parsedRoll)) {
        payload.rollNumber = parsedRoll;
      }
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
    const activeSession =
      filters?.session === 'ALL'
        ? null
        : filters?.session || (await resolveActiveSession());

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
    const payload: Partial<StudentData> = {
      ...updateData,
      ...(typeof updateData.email === 'string' ? { email: updateData.email.trim().toLowerCase() } : {}),
      updatedAt: Date.now()
    };
    if (payload.password === '') {
      delete payload.password;
    } else if (payload.password && !payload.password.startsWith('$2a$') && !payload.password.startsWith('$2b$')) {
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
    const loanSnap = await getDocs(query(collection(db, 'library_circulation'), where('memberId', '==', id)));
    if (loanSnap.docs.some((d) => d.data()?.memberType === 'Internal' && d.data()?.status !== 'Returned')) {
      throw new Error('Cannot delete student: an unreturned library book is currently issued to this student.');
    }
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
    for (let i = 0; i < ids.length; i += 30) {
      const slice = ids.slice(i, i + 30);
      const loanSnap = await getDocs(query(collection(db, 'library_circulation'), where('memberId', 'in', slice)));
      if (loanSnap.docs.some((d) => d.data()?.memberType === 'Internal' && d.data()?.status !== 'Returned')) {
        throw new Error('Cannot delete selected students: at least one student still has an unreturned library book.');
      }
    }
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
    const existingTargetDocs = new Map<string, { id: string; sections: string[] }>();
    tgtClassSnap.docs.forEach((d) => {
      const dData = d.data();
      const cName = String(dData.className || '').trim().toLowerCase();
      if (cName && !existingTargetDocs.has(cName)) {
        const secs = Array.isArray(dData.sections) ? dData.sections.map((s: any) => String(s || '').trim()).filter(Boolean) : [];
        existingTargetDocs.set(cName, { id: d.id, sections: secs });
      }
    });

    const classBatch = writeBatch(db);
    let classBatchOps = 0;
    srcClassSnap.docs.forEach((d) => {
      const cData = d.data();
      const cName = String(cData.className || '').trim();
      const cLower = cName.toLowerCase();
      const secs = Array.isArray(cData.sections) ? cData.sections.map((s: any) => String(s || '').trim()).filter(Boolean) : (cData.sections ? [String(cData.sections).trim()] : []);
      const firstSec = String(secs[0] || '').trim().toLowerCase();
      const exactKey = firstSec ? `${cLower}__${firstSec}` : cLower;
      if (!targetClassMap.has(exactKey)) {
        const existingTarget = existingTargetDocs.get(cLower);
        if (existingTarget) {
          const mergedSecs = Array.from(new Set([...existingTarget.sections, ...secs]));
          if (mergedSecs.length > existingTarget.sections.length) {
            classBatch.update(doc(db, 'school_classes', existingTarget.id), { sections: mergedSecs });
            existingTarget.sections = mergedSecs;
            classBatchOps++;
          }
          secs.forEach((sec) => {
            targetClassMap.set(`${cLower}__${sec.toLowerCase()}`, existingTarget.id);
          });
        } else {
          const newRef = doc(collection(db, 'school_classes'));
          classBatch.set(newRef, { ...cData, session: targetSession });
          classBatchOps++;
          if (cLower) {
            if (!targetClassMap.has(cLower)) targetClassMap.set(cLower, newRef.id);
            existingTargetDocs.set(cLower, { id: newRef.id, sections: secs });
            secs.forEach((sec) => {
              const sLower = sec.toLowerCase();
              if (sLower) targetClassMap.set(`${cLower}__${sLower}`, newRef.id);
            });
          }
          classesCreated++;
        }
      }
    });
    if (classBatchOps > 0) {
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
    const isSettled = (s as any).settledForSession === sourceSession;
    const unpaid = carryForwardDues && !isSettled ? Math.round((dueByStudent.get(sDoc.id) || 0) * 100) / 100 : 0;

    ops.push({
      type: 'updateStudent',
      ref: sDoc.ref,
      data: {
        session: targetSession,
        classId: nextClassId,
        previousSession: sourceSession,
        billedMonths: [],
        billedTuitionMonths: [],
        billedTransportMonths: [],
        lateFeesApplied: [],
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
    } else if (unpaid < 0) {
      ops.push({
        type: 'addTxn',
        ref: doc(collection(db, 'transactions')),
        data: {
          type: 'Discount',
          category: 'Advance Balance Carryforward',
          amount: Math.abs(unpaid),
          date: nowIso,
          description: `Opening Advance Balance carried from Session ${sourceSession}`,
          studentId: sDoc.id,
          session: targetSession,
          createdAt: nowIso,
          updatedAt: nowMs,
          serverUpdatedAt: serverTimestamp(),
        },
      });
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

/**
 * Cleanly restores an archived/left student into the active session.
 */
export const restoreStudentToActiveSession = async (student: StudentData): Promise<void> => {
  if (!student.id) throw new Error('Missing student ID');
  const activeSession = (await resolveActiveSession()) || '2026-2027';
  let resolvedClassId = student.classId;

  // Map historical classId cleanly if it belonged to an older session
  let lastHistClass = student.sessionHistory?.[student.sessionHistory.length - 1]?.className;
  if (!lastHistClass && student.classId) {
    const oldCls = await getClassById(student.classId).catch(() => null);
    if (oldCls?.className) lastHistClass = oldCls.className;
  }
  const activeClsSnap = await getDocs(
    query(collection(db, 'school_classes'), where('session', '==', activeSession))
  );
  if (!activeClsSnap.empty) {
    const exactIdMatch = activeClsSnap.docs.find((d) => d.id === student.classId);
    if (!exactIdMatch) {
      const targetName = (lastHistClass || student.classId || '').trim().toLowerCase();
      const targetSec = (student.sectionId || '').trim().toLowerCase();
      const byNameAndSec = activeClsSnap.docs.find((d) => {
        const dData = d.data();
        const secs = Array.isArray(dData.sections) ? dData.sections : [];
        return (
          String(dData.className || '').trim().toLowerCase() === targetName &&
          (!targetSec || secs.some((s: any) => String(s).trim().toLowerCase() === targetSec))
        );
      });
      const byNameOnly = activeClsSnap.docs.find(
        (d) => String(d.data().className || '').trim().toLowerCase() === targetName
      );
      if (byNameAndSec) resolvedClassId = byNameAndSec.id;
      else if (byNameOnly) resolvedClassId = byNameOnly.id;
    }
  }

  await updateStudent(student.id, {
    status: 'Active',
    alumniStatus: '',
    leftSession: '',
    leftDate: '',
    leavingReason: '',
    session: activeSession,
    classId: resolvedClassId,
  });
  await autoLog(`Restored student ${student.firstName} ${student.lastName || ''} to Session ${activeSession}`);
};

/**
 * Explicitly marks a student as Left School mid-session (Naam Katwaya) or Course Completed (Graduated),
 * keeping full history while stopping future active-session billing/rolls.
 */
export const markStudentStatusOutcome = async (
  student: StudentData,
  outcome: 'Left' | 'Graduated',
  opts: { leftSession?: string; leftDate?: string; leavingReason?: string } = {}
): Promise<Partial<StudentData>> => {
  if (!student.id) throw new Error('Missing student ID');
  const activeSession = opts.leftSession || student.session || (await resolveActiveSession()) || '2026-2027';
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const leftDate = opts.leftDate || todayStr;
  const leavingReason =
    (opts.leavingReason || '').trim() ||
    (outcome === 'Left' ? 'Left School Mid-Session (Naam Katwaya)' : 'Course Completed / Passed');
  const patch: Partial<StudentData> = {
    status: 'Inactive',
    alumniStatus: outcome,
    leftSession: activeSession,
    leftDate,
    leavingReason,
  };
  await updateStudent(student.id, patch);
  const label = outcome === 'Left' ? 'Left School (Naam Katwaya)' : 'Course Completed (Graduated)';
  await autoLog(
    `Marked student ${student.firstName} ${student.lastName || ''} as ${label} (${activeSession})`
  ).catch(() => {});
  return patch;
};
