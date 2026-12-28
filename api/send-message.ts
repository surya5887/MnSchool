import { WA_SESSION_ID, WhatsAppSessionError, normalizePhoneDigits, withWhatsAppSocket } from './_waClient.js';
import { verifyErpAdmin } from './_waAuth.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const admin = await verifyErpAdmin(req);
  if (!admin) return res.status(401).json({ error: 'Unauthorized: Admin login required.' });

  const { phone, message, base64Pdf, pdfName } = req.body || {};

  if (!phone || (!message && !base64Pdf)) {
    return res.status(400).json({ error: 'Phone number and message content are required.' });
  }

  try {
    const rawPhone = String(phone).trim();
    const isGroupJid = /^[^\s@]+@g\.us$/.test(rawPhone);
    const normalizedDigits = isGroupJid ? '' : normalizePhoneDigits(rawPhone);

    const result = await withWhatsAppSocket(
      async (sock) => {
        let targetJid = rawPhone;

        if (!isGroupJid) {
          const checkResults = await sock.onWhatsApp(normalizedDigits);
          const match = Array.isArray(checkResults)
            ? checkResults.find((item: any) => item?.exists)
            : undefined;

          if (!match?.jid) {
            throw new WhatsAppSessionError(
              `Number +${normalizedDigits} is not registered on WhatsApp.`,
              400,
              'NOT_ON_WHATSAPP'
            );
          }
          targetJid = match.jid;
        }

        if (base64Pdf) {
          const rawBase64 = String(base64Pdf).includes(',')
            ? String(base64Pdf).split(',')[1]
            : String(base64Pdf);
          const buffer = Buffer.from(rawBase64, 'base64');
          if (!buffer.length) {
            throw new WhatsAppSessionError('Attached PDF is empty or invalid.', 400, 'INVALID_PDF');
          }

          await sock.sendMessage(targetJid, {
            document: buffer,
            mimetype: 'application/pdf',
            fileName: String(pdfName || 'Receipt.pdf').replace(/[\\/]/g, '_'),
            caption: message || '',
          });
        } else {
          await sock.sendMessage(targetJid, { text: String(message) });
        }

        return { targetJid };
      },
      { sessionId: WA_SESSION_ID, timeoutMs: 25000 }
    );

    return res.status(200).json({
      success: true,
      message: 'Message sent successfully',
      recipient: result.targetJid,
    });
  } catch (error: any) {
    console.error('WhatsApp send-message error:', error);
    const status = error instanceof WhatsAppSessionError ? error.status : 500;
    return res.status(status).json({
      error: error?.message || 'Failed to send WhatsApp message.',
      code: error instanceof WhatsAppSessionError ? error.code : 'SEND_FAILED',
    });
  }
}
