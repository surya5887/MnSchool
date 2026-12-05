import { doc, getDoc } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { dbNode as db } from './firebase-node.js';

const sendFallbackLogo = async (req: any, res: any) => {
  const localPaths = [
    path.join(process.cwd(), 'public', 'images', 'logo_circular.png'),
    path.join(process.cwd(), 'dist', 'images', 'logo_circular.png'),
  ];

  for (const filePath of localPaths) {
    try {
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
        return res.status(200).send(buf);
      }
    } catch {
      // try next path
    }
  }

  const host = req.headers?.host;
  if (host) {
    const rawProto = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(rawProto) ? rawProto[0] : (rawProto || 'https');
    try {
      const fallbackRes = await fetch(`${proto}://${host}/images/logo_circular.png`);
      if (fallbackRes.ok) {
        const arrBuf = await fallbackRes.arrayBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
        return res.status(200).send(Buffer.from(arrBuf));
      }
    } catch {
      // fall through to redirect
    }
  }

  return res.redirect(302, '/images/logo_circular.png');
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method Not Allowed');
  }

  try {
    const docRef = doc(db, 'schoolSettings', 'general');
    const snap = await getDoc(docRef);
    const logoUrl = snap.exists() ? (snap.data()?.logoUrl as string | undefined) : undefined;

    if (logoUrl && typeof logoUrl === 'string') {
      const dataUriMatch = logoUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
      if (dataUriMatch) {
        const mime = dataUriMatch[1];
        const buffer = Buffer.from(dataUriMatch[2].replace(/\s/g, ''), 'base64');
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
        return res.status(200).send(buffer);
      }

      if (logoUrl.startsWith('http://') || logoUrl.startsWith('https://')) {
        const remoteRes = await fetch(logoUrl);
        if (remoteRes.ok) {
          const mime = remoteRes.headers.get('content-type') || 'image/png';
          const arrBuf = await remoteRes.arrayBuffer();
          res.setHeader('Content-Type', mime);
          res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
          return res.status(200).send(Buffer.from(arrBuf));
        }
      }
    }
  } catch (error) {
    console.error('Error serving dynamic school logo:', error);
  }

  return sendFallbackLogo(req, res);
}
