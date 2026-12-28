import { collection, getDocs, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion } from '../lib/erpCache';
import { getSchoolSettings, resolveActiveSession, saveSchoolSettings } from './settingsService';

const safeStorageGet = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const safeStorageSet = (key: string, val: string) => {
  try { localStorage.setItem(key, val); } catch { /* ignore */ }
};

export const migrateMissingSessions = async (): Promise<number> => {
  try {
    if (safeStorageGet('session_migration_v1_done') === 'true') return 0;

    // Protect fresh browsers/phones from scanning entire lifetime history once server migration completed
    const existingSettings = await getSchoolSettings().catch(() => null);
    if (existingSettings?.sessionMigrationDone) {
      safeStorageSet('session_migration_v1_done', 'true');
      return 0;
    }

    const activeSession = existingSettings?.activeSession || (await resolveActiveSession());
    if (!activeSession) return 0;

    const collectionsToMigrate = ['students', 'school_classes', 'transactions'];
    let updatedCount = 0;

    for (const colName of collectionsToMigrate) {
      const snapshot = await getDocs(collection(db, colName));
      const docsNeedingUpdate = snapshot.docs.filter((d) => !d.data().session);
      const CHUNK = 400;
      for (let i = 0; i < docsNeedingUpdate.length; i += CHUNK) {
        const batch = writeBatch(db);
        docsNeedingUpdate.slice(i, i + CHUNK).forEach((d) => {
          const patch: Record<string, any> = { session: activeSession };
          if (colName === 'students' || colName === 'transactions') {
            patch.updatedAt = Date.now();
            patch.serverUpdatedAt = serverTimestamp();
          }
          batch.update(doc(db, colName, d.id), patch);
          updatedCount++;
        });
        await batch.commit();
      }
    }

    if (updatedCount > 0) {
      await bumpSyncVersion('students', 'classes', 'transactions');
    }

    await saveSchoolSettings({ sessionMigrationDone: true });
    safeStorageSet('session_migration_v1_done', 'true');

    return updatedCount;
  } catch (error) {
    console.error("Migration failed:", error);
    return 0;
  }
};
