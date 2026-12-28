import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import axios from 'axios';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { dbNode as db } from './firebase-node.js';
import { WA_SESSION_ID, WhatsAppSessionError, normalizePhoneDigits, withWhatsAppSocket } from './_waClient.js';
import { getTokenSecret, signScopedToken, verifyErpAdmin, verifyScopedToken } from './_waAuth.js';

export const maxDuration = 60;

const ADMIN_ROLES = new Set(['Admin', 'Principal', 'Manager', 'Super Admin']);
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 45 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_SECRET_DOC = doc(db, 'server_secrets', 'email_otp');

interface EmailOtpServerConfig {
  enabled: boolean;
  provider: 'smtp' | 'resend';
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  resendApiKey: string;
  fromEmail: string;
  fromName: string;
}

const escapeHtmlText = (val: string): string =>
  String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isEmailLike = (raw: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim());

const buildPhoneLookupVariants = (raw: string): string[] => {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10) return [];
  const last10 = digits.length === 10 ? digits : digits.slice(-10);
  return Array.from(
    new Set(
      [
        trimmed,
        digits,
        last10,
        `+${digits}`,
        `+91${last10}`,
        `91${last10}`,
        `0${last10}`,
        `+91 ${last10}`,
      ].filter((v) => v && v.replace(/\D/g, '').length >= 10)
    )
  ).slice(0, 10);
};

const hmacOtp = (secret: string, challengeId: string, otp: string): string =>
  crypto.createHmac('sha256', secret).update(`${challengeId}:${otp}`).digest('hex');

const maskEmail = (email: string): string => {
  const [user, domain] = email.split('@');
  if (!user || !domain) return email;
  const visible = user.length <= 2 ? user[0] : `${user.slice(0, 2)}***`;
  return `${visible}@${domain}`;
};

const maskPhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return raw;
  return `******${digits.slice(-4)}`;
};

const loadEmailConfig = async (): Promise<EmailOtpServerConfig> => {
  let dbData: Record<string, any> = {};
  try {
    const snap = await getDoc(EMAIL_SECRET_DOC);
    if (snap.exists()) dbData = snap.data() || {};
  } catch {
    // ignore read error; fall back to env
  }

  const envHost = process.env.SMTP_HOST || (process.env.SMTP_USER ? 'smtp.gmail.com' : '');
  const envPort = Number(process.env.SMTP_PORT || 465);
  const envUser = process.env.SMTP_USER || '';
  const envPass = process.env.SMTP_PASS || '';
  const envResend = process.env.RESEND_API_KEY || '';
  const envFrom = process.env.SMTP_FROM || envUser || '';

  const provider: 'smtp' | 'resend' =
    dbData.provider === 'resend' || (!dbData.smtpUser && !envUser && (dbData.resendApiKey || envResend))
      ? 'resend'
      : 'smtp';

  const smtpUser = String(dbData.smtpUser ?? envUser).trim();
  const smtpPass = String(dbData.smtpPass ?? envPass);
  const resendApiKey = String(dbData.resendApiKey ?? envResend).trim();
  const fromEmail = String(dbData.fromEmail ?? (smtpUser || envFrom)).trim();

  const hasCredentials =
    provider === 'resend' ? Boolean(resendApiKey && fromEmail) : Boolean(smtpUser && smtpPass);

  return {
    enabled: dbData.enabled !== false && hasCredentials,
    provider,
    smtpHost: String(dbData.smtpHost || envHost || 'smtp.gmail.com').trim(),
    smtpPort: Number(dbData.smtpPort || envPort || 465),
    smtpUser,
    smtpPass,
    resendApiKey,
    fromEmail,
    fromName: String(dbData.fromName || 'School ERP Portal').trim(),
  };
};

const getSchoolBrandName = async (): Promise<string> => {
  try {
    const snap = await getDoc(doc(db, 'schoolSettings', 'general'));
    if (snap.exists()) {
      const name = snap.data()?.schoolName;
      if (typeof name === 'string' && name.trim()) return name.trim();
    }
  } catch {
    // fallback below
  }
  return 'School ERP Portal';
};

