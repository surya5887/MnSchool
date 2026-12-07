import { collection, addDoc, getDocs, getDoc, query, deleteDoc, doc, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addTransaction } from './financeService';
import { bumpSyncVersion, cachedFetch, invalidateCachePrefix } from '../lib/erpCache';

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

// ----------------- BOOKS -----------------

export const addBook = async (data: Omit<BookData, 'id'>) => {
  const activeSession = localStorage.getItem('activeSession');
  if (activeSession && !data.session) data.session = activeSession;
  const docRef = await addDoc(collection(db, 'library_books'), data);
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  return docRef.id;
};

export const getBooks = async (forceRefresh = false): Promise<BookData[]> => {
  const activeSession = localStorage.getItem('activeSession');
  return await cachedFetch<BookData[]>(
    `library:books:${activeSession || 'ALL'}`,
    'library',
    async () => {
      let q = query(collection(db, 'library_books'));
      if (activeSession) {
        q = query(collection(db, 'library_books'), where("session", "==", activeSession));
      }
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as BookData));
    },
    { forceRefresh }
  );
};

export const updateBook = async (id: string, data: Partial<BookData>) => {
  await updateDoc(doc(db, 'library_books', id), data);
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
};

export const deleteBook = async (id: string) => {
  await deleteDoc(doc(db, 'library_books', id));
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
};

// ----------------- EXTERNAL MEMBERS -----------------

export const addExternalMember = async (data: Omit<ExternalMemberData, 'id'>, registrationFee: number) => {
  const activeSession = localStorage.getItem('activeSession');
  if (activeSession && !data.session) data.session = activeSession;
  const docRef = await addDoc(collection(db, 'library_external_members'), data);
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');

  if (registrationFee > 0) {
    await addTransaction({
      type: 'Income',
      category: 'Library Membership',
      amount: registrationFee,
      date: new Date().toISOString(),
      description: `Membership fee for ${data.name} (${data.memberId})`,
      paymentMethod: 'Cash',
      referenceId: docRef.id
    });
  }
  return docRef.id;
};

export const getExternalMembers = async (forceRefresh = false): Promise<ExternalMemberData[]> => {
  const activeSession = localStorage.getItem('activeSession');
  return await cachedFetch<ExternalMemberData[]>(
    `library:ext_members:${activeSession || 'ALL'}`,
    'library',
    async () => {
      let q = query(collection(db, 'library_external_members'));
      if (activeSession) {
        q = query(collection(db, 'library_external_members'), where("session", "==", activeSession));
      }
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ExternalMemberData));
    },
    { forceRefresh }
  );
};

// ----------------- CIRCULATION -----------------

export const issueBook = async (data: Omit<CirculationLogData, 'id'>) => {
  const activeSession = localStorage.getItem('activeSession');
  if (activeSession && !data.session) data.session = activeSession;

  const bookRef = doc(db, 'library_books', data.bookId);
  const bookSnap = await getDoc(bookRef);
  if (bookSnap.exists()) {
    const book = bookSnap.data() as BookData;
    if (book.availableCopies > 0) {
      await updateDoc(bookRef, { availableCopies: book.availableCopies - 1 });
    } else {
      throw new Error("No copies available");
    }
  }

  const docRef = await addDoc(collection(db, 'library_circulation'), data);
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
  return docRef.id;
};

export const returnBook = async (circulationId: string, bookId: string, fineAmount: number) => {
  const bookRef = doc(db, 'library_books', bookId);
  const bookSnap = await getDoc(bookRef);
  if (bookSnap.exists()) {
    const book = bookSnap.data() as BookData;
    await updateDoc(bookRef, { availableCopies: book.availableCopies + 1 });
  }

  const circRef = doc(db, 'library_circulation', circulationId);
  await updateDoc(circRef, {
    status: 'Returned',
    returnDate: new Date().toISOString(),
    fineAmount: fineAmount
  });
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');

  if (fineAmount > 0) {
    const circSnap = await getDoc(circRef);
    if (circSnap.exists()) {
      const circData = circSnap.data() as CirculationLogData;
      await addTransaction({
        type: 'Income',
        category: 'Library Fine',
        amount: fineAmount,
        date: new Date().toISOString(),
        description: `Late return fine for book ${circData.bookTitle}`,
        paymentMethod: 'Cash',
        referenceId: circData.memberId
      });
    }
  }
};

export const getCirculationLogs = async (forceRefresh = false): Promise<CirculationLogData[]> => {
  const activeSession = localStorage.getItem('activeSession');
  return await cachedFetch<CirculationLogData[]>(
    `library:circulation:${activeSession || 'ALL'}`,
    'library',
    async () => {
      let q = query(collection(db, 'library_circulation'));
      if (activeSession) {
        q = query(collection(db, 'library_circulation'), where("session", "==", activeSession));
      }
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as CirculationLogData));
    },
    { forceRefresh }
  );
};

// ----------------- READING ROOM -----------------

export const checkInReadingRoom = async (data: Omit<ReadingRoomLogData, 'id'>) => {
  const activeSession = localStorage.getItem('activeSession');
  if (activeSession && !data.session) data.session = activeSession;
  const docRef = await addDoc(collection(db, 'library_reading_room'), data);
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
  const activeSession = localStorage.getItem('activeSession');
  return await cachedFetch<ReadingRoomLogData[]>(
    `library:reading_room:${activeSession || 'ALL'}`,
    'library',
    async () => {
      let q = query(collection(db, 'library_reading_room'));
      if (activeSession) {
        q = query(collection(db, 'library_reading_room'), where("session", "==", activeSession));
      }
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ReadingRoomLogData));
    },
    { forceRefresh }
  );
};

// Legacy support
export const updateBookStatus = async (id: string, status: string, issuedTo?: string) => {
  await updateDoc(doc(db, 'library_books', id), { status, issuedTo: issuedTo || null });
  await invalidateCachePrefix('library:');
  await bumpSyncVersion('library');
};
