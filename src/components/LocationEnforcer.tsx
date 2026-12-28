import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { MapPin, RefreshCw, ShieldCheck, Info } from 'lucide-react';
import { getStoredAuthUser } from '../services/authService';

type LocationStatus = 'checking' | 'granted' | 'prompt' | 'denied' | 'unsupported';

const LOC_CACHE_KEY = 'mn_last_location';
const LOC_CACHE_TIME_KEY = 'mn_last_location_ts';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours fallback cache for audit logs

const storeLocation = (pos: GeolocationPosition) => {
  const formatted = `GPS: ${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
  (window as any).latestLocation = formatted;
  try {
    localStorage.setItem(LOC_CACHE_KEY, formatted);
    localStorage.setItem(LOC_CACHE_TIME_KEY, String(Date.now()));
  } catch {
    // ignore storage quota errors
  }
};

const hydrateCachedLocation = () => {
  if ((window as any).latestLocation) return;
  try {
    const cached = localStorage.getItem(LOC_CACHE_KEY);
    const ts = Number(localStorage.getItem(LOC_CACHE_TIME_KEY) || 0);
    if (cached && (!ts || Date.now() - ts < CACHE_TTL_MS)) {
      (window as any).latestLocation = cached;
    }
  } catch {
    // ignore
  }
};

export const LocationEnforcer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [authRole, setAuthRole] = useState<string>(() => String(getStoredAuthUser()?.role || '').trim());
  const [status, setStatus] = useState<LocationStatus>('checking');
  const [isRequesting, setIsRequesting] = useState(false);
  const [errorNote, setErrorNote] = useState<string>('');
  const watchIdRef = useRef<number | null>(null);
  const permStatusRef = useRef<PermissionStatus | null>(null);
  const statusRef = useRef<LocationStatus>('checking');
  statusRef.current = status;

  useEffect(() => {
    const syncAuth = () => setAuthRole(String(getStoredAuthUser()?.role || '').trim());
    syncAuth();
    window.addEventListener('storage', syncAuth);
    return () => window.removeEventListener('storage', syncAuth);
  }, [location.pathname]);

  const shouldEnforce =
    location.pathname !== '/login' &&
    Boolean(authRole) &&
    authRole !== 'Student' &&
    (typeof window === 'undefined' || window.isSecureContext || window.location.hostname === 'localhost');

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startGentleWatch = useCallback(() => {
    if (!navigator.geolocation || watchIdRef.current !== null) return;
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        storeLocation(pos);
        setErrorNote('');
        setStatus('granted');
      },
      (err) => {
        // Ignore transient timeout / position unavailable errors once permission is active
        if (err.code === err.PERMISSION_DENIED) {
          (window as any).latestLocation = undefined;
          if (permStatusRef.current) {
            setStatus(permStatusRef.current.state === 'prompt' ? 'prompt' : 'denied');
          } else {
            setStatus('denied');
          }
          stopWatching();
        }
      },
      { enableHighAccuracy: false, maximumAge: 120000, timeout: 20000 }
    );
  }, [stopWatching]);

  const queryPermissionState = useCallback(async (): Promise<PermissionState | null> => {
    try {
      if (!navigator.permissions?.query) return null;
      const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      permStatusRef.current = perm;
      return perm.state;
    } catch {
      return null;
    }
  }, []);

  const fetchPositionOnce = useCallback(
    (fromUserGesture: boolean) => {
      if (!navigator.geolocation) {
        setStatus('unsupported');
        setErrorNote('This browser does not support location services.');
        return;
      }

      setIsRequesting(true);
      setErrorNote('');

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          storeLocation(pos);
          setStatus('granted');
          setErrorNote('');
          setIsRequesting(false);
          startGentleWatch();
        },
        async (err) => {
          setIsRequesting(false);
          const currentPerm = await queryPermissionState();

          if (err.code === err.PERMISSION_DENIED) {
            (window as any).latestLocation = undefined;
            if (currentPerm === 'granted') {
              // Site permission is Allowed, so denial came from OS-level Location Services being disabled
              setStatus('denied');
              if (fromUserGesture) {
                setErrorNote('Browser site permission allowed hai, lekin aapke device/Windows/Phone ki system Location Service OFF hai. System Settings mein Location ON karke Retry dabayein.');
              }
            } else if (currentPerm === 'prompt' || currentPerm === null) {
              setStatus('prompt');
              if (fromUserGesture) {
                setErrorNote('Popup dismiss ho gaya ya iOS/Safari permission pending hai. Button par click karke "Allow" chunein.');
              }
            } else {
              setStatus('denied');
              if (fromUserGesture) {
                setErrorNote('Browser settings mein Location abhi bhi Blocked hai. Upar di gayi setting se Allow karein.');
              }
            }
          } else {
            // TIMEOUT or POSITION_UNAVAILABLE (e.g., weak GPS signal indoors on laptop)
            if (currentPerm === 'granted') {
              // Permission IS granted; never lock the user out due to indoor GPS timeout!
              setStatus('granted');
              startGentleWatch();
            } else if (currentPerm === 'prompt') {
              setStatus('prompt');
              if (fromUserGesture) {
                setErrorNote('Location signal nahi mil paya. Kripya device GPS/Location on karke dubara try karein.');
              }
            } else {
              // Permissions API unavailable: don't lock out on timeout, start gentle watch
              setStatus('granted');
              startGentleWatch();
            }
          }
        },
        // Prefer fast OS/Wi-Fi location cache (up to 5 min) so every reopen does not stall GPS
        { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 }
      );
    },
    [queryPermissionState, startGentleWatch]
  );

  useEffect(() => {
    if (!shouldEnforce) {
      stopWatching();
      return;
    }

    hydrateCachedLocation();

    if (!navigator.geolocation) {
      setStatus('unsupported');
      return;
    }

    let isMounted = true;

    const handlePermissionUpdate = (state: PermissionState) => {
      if (!isMounted) return;
      if (state === 'granted') {
        setStatus('granted');
        setErrorNote('');
        fetchPositionOnce(false);
      } else if (state === 'denied') {
        (window as any).latestLocation = undefined;
        setStatus('denied');
        stopWatching();
      } else {
        setStatus('prompt');
      }
    };

    const init = async () => {
      const state = await queryPermissionState();
      if (!isMounted) return;

      if (permStatusRef.current) {
        permStatusRef.current.onchange = () => {
          if (permStatusRef.current) {
            handlePermissionUpdate(permStatusRef.current.state);
          }
        };
      }

      if (state === 'granted') {
        setStatus('granted');
        fetchPositionOnce(false);
      } else if (state === 'denied') {
        (window as any).latestLocation = undefined;
        setStatus('denied');
      } else if (state === 'prompt') {
        fetchPositionOnce(false);
      } else {
        // Permissions API unsupported (iOS Safari / embedded WebView): wait for real user tap gesture
        setStatus('prompt');
      }
    };

    init();

    const recheckOnFocus = async () => {
      const state = await queryPermissionState();
      if (!isMounted || !state) return;
      if (state === 'granted' && statusRef.current !== 'granted') {
        handlePermissionUpdate('granted');
      } else if (state === 'prompt' && statusRef.current === 'denied') {
        setStatus('prompt');
        setErrorNote('');
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') recheckOnFocus();
    };

    window.addEventListener('focus', recheckOnFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', recheckOnFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      if (permStatusRef.current) {
        permStatusRef.current.onchange = null;
      }
      stopWatching();
    };
  }, [shouldEnforce, fetchPositionOnce, queryPermissionState, stopWatching]);

  const handleManualRequest = () => {
    setErrorNote('');
    // Call synchronously inside click handler so browser preserves user gesture activation
    fetchPositionOnce(true);
  };

  if (!shouldEnforce) {
    return <>{children}</>;
  }

  if (status === 'prompt' || status === 'denied' || status === 'unsupported') {
    const isBlocked = status === 'denied' || status === 'unsupported';
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'var(--background-gradient, linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%))',
          color: 'var(--text-main)',
          zIndex: 99999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          textAlign: 'center',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          className="glass-panel"
          style={{
            padding: '32px',
            maxWidth: '470px',
            width: '100%',
            borderRadius: '24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            background: 'rgba(255, 255, 255, 0.94)',
            boxShadow: '0 20px 50px rgba(0,0,0,0.18)',
          }}
        >
          <div
            style={{
              width: '74px',
              height: '74px',
              borderRadius: '50%',
              background: isBlocked ? 'rgba(239, 68, 68, 0.12)' : 'rgba(99, 102, 241, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
            }}
          >
            {isBlocked ? <MapPin size={36} color="#ef4444" /> : <ShieldCheck size={36} color="#6366f1" />}
          </div>

          <span
            style={{
              fontSize: '12px',
              fontWeight: 700,
              padding: '4px 12px',
              borderRadius: '20px',
              marginBottom: '12px',
              background: isBlocked ? '#fef2f2' : '#eef2ff',
              color: isBlocked ? '#dc2626' : '#4338ca',
              border: `1px solid ${isBlocked ? '#fecaca' : '#c7d2fe'}`,
            }}
          >
            {status === 'prompt' ? 'Permission Pending' : status === 'unsupported' ? 'Unsupported Browser' : 'Location Blocked in Browser'}
          </span>

          <h2 style={{ margin: '0 0 10px 0', fontSize: '1.45rem', color: '#0f172a' }}>
            {isBlocked ? 'Location Permission Blocked' : 'Allow Location Access'}
          </h2>

          {status === 'prompt' ? (
            <p style={{ margin: '0 0 18px 0', color: '#475569', lineHeight: 1.55, fontSize: '14px' }}>
              Security aur staff verification ke liye live location chahiye. Niche button par click karein aur popup mein{' '}
              <strong>&quot;Allow while visiting the site&quot;</strong> chunein taaki app baar-baar location na maange.
            </p>
          ) : (
            <div style={{ textAlign: 'left', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px 16px', marginBottom: '16px', fontSize: '13px', color: '#334155', lineHeight: 1.55, width: '100%' }}>
              <div style={{ fontWeight: 700, marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px', color: '#0f172a' }}>
                <Info size={15} color="#4f46e5" /> Bina data clear kiye kaise Allow karein:
              </div>
              <ul style={{ margin: 0, paddingLeft: '18px' }}>
                <li>
                  <strong>Chrome Tab:</strong> Address bar ke left side mein <strong>Tune / Lock icon</strong> par click karein &rarr; <strong>Location &rarr; Allow</strong> karein.
                </li>
                <li>
                  <strong>Installed App (PWA):</strong> Top bar ke <strong>⋮ (3 dots) &rarr; Site settings / App info &rarr; Location &rarr; Allow</strong> chunein.
                </li>
                <li>
                  <strong>Allow karte hi app automatic khul jayega</strong>, ya niche <em>Request / Retry Location</em> par click karein.
                </li>
              </ul>
            </div>
          )}

          {errorNote && (
            <div
              style={{
                width: '100%',
                marginBottom: '14px',
                padding: '10px 12px',
                borderRadius: '10px',
                background: '#fff7ed',
                border: '1px solid #fed7aa',
                color: '#c2410c',
                fontSize: '12.5px',
                fontWeight: 600,
              }}
            >
              {errorNote}
            </div>
          )}

          <button
            type="button"
            onClick={handleManualRequest}
            className="btn-primary"
            style={{ width: '100%', padding: '14px 18px', fontSize: '1rem', fontWeight: 700, justifyContent: 'center', display: 'flex', alignItems: 'center', gap: '8px' }}
            disabled={isRequesting}
          >
            <MapPin size={18} />
            {isRequesting
              ? 'Requesting Location...'
              : status === 'prompt'
                ? 'Allow Location Permission'
                : 'Retry / Request Location Again'}
          </button>

          {isBlocked && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-secondary"
              style={{ width: '100%', marginTop: '10px', padding: '11px', fontSize: '0.9rem', justifyContent: 'center', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <RefreshCw size={15} /> Reload Page
            </button>
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
