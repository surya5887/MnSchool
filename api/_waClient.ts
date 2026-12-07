import makeWASocket, {
  DisconnectReason,
  delay,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys';
import type { WASocket, WAVersion } from '@whiskeysockets/baileys';
import pino from 'pino';
import { useFirebaseAuthState } from './useFirebaseAuthState.js';

export const WA_SESSION_ID = 'school_erp';
export const WA_BROWSER_DESC: [string, string, string] = ['MN Public School ERP', 'Chrome', '122.0.0'];
const FALLBACK_WA_VERSION: WAVersion = [2, 3000, 1027934701];

export const silentLogger = pino({ level: 'silent' }) as any;

export class WhatsAppSessionError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'WA_ERROR') {
    super(message);
    this.name = 'WhatsAppSessionError';
    this.status = status;
    this.code = code;
  }
}

export async function getLatestWaVersion(): Promise<WAVersion> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetchLatestBaileysVersion({ signal: controller.signal });
    clearTimeout(timer);
    if (res?.version && Array.isArray(res.version) && res.version.length === 3) {
      return res.version;
    }
  } catch {
    // fallback below
  }
  return FALLBACK_WA_VERSION;
}

export function normalizePhoneDigits(rawInput: string): string {
  const firstCandidate = String(rawInput || '').split(/[/,;|\n]/)[0].trim();
  let digits = firstCandidate.replace(/\D/g, '');

  // Strip international 00 prefix or local leading 0
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  // Exact 10-digit Indian mobile numbers (even those starting with 91...) get country code 91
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

export async function withWhatsAppSocket<T>(
  fn: (sock: WASocket, state: any) => Promise<T>,
  options: { timeoutMs?: number; sessionId?: string } = {}
): Promise<T> {
  const sessionId = options.sessionId || WA_SESSION_ID;
  const totalBudgetMs = options.timeoutMs ?? 24000;
  const startedAt = Date.now();

  const [{ state, saveCreds, flush, clearSession }, version] = await Promise.all([
    useFirebaseAuthState(sessionId),
    getLatestWaVersion(),
  ]);

  if (!state.creds?.me?.id) {
    throw new WhatsAppSessionError(
      'WhatsApp is not linked yet. Please scan QR in System Settings > WhatsApp API.',
      401,
      'NOT_LINKED'
    );
  }

  const keyStore = makeCacheableSignalKeyStore(state.keys as any, silentLogger);

  const openSingleSocket = async (remainingMs: number): Promise<WASocket> => {
    const sock = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: keyStore,
      },
      logger: silentLogger,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false,
      connectTimeoutMs: Math.min(20000, Math.max(8000, remainingMs)),
      defaultQueryTimeoutMs: 20000,
      browser: WA_BROWSER_DESC,
    });

    sock.ev.on('creds.update', saveCreds);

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
        resolve(sock);
      };

      const timer = setTimeout(() => {
        finishErr(
          new WhatsAppSessionError(
            'WhatsApp connection timed out. Please check internet connection on the linked phone and retry.',
            504,
            'TIMEOUT'
          )
        );
      }, Math.max(8000, remainingMs));

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          await clearSession();
          finishErr(
            new WhatsAppSessionError(
              'WhatsApp session expired or unlinked on phone. Please re-link via QR in System Settings > WhatsApp API.',
              401,
              'SESSION_EXPIRED'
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
          if (statusCode === DisconnectReason.loggedOut || statusCode === 401 || statusCode === 403) {
            await clearSession();
            finishErr(
              new WhatsAppSessionError(
                'WhatsApp was logged out on phone. Please link again in System Settings > WhatsApp API.',
                401,
                'SESSION_EXPIRED'
              )
            );
            return;
          }

          if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
            finishErr(new WhatsAppSessionError('RESTART_REQUIRED', 503, 'RESTART_REQUIRED'));
            return;
          }

          if (statusCode === DisconnectReason.connectionReplaced || statusCode === 440) {
            finishErr(
              new WhatsAppSessionError(
                'Another WhatsApp ERP request was active simultaneously. Please try again.',
                409,
                'CONFLICT'
              )
            );
            return;
          }

          finishErr(
            new WhatsAppSessionError(
              `WhatsApp connection closed (${statusCode || 'network error'}). Please try again.`,
              503,
              'CONNECTION_CLOSED'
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
        throw new WhatsAppSessionError('WhatsApp connection timed out.', 504, 'TIMEOUT');
      }

      try {
        activeSock = await openSingleSocket(remaining);
      } catch (err: any) {
        if (err instanceof WhatsAppSessionError && err.code === 'RESTART_REQUIRED' && attempts < maxAttempts) {
          await delay(300);
          continue;
        }
        throw err;
      }
    }

    if (!activeSock) {
      throw new WhatsAppSessionError('Failed to connect to WhatsApp.', 500, 'CONNECT_FAILED');
    }

    const result = await fn(activeSock, state);

    // Flush TCP buffer & wait for ALL Signal key + creds writes before serverless container terminates
    await delay(900);
    await saveCreds();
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
