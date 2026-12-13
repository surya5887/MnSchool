import { collection, getDocs, doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion } from '../lib/erpCache';
import { getSchoolSettings, resolveActiveSession, saveSchoolSettings } from './settingsService';

export const migrateMissingSessions = async (): Promise<number> => {
  try {
    if (localStorage.getItem('session_migration_v1_done') === 'true') return 0;

    // Protect fresh browsers/phones from scanning entire lifetime history once server migration completed
    const existingSettings = await getSchoolSettings().catch(() => null);
    if (existingSettings?.sessionMigrationDone) {
      localStorage.setItem('session_migration_v1_done', 'true');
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
          batch.update(doc(db, colName, d.id), { session: activeSession });
          updatedCount++;
        });
        await batch.commit();
      }
    }

    localStorage.setItem('session_migration_v1_done', 'true');
    await saveSchoolSettings({ sessionMigrationDone: true }).catch(() => {});

    if (updatedCount > 0) {
      await bumpSyncVersion('students', 'classes', 'transactions');
    }

    return updatedCount;
  } catch (error) {
    console.error("Migration failed:", error);
    return 0;
  }
};
