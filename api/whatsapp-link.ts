import makeWASocket, { DisconnectReason, delay, makeCacheableSignalKeyStore } from '@whiskeysockets/baileys';
import { useFirebaseAuthState } from './useFirebaseAuthState.js';
import { WA_BROWSER_DESC, WA_SESSION_ID, getLatestWaVersion, silentLogger } from './_waClient.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') return res.status(405).send('Method Not Allowed');

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });

  let streamClosed = false;
  let isConnected = false;
  let activeSock: any = null;
  let hardTimeout: ReturnType<typeof setTimeout> | null = null;

  const sendEvent = (data: any) => {
    if (streamClosed || res.writableEnded || res.destroyed) return;
    try {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch {
      streamClosed = true;
    }
  };

  const endStream = () => {
    if (hardTimeout) {
      clearTimeout(hardTimeout);
      hardTimeout = null;
    }
    if (!streamClosed && !res.writableEnded) {
      streamClosed = true;
      try {
        res.end();
      } catch {
        // ignore
      }
    }
  };

  const cleanupSocket = (sockToClean: any) => {
    if (!sockToClean) return;
    try {
      sockToClean.ev.removeAllListeners('creds.update');
      sockToClean.ev.removeAllListeners('connection.update');
      sockToClean.end(undefined);
    } catch {
      // ignore
    }
  };

  try {
    sendEvent({ status: 'info', message: 'Preparing fresh WhatsApp session...' });

    const { state, saveCreds, flush, clearSession } = await useFirebaseAuthState(WA_SESSION_ID);
    await clearSession();

    // Reinitialize fresh auth state after wipe
    const freshAuth = await useFirebaseAuthState(WA_SESSION_ID);
    const version = await getLatestWaVersion();
    const keyStore = makeCacheableSignalKeyStore(freshAuth.state.keys as any, silentLogger);

    sendEvent({ status: 'info', message: 'Connecting to WhatsApp servers...' });

    const connectToWA = (reconnectCount = 0) => {
      if (streamClosed || isConnected) return;

      if (activeSock) {
        cleanupSocket(activeSock);
        activeSock = null;
      }

      const sock = makeWASocket({
        version,
        auth: {
          creds: freshAuth.state.creds,
          keys: keyStore,
        },
        logger: silentLogger,
        syncFullHistory: false,
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: false,
        connectTimeoutMs: 25000,
        defaultQueryTimeoutMs: 25000,
        browser: WA_BROWSER_DESC,
      });

      activeSock = sock;
      sock.ev.on('creds.update', freshAuth.saveCreds);

      sock.ev.on('connection.update', async (update: any) => {
        if (streamClosed) return;
        const { connection, lastDisconnect, qr } = update;

        if (qr && !isConnected) {
          sendEvent({ status: 'qr', qr });
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
          const shouldReconnect =
            !isConnected &&
            statusCode !== DisconnectReason.loggedOut &&
            statusCode !== 401 &&
            reconnectCount < 5;

          cleanupSocket(sock);
          if (activeSock === sock) activeSock = null;

          if (shouldReconnect) {
            sendEvent({
              status: 'info',
              message: statusCode === 515 ? 'Pairing scanned! Finalizing WhatsApp handshake...' : 'Reconnecting to complete link...',
            });
            await delay(300);
            connectToWA(reconnectCount + 1);
          } else if (!isConnected) {
            sendEvent({ status: 'error', message: 'WhatsApp rejected pairing. Please generate a new QR code.' });
            endStream();
          }
        } else if (connection === 'open') {
          isConnected = true;
          sendEvent({ status: 'info', message: 'Saving secure session keys...' });

          // Wait briefly so initial pairing Signal keys & device lists finish arriving, then flush ALL to Firestore
          await delay(3000);
          await freshAuth.saveCreds();
          await freshAuth.flush();
          await flush();

          const rawId = sock.user?.id || freshAuth.state.creds?.me?.id || '';
          const phone = rawId ? '+' + rawId.split(':')[0].split('@')[0] : '';

          sendEvent({ status: 'success', message: 'WhatsApp Connected Successfully!', number: phone });
          cleanupSocket(sock);
          if (activeSock === sock) activeSock = null;
          endStream();
        }
      });
    };

    req.on('close', () => {
      streamClosed = true;
      if (hardTimeout) {
        clearTimeout(hardTimeout);
        hardTimeout = null;
      }
      if (!isConnected && activeSock) {
        cleanupSocket(activeSock);
        activeSock = null;
      }
    });

    // Keep unused ref check satisfied
    void state;
    void saveCreds;

    connectToWA(0);

    // Stay safely inside Vercel's 60s Hobby maxDuration
    hardTimeout = setTimeout(() => {
      if (!isConnected && !streamClosed) {
        sendEvent({ status: 'timeout', message: 'QR scan time limit reached (55s). Please generate a fresh QR code.' });
        cleanupSocket(activeSock);
        activeSock = null;
        endStream();
      }
    }, 55000);
  } catch (error: any) {
    sendEvent({ status: 'error', message: error?.message || 'Failed to initiate WhatsApp link.' });
    cleanupSocket(activeSock);
    endStream();
  }
}
