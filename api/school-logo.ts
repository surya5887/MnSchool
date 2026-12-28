import { doc, getDoc } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { dbNode as db } from './firebase-node.js';

const hashShort = (str: string): string => {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
};

const isSafePublicHttpUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '::' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.includes('::ffff:') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

let cachedLogoUrl: string | undefined;
let cachedLogoAt = 0;
const LOGO_MEM_TTL_MS = 120_000;
const VERSION_REFETCH_COOLDOWN_MS = 10_000;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const getLogoCacheHeader = (req: any, matchedRequestedVersion: boolean) =>
  req.query?.v && matchedRequestedVersion
    ? 'public, max-age=86400, s-maxage=86400, immutable'
    : 'public, max-age=60, s-maxage=120, stale-while-revalidate=600';

const sendFallbackLogo = async (req: any, res: any, matchedVersion: boolean) => {
  const localPaths = [
    path.join(process.cwd(), 'public', 'images', 'logo_circular.png'),
    path.join(process.cwd(), 'dist', 'images', 'logo_circular.png'),
  ];

  for (const filePath of localPaths) {
    try {
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', getLogoCacheHeader(req, matchedVersion));
        return res.status(200).send(buf);
      }
    } catch {
      // try next path
    }
  }

  const trustedHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (trustedHost && !/^https?:\/\//i.test(trustedHost)) {
    try {
      const fallbackRes = await fetch(`https://${trustedHost}/images/logo_circular.png`, {
        redirect: 'error',
      });
      if (fallbackRes.ok) {
        const arrBuf = await fallbackRes.arrayBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', getLogoCacheHeader(req, matchedVersion));
        return res.status(200).send(Buffer.from(arrBuf));
      }
    } catch {
      // ignore
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(404).send('Logo not found');
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method Not Allowed');
  }

  const reqVer = typeof req.query?.v === 'string' ? req.query.v.trim() : '';

  try {
    let logoUrl = cachedLogoUrl;
    const staleByTime = Date.now() - cachedLogoAt > LOGO_MEM_TTL_MS || cachedLogoUrl === undefined;
    const staleByVersion = Boolean(
      reqVer &&
      logoUrl !== undefined &&
      hashShort(logoUrl) !== reqVer &&
      Date.now() - cachedLogoAt > VERSION_REFETCH_COOLDOWN_MS
    );

    if (staleByTime || staleByVersion) {
      const docRef = doc(db, 'schoolSettings', 'general');
      const snap = await getDoc(docRef);
      logoUrl = snap.exists() ? ((snap.data()?.logoUrl as string | undefined) || '') : '';
      cachedLogoUrl = logoUrl;
      cachedLogoAt = Date.now();
    }

    const matchedVersion = !reqVer || (Boolean(logoUrl) && hashShort(logoUrl!) === reqVer);

    if (logoUrl && typeof logoUrl === 'string') {
      const dataUriMatch = logoUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
      if (dataUriMatch) {
        const mime = dataUriMatch[1].toLowerCase();
        if (!mime.includes('svg')) {
          const buffer = Buffer.from(dataUriMatch[2].replace(/\s/g, ''), 'base64');
          if (buffer.length > 0 && buffer.length <= MAX_LOGO_BYTES) {
            res.setHeader('Content-Type', mime);
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', getLogoCacheHeader(req, matchedVersion));
            return res.status(200).send(buffer);
          }
        }
      }

      if (isSafePublicHttpUrl(logoUrl)) {
        const remoteRes = await fetch(logoUrl, { redirect: 'error' });
        if (remoteRes.ok) {
          const mime = (remoteRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
          if (mime.startsWith('image/') && !mime.includes('svg')) {
            const arrBuf = await remoteRes.arrayBuffer();
            if (arrBuf.byteLength > 0 && arrBuf.byteLength <= MAX_LOGO_BYTES) {
              res.setHeader('Content-Type', mime);
              res.setHeader('X-Content-Type-Options', 'nosniff');
              res.setHeader('Cache-Control', getLogoCacheHeader(req, matchedVersion));
              return res.status(200).send(Buffer.from(arrBuf));
            }
          }
        }
      }
    }

    return sendFallbackLogo(req, res, !reqVer);
  } catch (error) {
    console.error('Error serving dynamic school logo:', error);
    return sendFallbackLogo(req, res, false);
  }
}