const sendEmailMessage = async (
  cfg: EmailOtpServerConfig,
  toEmail: string,
  subject: string,
  html: string,
  text: string
) => {
  if (!cfg.enabled) {
    throw new WhatsAppSessionError(
      'Email OTP is not configured yet. Ask Admin to configure Gmail SMTP or Resend in System Settings, or sign in via Mobile Number (WhatsApp OTP).',
      400,
      'EMAIL_NOT_CONFIGURED'
    );
  }

  const senderHeader = cfg.fromName
    ? `"${cfg.fromName.replace(/"/g, '')}" <${cfg.fromEmail || cfg.smtpUser}>`
    : cfg.fromEmail || cfg.smtpUser;

  if (cfg.provider === 'resend') {
    await axios.post(
      'https://api.resend.com/emails',
      {
        from: senderHeader,
        to: [toEmail],
        subject,
        html,
        text,
      },
      {
        headers: {
          Authorization: `Bearer ${cfg.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );
    return;
  }

  const port = Number(cfg.smtpPort) || 465;
  const transporter = nodemailer.createTransport({
    host: cfg.smtpHost || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: {
      user: cfg.smtpUser,
      pass: cfg.smtpPass,
    },
    connectionTimeout: 12000,
    greetingTimeout: 10000,
  });

  await transporter.sendMail({
    from: senderHeader,
    to: toEmail,
    subject,
    text,
    html,
  });
};

const sendWhatsAppOtp = async (phoneInput: string, text: string) => {
  const normalizedDigits = normalizePhoneDigits(phoneInput);
  if (!normalizedDigits || normalizedDigits.length < 10) {
    throw new WhatsAppSessionError('Please enter a valid 10-digit WhatsApp mobile number.', 400, 'INVALID_PHONE');
  }

  await withWhatsAppSocket(
    async (sock) => {
      const checkResults = await sock.onWhatsApp(normalizedDigits);
      const match = Array.isArray(checkResults)
        ? checkResults.find((item: any) => item?.exists)
        : undefined;

      if (!match?.jid) {
        throw new WhatsAppSessionError(
          `Mobile number +${normalizedDigits} is not registered on WhatsApp.`,
          400,
          'NOT_ON_WHATSAPP'
        );
      }
      await sock.sendMessage(match.jid, { text });
    },
    { sessionId: WA_SESSION_ID, timeoutMs: 25000 }
  );
};

const lookupAccounts = async (
  role: 'Student' | 'Teacher',
  identifier: string
): Promise<{
  channel: 'email' | 'whatsapp';
  normalizedTarget: string;
  eligibleDocs: Array<{ id: string; data: Record<string, any> }>;
  rejectedReason?: string;
}> => {
  const trimmed = identifier.trim();
  const isEmail = trimmed.includes('@');

  if (isEmail) {
    if (!isEmailLike(trimmed)) {
      throw new WhatsAppSessionError('Please enter a valid Email ID.', 400, 'INVALID_EMAIL');
    }
    const normalizedEmail = trimmed.toLowerCase();
    const colName = role === 'Student' ? 'students' : 'staff';
    const snap = await getDocs(query(collection(db, colName), where('email', '==', normalizedEmail)));
    const rawDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() || {} }));
    return filterEligibleDocs(role, 'email', normalizedEmail, rawDocs);
  }

  const variants = buildPhoneLookupVariants(trimmed);
  if (variants.length === 0) {
    throw new WhatsAppSessionError(
      'Please enter a valid Email ID or 10-digit Mobile Number.',
      400,
      'INVALID_IDENTIFIER'
    );
  }

  const last10 = variants.find((v) => /^\d{10}$/.test(v)) || trimmed.replace(/\D/g, '').slice(-10);
  const byId = new Map<string, { id: string; data: Record<string, any> }>();

  if (role === 'Student') {
    const fields = ['parentPhone', 'phone', 'motherPhone'];
    const snaps = await Promise.all(
      fields.map((f) => getDocs(query(collection(db, 'students'), where(f, 'in', variants))))
    );
    snaps.forEach((snap) => {
      snap.docs.forEach((d) => {
        if (!byId.has(d.id)) byId.set(d.id, { id: d.id, data: d.data() || {} });
      });
    });
  } else {
    const snap = await getDocs(query(collection(db, 'staff'), where('phone', 'in', variants)));
    snap.docs.forEach((d) => {
      if (!byId.has(d.id)) byId.set(d.id, { id: d.id, data: d.data() || {} });
    });
  }

  return filterEligibleDocs(role, 'whatsapp', last10, Array.from(byId.values()));
};

const filterEligibleDocs = (
  role: 'Student' | 'Teacher',
  channel: 'email' | 'whatsapp',
  normalizedTarget: string,
  rawDocs: Array<{ id: string; data: Record<string, any> }>
) => {
  if (role === 'Student') {
    // Allow both Active and Inactive / Left / Graduated students so archived students can always access their records
    return { channel, normalizedTarget, eligibleDocs: rawDocs };
  }

  const eligibleDocs: Array<{ id: string; data: Record<string, any> }> = [];
  let sawInactive = false;
  let sawAdmin = false;
  let sawOtherRole = '';

  for (const item of rawDocs) {
    const docRole = String(item.data.role || '').trim();
    if (ADMIN_ROLES.has(docRole)) {
      sawAdmin = true;
      continue;
    }
    if (docRole && docRole !== 'Teacher') {
      sawOtherRole = docRole;
      continue;
    }
    if (['Inactive', 'Resigned'].includes(String(item.data.status || ''))) {
      sawInactive = true;
      continue;
    }
    eligibleDocs.push(item);
  }

  let rejectedReason: string | undefined;
  if (eligibleDocs.length === 0 && rawDocs.length > 0) {
    if (sawAdmin) rejectedReason = 'Admin/Principal accounts must sign in using Password on the Admin tab.';
    else if (sawInactive) rejectedReason = 'This teacher account is inactive. Contact school administration.';
    else if (sawOtherRole) rejectedReason = `Portal login is limited to Teachers (${sawOtherRole} account cannot log in here).`;
  }

  return { channel, normalizedTarget, eligibleDocs, rejectedReason };
};

const buildClassLookupMap = async (): Promise<Map<string, string>> => {
  const map = new Map<string, string>();
  try {
    const snap = await getDocs(collection(db, 'school_classes'));
    snap.docs.forEach((d) => {
      const data = d.data() || {};
      if (data.className) map.set(d.id, String(data.className));
    });
  } catch {
    // non-fatal
  }
  return map;
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const action = String(req.body?.action || '').trim();

  try {
    // ==================== ADMIN EMAIL OTP CONFIGURATION ====================
    if (action === 'get-email-config') {
      const admin = await verifyErpAdmin(req);
      if (!admin) return res.status(401).json({ error: 'Unauthorized: Admin login required.' });

      const cfg = await loadEmailConfig();
      const snap = await getDoc(EMAIL_SECRET_DOC).catch(() => null);
      const saved = snap?.exists() ? snap.data() || {} : {};
      return res.status(200).json({
        enabled: cfg.enabled,
        provider: cfg.provider,
        smtpHost: cfg.smtpHost,
        smtpPort: cfg.smtpPort,
        smtpUser: cfg.smtpUser,
        hasSmtpPass: Boolean(cfg.smtpPass),
        hasResendKey: Boolean(cfg.resendApiKey),
        fromEmail: cfg.fromEmail,
        fromName: cfg.fromName,
        envFallbackActive: !snap?.exists() && cfg.enabled,
        updatedAt: saved.updatedAt || null,
      });
    }

    if (action === 'save-email-config') {
      const admin = await verifyErpAdmin(req, true);
      if (!admin) return res.status(401).json({ error: 'Unauthorized: Admin login required.' });

      const body = req.body || {};
      const existingSnap = await getDoc(EMAIL_SECRET_DOC).catch(() => null);
      const prev = existingSnap?.exists() ? existingSnap.data() || {} : {};

      const provider: 'smtp' | 'resend' = body.provider === 'resend' ? 'resend' : 'smtp';
      const smtpHost = String(body.smtpHost || 'smtp.gmail.com').trim();
      const smtpPort = Math.max(1, Math.min(65535, Number(body.smtpPort) || 465));
      const smtpUser = String(body.smtpUser || '').trim();
      const smtpPass = typeof body.smtpPass === 'string' && body.smtpPass.trim()
        ? body.smtpPass.trim()
        : String(prev.smtpPass || '');
      const resendApiKey = typeof body.resendApiKey === 'string' && body.resendApiKey.trim()
        ? body.resendApiKey.trim()
        : String(prev.resendApiKey || '');
      const fromEmail = String(body.fromEmail || smtpUser || '').trim();
      const fromName = String(body.fromName || 'School ERP Portal').trim();
      const enabled = body.enabled !== false;

      if (enabled && provider === 'smtp' && (!smtpUser || !smtpPass)) {
        return res.status(400).json({ error: 'SMTP Email ID and App Password are required.' });
      }
      if (enabled && provider === 'resend' && (!resendApiKey || !fromEmail)) {
        return res.status(400).json({ error: 'Resend API Key and Sender Email are required.' });
      }

      await setDoc(
        EMAIL_SECRET_DOC,
        {
          enabled,
          provider,
          smtpHost,
          smtpPort,
          smtpUser,
          smtpPass,
          resendApiKey,
          fromEmail,
          fromName,
          updatedAt: Date.now(),
          updatedBy: admin.userId,
        },
        { merge: true }
      );

      return res.status(200).json({ success: true, message: 'Email OTP configuration saved.' });
    }

    if (action === 'test-email-config') {
      const admin = await verifyErpAdmin(req, true);
      if (!admin) return res.status(401).json({ error: 'Unauthorized: Admin login required.' });

      const recipient = String(req.body?.testEmail || '').trim().toLowerCase();
      if (!isEmailLike(recipient)) {
        return res.status(400).json({ error: 'Please enter a valid Test Email address.' });
      }

      const cfg = await loadEmailConfig();
      const schoolName = await getSchoolBrandName();
      await sendEmailMessage(
        cfg,
        recipient,
        `${schoolName} — Test Email OTP Connection`,
        `<div style="font-family:Arial,sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:10px;">
          <h2 style="margin:0 0 10px 0;color:#4f46e5;">${escapeHtmlText(schoolName)}</h2>
          <p>Your Email OTP configuration is working cleanly! Students and Teachers can now receive login and password-reset OTPs on Email.</p>
        </div>`,
        `${schoolName} — Your Email OTP setup is working properly.`
      );
      return res.status(200).json({ success: true, message: `Test email sent to ${recipient}.` });
    }

    // ==================== REQUEST OTP (EMAIL ONLY OR WHATSAPP ONLY) ====================
    if (action === 'request-otp') {
      const role = req.body?.role === 'Teacher' ? 'Teacher' : req.body?.role === 'Student' ? 'Student' : null;
      if (!role) {
        return res.status(400).json({ error: 'OTP login and Forgot Password are available for Student and Teacher accounts.' });
      }

      const identifier = String(req.body?.identifier || '').trim();
      const purpose: 'login' | 'reset' = req.body?.purpose === 'reset' ? 'reset' : 'login';
      if (!identifier) {
        return res.status(400).json({ error: 'Please enter your Email ID or Mobile Number.' });
      }

      const { channel, normalizedTarget, eligibleDocs, rejectedReason } = await lookupAccounts(role, identifier);
      if (rejectedReason) {
        return res.status(403).json({ error: rejectedReason, code: 'ACCOUNT_RESTRICTED' });
      }
      if (eligibleDocs.length === 0) {
        return res.status(404).json({
          error: `No ${role} account found with this ${channel === 'email' ? 'Email ID' : 'Mobile Number'}.`,
          code: 'NOT_FOUND',
        });
      }

      const rateKey = `${role}_${channel}_${crypto.createHash('sha256').update(normalizedTarget).digest('hex').slice(0, 24)}`;
      const rateRef = doc(db, 'otp_rate_limits', rateKey);
      const rateSnap = await getDoc(rateRef).catch(() => null);
      if (rateSnap?.exists()) {
        const lastSentAt = Number(rateSnap.data()?.lastSentAt || 0);
        const elapsed = Date.now() - lastSentAt;
        if (elapsed < OTP_COOLDOWN_MS) {
          const waitSec = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
          return res.status(429).json({
            error: `Please wait ${waitSec} seconds before requesting another OTP.`,
            code: 'COOLDOWN',
          });
        }
      }

      const secret = await getTokenSecret();
      const challengeId = `otp_${crypto.randomBytes(16).toString('hex')}`;
      const otp = String(crypto.randomInt(100000, 1000000));
      const otpHash = hmacOtp(secret, challengeId, otp);
      const schoolName = await getSchoolBrandName();
      const actionLabel = purpose === 'reset' ? 'Password Reset' : 'Portal Login';

      if (channel === 'email') {
        const emailCfg = await loadEmailConfig();
        await sendEmailMessage(
          emailCfg,
          normalizedTarget,
          `${schoolName} — Your ${actionLabel} OTP (${otp})`,
          `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="margin:0 0 8px 0;color:#4f46e5;">${escapeHtmlText(schoolName)}</h2>
            <p style="margin:0 0 16px 0;color:#475569;font-size:14px;">Use this one-time password for <strong>${escapeHtmlText(role)} ${actionLabel}</strong>:</p>
            <div style="font-size:32px;font-weight:800;letter-spacing:6px;text-align:center;padding:16px;background:#eef2ff;color:#312e81;border-radius:10px;margin-bottom:16px;">${otp}</div>
            <p style="margin:0;color:#64748b;font-size:12px;">This OTP expires in 10 minutes. Never share this code with anyone.</p>
          </div>`,
          `${schoolName}\n\nYour ${role} ${actionLabel} OTP is: ${otp}\nValid for 10 minutes. Do not share with anyone.`
        );
      } else {
        await sendWhatsAppOtp(
          normalizedTarget,
          `*${schoolName}*\n\nYour ${role} ${actionLabel} OTP is: *${otp}*\n\nValid for 10 minutes. Do not share this code with anyone.`
        );
      }

      const now = Date.now();
      await Promise.all([
        setDoc(doc(db, 'otp_challenges', challengeId), {
          challengeId,
          role,
          channel,
          purpose,
          targetKey: normalizedTarget,
          otpHash,
          accountIds: eligibleDocs.map((d) => d.id),
          attempts: 0,
          verified: false,
          consumed: false,
          createdAt: now,
          expiresAt: now + OTP_TTL_MS,
        }),
        setDoc(rateRef, { lastSentAt: now, channel }, { merge: true }),
      ]);

      return res.status(200).json({
        success: true,
        challengeId,
        channel,
        targetPreview: channel === 'email' ? maskEmail(normalizedTarget) : maskPhone(normalizedTarget),
        message:
          channel === 'email'
            ? `OTP sent to your Email ID (${maskEmail(normalizedTarget)}).`
            : `OTP sent to your WhatsApp number (${maskPhone(normalizedTarget)}).`,
      });
    }

    // ==================== VERIFY OTP ====================
    if (action === 'verify-otp') {
      const challengeId = String(req.body?.challengeId || '').trim();
      const otpInput = String(req.body?.otp || '').replace(/\D/g, '').trim();
      if (!challengeId || otpInput.length !== 6) {
        return res.status(400).json({ error: 'Please enter the 6-digit OTP.' });
      }

      const challengeRef = doc(db, 'otp_challenges', challengeId);
      const snap = await getDoc(challengeRef);
      if (!snap.exists()) {
        return res.status(404).json({ error: 'OTP session expired or invalid. Please request a new OTP.' });
      }

      const ch = snap.data() || {};
      if (ch.consumed) {
        return res.status(400).json({ error: 'This OTP has already been used. Please request a new OTP.' });
      }
      if (Date.now() > Number(ch.expiresAt || 0)) {
        return res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
      }
      const attempts = Number(ch.attempts || 0);
      if (attempts >= MAX_OTP_ATTEMPTS) {
        return res.status(429).json({ error: 'Too many wrong attempts. Please request a new OTP.' });
      }

      const nextAttempts = attempts + 1;
      await updateDoc(challengeRef, { attempts: nextAttempts });

      const secret = await getTokenSecret();
      const candidateHash = hmacOtp(secret, challengeId, otpInput);
      const expectedBuf = Buffer.from(String(ch.otpHash || ''), 'hex');
      const actualBuf = Buffer.from(candidateHash, 'hex');
      const isValid = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

      if (!isValid) {
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
        return res.status(400).json({
          error:
            remaining > 0
              ? `Incorrect OTP. ${remaining} attempt(s) remaining.`
              : 'Incorrect OTP. Limit reached — please request a new OTP.',
        });
      }

      await updateDoc(challengeRef, { verified: true, verifiedAt: Date.now() });

      const role: 'Student' | 'Teacher' = ch.role === 'Teacher' ? 'Teacher' : 'Student';
      const accountIds: string[] = Array.isArray(ch.accountIds) ? ch.accountIds : [];
      const colName = role === 'Student' ? 'students' : 'staff';
      const classMap = role === 'Student' && accountIds.length > 1 ? await buildClassLookupMap() : null;

      const accounts: Array<{
        id: string;
        name: string;
        subtitle: string;
        role: string;
        status?: string;
        alumniStatus?: string;
        assignedClass?: string;
        assignedSection?: string;
      }> = [];

      for (const accId of accountIds) {
        const docSnap = await getDoc(doc(db, colName, accId));
        if (!docSnap.exists()) continue;
        const d = docSnap.data() || {};
        if (role === 'Teacher') {
          const docRole = String(d.role || '').trim();
          if (ADMIN_ROLES.has(docRole) || (docRole && docRole !== 'Teacher')) continue;
          if (['Inactive', 'Resigned'].includes(String(d.status || ''))) continue;
          accounts.push({
            id: docSnap.id,
            name: String(d.name || 'Teacher'),
            subtitle: d.customId ? `ID: ${d.customId}` : String(d.email || d.phone || 'Teacher'),
            role: 'Teacher',
            status: d.status || 'Active',
            assignedClass: d.assignedClass || '',
            assignedSection: d.assignedSection || '',
          });
        } else {
          const fullName = `${d.firstName || ''} ${d.lastName || ''}`.trim() || 'Student';
          const clsLabel = classMap?.get(d.classId) || d.classId || '';
          const secLabel = d.sectionId ? `-${d.sectionId}` : '';
          const admLabel = d.admissionNo ? ` • Adm: ${d.admissionNo}` : '';
          const statusTag =
            d.status === 'Inactive'
              ? d.alumniStatus === 'Left'
                ? ' [Inactive • Left School]'
                : d.alumniStatus === 'Graduated'
                  ? ' [Inactive • Completed]'
                  : ' [Inactive]'
              : '';
          accounts.push({
            id: docSnap.id,
            name: fullName,
            subtitle: `${clsLabel}${secLabel}${admLabel}${statusTag}`.trim(),
            role: 'Student',
            status: d.status || 'Active',
            alumniStatus: d.alumniStatus || '',
          });
        }
      }

      if (accounts.length === 0) {
        return res.status(403).json({ error: 'No active eligible accounts found for this OTP.' });
      }

      const proofToken = await signScopedToken(
        {
          challengeId,
          role,
          allowedIds: accounts.map((a) => a.id),
          purpose: ch.purpose || 'login',
        },
        OTP_TTL_MS
      );

      return res.status(200).json({
        success: true,
        proofToken,
        accounts,
      });
    }

    // ==================== COMPLETE OTP LOGIN ====================
    if (action === 'complete-otp-login') {
      const challengeId = String(req.body?.challengeId || '').trim();
      const proofToken = String(req.body?.proofToken || '').trim();
      const accountId = String(req.body?.accountId || '').trim();

      const verified = await verifyScopedToken<{
        challengeId: string;
        role: 'Student' | 'Teacher';
        allowedIds: string[];
      }>(proofToken);

      if (
        !verified ||
        verified.challengeId !== challengeId ||
        !Array.isArray(verified.allowedIds) ||
        !verified.allowedIds.includes(accountId)
      ) {
        return res.status(401).json({ error: 'Invalid or expired OTP login proof. Please verify again.' });
      }

      const challengeRef = doc(db, 'otp_challenges', challengeId);
      const chSnap = await getDoc(challengeRef);
      const ch = chSnap.data();
      if (!chSnap.exists() || !ch?.verified || ch?.consumed || Date.now() > Number(ch?.expiresAt || 0)) {
        return res.status(401).json({ error: 'OTP session expired or already used.' });
      }

      const colName = verified.role === 'Student' ? 'students' : 'staff';
      const accSnap = await getDoc(doc(db, colName, accountId));
      if (!accSnap.exists()) {
        return res.status(404).json({ error: 'Account record no longer exists.' });
      }
      const d = accSnap.data() || {};

      if (verified.role === 'Teacher' && ['Inactive', 'Resigned'].includes(String(d.status || ''))) {
        return res.status(403).json({ error: 'This teacher account is inactive.' });
      }

      await updateDoc(challengeRef, { consumed: true, consumedAt: Date.now() });

      const sessionUser =
        verified.role === 'Student'
          ? {
              role: 'Student',
              id: accSnap.id,
              name: `${d.firstName || ''} ${d.lastName || ''}`.trim() || 'Student',
            }
          : {
              role: 'Teacher',
              id: accSnap.id,
              name: String(d.name || 'Teacher'),
              assignedClass: d.assignedClass || '',
              assignedSection: d.assignedSection || '',
            };

      return res.status(200).json({ success: true, sessionUser });
    }

    // ==================== RESET PASSWORD AFTER OTP ====================
    if (action === 'reset-password') {
      const challengeId = String(req.body?.challengeId || '').trim();
      const proofToken = String(req.body?.proofToken || '').trim();
      const accountId = String(req.body?.accountId || '').trim();
      const newPassword = String(req.body?.newPassword || '').trim();

      if (newPassword.length < 4 || newPassword.length > 128) {
        return res.status(400).json({ error: 'New password must be between 4 and 128 characters.' });
      }

      const verified = await verifyScopedToken<{
        challengeId: string;
        role: 'Student' | 'Teacher';
        allowedIds: string[];
      }>(proofToken);

      if (
        !verified ||
        verified.challengeId !== challengeId ||
        !Array.isArray(verified.allowedIds) ||
        !verified.allowedIds.includes(accountId)
      ) {
        return res.status(401).json({ error: 'Invalid or expired reset session. Please verify OTP again.' });
      }

      const challengeRef = doc(db, 'otp_challenges', challengeId);
      const chSnap = await getDoc(challengeRef);
      const ch = chSnap.data();
      if (!chSnap.exists() || !ch?.verified || ch?.consumed || Date.now() > Number(ch?.expiresAt || 0)) {
        return res.status(401).json({ error: 'OTP session expired or already used.' });
      }

      const colName = verified.role === 'Student' ? 'students' : 'staff';
      const accRef = doc(db, colName, accountId);
      const accSnap = await getDoc(accRef);
      if (!accSnap.exists()) {
        return res.status(404).json({ error: 'Account record not found.' });
      }
      if (verified.role === 'Teacher' && ['Inactive', 'Resigned'].includes(String(accSnap.data()?.status || ''))) {
        return res.status(403).json({ error: 'This teacher account is inactive.' });
      }

      const now = Date.now();
      const passwordHash = bcrypt.hashSync(newPassword, 10);
      await updateDoc(
        accRef,
        verified.role === 'Student'
          ? { password: passwordHash, updatedAt: now, serverUpdatedAt: serverTimestamp() }
          : { password: passwordHash, updatedAt: now }
      );

      await Promise.all([
        updateDoc(challengeRef, { consumed: true, consumedAt: now }),
        setDoc(
          doc(db, 'schoolSettings', 'syncVersions'),
          { [verified.role === 'Student' ? 'students' : 'staff']: now, lastServerTime: serverTimestamp() },
          { merge: true }
        ).catch(() => {}),
      ]);

      return res.status(200).json({
        success: true,
        message: 'Password updated successfully! You can now sign in with your new password.',
      });
    }

    return res.status(400).json({ error: 'Unsupported OTP action.' });
  } catch (error: any) {
    console.error('auth-otp API error:', error);
    const status = error instanceof WhatsAppSessionError ? error.status : 500;
    return res.status(status).json({
      error: error?.message || 'OTP operation failed. Please try again.',
      code: error instanceof WhatsAppSessionError ? error.code : 'OTP_ERROR',
    });
  }
}
