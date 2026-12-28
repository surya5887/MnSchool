import { doc, updateDoc, deleteDoc, collection, query, where, getDocs, addDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import bcrypt from 'bcryptjs';
import { getSchoolSettings, saveSchoolSettings } from './settingsService';
import { bumpSyncVersion, invalidateCacheKey } from '../lib/erpCache';
import { getStaffIncludingSuperAdmin } from './staffService';

const safeStorageGet = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const safeStorageSet = (key: string, val: string) => {
  try { localStorage.setItem(key, val); } catch { /* ignore */ }
};

export const getAdminByEmail = async (email: string) => {
  const q = query(collection(db, 'staff'), where('email', '==', email));
  const snap = await getDocs(q);
  if (!snap.empty) {
    return { id: snap.docs[0].id, ...snap.docs[0].data() } as any;
  }
  return null;
};


export const createDefaultAdminIfNeeded = async () => {
  try {
    // Gate bootstrap seeding permanently so 1,000 families opening Login don't burn 5 reads/visit
    if (safeStorageGet('default_admins_seeded_v1') === 'true') return;

    const existingSettings = await getSchoolSettings().catch(() => null);
    if (existingSettings?.adminsSeeded) {
      safeStorageSet('default_admins_seeded_v1', 'true');
      return;
    }

    try {
      const oldAdminsSnap = await getDocs(collection(db, 'admins'));
      if (!oldAdminsSnap.empty) {
        for (const oldDoc of oldAdminsSnap.docs) {
          const adminData = oldDoc.data();
          if (adminData.email) {
            const staffQ = query(collection(db, 'staff'), where('email', '==', adminData.email));
            const staffSnap = await getDocs(staffQ);
            if (staffSnap.empty) {
              await addDoc(collection(db, 'staff'), {
                ...adminData,
                status: 'Active',
                createdAt: new Date().toISOString()
              });
            }
          }
          await deleteDoc(oldDoc.ref);
        }
      }
    } catch (e) {
      console.warn('Migration ignored', e);
    }

    const admin = await getAdminByEmail('mnpsharsoli@gmail.com');
    if (!admin) {
      const hashedPassword = bcrypt.hashSync('admin@8393', 10);
      await addDoc(collection(db, 'staff'), {
        email: 'mnpsharsoli@gmail.com',
        password: hashedPassword,
        role: 'Principal',
        name: 'Principal / Admin',
        status: 'Active'
      });
    }

    const manager = await getAdminByEmail('manager@mnps.in');
    if (!manager) {
      const hashedPassword = bcrypt.hashSync('manager@2026', 10);
      await addDoc(collection(db, 'staff'), {
        email: 'manager@mnps.in',
        password: hashedPassword,
        role: 'Manager',
        name: 'Manager',
        status: 'Active'
      });
    }

    const superAdmin = await getAdminByEmail('superadmin@mnps.in');
    if (!superAdmin) {
      const hashedPassword = bcrypt.hashSync('super@2026', 10);
      await addDoc(collection(db, 'staff'), {
        email: 'superadmin@mnps.in',
        password: hashedPassword,
        role: 'Super Admin',
        name: 'Super Admin',
        status: 'Active'
      });
    }

    safeStorageSet('default_admins_seeded_v1', 'true');
    await invalidateCacheKey('staff:all').catch(() => {});
    await bumpSyncVersion('staff').catch(() => {});
    await saveSchoolSettings({ adminsSeeded: true }).catch(() => {});
  } catch (error) {
    console.error('Error creating default admins', error);
  }
};


export const getAllAdmins = async () => {
  const allStaff = await getStaffIncludingSuperAdmin();
  const admins = allStaff.filter((a) => ['Super Admin', 'Admin', 'Principal', 'Manager'].includes(a.role));

  const uniqueEmails = new Set<string>();
  const uniqueAdmins = [];

  for (const admin of admins) {
    const normEmail = (admin.email || '').trim().toLowerCase();
    if (normEmail && uniqueEmails.has(normEmail)) {
      continue;
    }
    if (normEmail) uniqueEmails.add(normEmail);
    uniqueAdmins.push(admin);
  }

  return uniqueAdmins;
};

export const updateAdminCredentials = async (id: string, email: string, name: string, password?: string) => {
  const adminRef = doc(db, 'staff', id);
  const updateData: any = { email: email.trim().toLowerCase(), name, updatedAt: Date.now() };
  if (password) {
    updateData.password = bcrypt.hashSync(password, 10);
  }
  await updateDoc(adminRef, updateData);
  await invalidateCacheKey('staff:all');
  await bumpSyncVersion('staff');
};

export const setupInitialProfiles = async () => {
  if (safeStorageGet('profiles_setup') || safeStorageGet('default_admins_seeded_v1') === 'true') return;
  const existingSettings = await getSchoolSettings().catch(() => null);
  if (existingSettings?.adminsSeeded) {
    safeStorageSet('profiles_setup', 'true');
    return;
  }
  const snap = await getDocs(collection(db, 'staff'));
  let updatedAny = false;
  for (const d of snap.docs) {
    const data = d.data();
    if (data.role === 'Principal' && data.name === 'Principal / Admin') {
      await updateDoc(doc(db, 'staff', d.id), { name: 'Mohd Arif', updatedAt: Date.now() });
      updatedAny = true;
    } else if (data.role === 'Manager' && data.name === 'Manager') {
      await updateDoc(doc(db, 'staff', d.id), { name: 'Mufti Shariq', updatedAt: Date.now() });
      updatedAny = true;
    }
  }
  if (updatedAny) {
    await invalidateCacheKey('staff:all').catch(() => {});
    await bumpSyncVersion('staff').catch(() => {});
  }
  safeStorageSet('profiles_setup', 'true');
};
