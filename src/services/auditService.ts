import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  where,
  writeBatch,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getStoredAuthUser } from './authService';

const AUDIT_COLLECTION = 'audit_logs';
const AUDIT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes L1 cache

let cachedAuditLogs: AuditLogData[] | null = null;
let cachedAuditLimit = 0;
let cachedAuditAt = 0;

export const clearAuditCache = () => {
  cachedAuditLogs = null;
  cachedAuditLimit = 0;
  cachedAuditAt = 0;
  cachedIpInfo = '';
};

export interface AuditLogData {
  id?: string;
  user: string;
  role: string;
  action: string;
  time: string;
  ip: string;
  status: 'Success' | 'Failed';
}

let cachedIpInfo = '';
export const getClientInfo = async (): Promise<string> => {
  const liveGps = (window as any).latestLocation || (() => {
    try { return localStorage.getItem('mn_last_location'); } catch { return null; }
  })();
  if (liveGps) {
    (window as any).latestLocation = liveGps;
  }
  if (cachedIpInfo && (!liveGps || cachedIpInfo.includes(String(liveGps)))) {
    return cachedIpInfo;
  }
  try {
    const sessionCached = sessionStorage.getItem('mn_client_info_cache');
    if (sessionCached && (!liveGps || sessionCached.includes(String(liveGps)))) {
      cachedIpInfo = sessionCached;
      return sessionCached;
    }
  } catch {
    // ignore storage errors
  }

  let device = "";
  let browser = "";
  const ua = navigator.userAgent;

  if (ua.includes("Firefox")) browser = "Firefox";
  else if (ua.includes("SamsungBrowser")) browser = "Samsung Internet";
  else if (ua.includes("Opera") || ua.includes("OPR")) browser = "Opera";
  else if (ua.includes("Edge") || ua.includes("Edg")) browser = "Edge";
  else if (ua.includes("Chrome")) browser = "Chrome";
  else if (ua.includes("Safari")) browser = "Safari";
  else browser = "Browser";

  if ((navigator as any).userAgentData) {
    try {
      const hints = await (navigator as any).userAgentData.getHighEntropyValues(["model", "platform"]);
      if (hints.platform) {
        device = hints.platform;
        if (hints.model) device += ` ${hints.model}`;
      }
    } catch { /* ignore */ }
  }

  if (!device) {
    if (/android/i.test(ua)) {
      const match = ua.match(/Android [^;]+; ([^)]+)\)/);
      if (match && match[1]) device = `Android (${match[1].split('Build')[0].trim()})`;
      else device = "Android Device";
    }
    else if (/iPad|iPhone|iPod/.test(ua)) device = "Apple iOS Device";
    else if (/Windows/.test(ua)) device = "Windows PC";
    else if (/Mac/.test(ua)) device = "Mac";
    else if (/Linux/.test(ua)) device = "Linux PC";
    else device = "Unknown Device";
  }

  const fullDevice = `${device} - ${browser}`;

  const cachedLoc = (window as any).latestLocation || (() => {
    try { return localStorage.getItem('mn_last_location'); } catch { return null; }
  })();
  if (cachedLoc) {
    (window as any).latestLocation = cachedLoc;
    cachedIpInfo = `${fullDevice} | ${cachedLoc}`;
    try { sessionStorage.setItem('mn_client_info_cache', cachedIpInfo); } catch {}
    return cachedIpInfo;
  }

  try {
    let canReadGeo = true;
    if (navigator.permissions?.query) {
      const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      canReadGeo = perm.state === 'granted';
    }
    if (!canReadGeo || !navigator.geolocation) {
      throw new Error('Geolocation not granted');
    }
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 });
    });
    const formatted = `GPS: ${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
    (window as any).latestLocation = formatted;
    cachedIpInfo = `${fullDevice} | ${formatted}`;
    try { sessionStorage.setItem('mn_client_info_cache', cachedIpInfo); } catch {}
    return cachedIpInfo;
  } catch {
    try {
      const res = await fetch('https://ipapi.co/json/');
      const data = await res.json();
      cachedIpInfo = `${fullDevice} | ${data.ip} (${data.city || 'Unknown'})`;
      try { sessionStorage.setItem('mn_client_info_cache', cachedIpInfo); } catch {}
      return cachedIpInfo;
    } catch {
      return `${fullDevice} | Unknown Location`;
    }
  }
};

export const logAction = async (user: string, role: string, action: string, status: 'Success' | 'Failed' = 'Success') => {
  try {
    const data: AuditLogData = {
      user,
      role,
      action,
      time: new Date().toISOString(),
      ip: await getClientInfo(),
      status
    };
    const docRef = await addDoc(collection(db, AUDIT_COLLECTION), data as any);
    const created: AuditLogData = { id: docRef.id, ...data };
    if (cachedAuditLogs) {
      cachedAuditLogs = [created, ...cachedAuditLogs].slice(0, Math.max(50, cachedAuditLimit));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auditLogAdded', { detail: created }));
    }
  } catch (error) {
    console.error("Error logging action: ", error);
  }
};

export const clearSpamLogs = async () => {
  try {
    const querySnapshot = await getDocs(query(collection(db, AUDIT_COLLECTION), limit(200)));
    const batch = writeBatch(db);
    let count = 0;
    for (const d of querySnapshot.docs) {
      const act = String(d.data().action || '');
      if (act === 'Updated Core Settings' || act.includes('Fee Collected') || act.includes('Expense Logged')) {
        batch.delete(doc(db, AUDIT_COLLECTION, d.id));
        count++;
      }
    }
    if (count > 0) await batch.commit();
  } catch (e) { console.error(e); }
};

export const cleanupExpiredAuditLogsOncePerDay = async () => {
  try {
    const todayKey = new Date().toLocaleDateString('en-CA');
    let lastCleanupDay: string | null = null;
    try { lastCleanupDay = localStorage.getItem('audit_cleanup_day'); } catch { /* ignore */ }
    if (lastCleanupDay === todayKey) return;
    try { localStorage.setItem('audit_cleanup_day', todayKey); } catch { /* ignore */ }

    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const expiredQ = query(
      collection(db, AUDIT_COLLECTION),
      where('time', '<', thirtyDaysAgoIso),
      limit(100)
    );
    const snap = await getDocs(expiredQ);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(doc(db, AUDIT_COLLECTION, d.id)));
      await batch.commit();
    }
  } catch (e) {
    console.warn('Skipped daily audit cleanup:', e);
  }
};

export const getAuditLogs = async (maxLimit: number = 50, forceRefresh = false): Promise<AuditLogData[]> => {
  try {
    if (
      !forceRefresh &&
      cachedAuditLogs &&
      cachedAuditLimit >= maxLimit &&
      Date.now() - cachedAuditAt < AUDIT_CACHE_TTL_MS
    ) {
      return cachedAuditLogs.slice(0, maxLimit);
    }

    // Spark-tier peek optimization: check only the newest 1 doc before fetching 25-200 docs
    if (!forceRefresh && cachedAuditLogs && cachedAuditLogs.length > 0 && cachedAuditLimit >= maxLimit) {
      const topSnap = await getDocs(
        query(collection(db, AUDIT_COLLECTION), orderBy('time', 'desc'), limit(1))
      );
      const topDocId = topSnap.docs[0]?.id;
      if (topDocId && topDocId === cachedAuditLogs[0]?.id) {
        cachedAuditAt = Date.now();
        return cachedAuditLogs.slice(0, maxLimit);
      }
    }

    const q = query(
      collection(db, AUDIT_COLLECTION),
      orderBy('time', 'desc'),
      limit(maxLimit)
    );
    const querySnapshot = await getDocs(q);
    const results = querySnapshot.docs.map(
      (d) => ({ id: d.id, ...(d.data() as object) } as unknown as AuditLogData)
    );

    // Run 30-day expiry cleanup in background at most ONCE per day (never per poll!)
    cleanupExpiredAuditLogsOncePerDay().catch(() => {});

    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const validResults = results.filter((log) => {
      const logTime = new Date(log.time).getTime();
      if (isNaN(logTime)) return true;
      return now - logTime <= THIRTY_DAYS_MS;
    });

    validResults.sort((a, b) => {
      const timeA = new Date(a.time).getTime();
      const timeB = new Date(b.time).getTime();
      return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA);
    });

    cachedAuditLogs = validResults;
    cachedAuditLimit = maxLimit;
    cachedAuditAt = Date.now();

    return validResults;
  } catch (error) {
    console.error("Error fetching audit logs: ", error);
    throw error;
  }
};

export const autoLog = async (action: string, status: 'Success' | 'Failed' = 'Success', systemOverride: boolean = false) => {
  try {
    const authUser = getStoredAuthUser();
    let user = authUser.name || 'Unknown User';
    let role = authUser.role || 'Unknown Role';
    if (systemOverride) {
      user = 'Automatic System';
      role = 'System';
    }
    await logAction(user, role, action, status);
  } catch (e) {
    console.error("Auto log failed", e);
  }
};

export const removeAuditTrailActivatedLog = async () => {
  try {
    const snap = await getDocs(query(collection(db, AUDIT_COLLECTION), limit(100)));
    for (const d of snap.docs) {
      if (d.data().action && d.data().action.includes('Audit Trail Activated')) {
        await deleteDoc(doc(db, AUDIT_COLLECTION, d.id));
      }
    }
  } catch {}
};
