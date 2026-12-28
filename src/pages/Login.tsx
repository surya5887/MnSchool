import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getDocs, collection, query, where, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import bcrypt from 'bcryptjs';
import { createDefaultAdminIfNeeded, setupInitialProfiles } from '../services/adminService';
import { autoLog } from '../services/auditService';
import { getSchoolSettings, type SchoolSettingsData } from '../services/settingsService';
import { applySchoolBranding, DEFAULT_LOGO_URL } from '../lib/branding';
import { bumpSyncVersion } from '../lib/erpCache';
import { buildPhoneLookupVariants, isEmailLike } from '../lib/whatsappPhone';

type AuthMode = 'password' | 'otp' | 'forgot';
type OtpStage = 'enter' | 'verify' | 'complete';

interface VerifiedAccountItem {
  id: string;
  name: string;
  subtitle: string;
  role: string;
  status?: string;
  alumniStatus?: string;
}

const Login: React.FC = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [selectedRole, setSelectedRole] = useState<'Admin' | 'Teacher' | 'Student'>('Admin');
  const [authMode, setAuthMode] = useState<AuthMode>('password');
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettingsData | null>(null);

  // OTP / Forgot Password State
  const [otpStage, setOtpStage] = useState<OtpStage>('enter');
  const [otpCode, setOtpCode] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [proofToken, setProofToken] = useState('');
  const [otpChannel, setOtpChannel] = useState<'email' | 'whatsapp' | ''>('');
  const [targetPreview, setTargetPreview] = useState('');
  const [verifiedAccounts, setVerifiedAccounts] = useState<VerifiedAccountItem[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    // Ensure default admin exists
    createDefaultAdminIfNeeded().then(() => setupInitialProfiles()).catch(() => {});
    getSchoolSettings().then((s) => {
      if (s) {
        setSchoolSettings(s);
        applySchoolBranding(s);
        if (s.activeSession) {
          try { localStorage.setItem('activeSession', s.activeSession); } catch { /* ignore */ }
        }
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const resetOtpFlow = () => {
    setOtpStage('enter');
    setOtpCode('');
    setChallengeId('');
    setProofToken('');
    setOtpChannel('');
    setTargetPreview('');
    setVerifiedAccounts([]);
    setSelectedAccountId('');
    setNewPassword('');
    setConfirmPassword('');
    setResendCooldown(0);
  };

  const saveSession = (data: any) => {
    try {
      localStorage.removeItem('authUser');
      sessionStorage.removeItem('authUser');
    } catch { /* ignore */ }
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem('authUser', JSON.stringify(data));
    window.dispatchEvent(new Event('storage'));
  };

  const postOtpApi = async (payload: Record<string, any>) => {
    const res = await fetch('/api/auth-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`OTP API returned invalid response (HTTP ${res.status}). Ensure serverless /api/auth-otp is running.`);
    }
    if (!res.ok) {
      throw new Error(parsed?.error || `OTP request failed (HTTP ${res.status}).`);
    }
    return parsed;
  };

  const findDocsByIdentifier = async (colName: 'staff' | 'students', rawInput: string) => {
    const trimmed = rawInput.trim();
    if (trimmed.includes('@')) {
      const normalizedEmail = trimmed.toLowerCase();
      const snap = await getDocs(query(collection(db, colName), where('email', '==', normalizedEmail)));
      return { docs: snap.docs, isEmail: true };
    }
    const variants = buildPhoneLookupVariants(trimmed);
    if (variants.length === 0) {
      return { docs: [] as any[], invalidFormat: true, isEmail: false };
    }
    const fields = colName === 'students' ? ['parentPhone', 'phone', 'motherPhone'] : ['phone'];
    const snaps = await Promise.all(
      fields.map((field) => getDocs(query(collection(db, colName), where(field, 'in', variants))))
    );
    const uniqueById = new Map<string, any>();
    snaps.forEach((snap) => {
      snap.docs.forEach((d) => {
        if (!uniqueById.has(d.id)) uniqueById.set(d.id, d);
      });
    });
    return { docs: Array.from(uniqueById.values()), isEmail: false };
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (selectedRole === 'Admin') return;
    setError('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const purpose = authMode === 'forgot' ? 'reset' : 'login';
      const data = await postOtpApi({
        action: 'request-otp',
        role: selectedRole,
        identifier: username.trim(),
        purpose,
      });
      setChallengeId(data.challengeId);
      setOtpChannel(data.channel);
      setTargetPreview(data.targetPreview || '');
      setOtpStage('verify');
      setOtpCode('');
      setResendCooldown(45);
      setSuccessMsg(data.message || 'OTP sent successfully.');
    } catch (err: any) {
      setError(err?.message || 'Could not send OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const finalizeOtpLogin = async (targetChallengeId: string, targetProof: string, accountId: string) => {
    const loginRes = await postOtpApi({
      action: 'complete-otp-login',
      challengeId: targetChallengeId,
      proofToken: targetProof,
      accountId,
    });
    saveSession(loginRes.sessionUser);
    await autoLog('User logged in via OTP', 'Success');
    if (loginRes.sessionUser?.role === 'Student') {
      navigate(`/student/${loginRes.sessionUser.id}`);
    } else {
      navigate('/dashboard');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await postOtpApi({
        action: 'verify-otp',
        challengeId,
        otp: otpCode,
      });
      const accounts: VerifiedAccountItem[] = res.accounts || [];
      setProofToken(res.proofToken);
      setVerifiedAccounts(accounts);
      setSelectedAccountId(accounts[0]?.id || '');

      if (authMode === 'otp' && accounts.length === 1) {
        await finalizeOtpLogin(challengeId, res.proofToken, accounts[0].id);
        return;
      }
      setOtpStage('complete');
      setSuccessMsg(
        authMode === 'forgot'
          ? 'OTP verified! Choose your account and enter a new password.'
          : 'OTP verified! Select the student profile you want to open.'
      );
    } catch (err: any) {
      setError(err?.message || 'OTP verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!selectedAccountId) {
      setError('Please select an account.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await postOtpApi({
        action: 'reset-password',
        challengeId,
        proofToken,
        accountId: selectedAccountId,
        newPassword: newPassword.trim(),
      });
      resetOtpFlow();
      setAuthMode('password');
      setPassword('');
      setSuccessMsg(res.message || 'Password updated! Sign in with your new password.');
    } catch (err: any) {
      setError(err?.message || 'Failed to reset password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setIsLoading(true);

    const verifyPassword = async (
      inputPass: string,
      storedPass: string | undefined,
      docRef: any,
      collectionType: 'staff' | 'students'
    ) => {
      if (!storedPass || typeof storedPass !== 'string') return false;
      // If it's already a bcrypt hash
      if (storedPass.startsWith('$2a$') || storedPass.startsWith('$2b$')) {
        try {
          return bcrypt.compareSync(inputPass, storedPass);
        } catch {
          return false;
        }
      }
      // Legacy Plaintext: migrate it seamlessly
      else if (inputPass === storedPass) {
        const newHash = bcrypt.hashSync(inputPass, 10);
        if (collectionType === 'students') {
          await updateDoc(docRef, { password: newHash, updatedAt: Date.now(), serverUpdatedAt: serverTimestamp() });
          await bumpSyncVersion('students').catch(() => {});
        } else {
          await updateDoc(docRef, { password: newHash, updatedAt: Date.now() });
          await bumpSyncVersion('staff').catch(() => {});
        }
        return true;
      }
      return false;
    };

    try {
      const trimmedInput = username.trim();
      const ADMIN_ROLE_LIST = ['Admin', 'Principal', 'Manager', 'Super Admin'];

      if (trimmedInput.includes('@') && !isEmailLike(trimmedInput)) {
        setError('Please enter a valid Email ID or 10-digit Mobile Number.');
        return;
      }

      if (selectedRole === 'Admin') {
        const lookup = await findDocsByIdentifier('staff', trimmedInput);
        if (lookup.invalidFormat) {
          setError('Please enter a valid Email ID or 10-digit Mobile Number.');
          return;
        }
        for (const adminDoc of lookup.docs) {
          const data = adminDoc.data();
          const isValid = await verifyPassword(password, data.password, adminDoc.ref, 'staff');
          if (!isValid) continue;

          const docRole = String(data.role || '').trim();
          if (!ADMIN_ROLE_LIST.includes(docRole)) {
            setError('This account belongs to teaching/general staff. Please use the Teacher tab.');
            return;
          }
          if (['Inactive', 'Resigned'].includes(data.status)) {
            setError('This staff account is inactive. Contact administration.');
            return;
          }
          saveSession({ role: docRole, id: adminDoc.id, name: data.name });
          await autoLog('User logged in', 'Success');
          navigate('/dashboard');
          return;
        }
      } 
      else if (selectedRole === 'Teacher') {
        const lookup = await findDocsByIdentifier('staff', trimmedInput);
        if (lookup.invalidFormat) {
          setError('Please enter a valid Email ID or 10-digit Mobile Number.');
          return;
        }
        for (const staffDoc of lookup.docs) {
          const data = staffDoc.data();
          const isValid = await verifyPassword(password, data.password, staffDoc.ref, 'staff');
          if (!isValid) continue;

          const staffRole = data.role || '';
          if (ADMIN_ROLE_LIST.includes(staffRole)) {
            setError('Admin/Principal accounts should sign in using the Admin tab.');
            return;
          }
          if (staffRole && staffRole !== 'Teacher') {
            setError(`Portal login is currently limited to Teachers (${staffRole} account cannot log in here).`);
            return;
          }
          if (['Inactive', 'Resigned'].includes(data.status)) {
            setError('This teacher account is inactive. Contact administration.');
            return;
          }
          saveSession({ 
            role: 'Teacher', 
            id: staffDoc.id, 
            name: data.name,
            assignedClass: data.assignedClass || '', 
            assignedSection: data.assignedSection || '' 
          });
          await autoLog('User logged in', 'Success');
          navigate('/dashboard');
          return;
        }
      } 
      else if (selectedRole === 'Student') {
        const lookup = await findDocsByIdentifier('students', trimmedInput);
        if (lookup.invalidFormat) {
          setError('Please enter a valid Email ID or 10-digit Mobile Number.');
          return;
        }
        for (const studentDoc of lookup.docs) {
          const data = studentDoc.data();
          const isValid = await verifyPassword(password, data.password, studentDoc.ref, 'students');
          if (!isValid) continue;

          // Inactive / Left / Completed students are allowed to log in and inspect their archived records
          const fullName = `${data.firstName || ''} ${data.lastName || ''}`.trim();
          saveSession({ 
            role: 'Student', 
            id: studentDoc.id, 
            name: fullName
          });
          await autoLog('User logged in', 'Success');
          navigate(`/student/${studentDoc.id}`);
          return;
        }
      }

      // Not found or invalid password for selected role
      setError(`Invalid Email / Phone or Password for ${selectedRole} account.`);
    } catch (err) {
      console.error("Login error", err);
      setError('An error occurred during login. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <style>{`
        * {
          box-sizing: border-box;
        }
        .login-container {
          min-height: 100vh;
          width: 100vw;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow-x: hidden;
          overflow-y: auto;
          padding: 20px 15px;
          background: #0f172a;
        }
        .bg-image {
          position: absolute;
          inset: -20px; 
          background: url('/images/front_view_compressed.webp') center/cover no-repeat;
          animation: slowPan 30s infinite alternate ease-in-out;
          z-index: 0;
          filter: blur(4px);
          transform: translateZ(0);
          will-change: transform;
        }
        .bg-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(99, 102, 241, 0.45) 0%, rgba(168, 85, 247, 0.45) 50%, rgba(236, 72, 153, 0.45) 100%);
          z-index: 1;
        }
        .glass-card {
          position: relative;
          z-index: 2;
          width: 100%;
          max-width: 400px;
          background: rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(30px);
          -webkit-backdrop-filter: blur(30px);
          border: 1px solid rgba(255, 255, 255, 0.3);
          border-radius: 24px;
          padding: 32px;
          box-shadow: 0 30px 60px rgba(0, 0, 0, 0.2), inset 0 0 0 1px rgba(255,255,255,0.1);
          color: white;
          overflow: hidden;
          transform: translateZ(0);
          backface-visibility: hidden;
        }
        @media (max-width: 480px) {
          .glass-card {
            padding: 24px 16px;
          }
        }
        .glass-card::before {
          content: '';
          position: absolute;
          top: 0; left: -100%; width: 50%; height: 100%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
          transform: skewX(-20deg);
          animation: shine 8s infinite;
        }
        .school-logo-container {
          position: relative;
          width: 85px;
          height: 85px;
          margin: 0 auto 16px auto;
        }
        .floating-logo {
          width: 100%;
          height: 100%;
          border-radius: 50%;
          object-fit: cover;
          border: 3px solid rgba(255, 255, 255, 0.8);
          padding: 4px;
          background: rgba(255, 255, 255, 0.2);
          box-shadow: 0 0 30px rgba(255, 255, 255, 0.3);
          animation: float 5s ease-in-out infinite;
        }
        .input-group {
          margin-bottom: 16px;
          position: relative;
        }
        .input-label {
          display: block;
          margin-bottom: 6px;
          font-size: 0.9rem;
          font-weight: 600;
          color: #ffffff;
          letter-spacing: 0.5px;
          text-shadow: 0 1px 2px rgba(0,0,0,0.2);
        }
        .premium-input {
          width: 100%;
          background: rgba(255, 255, 255, 0.9);
          border: 2px solid transparent;
          padding: 12px 16px;
          border-radius: 12px;
          color: #0f172a;
          font-size: 15px;
          font-weight: 500;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          outline: none;
          box-shadow: 0 4px 15px rgba(0,0,0,0.05);
        }
        .premium-input::placeholder {
          color: #94a3b8;
        }
        .premium-input:focus {
          background: #ffffff;
          border-color: #6366f1;
          box-shadow: 0 0 20px rgba(99, 102, 241, 0.4);
          transform: translateY(-2px);
        }
        .premium-btn {
          width: 100%;
          padding: 14px;
          border-radius: 12px;
          background: linear-gradient(135deg, #10b981 0%, #059669 100%);
          color: white;
          font-weight: 700;
          font-size: 1.05rem;
          border: none;
          cursor: pointer;
          box-shadow: 0 10px 25px rgba(16, 185, 129, 0.4);
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 10px;
          margin-top: 10px;
        }
        .premium-btn:hover:not(:disabled) {
          transform: translateY(-2px) scale(1.02);
          box-shadow: 0 15px 30px rgba(16, 185, 129, 0.6);
          background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
        }
        .premium-btn:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }
        
        @keyframes slowPan {
          0% { transform: scale(1) translate(0, 0); }
          50% { transform: scale(1.08) translate(-1%, 2%); }
          100% { transform: scale(1) translate(1%, -1%); }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }
        @keyframes shine {
          0% { left: -100%; }
          20% { left: 200%; }
          100% { left: 200%; }
        }
        @keyframes spin { 100% { transform: rotate(360deg); } }
      `}</style>

      <div className="login-container">
        {/* Animated Background */}
        <div className="bg-image"></div>
        <div className="bg-overlay"></div>

        {/* Floating Glass Card */}
        <motion.div 
          className="glass-card"
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.7, type: "spring", bounce: 0.4 }}
        >
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <motion.div 
              className="school-logo-container"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.3, type: "spring", stiffness: 200, damping: 15 }}
            >
              <img src={schoolSettings?.logoUrl || DEFAULT_LOGO_URL} alt="School Logo" className="floating-logo" />
            </motion.div>
            
            <motion.h1 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              style={{ fontSize: '24px', fontWeight: 800, marginBottom: '4px', letterSpacing: '-0.5px', textShadow: '0 2px 12px rgba(0,0,0,0.4)' }}
            >
              {schoolSettings?.schoolName || 'MN Public School'}
            </motion.h1>
            <motion.p 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              style={{ color: '#ffffff', fontSize: '14px', fontWeight: 500, textShadow: '0 1px 3px rgba(0,0,0,0.3)', margin: 0 }}
            >
              Secure ERP Access Portal
            </motion.p>
          </div>

          <form
            onSubmit={
              authMode === 'password'
                ? handleLogin
                : otpStage === 'enter'
                  ? handleRequestOtp
                  : otpStage === 'verify'
                    ? handleVerifyOtp
                    : authMode === 'forgot'
                      ? handleResetPasswordSubmit
                      : (e) => e.preventDefault()
            }
          >
            
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55 }}
              style={{ display: 'flex', gap: '8px', marginBottom: '14px', background: 'rgba(255,255,255,0.1)', padding: '6px', borderRadius: '12px' }}
            >
              {(['Admin', 'Teacher', 'Student'] as const).map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setSelectedRole(r);
                    setError('');
                    setSuccessMsg('');
                    if (r === 'Admin') {
                      setAuthMode('password');
                      resetOtpFlow();
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: '8px 0',
                    border: 'none',
                    borderRadius: '8px',
                    background: selectedRole === r ? 'var(--primary, #6366f1)' : 'transparent',
                    color: selectedRole === r ? 'white' : 'rgba(255,255,255,0.7)',
                    fontWeight: selectedRole === r ? 600 : 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease-in-out',
                    boxShadow: selectedRole === r ? '0 4px 10px rgba(0,0,0,0.1)' : 'none'
                  }}
                >
                  {r}
                </button>
              ))}
            </motion.div>

            {(selectedRole === 'Student' || selectedRole === 'Teacher') && (
              <div style={{ display: 'flex', gap: '6px', marginBottom: '16px', background: 'rgba(15,23,42,0.28)', padding: '4px', borderRadius: '10px' }}>
                {([
                  { id: 'password', label: 'Password' },
                  { id: 'otp', label: 'OTP Login' },
                  { id: 'forgot', label: 'Forgot Password' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setAuthMode(m.id);
                      resetOtpFlow();
                      setError('');
                      setSuccessMsg('');
                    }}
                    style={{
                      flex: 1,
                      padding: '6px 4px',
                      border: 'none',
                      borderRadius: '7px',
                      background: authMode === m.id ? 'rgba(255,255,255,0.92)' : 'transparent',
                      color: authMode === m.id ? '#0f172a' : 'rgba(255,255,255,0.8)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }} 
                animate={{ opacity: 1, height: 'auto' }} 
                style={{ padding: '12px', background: 'rgba(254, 226, 226, 0.94)', border: '1px solid #f87171', color: '#b91c1c', borderRadius: '12px', fontSize: '0.85rem', textAlign: 'center', marginBottom: '14px', fontWeight: 600 }}
              >
                {error}
              </motion.div>
            )}

            {successMsg && (
              <div style={{ padding: '12px', background: 'rgba(220, 252, 231, 0.94)', border: '1px solid #4ade80', color: '#166534', borderRadius: '12px', fontSize: '0.85rem', textAlign: 'center', marginBottom: '14px', fontWeight: 600 }}>
                {successMsg}
              </div>
            )}

            {(authMode === 'password' || otpStage === 'enter') && (
              <motion.div 
                className="input-group"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 }}
              >
                <label className="input-label">Email ID or Mobile Number</label>
                <input 
                  type="text" 
                  className="premium-input"
                  placeholder="Email ID or 10-digit Mobile Number" 
                  required 
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
                {authMode !== 'password' && username.trim().length > 0 && (
                  <div style={{ marginTop: '6px', fontSize: '0.75rem', fontWeight: 600, color: '#e0e7ff' }}>
                    {username.includes('@')
                      ? 'OTP will be sent strictly to this Email ID.'
                      : 'OTP will be sent to this Mobile Number on WhatsApp.'}
                  </div>
                )}
              </motion.div>
            )}

            {authMode === 'password' && (
              <>
                <motion.div 
                  className="input-group"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3 }}
                >
                  <label className="input-label">Password</label>
                  <input 
                    type="password" 
                    className="premium-input"
                    placeholder="Enter your password" 
                    required 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  {(selectedRole === 'Student' || selectedRole === 'Teacher') && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('forgot');
                          resetOtpFlow();
                          setError('');
                          setSuccessMsg('');
                        }}
                        style={{ background: 'none', border: 'none', color: '#e0e7ff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                      >
                        Forgot Password? Reset via OTP
                      </button>
                    </div>
                  )}
                </motion.div>

                <motion.div 
                  style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '0.9rem', marginBottom: '16px' }}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.4 }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#ffffff', fontWeight: 600, textShadow: '0 1px 2px rgba(0,0,0,0.2)' }}>
                    <input 
                      type="checkbox" 
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      style={{ accentColor: '#10b981', width: '16px', height: '16px', cursor: 'pointer', margin: 0 }} 
                    /> 
                    Keep me logged in
                  </label>
                </motion.div>

                <motion.button 
                  type="submit" 
                  className="premium-btn"
                  disabled={isLoading}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.45, type: "spring" }}
                >
                  {isLoading ? (
                    <>
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: 'spin 1s linear infinite' }}>
                        <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
                      </svg>
                      Authenticating...
                    </>
                  ) : (
                    <>
                      Sign In 
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                        <polyline points="12 5 19 12 12 19"></polyline>
                      </svg>
                    </>
                  )}
                </motion.button>
              </>
            )}

            {authMode !== 'password' && otpStage === 'enter' && (
              <button type="submit" className="premium-btn" disabled={isLoading}>
                {isLoading ? 'Sending OTP...' : `Send ${username.includes('@') ? 'Email' : 'WhatsApp'} OTP`}
              </button>
            )}

            {authMode !== 'password' && otpStage === 'verify' && (
              <>
                <div style={{ fontSize: '0.82rem', color: '#e0e7ff', marginBottom: '12px', textAlign: 'center' }}>
                  OTP sent via <strong>{otpChannel === 'email' ? 'Email' : 'WhatsApp'}</strong> to <strong>{targetPreview}</strong>
                </div>
                <div className="input-group">
                  <label className="input-label">Enter 6-Digit OTP</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    className="premium-input"
                    placeholder="6-digit OTP"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    style={{ textAlign: 'center', letterSpacing: '6px', fontSize: '1.2rem', fontWeight: 800 }}
                  />
                </div>
                <button type="submit" className="premium-btn" disabled={isLoading}>
                  {isLoading ? 'Verifying...' : 'Verify OTP'}
                </button>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', fontSize: '0.8rem' }}>
                  <button
                    type="button"
                    onClick={resetOtpFlow}
                    style={{ background: 'none', border: 'none', color: '#e2e8f0', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                  >
                    Change Email / Number
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || isLoading}
                    onClick={() => handleRequestOtp()}
                    style={{ background: 'none', border: 'none', color: resendCooldown > 0 ? '#94a3b8' : '#a7f3d0', cursor: resendCooldown > 0 ? 'default' : 'pointer', fontWeight: 600, padding: 0 }}
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </>
            )}

            {authMode !== 'password' && otpStage === 'complete' && (
              <>
                {verifiedAccounts.length > 1 && (
                  <div className="input-group">
                    <label className="input-label">Select Account</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '190px', overflowY: 'auto' }}>
                      {verifiedAccounts.map((acc) => {
                        const selected = selectedAccountId === acc.id;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              if (authMode === 'otp') {
                                setIsLoading(true);
                                finalizeOtpLogin(challengeId, proofToken, acc.id).catch((err) => {
                                  setError(err?.message || 'Login failed.');
                                  setIsLoading(false);
                                });
                              } else {
                                setSelectedAccountId(acc.id);
                              }
                            }}
                            style={{
                              textAlign: 'left',
                              padding: '10px 12px',
                              borderRadius: '10px',
                              border: selected ? '2px solid #34d399' : '1px solid rgba(255,255,255,0.35)',
                              background: selected ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.14)',
                              color: '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{acc.name}</div>
                            <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>{acc.subtitle}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {authMode === 'forgot' && (
                  <>
                    <div className="input-group">
                      <label className="input-label">New Password</label>
                      <input
                        type="password"
                        className="premium-input"
                        placeholder="Minimum 4 characters"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                    </div>
                    <div className="input-group">
                      <label className="input-label">Confirm Password</label>
                      <input
                        type="password"
                        className="premium-input"
                        placeholder="Re-enter new password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="premium-btn" disabled={isLoading}>
                      {isLoading ? 'Updating Password...' : 'Save New Password'}
                    </button>
                  </>
                )}
              </>
            )}
          </form>
        </motion.div>
      </div>
    </>
  );
};

export default Login;

