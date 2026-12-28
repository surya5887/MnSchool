import makeWASocket, {
  Browsers,
  DisconnectReason,
  delay,
  fetchLatestWaWebVersion,
} from '@whiskeysockets/baileys';
import type { WASocket, WAVersion } from '@whiskeysockets/baileys';
import { useFirebaseAuthState } from './useFirebaseAuthState.js';

export const WA_SESSION_ID = 'school_erp';
export const WA_BROWSER_DESC = Browsers.macOS('Chrome');
const FALLBACK_WA_VERSION: WAVersion = [2, 3000, 1057695636];
const VERSION_TTL_MS = 6 * 60 * 60 * 1000;

let cachedWaVersion: { version: WAVersion; ts: number } | null = null;

export function createDiagnosticLogger(trail: string[]) {
  const push = (lvl: string, arg1: any, arg2?: any) => {
    const raw =
      typeof arg1 === 'string'
        ? arg1
        : typeof arg2 === 'string'
          ? arg2
          : arg1?.msg || arg1?.err?.message || '';
    if (!raw) return;
    if (
      lvl === 'error' ||
      lvl === 'warn' ||
      /logging in|connected to WA|opened connection|pre-key|stream|timeout|closing|closed|pair/i.test(raw)
    ) {
      trail.push(`${lvl}:${String(raw).slice(0, 70)}`);
      if (trail.length > 10) trail.shift();
    }
  };

  const logger: any = {
    level: 'info',
    child: () => logger,
    trace: () => {},
    debug: () => {},
    info: (a: any, b?: any) => push('info', a, b),
    warn: (a: any, b?: any) => push('warn', a, b),
    error: (a: any, b?: any) => push('error', a, b),
    fatal: (a: any, b?: any) => push('fatal', a, b),
  };
  return logger;
}

export const silentLogger = createDiagnosticLogger([]);

export class WhatsAppSessionError extends Error {
  status: number;
  code: string;
  stage?: string;

  constructor(message: string, status = 500, code = 'WA_ERROR', stage?: string) {
    super(message);
    this.name = 'WhatsAppSessionError';
    this.status = status;
    this.code = code;
    this.stage = stage;
  }
}

export async function getLatestWaVersion(): Promise<WAVersion> {
  if (cachedWaVersion && Date.now() - cachedWaVersion.ts < VERSION_TTL_MS) {
    return cachedWaVersion.version;
  }
  try {
    const res = await Promise.race([
      fetchLatestWaWebVersion(),
      delay(2500).then(() => null),
    ]);
    if (res?.version && Array.isArray(res.version) && res.version.length === 3) {
      cachedWaVersion = { version: res.version, ts: Date.now() };
      return res.version;
    }
  } catch {
    // fallback below
  }
  return cachedWaVersion?.version || FALLBACK_WA_VERSION;
}

