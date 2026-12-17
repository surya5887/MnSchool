import { doc, runTransaction, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getStudents, type StudentData } from './studentService';
import { getClasses } from './classService';
import { getVehicles } from './transportService';
import { batchAddTransactions, type TransactionData } from './financeService';
import { getSchoolSettings } from './settingsService';
import { autoLog } from './auditService';
import { bumpSyncVersion, getSyncVersions, patchCachedArray } from '../lib/erpCache';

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

    const [initialStudents, classes, vehicles] = await Promise.all([
      getStudents(activeSession ? { session: activeSession } : undefined),
      getClasses(activeSession || undefined),
      getVehicles(),
    ]);

    const classMap = new Map<string, number>();
    classes.forEach((c) => {
      const base = Math.max(0, Number(c.monthlyBaseFee) || 0);
      if (c.id) classMap.set(c.id, base);
      if (c.className) classMap.set(c.className, base);
    });

    const transportMap = new Map<string, number>();
    vehicles.forEach((v) => {
      const numericFee = Number(v.monthlyFee);
      const rawFee = Number.isFinite(numericFee)
        ? numericFee
        : parseFloat(String(v.monthlyFee || '').replace(/[^\d.]/g, '')) || 0;
      transportMap.set(v.route, Math.max(0, Math.round(rawFee * 100) / 100));
    });

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const monthName = monthNames[today.getMonth()];
    const todayIso = today.toISOString();

    const buildBillingPlan = (studentList: StudentData[]) => {
      const txnsToCreate: TransactionData[] = [];
      const studentUpdates: Array<{ id: string; billedMonths: string[] }> = [];

      const activeStudents = studentList.filter((s) => s.status === 'Active' || !s.status);
      for (const student of activeStudents) {
        if (!student.id || !student.classId) continue;
        const billedMonths = student.billedMonths || [];
        if (billedMonths.includes(currentMonthKey)) continue;
        if (student.admissionDate) {
          const isoParts = student.admissionDate.split('-');
          const adminDate =
            isoParts.length === 3 && isoParts[0].length === 4
              ? new Date(Number(isoParts[0]), Number(isoParts[1]) - 1, Number(isoParts[2]))
              : new Date(student.admissionDate);
          if (
            !isNaN(adminDate.getTime()) &&
            (adminDate.getFullYear() > currentYear ||
              (adminDate.getFullYear() === currentYear && adminDate.getMonth() > today.getMonth()))
          ) {
            continue;
          }
        }

        let baseFee = classMap.get(student.classId) || 0;
        let generatedForStudent = false;

        const disc = Math.min(100, Math.max(0, Number(student.discountPercent) || 0));
        if (baseFee > 0 && disc > 0) {
          const discount = (baseFee * disc) / 100;
          baseFee = Math.round(Math.max(0, baseFee - discount) * 100) / 100;
        }

        if (baseFee > 0 && isAutoFee) {
          txnsToCreate.push({
            type: 'Charge',
            category: 'Monthly Fee',
            amount: baseFee,
            date: todayIso,
            description: `${monthName} ${currentYear} Base Fee`,
            studentId: student.id,
            chargeType: 'Base Fee',
            session: activeSession || undefined,
          });
          generatedForStudent = true;
        }

        if (
          student.transportRoute &&
          student.transportRoute !== 'Not Required' &&
          student.transportRoute !== '' &&
          isAutoTransport
        ) {
          const tFee = transportMap.get(student.transportRoute) || 0;
          if (tFee > 0) {
            txnsToCreate.push({
              type: 'Charge',
              category: 'Transport Fee',
              amount: tFee,
              date: todayIso,
              description: `${monthName} ${currentYear} Transport/Bus Fee`,
              studentId: student.id,
              chargeType: 'Transport Fee',
              session: activeSession || undefined,
            });
            generatedForStudent = true;
          }
        }

        if (generatedForStudent) {
          studentUpdates.push({
            id: student.id,
            billedMonths: [...billedMonths, currentMonthKey],
          });
        }
      }
      return { txnsToCreate, studentUpdates };
    };

    // Fast in-memory check BEFORE touching Firestore lock so 0 chargeable items = 0 lock reads/writes
    const initialPlan = buildBillingPlan(initialStudents);
    if (initialPlan.txnsToCreate.length === 0) return 0;

    // Short distributed lease lock prevents 2 admins opening ERP at 9:00 AM on the 1st from double-charging
    const safeSession = (activeSession || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
    const lockRef = doc(db, 'schoolSettings', `billingLock_${safeSession}_${currentMonthKey}`);
    const now = Date.now();
    const acquired = await runTransaction(db, async (tx) => {
      const snap = await tx.get(lockRef);
      const data = snap.exists() ? snap.data() : null;
      if (data?.inProgress && now - Number(data.lockedAt || 0) < 120_000) {
        return false;
      }
      tx.set(lockRef, { inProgress: true, lockedAt: now }, { merge: true });
      return true;
    }).catch(() => false);

    if (!acquired) return 0;

    try {
      // Force fresh syncVersions (1 doc read) + delta-synced students so we never double-bill a sibling admin within 30s TTL
      await getSyncVersions(true);
      const freshStudents = await getStudents(activeSession ? { session: activeSession } : undefined);
      const { txnsToCreate, studentUpdates } = buildBillingPlan(freshStudents);

      if (txnsToCreate.length > 0) {
        await batchAddTransactions(txnsToCreate);

        // Update all billedMonths in chunked writeBatch (1 batch commit per 400 students)
        const CHUNK = 400;
        const updatedAt = Date.now();
        for (let i = 0; i < studentUpdates.length; i += CHUNK) {
          const batch = writeBatch(db);
          studentUpdates.slice(i, i + CHUNK).forEach((u) => {
            batch.update(doc(db, 'students', u.id), {
              billedMonths: u.billedMonths,
              updatedAt,
              serverUpdatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        }
        const preBumpVersions = await getSyncVersions();
        const newStudentVer = await bumpSyncVersion('students');
        const updatedMap = new Map(studentUpdates.map((u) => [u.id, u.billedMonths]));
        await patchCachedArray<StudentData>(
          `students:${activeSession || 'ALL'}`,
          'students',
          newStudentVer,
          (list) =>
            list.map((s) =>
              s.id && updatedMap.has(s.id)
                ? { ...s, billedMonths: updatedMap.get(s.id), updatedAt }
                : s
            ),
          undefined,
          {
            expectedVersion: preBumpVersions.students ?? 0,
            expectedDeleteVersion: preBumpVersions.studentsDelete ?? 0,
          }
        );
        await autoLog(
          `Auto-Billing generated ${txnsToCreate.length} fee charges for ${studentUpdates.length} students (${monthName} ${currentYear})`,
          'Success',
          true
        );
      }

      return studentUpdates.length;
    } finally {
      await runTransaction(db, async (tx) => {
        tx.set(lockRef, { inProgress: false, lastCompletedAt: Date.now() }, { merge: true });
      }).catch(() => {});
    }
  } catch (error) {
    console.error("Error in automated billing:", error);
    return 0;
  }
};

// Re-export StudentData type reference cleanly if needed externally
export type { StudentData };
