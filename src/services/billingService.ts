import { doc, collection, runTransaction, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getStudents, type StudentData } from './studentService';
import { getClasses } from './classService';
import { getVehicles } from './transportService';
import type { TransactionData } from './financeService';
import { getSchoolSettings } from './settingsService';
import { autoLog } from './auditService';
import { bumpSyncVersion, getSyncVersions, invalidateCachePrefix, patchCachedArray } from '../lib/erpCache';

export const runAutomatedBilling = async (): Promise<number> => {
  try {
    const settings = await getSchoolSettings();
    const isAutoFee = settings?.autoFeeEnabled ?? false;
    const isAutoTransport = settings?.autoTransportFeeEnabled ?? false;

    if (!isAutoFee && !isAutoTransport) return 0;

    let cachedSession = '';
    try { cachedSession = localStorage.getItem('activeSession') || ''; } catch { /* ignore */ }
    const activeSession = settings?.activeSession || cachedSession || '';
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    const currentMonthKey = `${currentYear}-${currentMonth.toString().padStart(2, '0')}`;

    // Guard against accidentally billing future/past months when admin switches to an old academic session (April..March)
    const sessionRange = activeSession.match(/^(\d{4})-(\d{4})$/);
    if (sessionRange) {
      const startYr = Number(sessionRange[1]);
      const endYr = Number(sessionRange[2]);
      const ymNum = currentYear * 100 + currentMonth;
      if (ymNum < startYr * 100 + 4 || ymNum > endYr * 100 + 3) {
        return 0;
      }
    }

    const [initialStudents, classes, vehicles] = await Promise.all([
      getStudents(activeSession ? { session: activeSession } : undefined),
      getClasses(activeSession || undefined),
      getVehicles(),
    ]);

    const classMap = new Map<string, number>();
    classes.forEach((c) => {
      const base = Math.max(0, Number(c.fees?.[0]?.amount ?? c.monthlyBaseFee) || 0);
      if (c.id) classMap.set(c.id, base);
      if (c.className) {
        classMap.set(c.className, base);
        classMap.set(c.className.trim().toLowerCase(), base);
      }
    });

    const transportMap = new Map<string, number>();
    vehicles.forEach((v) => {
      const numericFee = Number(v.monthlyFee);
      const rawFee = Number.isFinite(numericFee)
        ? numericFee
        : parseFloat(String(v.monthlyFee || '').replace(/[^\d.]/g, '')) || 0;
      const cleanFee = Math.max(0, Math.round(rawFee * 100) / 100);
      if (v.route) {
        transportMap.set(v.route, cleanFee);
        transportMap.set(v.route.trim().toLowerCase(), cleanFee);
      }
    });

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const monthName = monthNames[today.getMonth()];
    const todayLocalDateTime = `${currentYear}-${currentMonth.toString().padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}T${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`;
    const todayIso = today.toISOString();

    interface StudentBillingEntry {
      id: string;
      billedMonths: string[];
      billedTuitionMonths: string[];
      billedTransportMonths: string[];
      txns: TransactionData[];
    }

    const buildBillingPlan = (studentList: StudentData[]) => {
      const entries: StudentBillingEntry[] = [];
      let totalTxnsCount = 0;

      const activeStudents = studentList.filter((s) => s.status === 'Active' || !s.status);
      for (const student of activeStudents) {
        if (!student.id || !student.classId) continue;
        const legacyMonths = student.billedMonths || [];
        const tuitionMonths = student.billedTuitionMonths ?? legacyMonths;
        const transportMonths = student.billedTransportMonths ?? legacyMonths;

        const alreadyBilledTuition = tuitionMonths.includes(currentMonthKey);
        const alreadyBilledTransport = transportMonths.includes(currentMonthKey);
        if (alreadyBilledTuition && alreadyBilledTransport) continue;

        if (student.admissionDate) {
          const cleanAdm = String(student.admissionDate).split('T')[0].trim();
          const sepParts = cleanAdm.includes('/') ? cleanAdm.split('/') : cleanAdm.split('-');
          let adminDate = new Date(NaN);
          if (sepParts.length === 3) {
            if (sepParts[0].length === 4) {
              adminDate = new Date(Number(sepParts[0]), Number(sepParts[1]) - 1, Number(sepParts[2]));
            } else if (sepParts[2].length === 4) {
              adminDate = new Date(Number(sepParts[2]), Number(sepParts[1]) - 1, Number(sepParts[0]));
            }
          }
          if (isNaN(adminDate.getTime())) {
            adminDate = new Date(student.admissionDate);
          }
          if (
            !isNaN(adminDate.getTime()) &&
            (adminDate.getFullYear() > currentYear ||
              (adminDate.getFullYear() === currentYear && adminDate.getMonth() > today.getMonth()))
          ) {
            continue;
          }
        }

        const studentTxns: TransactionData[] = [];
        let baseFee = classMap.get(student.classId) ?? classMap.get(student.classId.trim().toLowerCase()) ?? 0;

        const disc = Math.min(100, Math.max(0, Number(student.discountPercent) || 0));
        if (baseFee > 0 && disc > 0) {
          const discount = (baseFee * disc) / 100;
          baseFee = Math.round(Math.max(0, baseFee - discount) * 100) / 100;
        }

        let nextTuition = [...tuitionMonths];
        let nextTransport = [...transportMonths];
        let addedTuition = false;
        let addedTransport = false;

        if (baseFee > 0 && isAutoFee && !alreadyBilledTuition) {
          studentTxns.push({
            type: 'Charge',
            category: 'Monthly Fee',
            amount: baseFee,
            date: todayLocalDateTime,
            description: `${monthName} ${currentYear} Base Fee`,
            studentId: student.id,
            chargeType: 'Base Fee',
            session: activeSession || undefined,
          });
          nextTuition = Array.from(new Set([...tuitionMonths, currentMonthKey]));
          addedTuition = true;
        }

        if (
          student.transportRoute &&
          student.transportRoute !== 'Not Required' &&
          student.transportRoute.trim() !== '' &&
          isAutoTransport &&
          !alreadyBilledTransport
        ) {
          const tFee = transportMap.get(student.transportRoute) ?? transportMap.get(student.transportRoute.trim().toLowerCase()) ?? 0;
          if (tFee > 0) {
            studentTxns.push({
              type: 'Charge',
              category: 'Transport Fee',
              amount: tFee,
              date: todayLocalDateTime,
              description: `${monthName} ${currentYear} Transport/Bus Fee`,
              studentId: student.id,
              chargeType: 'Transport Fee',
              session: activeSession || undefined,
            });
            nextTransport = Array.from(new Set([...transportMonths, currentMonthKey]));
            addedTransport = true;
          }
        }

        if (studentTxns.length > 0 && (addedTuition || addedTransport)) {
          totalTxnsCount += studentTxns.length;
          entries.push({
            id: student.id,
            billedMonths: Array.from(new Set([...legacyMonths, ...nextTuition, ...nextTransport])),
            billedTuitionMonths: nextTuition,
            billedTransportMonths: nextTransport,
            txns: studentTxns,
          });
        }
      }
      return { entries, totalTxnsCount };
    };

    // Fast in-memory check BEFORE touching Firestore lock so 0 chargeable items = 0 lock reads/writes
    const initialPlan = buildBillingPlan(initialStudents);
    if (initialPlan.totalTxnsCount === 0) return 0;

    // Short distributed lease lock prevents 2 admins opening ERP at 9:00 AM on the 1st from double-charging
    const safeSession = (activeSession || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
    const lockRef = doc(db, 'schoolSettings', `billingLock_${safeSession}_${currentMonthKey}`);
    const now = Date.now();
    const lockOwner = `lock_${now}_${Math.random().toString(36).slice(2, 8)}`;
    const acquired = await runTransaction(db, async (tx) => {
      const snap = await tx.get(lockRef);
      const data = snap.exists() ? snap.data() : null;
      if (data?.inProgress && data.owner !== lockOwner && now - Number(data.lockedAt || 0) < 300_000) {
        return false;
      }
      tx.set(lockRef, { inProgress: true, lockedAt: now, owner: lockOwner }, { merge: true });
      return true;
    }).catch(() => false);

    if (!acquired) return 0;

    let committedEntries: StudentBillingEntry[] = [];
    const createdTxns: TransactionData[] = [];
    let preBumpVersions: Awaited<ReturnType<typeof getSyncVersions>> = {};
    const updatedAt = Date.now();

    try {
      // Force fresh syncVersions (1 doc read) + delta-synced students so we never double-bill a sibling admin within 30s TTL
      await getSyncVersions(true);
      const freshStudents = await getStudents(activeSession ? { session: activeSession } : undefined);
      const { entries, totalTxnsCount } = buildBillingPlan(freshStudents);

      if (entries.length > 0 && totalTxnsCount > 0) {
        preBumpVersions = await getSyncVersions();

        // Atomic batch commit: each student's transaction(s) + billedMonths update share the SAME batch (max ~420 writes per batch)
        const STUDENT_CHUNK = 140;
        for (let i = 0; i < entries.length; i += STUDENT_CHUNK) {
          const slice = entries.slice(i, i + STUDENT_CHUNK);
          const batch = writeBatch(db);
          const sliceTxns: TransactionData[] = [];
          slice.forEach((entry) => {
            entry.txns.forEach((txn) => {
              const txnRef = doc(collection(db, 'transactions'));
              const cleanTxn: Record<string, any> = {};
              const rawPayload: TransactionData = {
                ...txn,
                createdAt: txn.createdAt || todayIso,
                updatedAt,
              };
              Object.keys(rawPayload).forEach((k) => {
                if (k !== 'id' && (rawPayload as any)[k] !== undefined) cleanTxn[k] = (rawPayload as any)[k];
              });
              batch.set(txnRef, {
                ...cleanTxn,
                serverUpdatedAt: serverTimestamp(),
              });
              sliceTxns.push({ ...cleanTxn, id: txnRef.id } as TransactionData);
            });
            batch.update(doc(db, 'students', entry.id), {
              billedMonths: entry.billedMonths,
              billedTuitionMonths: entry.billedTuitionMonths,
              billedTransportMonths: entry.billedTransportMonths,
              updatedAt,
              serverUpdatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
          committedEntries.push(...slice);
          createdTxns.push(...sliceTxns);
        }
      }

      return committedEntries.length;
    } finally {
      if (createdTxns.length > 0) {
        try {
          const newTxnVer = await bumpSyncVersion('transactions');
          const newStudentVer = await bumpSyncVersion('students');
          await patchCachedArray<TransactionData>(
            `transactions:${activeSession || 'ALL'}`,
            'transactions',
            newTxnVer,
            (list) => [...createdTxns, ...list],
            undefined,
            {
              expectedVersion: preBumpVersions.transactions ?? 0,
              expectedDeleteVersion: preBumpVersions.transactionsDelete ?? 0,
            }
          );
          await invalidateCachePrefix('transactions:ALL');
          await invalidateCachePrefix('txn_entity:');

          const updatedMap = new Map(committedEntries.map((u) => [u.id, u]));
          await patchCachedArray<StudentData>(
            `students:${activeSession || 'ALL'}`,
            'students',
            newStudentVer,
            (list) =>
              list.map((s) => {
                const upd = s.id ? updatedMap.get(s.id) : undefined;
                return upd
                  ? {
                      ...s,
                      billedMonths: upd.billedMonths,
                      billedTuitionMonths: upd.billedTuitionMonths,
                      billedTransportMonths: upd.billedTransportMonths,
                      updatedAt,
                    }
                  : s;
              }),
            undefined,
            {
              expectedVersion: preBumpVersions.students ?? 0,
              expectedDeleteVersion: preBumpVersions.studentsDelete ?? 0,
            }
          );
          await autoLog(
            `Auto-Billing generated ${createdTxns.length} fee charges for ${committedEntries.length} students (${monthName} ${currentYear})`,
            'Success',
            true
          ).catch(() => {});
        } catch (cacheErr) {
          console.error('Post-billing cache/version sync warning:', cacheErr);
        }
      }
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(lockRef);
        if (!snap.exists() || snap.data()?.owner === lockOwner) {
          tx.set(lockRef, { inProgress: false, lastCompletedAt: Date.now(), owner: lockOwner }, { merge: true });
        }
      }).catch(() => {});
    }
  } catch (error) {
    console.error("Error in automated billing:", error);
    return 0;
  }
};

// Re-export StudentData type reference cleanly if needed externally
export type { StudentData };