export function normalizePhoneDigits(rawInput: string): string {
  const firstCandidate = String(rawInput || '').split(/[/,;|\n]/)[0].trim();
  let digits = firstCandidate.replace(/\D/g, '');

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 13 && digits.startsWith('910')) {
    digits = `91${digits.slice(3)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) {
    throw new WhatsAppSessionError(
      `Invalid phone number "${rawInput}". Please save a valid 10-digit mobile number.`,
      400,
      'INVALID_PHONE'
    );
  }

  return digits;
}

const sessionQueues = new Map<string, Promise<any>>();

export async function withWhatsAppSocket<T>(
  fn: (sock: WASocket, state: any) => Promise<T>,
  options: { timeoutMs?: number; sessionId?: string } = {}
): Promise<T> {
  const requestedId = typeof options.sessionId === 'string' && /^[a-zA-Z0-9_-]{3,32}$/.test(options.sessionId)
    ? options.sessionId
    : WA_SESSION_ID;
  const sessionId = requestedId;
  const prev = sessionQueues.get(sessionId) || Promise.resolve();
  const runTask = () => withWhatsAppSocketInternal(fn, { ...options, sessionId });
  const queued = prev.then(runTask, runTask);
  sessionQueues.set(sessionId, queued.catch(() => {}));
  return queued;
}

export async function deleteWhatsAppSession(sessionId = WA_SESSION_ID): Promise<void> {
  const { clearSession } = await useFirebaseAuthState(sessionId);
  await clearSession();
}

async function withWhatsAppSocketInternal<T>(
  fn: (sock: WASocket, state: any) => Promise<T>,
  options: { timeoutMs?: number; sessionId?: string } = {}
): Promise<T> {
  const sessionId = options.sessionId || WA_SESSION_ID;
  const totalBudgetMs = options.timeoutMs ?? 28000;
  const startedAt = Date.now();
  const diagTrail: string[] = [];
  let stage = 'loading_auth';

  const [{ state, saveCreds, flush, clearSession }, version] = await Promise.all([
    useFirebaseAuthState(sessionId),
    getLatestWaVersion(),
  ]);

  if (!state.creds?.me?.id) {
    throw new WhatsAppSessionError(
      'WhatsApp is not linked yet. Please scan QR in System Settings > WhatsApp API.',
      401,
      'NOT_LINKED',
      'no_creds'
    );
  }

  const logger = createDiagnosticLogger(diagTrail);
  let credsDirty = false;

  const openSingleSocket = async (remainingMs: number): Promise<WASocket> => {
    stage = 'creating_socket';
    const sock = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: state.keys as any,
      },
      logger,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      fireInitQueries: false,
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false,
      connectTimeoutMs: Math.min(15000, Math.max(8000, remainingMs)),
      defaultQueryTimeoutMs: 12000,
      retryRequestDelayMs: 250,
      browser: WA_BROWSER_DESC,
    });

    sock.ev.on('creds.update', () => {
      credsDirty = true;
      saveCreds().catch(() => {});
    });

    try {
      (sock.ws as any)?.on?.('open', () => {
        stage = 'ws_open_handshake';
      });
    } catch {
      // ignore if ws wrapper differs
    }

    return await new Promise<WASocket>((resolve, reject) => {
      let settled = false;

      const finishErr = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          sock.ev.removeAllListeners('connection.update');
          sock.end(undefined);
        } catch {
          // ignore
        }
        reject(err);
      };

      const finishOk = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        stage = 'open';
        resolve(sock);
      };

      const timer = setTimeout(() => {
        const tail = diagTrail.slice(-4).join(' | ');
        const msg = `WhatsApp connection timed out (${Math.round((Date.now() - startedAt) / 1000)}s at stage: ${stage}${tail ? `; trace: ${tail}` : ''}). If phone is online, try Disconnect & re-link via QR.`;
        finishErr(new WhatsAppSessionError(msg, 504, 'TIMEOUT', stage));
      }, Math.max(8000, remainingMs));

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (connection) {
          stage = `wa_${connection}`;
        }

        if (qr) {
          // Only return SESSION_EXPIRED error; do NOT wipe Firestore blindly if another connection just raced
          finishErr(
            new WhatsAppSessionError(
              'WhatsApp session expired or unlinked on phone. Please re-link via QR in System Settings > WhatsApp API.',
              401,
              'SESSION_EXPIRED',
              'qr_received'
            )
          );
          return;
        }

        if (connection === 'open') {
          finishOk();
          return;
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
          const errMsg = (lastDisconnect?.error as any)?.message || '';

          if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
            await clearSession();
            finishErr(
              new WhatsAppSessionError(
                'WhatsApp was logged out on phone. Please link again in System Settings > WhatsApp API.',
                401,
                'SESSION_EXPIRED',
                `closed_${statusCode}`
              )
            );
            return;
          }

          if (statusCode === 403) {
            finishErr(
              new WhatsAppSessionError(
                'WhatsApp temporarily rejected this session request (403). Verify Linked Devices on phone or retry.',
                403,
                'WHATSAPP_FORBIDDEN',
                'closed_403'
              )
            );
            return;
          }

          if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
            finishErr(new WhatsAppSessionError('RESTART_REQUIRED', 503, 'RESTART_REQUIRED', '515'));
            return;
          }

          if (statusCode === DisconnectReason.connectionReplaced || statusCode === 440) {
            finishErr(
              new WhatsAppSessionError(
                'Another WhatsApp ERP request was active simultaneously. Please try again.',
                409,
                'CONFLICT',
                '440'
              )
            );
            return;
          }

          finishErr(
            new WhatsAppSessionError(
              `WhatsApp connection closed (${statusCode || 'network'}${errMsg ? `: ${errMsg}` : ''}). Please retry.`,
              503,
              'CONNECTION_CLOSED',
              `closed_${statusCode || 'unknown'}`
            )
          );
        }
      });
    });
  };

  let activeSock: WASocket | null = null;

  try {
    let attempts = 0;
    const maxAttempts = 2;

    while (!activeSock && attempts < maxAttempts) {
      attempts++;
      const elapsed = Date.now() - startedAt;
      const remaining = totalBudgetMs - elapsed;
      if (remaining < 4000) {
        const tail = diagTrail.slice(-4).join(' | ');
        throw new WhatsAppSessionError(
          `WhatsApp connection timed out (stage: ${stage}${tail ? `; ${tail}` : ''}).`,
          504,
          'TIMEOUT',
          stage
        );
      }

      try {
        activeSock = await openSingleSocket(remaining);
      } catch (err: any) {
        if (err instanceof WhatsAppSessionError && err.code === 'RESTART_REQUIRED' && attempts < maxAttempts) {
          stage = 'restarting_515';
          await delay(300);
          continue;
        }
        throw err;
      }
    }

    if (!activeSock) {
      throw new WhatsAppSessionError('Failed to connect to WhatsApp.', 500, 'CONNECT_FAILED', stage);
    }

    const result = await fn(activeSock, state);

    // Flush TCP buffer & wait for ALL Signal key + creds writes before serverless terminates
    await delay(900);
    if (credsDirty) {
      await saveCreds();
    }
    await flush();

    return result;
  } finally {
    if (activeSock) {
      try {
        activeSock.ev.removeAllListeners('creds.update');
        activeSock.ev.removeAllListeners('connection.update');
        activeSock.end(undefined);
      } catch {
        // ignore cleanup error
      }
    }
    await flush().catch(() => {});
  }
}
