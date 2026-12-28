import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  QrCode,
  Lock,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
  Unlink,
  Send,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { formatWhatsAppPhone, getErpAuthHeaders, parseWhatsAppApiResponse } from '../lib/whatsappPhone';
import { getStoredAuthUser } from '../services/authService';

const WhatsAppIcon = ({ size = 24, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} xmlns="http://www.w3.org/2000/svg">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
);

type SecurityAction = 'link' | 'disconnect';

const WhatsAppSetup: React.FC = () => {
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [connected, setConnected] = useState(false);
  const [connectedNumber, setConnectedNumber] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [verifyingLive, setVerifyingLive] = useState(false);
  const [liveVerifiedNote, setLiveVerifiedNote] = useState<string | null>(null);
  const [liveVerifiedOk, setLiveVerifiedOk] = useState<boolean>(true);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [securityAction, setSecurityAction] = useState<SecurityAction>('link');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isAuthorizing, setIsAuthorizing] = useState(false);

  const [testPhone, setTestPhone] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);

  const closeActiveStream = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  };

  const checkConnection = async (verifyLive = false) => {
    if (verifyLive) {
      setVerifyingLive(true);
      setLiveVerifiedNote(null);
    }
    try {
      const res = await fetch(verifyLive ? '/api/whatsapp-status?verify=true' : '/api/whatsapp-status', {
        headers: getErpAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.connected && data.number) {
          setConnectedNumber(data.number);
          setConnected(true);
          if (verifyLive) {
            setLiveVerifiedOk(Boolean(data.verified));
            setLiveVerifiedNote(
              data.verified
                ? 'Live Check Passed: Phone connection is active & working!'
                : data.warning || 'Stored session found, live ping failed.'
            );
          }
        } else {
          setConnected(false);
          setConnectedNumber(null);
          if (verifyLive && data.expired) {
            setError(data.message || 'Phone disconnected WhatsApp. Please re-link via QR.');
          } else if (verifyLive) {
            setLiveVerifiedNote('No active WhatsApp link found.');
          }
        }
      } else if (res.status === 401) {
        setConnected(false);
        setConnectedNumber(null);
      }
    } catch (err) {
      console.error('Error checking WhatsApp connection:', err);
      if (verifyLive) toast.error('Could not reach server to verify status.');
    } finally {
      if (verifyLive) setVerifyingLive(false);
    }
  };

  useEffect(() => {
    checkConnection(false);
    return () => closeActiveStream();
  }, []);

  const openSecurityModal = (action: SecurityAction) => {
    setSecurityAction(action);
    setPasswordInput('');
    setPasswordError('');
    setShowPasswordModal(true);
  };

  const handleAuthorizeAction = async () => {
    if (isAuthorizing) return;
    const authUser = getStoredAuthUser();
    if (!passwordInput.trim()) {
      setPasswordError('Please enter your admin / security password.');
      return;
    }

    const submittedPassword = passwordInput;
    setPasswordError('');
    setIsAuthorizing(true);

    if (securityAction === 'disconnect') {
      setShowPasswordModal(false);
      setPasswordInput('');
      setLoading(true);
      setError('');
      setLiveVerifiedNote(null);
      setStatusMsg('Disconnecting WhatsApp...');
      try {
        const res = await fetch('/api/whatsapp-status', {
          method: 'DELETE',
          headers: getErpAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ userId: authUser?.id, password: submittedPassword }),
        });
        const data = await parseWhatsAppApiResponse(res);
        if (!res.ok) throw new Error(data.error || 'Disconnect failed');
        setConnected(false);
        setConnectedNumber(null);
        setQrCode(null);
        toast.success('WhatsApp unlinked cleanly.');
      } catch (err: any) {
        setError(err.message || 'Failed to disconnect WhatsApp.');
      } finally {
        setIsAuthorizing(false);
        setLoading(false);
      }
      return;
    }

    // Action: verify server-side & obtain short-lived link token BEFORE touching SSE or active session
    setLoading(true);
    setStatusMsg('Verifying authorization...');
    try {
      const authRes = await fetch('/api/whatsapp-link', {
        method: 'POST',
        headers: getErpAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ userId: authUser?.id, password: submittedPassword }),
      });
      const authData = await parseWhatsAppApiResponse(authRes);
      if (!authRes.ok || !authData.token) {
        setLoading(false);
        setIsAuthorizing(false);
        setStatusMsg('');
        setPasswordError(authData?.error || 'Incorrect security password.');
        return;
      }

      setShowPasswordModal(false);
      setPasswordInput('');
      setIsAuthorizing(false);
      closeActiveStream();
      setError('');
      setLiveVerifiedNote(null);
      setQrCode(null);
      setStatusMsg('Connecting to WhatsApp servers...');

      const source = new EventSource(`/api/whatsapp-link?token=${encodeURIComponent(authData.token)}`);
      eventSourceRef.current = source;

      source.onmessage = (event) => {
        if (eventSourceRef.current !== source) return;
        try {
          const data = JSON.parse(event.data);
          if (data.status === 'info') {
            setStatusMsg(data.message);
          } else if (data.status === 'qr') {
            setQrCode(data.qr);
            setStatusMsg('Scan QR with WhatsApp -> Linked Devices within 45s.');
            setLoading(false);
          } else if (data.status === 'success') {
            closeActiveStream();
            setConnected(true);
            if (data.number) setConnectedNumber(data.number);
            setLoading(false);
            setQrCode(null);
            setError('');
            setLiveVerifiedOk(true);
            setLiveVerifiedNote('Paired & session keys saved securely!');
            toast.success('WhatsApp Linked Successfully!');
          } else if (data.status === 'timeout' || data.status === 'error') {
            closeActiveStream();
            setError(data.message);
            setQrCode(null);
            setLoading(false);
          }
        } catch {
          // ignore malformed SSE chunk
        }
      };

      source.onerror = () => {
        if (eventSourceRef.current !== source) return;
        closeActiveStream();
        setError('Connection to server interrupted. Click Generate QR Code to retry.');
        setQrCode(null);
        setLoading(false);
      };
    } catch (err: any) {
      setShowPasswordModal(false);
      setIsAuthorizing(false);
      setError(err.message || 'An unexpected error occurred.');
      setLoading(false);
    }
  };

  const handleSendTest = async () => {
    const cleanPhone = formatWhatsAppPhone(testPhone);
    if (!cleanPhone) {
      toast.error('Please enter a valid 10-digit WhatsApp number.');
      return;
    }

    setSendingTest(true);
    try {
      const res = await fetch('/api/send-message', {
        method: 'POST',
        headers: getErpAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          phone: cleanPhone,
          message: 'Test Message from School ERP: Your WhatsApp integration is working properly!',
        }),
      });
      const data = await parseWhatsAppApiResponse(res);
      if (!res.ok) {
        if (data.code === 'SESSION_EXPIRED' || res.status === 401) {
          setConnected(false);
          setConnectedNumber(null);
          setError(data.error);
        }
        throw new Error(data.error || 'Failed to send test message');
      }
      toast.success(`Test message delivered to +${cleanPhone}!`);
      setTestPhone('');
    } catch (err: any) {
      toast.error(err.message || 'Test message failed');
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <style>
        {`
          .whatsapp-panel { padding: 30px; }
          .whatsapp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 36px; }
          .whatsapp-qr-box { padding: 40px 28px; min-height: 400px; }
          .whatsapp-qr-inner { padding: 32px; }
          @media (max-width: 768px) {
            .whatsapp-panel { padding: 16px !important; }
            .whatsapp-grid { grid-template-columns: 1fr !important; gap: 24px !important; }
            .whatsapp-qr-box { padding: 28px 16px !important; min-height: 300px !important; }
            .whatsapp-qr-inner { padding: 24px 16px !important; }
          }
        `}
      </style>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass-panel whatsapp-panel">
        {/* Header Section */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '32px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{ background: '#25D366', padding: '14px', borderRadius: '16px', color: 'white', boxShadow: '0 8px 20px rgba(37, 211, 102, 0.3)' }}>
              <WhatsAppIcon size={28} />
            </div>
            <div>
              <h2 style={{ margin: 0, color: '#1e293b', fontSize: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                WhatsApp Integration
                <span
                  style={{
                    fontSize: '0.75rem',
                    background: connected ? '#dcfce7' : '#f1f5f9',
                    color: connected ? '#16a34a' : '#64748b',
                    padding: '4px 10px',
                    borderRadius: '100px',
                    fontWeight: 700,
                    letterSpacing: '0.5px',
                    textTransform: 'uppercase',
                  }}
                >
                  {connected ? 'Connected' : 'Not Linked'}
                </span>
              </h2>
              <p style={{ margin: '6px 0 0 0', color: '#64748b', fontSize: '0.95rem' }}>
                Automatically send fee reminders, receipts, and school announcements to parents.
              </p>
            </div>
          </div>

          {connected && (
            <button
              type="button"
              onClick={() => checkConnection(true)}
              disabled={verifyingLive}
              className="btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}
            >
              <RefreshCw size={15} className={verifyingLive ? 'animate-spin' : ''} />
              {verifyingLive ? 'Verifying Live...' : 'Verify Live Connection'}
            </button>
          )}
        </div>

        <div className="whatsapp-grid">
          {/* Instructions + Test Box Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '20px', border: '1px solid #e2e8f0' }}>
              <h3 style={{ margin: '0 0 16px 0', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ShieldCheck size={20} color="#25D366" /> How to link your account
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {[
                  'Click Generate QR Code on the right and enter the security password.',
                  "Open WhatsApp on your school's official mobile phone.",
                  'Tap Menu (Android) or Settings (iPhone) -> Linked Devices -> Link a Device.',
                  'Scan the QR code and wait 3 seconds until "Successfully Linked" appears.',
                ].map((step, i) => (
                  <div key={i} style={{ display: 'flex', gap: '12px' }}>
                    <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#e2e8f0', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0, fontSize: '0.85rem' }}>
                      {i + 1}
                    </div>
                    <p style={{ margin: 0, color: '#475569', fontSize: '0.92rem', lineHeight: 1.5 }}>{step}</p>
                  </div>
                ))}
              </div>
            </div>

            {connected && (
              <div style={{ background: '#f0fdf4', padding: '20px', borderRadius: '20px', border: '1px solid #bbf7d0' }}>
                <h4 style={{ margin: '0 0 8px 0', color: '#166534', fontSize: '0.95rem' }}>Quick Test Message</h4>
                <p style={{ margin: '0 0 12px 0', color: '#15803d', fontSize: '0.85rem' }}>
                  Send a live test message to verify WhatsApp delivery anytime:
                </p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="tel"
                    placeholder="10-digit WhatsApp number"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: '170px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: '1px solid #86efac',
                      background: 'white',
                      outline: 'none',
                      fontSize: '0.92rem',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={sendingTest || !testPhone.trim()}
                    style={{
                      background: '#16a34a',
                      color: 'white',
                      border: 'none',
                      padding: '10px 16px',
                      borderRadius: '10px',
                      fontWeight: 600,
                      cursor: sendingTest ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      opacity: sendingTest || !testPhone.trim() ? 0.6 : 1,
                    }}
                  >
                    {sendingTest ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    {sendingTest ? 'Sending...' : 'Send Test'}
                  </button>
                </div>
              </div>
            )}

            <div style={{ background: '#fffbeb', padding: '16px 20px', borderRadius: '16px', border: '1px solid #fde68a', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <AlertCircle size={20} color="#d97706" style={{ marginTop: '2px', flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#92400e', display: 'block', marginBottom: '4px', fontSize: '0.9rem' }}>Important Tips for Uninterrupted Service</strong>
                <span style={{ color: '#b45309', fontSize: '0.85rem', lineHeight: 1.5 }}>
                  Phone ko internet se connect rakhein aur Linked Devices se ERP device ko log out na karein. Agar kabhi phone se logout ho jaye to yahin dubara QR scan kar sakte hain.
                </span>
              </div>
            </div>
          </div>

          {/* Action Column */}
          <div className="whatsapp-qr-box" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'white', borderRadius: '24px', boxShadow: '0 10px 40px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -50, right: -50, opacity: 0.03, pointerEvents: 'none' }}>
              <WhatsAppIcon size={200} />
            </div>

            {connected ? (
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ textAlign: 'center', zIndex: 1, width: '100%' }}>
                <div style={{ position: 'relative', display: 'inline-block', marginBottom: '20px' }}>
                  <div style={{ position: 'absolute', inset: -10, background: '#25D366', opacity: 0.2, borderRadius: '50%', filter: 'blur(10px)', animation: 'pulse 2s infinite' }} />
                  <div style={{ background: '#25D366', width: '76px', height: '76px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                    <CheckCircle2 size={38} color="white" />
                  </div>
                </div>
                <h3 style={{ margin: '0 0 8px 0', color: '#1e293b', fontSize: '1.35rem' }}>Successfully Linked</h3>
                <p style={{ color: '#64748b', margin: '0 0 18px 0', fontSize: '0.92rem' }}>
                  Your WhatsApp account is active and ready to send receipts &amp; alerts.
                </p>

                {connectedNumber && (
                  <div style={{ display: 'inline-block', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '8px 16px', borderRadius: '20px', color: '#166534', fontWeight: 600, marginBottom: '14px' }}>
                    Connected to {connectedNumber}
                  </div>
                )}

                {liveVerifiedNote && (
                  <div style={{ fontSize: '0.84rem', color: liveVerifiedOk ? '#15803d' : '#b91c1c', fontWeight: 600, marginBottom: '16px' }}>
                    {liveVerifiedNote}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '8px' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openSecurityModal('link')}
                    style={{ background: '#f8fafc', border: '1px solid #e2e8f0', color: '#475569' }}
                  >
                    Link Another Number
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openSecurityModal('disconnect')}
                    style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Unlink size={15} /> Disconnect
                  </button>
                </div>
              </motion.div>
            ) : qrCode ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ textAlign: 'center', zIndex: 1, width: '100%' }}>
                <div style={{ display: 'inline-block', padding: '16px', background: 'white', borderRadius: '20px', boxShadow: '0 15px 35px rgba(0,0,0,0.1)', border: '1px solid #f1f5f9', marginBottom: '18px', maxWidth: '100%' }}>
                  <QRCodeSVG value={qrCode} size={250} level="H" style={{ maxWidth: '100%', height: 'auto' }} />
                </div>
                <h4 style={{ margin: '0 0 6px 0', color: '#1e293b', fontSize: '1.1rem' }}>Scan Code Now</h4>
                <p style={{ color: '#64748b', fontSize: '0.9rem', margin: '0 0 16px 0' }}>
                  {statusMsg || 'Open WhatsApp on your phone to link.'}
                </p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openSecurityModal('link')}
                  style={{ fontSize: '0.85rem' }}
                >
                  Cancel / Regenerate QR
                </button>
              </motion.div>
            ) : loading ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ textAlign: 'center', zIndex: 1 }}>
                <Loader2 size={48} color="#25D366" style={{ margin: '0 auto 24px', animation: 'spin 1.5s linear infinite' }} />
                <h4 style={{ margin: '0 0 8px 0', color: '#1e293b', fontSize: '1.1rem' }}>Processing...</h4>
                <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>{statusMsg || 'Please wait...'}</p>
              </motion.div>
            ) : (
              <div style={{ textAlign: 'center', zIndex: 1, width: '100%' }}>
                <div style={{ background: '#f1f5f9', width: '80px', height: '80px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                  <QrCode size={36} color="#94a3b8" />
                </div>
                <h3 style={{ margin: '0 0 8px 0', color: '#1e293b', fontSize: '1.2rem' }}>Not Connected</h3>
                <p style={{ color: '#64748b', fontSize: '0.95rem', margin: '0 0 28px 0', padding: '0 20px' }}>
                  Generate a QR code to link your school&apos;s WhatsApp account to the ERP.
                </p>
                <button
                  type="button"
                  onClick={() => openSecurityModal('link')}
                  style={{
                    background: '#25D366',
                    color: 'white',
                    border: 'none',
                    padding: '14px 28px',
                    borderRadius: '12px',
                    fontSize: '1rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px',
                    margin: '0 auto',
                    boxShadow: '0 8px 20px rgba(37, 211, 102, 0.3)',
                  }}
                >
                  <WhatsAppIcon size={20} color="white" />
                  Generate QR Code
                </button>
              </div>
            )}

            {error && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '12px 16px', borderRadius: '12px', marginTop: '20px', display: 'flex', alignItems: 'flex-start', gap: '10px', width: '100%', boxSizing: 'border-box', textAlign: 'left' }}>
                <AlertCircle size={18} color="#ef4444" style={{ marginTop: '2px', flexShrink: 0 }} />
                <p style={{ margin: 0, color: '#b91c1c', fontSize: '0.85rem', lineHeight: 1.5 }}>{error}</p>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Security Password Modal via Portal */}
      {createPortal(
        <AnimatePresence>
          {showPasswordModal && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={{ position: 'absolute', inset: 0, background: 'rgba(15, 23, 42, 0.5)', backdropFilter: 'blur(8px)' }}
                onClick={() => setShowPasswordModal(false)}
              />

              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="whatsapp-qr-inner"
                style={{ background: 'white', borderRadius: '24px', width: '100%', maxWidth: '400px', zIndex: 1, boxShadow: '0 25px 50px rgba(0,0,0,0.2)', position: 'relative' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                  <div style={{ background: '#f1f5f9', padding: '10px', borderRadius: '12px', color: '#334155' }}>
                    <Lock size={24} />
                  </div>
                  <h3 style={{ margin: 0, color: '#1e293b', fontSize: '1.3rem' }}>Security Verification</h3>
                </div>
                <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '20px', marginTop: '8px' }}>
                  {securityAction === 'disconnect'
                    ? 'Enter your security password to unlink WhatsApp from the ERP.'
                    : 'Enter your security password to generate a new WhatsApp QR link.'}
                </p>

                <div style={{ marginBottom: '20px' }}>
                  <input
                    type="password"
                    placeholder="Enter Password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAuthorizeAction()}
                    style={{
                      width: '100%',
                      padding: '14px 16px',
                      borderRadius: '12px',
                      border: `1px solid ${passwordError ? '#ef4444' : '#cbd5e1'}`,
                      fontSize: '1rem',
                      boxSizing: 'border-box',
                      outline: 'none',
                      background: '#f8fafc',
                    }}
                    autoFocus
                  />
                  {passwordError && (
                    <p style={{ color: '#ef4444', fontSize: '0.8rem', margin: '8px 0 0 0', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <AlertCircle size={12} /> {passwordError}
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    type="button"
                    onClick={() => !isAuthorizing && setShowPasswordModal(false)}
                    disabled={isAuthorizing}
                    style={{ flex: 1, padding: '13px', borderRadius: '12px', background: '#f1f5f9', border: 'none', color: '#475569', fontWeight: 600, fontSize: '0.95rem', cursor: isAuthorizing ? 'not-allowed' : 'pointer', opacity: isAuthorizing ? 0.6 : 1 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAuthorizeAction}
                    disabled={isAuthorizing}
                    style={{
                      flex: 1,
                      padding: '13px',
                      borderRadius: '12px',
                      background: securityAction === 'disconnect' ? '#ef4444' : '#25D366',
                      border: 'none',
                      color: 'white',
                      fontWeight: 600,
                      fontSize: '0.95rem',
                      cursor: isAuthorizing ? 'wait' : 'pointer',
                      opacity: isAuthorizing ? 0.75 : 1,
                    }}
                  >
                    {isAuthorizing ? 'Verifying...' : securityAction === 'disconnect' ? 'Disconnect' : 'Verify & Proceed'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <style>{`
        @keyframes pulse {
          0% { transform: scale(1); opacity: 0.2; }
          50% { transform: scale(1.5); opacity: 0; }
          100% { transform: scale(1); opacity: 0; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default WhatsAppSetup;
