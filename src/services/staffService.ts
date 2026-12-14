import { autoLog } from './auditService';
import { collection, addDoc, getDocs, getDoc, doc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import bcrypt from 'bcryptjs';
import {
  bumpSyncVersion,
  cachedFetch,
  getCacheEntry,
  getSyncVersions,
  patchCachedArray,
} from '../lib/erpCache';

const STAFF_COLLECTION = 'staff';
const STAFF_CACHE_KEY = 'staff:all';

export interface StaffData {
  id?: string;
  customId?: string;
  name: string;
  role: string;
  department: string;
  joinDate: string;
  salary: number;
  salaryStatus?: 'Paid' | 'Pending';
  status: 'Active' | 'Inactive' | 'On Leave' | 'Resigned';
  email?: string;
  phone?: string;
  photoUrl?: string;
  address?: string;
  aadharNumber?: string;
  cast?: string;
  religion?: string;
  qualification?: string;
  password?: string;
  assignedClass?: string;
  assignedSection?: string;
  documents?: { name: string; url: string }[];
  createdAt?: string;
  updatedAt?: number;
  experience?: string;
  subject?: string;
}

export const addStaff = async (staffData: StaffData) => {
  try {
    if (typeof staffData.email === 'string') {
      staffData.email = staffData.email.trim().toLowerCase();
    }
    staffData.createdAt = new Date().toISOString();
    staffData.updatedAt = Date.now();
    staffData.salaryStatus = staffData.salaryStatus || 'Pending';

    // Auto-generate password: FirstName + Last 4 of Contact
    if (!staffData.password) {
      const firstName = staffData.name ? staffData.name.split(' ')[0].trim() : 'Staff';
      const phoneStr = (staffData.phone || '').replace(/\D/g, '');
      const last4 = phoneStr.length >= 4 ? phoneStr.slice(-4) : '0000';
      staffData.password = `${firstName}${last4}`;
    }

    // Hash the password securely
    staffData.password = bcrypt.hashSync(staffData.password, 10);

    const docRef = await addDoc(collection(db, STAFF_COLLECTION), staffData as any);
    const created: StaffData = { ...staffData, id: docRef.id };
    const newVer = await bumpSyncVersion('staff');
    await patchCachedArray<StaffData>(STAFF_CACHE_KEY, 'staff', newVer, (list) => [...list, created]);
    await autoLog(`Added new staff member: ${staffData.name}`);
    return docRef.id;
  } catch (error) {
    console.error("Error adding staff: ", error);
    throw error;
  }
};

export const getStaff = async (forceRefresh = false): Promise<StaffData[]> => {
  try {
    const allStaff = await cachedFetch<StaffData[]>(
      STAFF_CACHE_KEY,
      'staff',
      async () => {
        const querySnapshot = await getDocs(collection(db, STAFF_COLLECTION));
        return querySnapshot.docs.map(
          (d) => ({ id: d.id, ...(d.data() as object) } as unknown as StaffData)
        );
      },
      { forceRefresh, deleteDomain: 'staffDelete' }
    );
    return allStaff.filter((s) => s.role !== 'Super Admin');
  } catch (error) {
    console.error("Error fetching staff: ", error);
    throw error;
  }
};

export const updateStaffStatus = async (id: string, status: StaffData['status']) => {
  try {
    const updatedAt = Date.now();
    await updateDoc(doc(db, STAFF_COLLECTION, id), { status, updatedAt });
    const newVer = await bumpSyncVersion('staff');
    await patchCachedArray<StaffData>(STAFF_CACHE_KEY, 'staff', newVer, (list) =>
      list.map((s) => (s.id === id ? { ...s, status, updatedAt } : s))
    );
  } catch (error) {
    console.error("Error updating staff status: ", error);
    throw error;
  }
};

export const updateStaffSalaryStatus = async (id: string, salaryStatus: 'Paid' | 'Pending') => {
  try {
    const updatedAt = Date.now();
    await updateDoc(doc(db, STAFF_COLLECTION, id), { salaryStatus, updatedAt });
    const newVer = await bumpSyncVersion('staff');
    await patchCachedArray<StaffData>(STAFF_CACHE_KEY, 'staff', newVer, (list) =>
      list.map((s) => (s.id === id ? { ...s, salaryStatus, updatedAt } : s))
    );
  } catch (error) {
    console.error("Error updating staff salary status: ", error);
    throw error;
  }
};

export const updateStaff = async (id: string, staffData: Partial<StaffData>) => {
  try {
    const payload = {
      ...staffData,
      ...(typeof staffData.email === 'string' ? { email: staffData.email.trim().toLowerCase() } : {}),
      updatedAt: Date.now()
    };
    if (payload.password && !payload.password.startsWith('$2a$') && !payload.password.startsWith('$2b$')) {
      payload.password = bcrypt.hashSync(payload.password, 10);
    }
    await updateDoc(doc(db, STAFF_COLLECTION, id), payload as any);
    const newVer = await bumpSyncVersion('staff');
    await patchCachedArray<StaffData>(STAFF_CACHE_KEY, 'staff', newVer, (list) =>
      list.map((s) => (s.id === id ? { ...s, ...payload } : s))
    );
  } catch (error) {
    console.error("Error updating staff: ", error);
    throw error;
  }
};

export const getStaffById = async (id: string): Promise<StaffData | null> => {
  try {
    const versions = await getSyncVersions();
    const cached = await getCacheEntry<StaffData[]>(STAFF_CACHE_KEY);
    if (
      cached &&
      cached.version === (versions.staff ?? 0) &&
      (cached.deleteVersion ?? 0) === (versions.staffDelete ?? 0)
    ) {
      const hit = cached.value.find((s) => s.id === id);
      if (hit) return hit;
    }

    const docRef = doc(db, STAFF_COLLECTION, id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { id: docSnap.id, ...(docSnap.data() as object) } as unknown as StaffData;
    }
    return null;
  } catch (error) {
    console.error("Error fetching staff by id: ", error);
    throw error;
  }
};

export const deleteStaff = async (id: string) => {
  try {
    await deleteDoc(doc(db, STAFF_COLLECTION, id));
    const versions = await getSyncVersions();
    const newDelVer = await bumpSyncVersion('staffDelete');
    await patchCachedArray<StaffData>(
      STAFF_CACHE_KEY,
      'staff',
      versions.staff ?? 0,
      (list) => list.filter((s) => s.id !== id),
      newDelVer
    );
  } catch (error) {
    console.error("Error deleting staff: ", error);
    throw error;
  }
};

export const deleteStaffBatch = async (ids: string[]) => {
  if (ids.length === 0) return;
  try {
    const CHUNK = 400;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const batch = writeBatch(db);
      ids.slice(i, i + CHUNK).forEach((id) => batch.delete(doc(db, STAFF_COLLECTION, id)));
      await batch.commit();
    }
    const versions = await getSyncVersions();
    const newDelVer = await bumpSyncVersion('staffDelete');
    const idSet = new Set(ids);
    await patchCachedArray<StaffData>(
      STAFF_CACHE_KEY,
      'staff',
      versions.staff ?? 0,
      (list) => list.filter((s) => !s.id || !idSet.has(s.id)),
      newDelVer
    );
  } catch (error) {
    console.error("Error batch deleting staff: ", error);
    throw error;
  }
};

export const updateStaffPassword = async (id: string, password: string) => {
  const hashed =
    password && !password.startsWith('$2a$') && !password.startsWith('$2b$')
      ? bcrypt.hashSync(password, 10)
      : password;
  const updatedAt = Date.now();
  await updateDoc(doc(db, STAFF_COLLECTION, id), { password: hashed, updatedAt });
  const newVer = await bumpSyncVersion('staff');
  await patchCachedArray<StaffData>(STAFF_CACHE_KEY, 'staff', newVer, (list) =>
    list.map((s) => (s.id === id ? { ...s, password: hashed, updatedAt } : s))
  );
};

