import { WhatsAppSessionError, normalizePhoneDigits, withWhatsAppSocket } from './_waClient.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const { phone, message, base64Pdf, pdfName, sessionId = 'school_erp' } = req.body || {};

  if (!phone || (!message && !base64Pdf)) {
    return res.status(400).json({ error: 'Phone number and message content are required.' });
  }

  try {
    const rawPhone = String(phone).trim();
    const isGroupJid = rawPhone.endsWith('@g.us');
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

          await sock.sendMessage(targetJid, {
            document: buffer,
            mimetype: 'application/pdf',
            fileName: pdfName || 'Receipt.pdf',
            caption: message || '',
          });
        } else {
          await sock.sendMessage(targetJid, { text: String(message) });
        }

        return { targetJid };
      },
      { sessionId, timeoutMs: 25000 }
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
