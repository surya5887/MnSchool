import { doc, getDoc } from 'firebase/firestore';
import { BufferJSON } from '@whiskeysockets/baileys';
import { dbNode as db } from './firebase-node.js';
import { useFirebaseAuthState } from './useFirebaseAuthState.js';
import { WA_SESSION_ID, WhatsAppSessionError, withWhatsAppSocket } from './_waClient.js';
import { verifyAdminOrSecurityPassword, verifyErpAdmin } from './_waAuth.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  const admin = await verifyErpAdmin(req, req.method !== 'GET');
  if (!admin) {
    return res.status(401).json({ error: 'Unauthorized: Admin login required.' });
  }

  if (req.method === 'GET') {
    const verifyLive = req.query?.verify === 'true' || req.query?.verify === '1';

    try {
      const docRef = doc(db, 'whatsapp_auth', `${WA_SESSION_ID}_creds`);
      const snap = await getDoc(docRef);
      let storedNumber: string | null = null;

      if (snap.exists()) {
        const dataStr = snap.data()?.data;
        if (dataStr) {
          const parsed = JSON.parse(JSON.stringify(dataStr), BufferJSON.reviver);
          if (parsed?.me?.id) {
            storedNumber = '+' + parsed.me.id.split(':')[0].split('@')[0];
          }
        }
      }

      if (!storedNumber) {
        return res.status(200).json({ connected: false });
      }

      if (!verifyLive) {
        return res.status(200).json({ connected: true, number: storedNumber });
      }

      // Live verification requested: perform actual socket handshake check
      try {
        await withWhatsAppSocket(async () => true, { timeoutMs: 25000 });
        return res.status(200).json({ connected: true, verified: true, number: storedNumber });
      } catch (err: any) {
        if (err instanceof WhatsAppSessionError && err.code === 'SESSION_EXPIRED') {
          return res.status(200).json({
            connected: false,
            verified: true,
            expired: true,
            message: err.message,
          });
        }
        return res.status(200).json({
          connected: true,
          verified: false,
          number: storedNumber,
          warning: err?.message || 'Could not verify live WhatsApp connection right now.',
        });
      }
    } catch (error: any) {
      return res.status(500).json({ connected: false, error: error?.message || 'Internal Server Error' });
    }
  }

  if (req.method === 'DELETE' || (req.method === 'POST' && req.body?.action === 'disconnect')) {
    const password = String(req.body?.password || '');
    if (!verifyAdminOrSecurityPassword(password, admin.passwordHash)) {
      return res.status(403).json({ error: 'Incorrect security password.' });
    }

    try {
      try {
        await withWhatsAppSocket(
          async (sock) => {
            await sock.logout().catch(() => {});
          },
          { timeoutMs: 6000 }
        );
      } catch {
        // Ignore if offline or expired
      }

      const { clearSession } = await useFirebaseAuthState(WA_SESSION_ID);
      await clearSession();
      return res.status(200).json({ success: true, connected: false });
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || 'Failed to disconnect WhatsApp.' });
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}
