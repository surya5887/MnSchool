import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import bcrypt from 'bcryptjs';

export const getStoredAuthUser = <T extends Record<string, any> = Record<string, any>>(
  preferSessionStorage: boolean = false
): T => {
  try {
    const raw = preferSessionStorage
      ? sessionStorage.getItem('authUser') || localStorage.getItem('authUser')
      : localStorage.getItem('authUser') || sessionStorage.getItem('authUser');
    if (!raw) return {} as T;
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' ? parsed : {}) as T;
  } catch {
    return {} as T;
  }
};

export const verifyAdminPassword = async (password: string): Promise<boolean> => {
  try {
    const authUser = getStoredAuthUser();
    if (!authUser || Object.keys(authUser).length === 0) return false;
    
    // Safety check: Only admins/principals/super admins should be deleting things
    if (!['Principal', 'Admin', 'Super Admin', 'Manager'].includes(authUser.role) || !authUser.id) {
       return false;
    }

    const docRef = doc(db, 'staff', authUser.id);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      const storedPass = docSnap.data().password;
      if (typeof storedPass !== 'string' || !storedPass) return false;
      if (storedPass.startsWith('$2a$') || storedPass.startsWith('$2b$')) {
        return bcrypt.compareSync(password, storedPass);
      } else {
        // Legacy plaintext check just in case
        return password === storedPass;
      }
    }
    
    return false;
  } catch (error) {
    console.error("Error verifying admin password:", error);
    return false;
  }
};
