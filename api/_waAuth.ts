import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { dbNode as db } from './firebase-node.js';

const ADMIN_ROLES = new Set(['Admin', 'Principal', 'Manager', 'Super Admin']);
const ADMIN_STAFF_CACHE_TTL_MS = 60_000;
const adminStaffCache = new Map<string, { role: string; password?: string; status?: string; at: number }>();

let cachedTokenSecret = '';

const sha256Buf = (value: string): Buffer =>
  crypto.createHash('sha256').update(String(value || ''), 'utf8').digest();

const timingSafeStringEqual = (a: string, b: string): boolean => {
  if (!a || !b) return false;
  return crypto.timingSafeEqual(sha256Buf(a), sha256Buf(b));
};

export const getTokenSecret = async (): Promise<string> => {
  const envSecret = process.env.WA_TOKEN_SECRET || process.env.WA_ADMIN_SECRET || '';
  if (envSecret) return envSecret;
  if (cachedTokenSecret) return cachedTokenSecret;

  try {
    const secretRef = doc(db, 'whatsapp_auth', '_server_token_secret');
    const snap = await getDoc(secretRef);
    const existing = snap.exists() ? snap.data()?.secret : undefined;
    if (typeof existing === 'string' && existing.length >= 32) {
      cachedTokenSecret = existing;
      return cachedTokenSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    await setDoc(secretRef, { secret: generated, updatedAt: Date.now() }, { merge: true });
    cachedTokenSecret = generated;
    return cachedTokenSecret;
  } catch {
    // Process-local random fallback so no public or hardcoded repo string is ever used
    cachedTokenSecret = crypto.randomBytes(32).toString('hex');
    return cachedTokenSecret;
  }
};

export const signScopedToken = async (
  payloadObj: Record<string, any>,
  ttlMs = 600_000
): Promise<string> => {
  const payloadJson = JSON.stringify({ ...payloadObj, exp: Date.now() + ttlMs });
  const encoded = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const secret = await getTokenSecret();
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
};

export const verifyScopedToken = async <T extends Record<string, any>>(
  token: string
): Promise<(T & { exp: number }) | null> => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const secret = await getTokenSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || !Number.isFinite(parsed.exp) || Date.now() > parsed.exp) {
      return null;
    }
    return parsed as T & { exp: number };
  } catch {
    return null;
  }
};

export interface VerifiedAdmin {
  userId: string;
  role: string;
  passwordHash?: string;
}

export const extractErpUserId = (req: any): string => {
  const hdr = req.headers?.['x-erp-user-id'] || req.headers?.['X-ERP-User-Id'];
  if (typeof hdr === 'string' && hdr.trim()) return hdr.trim();
  const bodyId = req.body?.userId;
  if (typeof bodyId === 'string' && bodyId.trim()) return bodyId.trim();
  return '';
};

export const verifyErpAdmin = async (req: any, requireFresh = false): Promise<VerifiedAdmin | null> => {
  const userId = extractErpUserId(req);
  if (!userId) return null;

  const cached = !requireFresh ? adminStaffCache.get(userId) : undefined;
  let staffData = cached && Date.now() - cached.at < ADMIN_STAFF_CACHE_TTL_MS ? cached : null;

  if (!staffData) {
    try {
      const snap = await getDoc(doc(db, 'staff', userId));
      if (!snap.exists()) return null;
      const d = snap.data() || {};
      staffData = {
        role: String(d.role || ''),
        password: typeof d.password === 'string' ? d.password : undefined,
        status: String(d.status || 'Active'),
        at: Date.now(),
      };
      adminStaffCache.set(userId, staffData);
    } catch {
      return null;
    }
  }

  if (['Inactive', 'Resigned'].includes(staffData.status || '')) return null;
  if (!ADMIN_ROLES.has(staffData.role)) return null;

  return {
    userId,
    role: staffData.role,
    passwordHash: staffData.password,
  };
};

export const verifyAdminOrSecurityPassword = (
  inputPassword: string,
  adminStoredPassword?: string
): boolean => {
  const pass = String(inputPassword || '');
  if (!pass) return false;

  // 1. Accept any authorized admin's own account password (bcrypt or legacy plaintext)
  if (adminStoredPassword) {
    if (adminStoredPassword.startsWith('$2a$') || adminStoredPassword.startsWith('$2b$')) {
      try {
        if (bcrypt.compareSync(pass, adminStoredPassword)) return true;
      } catch {
        return false;
      }
    } else if (timingSafeStringEqual(pass, adminStoredPassword)) {
      return true;
    }
  }

  // 2. Accept optional server-configured WA_ADMIN_SECRET (no hardcoded backdoor)
  const envSecret = process.env.WA_ADMIN_SECRET;
  if (envSecret && timingSafeStringEqual(pass, envSecret)) return true;

  return false;
};

export const signLinkToken = async (userId: string, ttlMs = 180_000): Promise<string> => {
  const exp = Date.now() + ttlMs;
  const payload = `${userId}.${exp}`;
  const secret = await getTokenSecret();
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
};

export const verifyLinkToken = async (token: string): Promise<string | null> => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!userId || !Number.isFinite(exp) || Date.now() > exp) return null;
  const secret = await getTokenSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${userId}.${expStr}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return userId;
};
