import makeWASocket, { DisconnectReason, delay, initAuthCreds, proto } from '@whiskeysockets/baileys';
import { useFirebaseAuthState } from './useFirebaseAuthState.js';
import { WA_BROWSER_DESC, WA_SESSION_ID, getLatestWaVersion, silentLogger } from './_waClient.js';
import { signLinkToken, verifyAdminOrSecurityPassword, verifyErpAdmin, verifyLinkToken } from './_waAuth.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method === 'POST') {
    const admin = await verifyErpAdmin(req, true);
    if (!admin) {
      return res.status(401).json({ error: 'Unauthorized: Admin login required.' });
    }
    const password = String(req.body?.password || '');
    if (!verifyAdminOrSecurityPassword(password, admin.passwordHash)) {
      return res.status(403).json({ error: 'Incorrect security password.' });
    }
    const token = await signLinkToken(admin.userId, 180_000);
    return res.status(200).json({ token });
  }

  if (req.method !== 'GET') return res.status(405).send('Method Not Allowed');

  const tokenParam = typeof req.query?.token === 'string' ? req.query.token : '';
  const tokenUserId = await verifyLinkToken(tokenParam);
  if (!tokenUserId) {
    return res.status(401).json({ error: 'Unauthorized or expired WhatsApp link token.' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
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

  // Pair cleanly inside ephemeral memory first so cancelling or timing out
  // NEVER destroys an existing active WhatsApp session in Firestore.
  const ephemCreds = initAuthCreds();
  const ephemKeys = new Map<string, Map<string, any>>();
  const ephemState = {
    creds: ephemCreds,
    keys: {
      get: async (type: string, ids: string[]) => {
        const out: Record<string, any> = {};
        const catMap = ephemKeys.get(type);
        if (!catMap) return out;
        for (const id of ids) {
          let value = catMap.get(id);
          if (type === 'app-state-sync-key' && value) {
            value = proto.Message.AppStateSyncKeyData.fromObject(value);
          }
          if (value !== null && value !== undefined) out[id] = value;
        }
        return out;
      },
      set: async (data: any) => {
        for (const category of Object.keys(data || {})) {
          let catMap = ephemKeys.get(category);
          if (!catMap) {
            catMap = new Map<string, any>();
            ephemKeys.set(category, catMap);
          }
          for (const id of Object.keys(data[category] || {})) {
            const val = data[category][id];
            if (val) catMap.set(id, val);
            else catMap.delete(id);
          }
        }
      },
    },
  };

  try {
    sendEvent({ status: 'info', message: 'Connecting to WhatsApp servers...' });
    const version = await getLatestWaVersion();

    const connectToWA = (reconnectCount = 0) => {
      if (streamClosed || isConnected) return;

      if (activeSock) {
        cleanupSocket(activeSock);
        activeSock = null;
      }

      const sock = makeWASocket({
        version,
        auth: ephemState as any,
        logger: silentLogger,
        syncFullHistory: false,
        shouldSyncHistoryMessage: () => false,
        fireInitQueries: false,
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: false,
        connectTimeoutMs: 20000,
        defaultQueryTimeoutMs: 15000,
        browser: WA_BROWSER_DESC,
      });

      activeSock = sock;

      sock.ev.on('connection.update', async (update: any) => {
        if (streamClosed) return;
        try {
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

            await delay(2500);

            // Now commit verified new session safely to Firestore
            const fbAuth = await useFirebaseAuthState(WA_SESSION_ID);
            await fbAuth.clearSession();
            Object.assign(fbAuth.state.creds, ephemState.creds);
            const keysToCommit: Record<string, Record<string, any>> = {};
            for (const [cat, catMap] of ephemKeys.entries()) {
              const catObj: Record<string, any> = {};
              for (const [id, val] of catMap.entries()) catObj[id] = val;
              keysToCommit[cat] = catObj;
            }
            await fbAuth.state.keys.set(keysToCommit);
            await fbAuth.saveCreds();
            await fbAuth.flush();

            const rawId = sock.user?.id || ephemState.creds?.me?.id || '';
            const phone = rawId ? '+' + rawId.split(':')[0].split('@')[0] : '';

            sendEvent({ status: 'success', message: 'WhatsApp Connected Successfully!', number: phone });
            cleanupSocket(sock);
            if (activeSock === sock) activeSock = null;
            endStream();
          }
        } catch (err: any) {
          sendEvent({ status: 'error', message: err?.message || 'WhatsApp link handler failed.' });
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

    connectToWA(0);

    hardTimeout = setTimeout(() => {
      if (!isConnected && !streamClosed) {
        sendEvent({ status: 'timeout', message: 'QR scan time limit reached (45s). Please generate a fresh QR code.' });
        cleanupSocket(activeSock);
        activeSock = null;
        endStream();
      }
    }, 45000);
  } catch (error: any) {
    sendEvent({ status: 'error', message: error?.message || 'Failed to initiate WhatsApp link.' });
    cleanupSocket(activeSock);
    endStream();
  }
}
