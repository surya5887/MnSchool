import { collection, addDoc, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion, cachedFetch, invalidateCachePrefix } from '../lib/erpCache';

const FEES_COLLECTION = 'feeGroups';
const FEE_TYPES_COLLECTION = 'feeTypes';

export interface FeeType {
  id?: string;
  name: string;
  code: string;
  description: string;
}

export interface FeeGroup {
  id?: string;
  name: string;
  description: string;
  feeTypes: { feeTypeId: string; amount: number; dueDate: string; fineType: string; fineAmount: number }[];
  totalAmount: number;
}

// Fee Types
export const getFeeTypes = async (forceRefresh = false) => {
  try {
    return await cachedFetch<FeeType[]>(
      'fee_meta:types',
      'settings',
      async () => {
        const querySnapshot = await getDocs(collection(db, FEE_TYPES_COLLECTION));
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FeeType));
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching fee types:", error);
    throw error;
  }
};

export const addFeeType = async (data: FeeType) => {
  try {
    const cleanData: Record<string, any> = {};
    Object.entries(data).forEach(([k, v]) => {
      if (k !== 'id' && v !== undefined) cleanData[k] = v;
    });
    const docRef = await addDoc(collection(db, FEE_TYPES_COLLECTION), cleanData);
    await invalidateCachePrefix('fee_meta:');
    await bumpSyncVersion('settings');
    return docRef.id;
  } catch (error) {
    console.error("Error adding fee type:", error);
    throw error;
  }
};

// Fee Groups
export const getFeeGroups = async (forceRefresh = false) => {
  try {
    return await cachedFetch<FeeGroup[]>(
      'fee_meta:groups',
      'settings',
      async () => {
        const querySnapshot = await getDocs(collection(db, FEES_COLLECTION));
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FeeGroup));
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching fee groups:", error);
    throw error;
  }
};

export const addFeeGroup = async (data: FeeGroup) => {
  try {
    const cleanData: Record<string, any> = {};
    Object.entries(data).forEach(([k, v]) => {
      if (k !== 'id' && v !== undefined) cleanData[k] = v;
    });
    const docRef = await addDoc(collection(db, FEES_COLLECTION), cleanData);
    await invalidateCachePrefix('fee_meta:');
    await bumpSyncVersion('settings');
    return docRef.id;
  } catch (error) {
    console.error("Error adding fee group:", error);
    throw error;
  }
};
