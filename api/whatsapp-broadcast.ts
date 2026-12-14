import { delay } from '@whiskeysockets/baileys';
import { WA_SESSION_ID, WhatsAppSessionError, withWhatsAppSocket } from './_waClient.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const { groupJids, message, sessionId = WA_SESSION_ID } = req.body || {};

  if (!groupJids || !Array.isArray(groupJids) || groupJids.length === 0 || !message) {
    return res.status(400).json({ error: 'Please select at least one group and enter a message.' });
  }

  try {
    const broadcastStartedAt = Date.now();
    const result = await withWhatsAppSocket(
      async (sock) => {
        let successCount = 0;
        const errors: string[] = [];

        for (let i = 0; i < groupJids.length; i++) {
          if (Date.now() - broadcastStartedAt > 45000) {
            errors.push(`Stopped after ${successCount} groups to avoid serverless timeout (${groupJids.length - i} remaining).`);
            break;
          }
          const jid = groupJids[i];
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

          if (i < groupJids.length - 1) {
            await delay(350);
          }
        }

        return { successCount, errors };
      },
      { sessionId, timeoutMs: 25000 }
    );

    if (result.successCount === 0) {
      return res.status(500).json({
        success: false,
        sent: 0,
        total: groupJids.length,
        error: result.errors[0] || 'Failed to deliver message to selected groups.',
        errors: result.errors,
      });
    }

    return res.status(200).json({
      success: true,
      sent: result.successCount,
      total: groupJids.length,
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
