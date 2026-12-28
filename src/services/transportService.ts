import { collection, addDoc, getDocs, query, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addTransaction, type TransactionData } from './financeService';
import { bumpSyncVersion, cachedFetch, invalidateCacheKey } from '../lib/erpCache';
import { autoLog } from './auditService';

const TRANSPORT_COLLECTION = 'transport_vehicles';
const VEHICLES_CACHE_KEY = 'vehicles:all';

export interface VehicleData {
  id?: string;
  vehicleNo: string;
  route: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  monthlyFee: number;
  status: 'Running' | 'Maintenance' | 'Off-Duty';
  lastMaintenanceDate?: string;
  // Legacy support for older docs during transition
  driver?: string;
  occupancy?: string;
}

const cleanVehicleWrite = <T extends Record<string, any>>(obj: T): Record<string, any> => {
  const out: Record<string, any> = {};
  Object.keys(obj).forEach((k) => {
    if (k !== 'id' && obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
};

export const addVehicle = async (data: Omit<VehicleData, 'id'>) => {
  try {
    const docRef = await addDoc(collection(db, TRANSPORT_COLLECTION), cleanVehicleWrite(data));
    await invalidateCacheKey(VEHICLES_CACHE_KEY);
    await bumpSyncVersion('transport');
    await autoLog(`Added transport vehicle ${data.vehicleNo} (${data.route})`).catch(() => {});
    return docRef.id;
  } catch (error) {
    console.error("Error adding vehicle: ", error);
    throw error;
  }
};

export const updateVehicle = async (id: string, data: Partial<VehicleData>) => {
  try {
    const docRef = doc(db, TRANSPORT_COLLECTION, id);
    await updateDoc(docRef, cleanVehicleWrite(data) as any);
    await invalidateCacheKey(VEHICLES_CACHE_KEY);
    await bumpSyncVersion('transport');
    await autoLog(`Updated transport vehicle ${data.vehicleNo || id}`).catch(() => {});
  } catch (error) {
    console.error("Error updating vehicle: ", error);
    throw error;
  }
};

export const deleteVehicle = async (id: string) => {
  try {
    const docRef = doc(db, TRANSPORT_COLLECTION, id);
    await deleteDoc(docRef);
    await invalidateCacheKey(VEHICLES_CACHE_KEY);
    await bumpSyncVersion('transport');
    await autoLog(`Deleted transport vehicle #${id.slice(-6)}`).catch(() => {});
  } catch (error) {
    console.error("Error deleting vehicle: ", error);
    throw error;
  }
};

export const getVehicles = async (forceRefresh = false): Promise<VehicleData[]> => {
  try {
    return await cachedFetch<VehicleData[]>(
      VEHICLES_CACHE_KEY,
      'transport',
      async () => {
        const q = query(collection(db, TRANSPORT_COLLECTION));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(docSnap => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            vehicleNo: d.vehicleNo || '',
            route: d.route || '',
            driverName: d.driverName || d.driver || '',
            driverPhone: d.driverPhone || '',
            capacity: Number(d.capacity) || Number(d.occupancy) || 0,
            monthlyFee: Number(d.monthlyFee) || 0,
            status: d.status || 'Running',
            lastMaintenanceDate: d.lastMaintenanceDate || ''
          } as VehicleData;
        });
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching vehicles: ", error);
    throw error;
  }
};

export const logTransportExpense = async (
  vehicleId: string,
  vehicleNo: string,
  amount: number,
  category: 'Transport Fuel' | 'Transport Maintenance' | 'Driver Salary',
  description: string,
  date: string
) => {
  try {
    const transaction: TransactionData = {
      type: 'Expense',
      category: category,
      amount: Math.max(0, Math.round((Number(amount) || 0) * 100) / 100),
      date: date,
      description: `[${vehicleNo}] ${description}`,
      // Optionally link using referenceId if we need to filter by vehicle later
      referenceId: vehicleId
    };
    return await addTransaction(transaction);
  } catch (error) {
    console.error("Error logging transport expense: ", error);
    throw error;
  }
};
