import { collection, addDoc, getDocs, deleteDoc, doc, updateDoc, runTransaction } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addTransaction } from './financeService';
import { bumpSyncVersion, cachedFetch, invalidateCachePrefix } from '../lib/erpCache';
import { resolveActiveSession } from './settingsService';
import { autoLog } from './auditService';

export interface BookData {
  id?: string;
  bookId: string; // Accession No
  title: string;
  author: string;
  publisher?: string;
  isbn?: string;
  category: string;
  totalCopies: number;
  availableCopies: number;
  price?: number;
  rackNumber?: string;
  status?: string; // Legacy support
  issuedTo?: string; // Legacy support
  session?: string;
}

export interface ExternalMemberData {
  id?: string;
  memberId: string;
  name: string;
  phone: string;
  address?: string;
  joinDate: string;
  validTill: string;
  isActive: boolean;
  session?: string;
}

export interface CirculationLogData {
  id?: string;
  bookId: string; // Document ID of the book
  bookAccessionNo: string;
  bookTitle: string;
  memberType: 'Internal' | 'External' | 'Staff';
  memberId: string; // Document ID of the member (student, staff, or external)
  memberName: string;
  issueDate: string;
  dueDate: string;
  returnDate?: string;
  fineAmount?: number;
  status: 'Issued' | 'Returned' | 'Overdue';
  session?: string;
}

export interface ReadingRoomLogData {
  id?: string;
  date: string; // YYYY-MM-DD
  memberType: 'Internal' | 'External' | 'Staff';
  memberId: string;
  memberName: string;
  seatNumber: string;
  inTime: string;
  outTime?: string;
  session?: string;
}

const cleanLibWrite = <T extends Record<string, any>>(obj: T): Record<string, any> => {
  const out: Record<string, any> = {};
  Object.keys(obj).forEach((k) => {
    if (k !== 'id' && obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
};

// ----------------- BOOKS -----------------

export const addBook = async (data: Omit<BookData, 'id'>) => {
  const activeSession = await resolveActiveSession();
  const payload = cleanLibWrite(activeSession && !data.session ? { ...data, session: activeSession } : { ...data });
  const docRef = await addDoc(collection(db, 'library_books'), payload);
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Added library book: ${payload.title} (${payload.bookId})`).catch(() => {});
  return docRef.id;
};

export const getBooks = async (forceRefresh = false): Promise<BookData[]> => {
  return await cachedFetch<BookData[]>(
    'library:books:ALL',
    'library',
    async () => {
      // Books are permanent school library inventory across academic sessions
      const querySnapshot = await getDocs(collection(db, 'library_books'));
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as BookData));
    },
    { forceRefresh }
  );
};

export const updateBook = async (id: string, data: Partial<BookData>) => {
  await updateDoc(doc(db, 'library_books', id), cleanLibWrite(data));
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Updated library book ${data.title || data.bookId || id}`).catch(() => {});
};

export const deleteBook = async (id: string) => {
  await deleteDoc(doc(db, 'library_books', id));
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Deleted library book #${id.slice(-6)}`).catch(() => {});
};

// ----------------- EXTERNAL MEMBERS -----------------

export const addExternalMember = async (data: Omit<ExternalMemberData, 'id'>, registrationFee: number) => {
  const activeSession = await resolveActiveSession();
  const payload = cleanLibWrite(activeSession && !data.session ? { ...data, session: activeSession } : { ...data });
  const docRef = await addDoc(collection(db, 'library_external_members'), payload);
  try {
    if (registrationFee > 0) {
      await addTransaction({
        type: 'Income',
        category: 'Library Membership',
        amount: registrationFee,
        date: new Date().toISOString(),
        description: `Membership fee for ${payload.name} (${payload.memberId})`,
        paymentMethod: 'Cash',
        referenceId: docRef.id
      });
    }
  } catch (txnErr) {
    await deleteDoc(doc(db, 'library_external_members', docRef.id)).catch(() => {});
    throw txnErr;
  }
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Registered external library member: ${payload.name} (${payload.memberId})`).catch(() => {});
  return docRef.id;
};

export const updateExternalMember = async (id: string, data: Partial<ExternalMemberData>, renewalFee = 0) => {
  await updateDoc(doc(db, 'library_external_members', id), cleanLibWrite(data));
  if (renewalFee > 0) {
    await addTransaction({
      type: 'Income',
      category: 'Library Membership',
      amount: renewalFee,
      date: new Date().toISOString(),
      description: `Membership renewal for ${data.name || id} (${data.memberId || id})`,
      paymentMethod: 'Cash',
      referenceId: id,
    });
  }
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Updated external library member: ${data.name || id}`).catch(() => {});
};

export const deleteExternalMember = async (id: string) => {
  await deleteDoc(doc(db, 'library_external_members', id));
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Deleted external library member #${id.slice(-6)}`).catch(() => {});
};

export const getExternalMembers = async (forceRefresh = false): Promise<ExternalMemberData[]> => {
  return await cachedFetch<ExternalMemberData[]>(
    'library:ext_members:ALL',
    'library',
    async () => {
      // External library memberships persist across school session changes
      const querySnapshot = await getDocs(collection(db, 'library_external_members'));
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ExternalMemberData));
    },
    { forceRefresh }
  );
};

// ----------------- CIRCULATION -----------------

