import { delay } from '@whiskeysockets/baileys';
import { WA_SESSION_ID, WhatsAppSessionError, withWhatsAppSocket } from './_waClient.js';
import { verifyErpAdmin } from './_waAuth.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const admin = await verifyErpAdmin(req);
  if (!admin) return res.status(401).json({ error: 'Unauthorized: Admin login required.' });

  const { groupJids, message } = req.body || {};

  const validJids: string[] = Array.isArray(groupJids)
    ? Array.from(
        new Set(
          groupJids
            .map((j) => (typeof j === 'string' ? j.trim() : ''))
            .filter((j) => /^[^\s@]+@(g\.us|newsletter)$/.test(j))
        )
      )
    : [];

  if (validJids.length === 0 || !message || !String(message).trim()) {
    return res.status(400).json({ error: 'Please select at least one valid WhatsApp group and enter a message.' });
  }

  try {
    const broadcastStartedAt = Date.now();
    const result = await withWhatsAppSocket(
      async (sock) => {
        let successCount = 0;
        const errors: string[] = [];

        for (let i = 0; i < validJids.length; i++) {
          if (Date.now() - broadcastStartedAt > 45000) {
            errors.push(`Stopped after ${successCount} groups to avoid serverless timeout (${validJids.length - i} remaining).`);
            break;
          }
          const jid = validJids[i];
          try {
            await sock.sendMessage(jid, { text: String(message) });
            successCount++;
          } catch (err: any) {
            const msg = err?.message || 'Send failed';
            errors.push(`${jid}: ${msg}`);
            if (/logged\s*out|401|unauthorized/i.test(msg)) {
              throw new WhatsAppSessionError(
                'WhatsApp session expired during broadcast. Please re-link in System Settings.',
                401,
                'SESSION_EXPIRED'
              );
            }
          }

          if (i < validJids.length - 1) {
            await delay(350);
          }
        }

        return { successCount, errors };
      },
      { sessionId: WA_SESSION_ID, timeoutMs: 25000 }
    );

    if (result.successCount === 0) {
      return res.status(500).json({
        success: false,
        sent: 0,
        total: validJids.length,
        error: result.errors[0] || 'Failed to deliver message to selected groups.',
        errors: result.errors,
      });
    }

    return res.status(200).json({
      success: true,
      sent: result.successCount,
      total: validJids.length,
      errors: result.errors.length > 0 ? result.errors : undefined,
    });
  } catch (error: any) {
    console.error('WhatsApp broadcast error:', error);
    const status = error instanceof WhatsAppSessionError ? error.status : 500;
    return res.status(status).json({
      error: error?.message || 'Failed to send broadcast.',
      code: error instanceof WhatsAppSessionError ? error.code : 'BROADCAST_FAILED',
    });
  }
}
