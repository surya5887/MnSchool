import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion, cachedFetch, getSyncVersions, setCacheEntry } from '../lib/erpCache';

const SETTINGS_COLLECTION = 'schoolSettings';
const SETTINGS_DOC_ID = 'general';
const SETTINGS_CACHE_KEY = 'settings:general';

export interface SchoolSettingsData {
  schoolName: string;
  shortName: string;
  email: string;
  phone: string;
  address: string;
  website?: string;
  recognitionText?: string;
  logoUrl?: string;
  faviconUrl?: string;
  signatureUrl?: string;
  twoFactorAuth?: boolean;
  admissionDocuments?: string[];
  customChargeTypes?: string[];
  academicSessions?: string[];
  activeSession?: string;
  feeReminderTemplate?: string;
  feeReceiptTemplate?: string;
  lastBillingMonth?: string;
  autoFeeEnabled?: boolean;
  autoTransportFeeEnabled?: boolean;
  adminsSeeded?: boolean;
  sessionMigrationDone?: boolean;
}

export const getSchoolSettings = async (forceRefresh = false): Promise<SchoolSettingsData | null> => {
  try {
    return await cachedFetch<SchoolSettingsData | null>(
      SETTINGS_CACHE_KEY,
      'settings',
      async () => {
        const docRef = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          return docSnap.data() as SchoolSettingsData;
        }
        return null;
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching school settings: ", error);
    throw error;
  }
};

export const saveSchoolSettings = async (settings: Partial<SchoolSettingsData> & Record<string, any>) => {
  try {
    const docRef = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
    await setDoc(docRef, settings, { merge: true });
    const newVer = await bumpSyncVersion('settings');
    const existing = await cachedFetch<SchoolSettingsData | null>(
      SETTINGS_CACHE_KEY,
      'settings',
      async () => settings as SchoolSettingsData
    ).catch(() => null);
    const merged = existing ? { ...existing, ...settings } : (settings as SchoolSettingsData);
    await setCacheEntry(SETTINGS_CACHE_KEY, merged, newVer);
  } catch (error) {
    console.error("Error saving school settings: ", error);
    throw error;
  }
};

let activeSessionPromise: Promise<string | null> | null = null;

/**
 * Resolves the current academic session reliably even on fresh browsers or
 * child-first mounts before Layout finishes loading settings.
 */
export const resolveActiveSession = async (): Promise<string | null> => {
  try {
    const cached = localStorage.getItem('activeSession');
    if (cached) return cached;
  } catch { /* ignore storage errors */ }

  if (!activeSessionPromise) {
    activeSessionPromise = getSchoolSettings()
      .then((settings) => {
        const session = settings?.activeSession || null;
        if (session) {
          try {
            localStorage.setItem('activeSession', session);
          } catch { /* ignore */ }
        }
        return session;
      })
      .catch(() => null)
      .finally(() => {
        activeSessionPromise = null;
      });
  }

  return activeSessionPromise;
};

export const patchLocalSettingsCache = async (partial: Partial<SchoolSettingsData>) => {
  try {
    const versions = await getSyncVersions();
    const ver = versions.settings ?? 0;
    const current = await getSchoolSettings();
    if (current) {
      await setCacheEntry(SETTINGS_CACHE_KEY, { ...current, ...partial }, ver);
    }
  } catch {
    // non-fatal
  }
};