export const issueBook = async (data: Omit<CirculationLogData, 'id'>) => {
  const activeSession = await resolveActiveSession();
  const payload = cleanLibWrite(activeSession && !data.session ? { ...data, session: activeSession } : { ...data });

  const bookRef = doc(db, 'library_books', payload.bookId);
  const circRef = doc(collection(db, 'library_circulation'));

  await runTransaction(db, async (tx) => {
    const bookSnap = await tx.get(bookRef);
    if (!bookSnap.exists()) {
      throw new Error("Selected book not found");
    }
    const book = bookSnap.data() as BookData;
    const avail = Number(book.availableCopies) || 0;
    if (avail <= 0) {
      throw new Error("No copies available");
    }
    tx.update(bookRef, { availableCopies: avail - 1 });
    tx.set(circRef, payload);
  });

  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Issued library book "${payload.bookTitle}" to ${payload.memberName}`).catch(() => {});
  return circRef.id;
};

export const returnBook = async (
  circulationId: string,
  bookId: string,
  fineAmount: number,
  fineMode: 'cash' | 'student_charge' = 'cash'
) => {
  const circRef = doc(db, 'library_circulation', circulationId);
  const bookRef = doc(db, 'library_books', bookId);
  const safeFine = Math.max(0, Math.round((Number(fineAmount) || 0) * 100) / 100);

  const txResult = await runTransaction(db, async (tx) => {
    const circSnap = await tx.get(circRef);
    if (!circSnap.exists()) {
      throw new Error("Circulation record not found");
    }
    const circData = circSnap.data() as CirculationLogData;
    if (circData.status === 'Returned') {
      return null;
    }

    const bookSnap = await tx.get(bookRef);
    if (bookSnap.exists()) {
      const book = bookSnap.data() as BookData;
      const currentAvail = Number(book.availableCopies) || 0;
      const maxCopies = Number(book.totalCopies) || (currentAvail + 1);
      tx.update(bookRef, { availableCopies: Math.min(maxCopies, Math.max(0, currentAvail + 1)) });
    }

    tx.update(circRef, {
      status: 'Returned',
      returnDate: new Date().toISOString(),
      fineAmount: safeFine
    });
    return circData;
  });

  if (!txResult) return;

  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  await autoLog(`Returned library book "${txResult.bookTitle}" (Fine: ₹${safeFine})`).catch(() => {});

  if (safeFine > 0) {
    const isInternalStudent = txResult.memberType === 'Internal' && Boolean(txResult.memberId);
    const activeSession = await resolveActiveSession();
    const txnSession = txResult.session || activeSession || undefined;
    if (fineMode === 'student_charge' && isInternalStudent) {
      await addTransaction({
        type: 'Charge',
        category: 'Library Fine',
        amount: safeFine,
        date: new Date().toISOString(),
        description: `Late return fine for book ${txResult.bookTitle}`,
        studentId: txResult.memberId,
        chargeType: 'Library Fine',
        referenceId: txResult.memberId,
        ...(txnSession ? { session: txnSession } : {}),
      });
    } else {
      await addTransaction({
        type: 'Income',
        category: 'Library Fine',
        amount: safeFine,
        date: new Date().toISOString(),
        description: `Late return fine for book ${txResult.bookTitle}`,
        paymentMethod: 'Cash',
        ...(isInternalStudent ? { studentId: txResult.memberId } : {}),
        referenceId: txResult.memberId,
        ...(txnSession ? { session: txnSession } : {}),
      });
    }
  }
};

export const getCirculationLogs = async (forceRefresh = false): Promise<CirculationLogData[]> => {
  const activeSession = await resolveActiveSession();
  const allLogs = await cachedFetch<CirculationLogData[]>(
    'library:circulation:ALL',
    'library',
    async () => {
      const querySnapshot = await getDocs(collection(db, 'library_circulation'));
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as CirculationLogData));
    },
    { forceRefresh }
  );
  // Keep active session logs plus any unreturned loans from prior sessions
  return activeSession
    ? allLogs.filter(log => !log.session || log.session === activeSession || log.status !== 'Returned')
    : allLogs;
};

// ----------------- READING ROOM -----------------

export const checkInReadingRoom = async (data: Omit<ReadingRoomLogData, 'id'>) => {
  const activeSession = await resolveActiveSession();
  const payload = cleanLibWrite(activeSession && !data.session ? { ...data, session: activeSession } : { ...data });
  const docRef = await addDoc(collection(db, 'library_reading_room'), payload);
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  return docRef.id;
};

export const checkOutReadingRoom = async (logId: string) => {
  await updateDoc(doc(db, 'library_reading_room', logId), {
    outTime: new Date().toISOString()
  });
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
};

export const getReadingRoomLogs = async (forceRefresh = false): Promise<ReadingRoomLogData[]> => {
  const activeSession = await resolveActiveSession();
  const allLogs = await cachedFetch<ReadingRoomLogData[]>(
    'library:reading_room:ALL',
    'library',
    async () => {
      const querySnapshot = await getDocs(collection(db, 'library_reading_room'));
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ReadingRoomLogData));
    },
    { forceRefresh }
  );
  // Keep active session logs plus any currently checked-in (un-exited) visitors
  return activeSession
    ? allLogs.filter(log => !log.session || log.session === activeSession || !log.outTime)
    : allLogs;
};

// Legacy support
export const updateBookStatus = async (id: string, status: string, issuedTo?: string) => {
  await updateDoc(doc(db, 'library_books', id), { status, issuedTo: issuedTo || null });
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
};
