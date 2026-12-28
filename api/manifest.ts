import { doc, getDoc } from 'firebase/firestore';
import { dbNode as db } from './firebase-node.js';

const hashString = (str: string): string => {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
};

const getPngDimensions = (buffer: Buffer): { width: number; height: number } | null => {
  if (buffer.length < 24) return null;
  if (buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4e || buffer[3] !== 0x47) {
    return null;
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width > 0 && height > 0) return { width, height };
  return null;
};

let cachedSettings: { schoolName?: string; shortName?: string; logoUrl?: string } | null = null;
let cachedSettingsAt = 0;
let cachedManifestVer = '';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method Not Allowed');
  }

  const reqVer = typeof req.query?.v === 'string' ? req.query.v.trim() : '';

  let schoolName = 'MN Public School';
  let shortName = 'MN Public School';
  let logoUrl = '';

  try {
    let data = cachedSettings;
    const staleByTime = !data || Date.now() - cachedSettingsAt > 120_000;
    const staleByVersion = Boolean(reqVer && reqVer !== cachedManifestVer);
    if (staleByTime || staleByVersion) {
      const docRef = doc(db, 'schoolSettings', 'general');
      const snap = await getDoc(docRef);
      data = snap.exists() ? (snap.data() || {}) : {};
      cachedSettings = data;
      cachedSettingsAt = Date.now();
      const sTitle = typeof data.schoolName === 'string' && data.schoolName.trim() ? data.schoolName.trim() : 'MN Public School';
      const sLogo = typeof data.logoUrl === 'string' ? data.logoUrl : '';
      cachedManifestVer = hashString(`${sTitle}:${sLogo}`);
    }
    if (data && typeof data.schoolName === 'string' && data.schoolName.trim()) {
      schoolName = data.schoolName.trim();
    }
    if (data && typeof data.shortName === 'string' && data.shortName.trim()) {
      shortName = data.shortName.trim();
    } else {
      shortName = schoolName;
    }
    if (data && typeof data.logoUrl === 'string' && data.logoUrl.trim()) {
      logoUrl = data.logoUrl.trim();
    }
  } catch (error) {
    console.error('Error building dynamic manifest:', error);
  }

  let icons: { src: string; sizes: string; type: string; purpose: string }[];

  if (logoUrl) {
    const versionHash = hashString(logoUrl);
    let mime = 'image/png';
    let sizes = '192x192 512x512';

    const dataUriMatch = logoUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
    if (dataUriMatch) {
      mime = dataUriMatch[1];
      if (mime === 'image/png') {
        try {
          const buf = Buffer.from(dataUriMatch[2].replace(/\s/g, ''), 'base64');
          const dims = getPngDimensions(buf);
          if (dims) {
            sizes = dims.width >= 512 ? `${dims.width}x${dims.height} 512x512 192x192` : `${dims.width}x${dims.height} 192x192 512x512`;
          }
        } catch {
          // keep fallback sizes
        }
      }
    }

    icons = [
      {
        src: `/api/school-logo?v=${versionHash}`,
        sizes,
        type: mime,
        purpose: 'any',
      },
    ];
  } else {
    icons = [
      {
        src: '/images/transparent_icon.ico?v=4',
        sizes: '256x256',
        type: 'image/x-icon',
        purpose: 'any',
      },
      {
        src: '/images/logo192.png?v=4',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/images/logo512.png?v=4',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ];
  }

  const manifest = {
    id: '/',
    name: schoolName,
    short_name: shortName,
    description: `${schoolName} ERP`,
    start_url: '/?app=true',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons,
  };

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=600');
  return res.status(200).send(JSON.stringify(manifest, null, 2));
}
