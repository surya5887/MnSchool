import WhatsAppSetup from './WhatsAppSetup';
import { getAllAdmins, updateAdminCredentials } from '../services/adminService';
import { Lock, Edit, Save, X as XIcon, Building2, Phone, Mail, Calendar, User, ShieldCheck, Settings as SettingsIcon, MessageSquare, Globe, ArrowUpRight } from 'lucide-react';
import React, { useState, useEffect, useRef } from 'react';
import ImageCropperModal from '../components/ImageCropperModal';
import Modal from '../components/Modal';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, PenTool, Check } from 'lucide-react';
import { autoLog } from '../services/auditService';
import { getStaff, type StaffData } from '../services/staffService';
import { getClasses, getSequenceIndex } from '../services/classService';
import { promoteAndRolloverSession, type PromotionMappingItem } from '../services/studentService';
import { getSchoolSettings, saveSchoolSettings, type SchoolSettingsData } from '../services/settingsService';
import { applySchoolBranding, DEFAULT_LOGO_URL } from '../lib/branding';
import toast from 'react-hot-toast';
import { getStoredAuthUser } from '../services/authService';
import { getErpAuthHeaders } from '../lib/whatsappPhone';

const SystemSettings: React.FC = () => {
  const [activeTab, setActiveTab] = useState('core');
  const [saved, setSaved] = useState(false);
  const [staff, setStaff] = useState<StaffData[]>([]);
  const [settings, setSettings] = useState<SchoolSettingsData | null>(null);
  const [newSessionInput, setNewSessionInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);

  // Annual Session Rollover & Promotion Modal State
  const [rolloverOpen, setRolloverOpen] = useState(false);
  const [rolloverSource, setRolloverSource] = useState('');
  const [rolloverTarget, setRolloverTarget] = useState('');
  const [rolloverMappings, setRolloverMappings] = useState<PromotionMappingItem[]>([]);
  const [rolloverCarryDues, setRolloverCarryDues] = useState(true);
  const [rolloverRunning, setRolloverRunning] = useState(false);
  const [availableClassNames, setAvailableClassNames] = useState<string[]>([]);

  const computeNextSessionLabel = (curr: string) => {
    const match = curr.match(/^(\d{4})-(\d{4})$/);
    if (match) {
      const start = parseInt(match[1], 10) + 1;
      const end = parseInt(match[2], 10) + 1;
      return `${start}-${end}`;
    }
    const yr = new Date().getFullYear();
    return `${yr}-${yr + 1}`;
  };

  const openRolloverModal = async () => {
    let cachedSession = '';
    try { cachedSession = localStorage.getItem('activeSession') || ''; } catch { /* ignore */ }
    const currentSess = settings?.activeSession || cachedSession || '2026-2027';
    setRolloverSource(currentSess);
    setRolloverTarget(computeNextSessionLabel(currentSess));
    try {
      const clsList = await getClasses(currentSess);
      const uniqueNames = Array.from(new Set(clsList.map(c => c.className.trim()).filter(Boolean)))
        .sort((a, b) => getSequenceIndex(a) - getSequenceIndex(b));
      setAvailableClassNames(uniqueNames);
      setRolloverMappings(
        uniqueNames.map((name, idx) => ({
          sourceClassName: name,
          targetClassName: idx < uniqueNames.length - 1 ? uniqueNames[idx + 1] : '__GRADUATED__'
        }))
      );
      setRolloverOpen(true);
    } catch (err) {
      console.error('Error loading classes for rollover:', err);
      toast.error('Failed to load classes for current session');
    }
  };

  const handleRunRollover = async () => {
    if (!settings) return;
    const src = rolloverSource.trim();
    const tgt = rolloverTarget.trim();
    if (!src || !tgt || src === tgt) {
      toast.error('Source and target sessions must be different and non-empty.');
      return;
    }
    setRolloverRunning(true);
    try {
      const res = await promoteAndRolloverSession({
        sourceSession: src,
        targetSession: tgt,
        mappings: rolloverMappings,
        carryForwardDues: rolloverCarryDues,
      });

      const nextSessions = settings.academicSessions?.includes(tgt)
        ? settings.academicSessions
        : [...(settings.academicSessions || []), tgt];

      const updatedSettings: SchoolSettingsData = {
        ...settings,
        academicSessions: nextSessions,
        activeSession: tgt,
      };
      await saveSchoolSettings(updatedSettings);
      setSettings(updatedSettings);
      try { localStorage.setItem('activeSession', tgt); } catch { /* ignore */ }
      window.dispatchEvent(new Event('settingsUpdated'));

      toast.success(
        `Session ${tgt} activated! Promoted ${res.promotedCount} students, preserved ${res.graduatedCount} alumni forever, copied ${res.classesCreated} classes.`
      );
      setRolloverOpen(false);
    } catch (err) {
      console.error('Rollover failed:', err);
      toast.error('Session rollover failed. Check console for details.');
    } finally {
      setRolloverRunning(false);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const imageUrl = URL.createObjectURL(file);
      setCropImageSrc(imageUrl);
    }
    // reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const [saveProgress, setSaveProgress] = useState(0);

  const onCropComplete = async (croppedBase64: string) => {
    const baseSettings: SchoolSettingsData = settings || {
      schoolName: 'MN Public School',
      shortName: 'MN Public School',
      email: '',
      phone: '',
      address: '',
    };
    const updatedSettings = { ...baseSettings, logoUrl: croppedBase64 };
    const prevCropUrl = cropImageSrc;
    setSettings(updatedSettings);
    setCropImageSrc(null);
    if (prevCropUrl && prevCropUrl.startsWith('blob:')) {
      URL.revokeObjectURL(prevCropUrl);
    }
    setIsSaving(true);
    setSaveProgress(70);
    try {
      await saveSchoolSettings(updatedSettings);
      setSaveProgress(100);
      applySchoolBranding(updatedSettings);
      window.dispatchEvent(new Event('settingsUpdated'));
      toast.success('School logo updated! (If app was installed earlier, reinstall it to refresh Desktop/Taskbar icon)');
    } catch (err) {
      console.error('Error saving cropped logo:', err);
      toast.error('Failed to save logo. Try a smaller/cleaner image.');
    } finally {
      setSaveProgress(0);
      setIsSaving(false);
    }
  };

  const handleResetLogo = async () => {
    if (!settings) return;
    setIsSaving(true);
    try {
      const updatedSettings = { ...settings, logoUrl: '' };
      setSettings(updatedSettings);
      await saveSchoolSettings(updatedSettings);
      applySchoolBranding(updatedSettings);
      window.dispatchEvent(new Event('settingsUpdated'));
      toast.success('Reset to default school logo!');
    } catch (err) {
      console.error('Error resetting logo:', err);
      toast.error('Failed to reset logo.');
    } finally {
      setIsSaving(false);
    }
  };

  const [admins, setAdmins] = useState<any[]>([]);
  const [editingAdmin, setEditingAdmin] = useState<string | null>(null);
  const [editAdminData, setEditAdminData] = useState({ name: '', email: '', password: '' });

  // Email OTP Setup State (Secrets stored server-side via /api/auth-otp)
  const [emailOtpCfg, setEmailOtpCfg] = useState({
    enabled: true,
    provider: 'smtp' as 'smtp' | 'resend',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    smtpUser: '',
    smtpPass: '',
    hasSmtpPass: false,
    resendApiKey: '',
    hasResendKey: false,
    fromEmail: '',
    fromName: 'MN Public School',
    envFallbackActive: false,
  });
  const [emailOtpLoaded, setEmailOtpLoaded] = useState(false);
  const [savingEmailOtp, setSavingEmailOtp] = useState(false);
  const [testOtpEmail, setTestOtpEmail] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  
  const authUser = getStoredAuthUser();
  
  useEffect(() => {
    if (authUser.role === 'Super Admin') {
      getAllAdmins()
        .then(data => setAdmins(data))
        .catch(err => console.error('Error loading admins:', err));
    }
  }, []);

  const [isSaving, setIsSaving] = useState(false);

  const fetchData = async () => {
    try {
      const [s, set] = await Promise.all([getStaff(), getSchoolSettings()]);
      setStaff(s);
      const currentSessionFallback = '2026-2027';
      const defaultSet: SchoolSettingsData = {
        schoolName: 'MN Public School',
        shortName: 'MN Public School',
        email: '',
        phone: '',
        address: '',
        activeSession: currentSessionFallback,
        academicSessions: [currentSessionFallback],
      };
      setSettings({
        ...defaultSet,
        ...set,
        schoolName: set?.schoolName || defaultSet.schoolName,
        email: set?.email || '',
        phone: set?.phone || '',
        address: set?.address || '',
        activeSession: set?.activeSession || defaultSet.activeSession,
        academicSessions: set?.academicSessions?.length ? set.academicSessions : [set?.activeSession || currentSessionFallback],
      });
    } catch (err) {
      console.error('Error loading settings:', err);
      toast.error('Failed to load settings data.');
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab !== 'email_otp' || emailOtpLoaded) return;
    fetch('/api/auth-otp', {
      method: 'POST',
      headers: getErpAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ action: 'get-email-config' }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setEmailOtpCfg((prev) => ({
            ...prev,
            enabled: Boolean(data.enabled),
            provider: data.provider === 'resend' ? 'resend' : 'smtp',
            smtpHost: data.smtpHost || 'smtp.gmail.com',
            smtpPort: Number(data.smtpPort) || 465,
            smtpUser: data.smtpUser || '',
            hasSmtpPass: Boolean(data.hasSmtpPass),
            hasResendKey: Boolean(data.hasResendKey),
            fromEmail: data.fromEmail || '',
            fromName: data.fromName || settings?.schoolName || 'School ERP Portal',
            envFallbackActive: Boolean(data.envFallbackActive),
          }));
        }
        setEmailOtpLoaded(true);
      })
      .catch(() => setEmailOtpLoaded(true));
  }, [activeTab, emailOtpLoaded, settings?.schoolName]);

  const handleSave = async (settingName: string) => {
    await autoLog(`Updated ${settingName} Settings`);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const tabs = [
    { id: 'core', label: 'Core Setup', desc: 'School details & academic session', icon: <Building2 size={20} /> },
    { id: 'rbac', label: 'Roles & Permissions', desc: 'System access & restrictions', icon: <ShieldCheck size={20} /> },
    ...(authUser.role === 'Super Admin' ? [{ id: 'credentials', label: 'System Credentials', desc: 'Manage email & passwords', icon: <Lock size={20} /> }] : []),
    { id: 'whatsapp', label: 'WhatsApp API', desc: 'Messaging & Alerts', icon: <MessageSquare size={20} /> },
    { id: 'email_otp', label: 'Email OTP Setup', desc: 'Gmail SMTP / Resend OTP', icon: <Mail size={20} /> },
  ];
    return (
      <>
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div style={{ marginBottom: '40px' }}>
        <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'var(--primary-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(99, 102, 241, 0.3)' }}>
            <SettingsIcon size={24} color="white" />
          </div>
          System Settings
        </h1>
        <p className="page-subtitle" style={{ marginTop: '8px' }}>Configure the core modules, classes, and administrative access of your ERP.</p>
      </div>

      <div className="settings-layout" style={{ display: 'flex', flexDirection: 'column', gap: '32px', alignItems: 'stretch' }}>
        
        {/* Beautiful Settings Sidebar */}
        <div className="settings-sidebar" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <motion.button
                whileHover={{ scale: isActive ? 1 : 1.02 }}
                whileTap={{ scale: 0.98 }}
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '16px', padding: '16px',
                  background: isActive ? 'var(--primary-gradient)' : 'rgba(255, 255, 255, 0.6)',
                  color: isActive ? 'white' : 'var(--text-main)',
                  borderRadius: '16px', cursor: 'pointer', textAlign: 'left',
                  boxShadow: isActive ? '0 10px 25px rgba(99, 102, 241, 0.4)' : '0 4px 12px rgba(0,0,0,0.03)',
                  transition: 'all 0.3s ease',
                  border: isActive ? '1px solid transparent' : '1px solid rgba(255,255,255,0.8)'
                }}
              >
                <div style={{ 
                  background: isActive ? 'rgba(255,255,255,0.2)' : 'rgba(99, 102, 241, 0.1)', 
                  padding: '10px', borderRadius: '12px', color: isActive ? 'white' : 'var(--primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  {tab.icon}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '1rem', marginBottom: '4px' }}>{tab.label}</div>
                  <div style={{ fontSize: '0.75rem', opacity: isActive ? 0.9 : 0.6 }}>{tab.desc}</div>
                </div>
              </motion.button>
            )
          })}
        </div>

        {/* Settings Content Area */}
        <div style={{ flex: 1, minHeight: '600px', minWidth: 0, width: '100%' }}>
          
          <AnimatePresence mode="wait">
            {activeTab === 'core' && settings && (
              <motion.div key="core" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
                <div className="glass-panel" style={{ padding: '32px', borderRadius: '24px' }}>
                  <h2 style={{ margin: '0 0 32px 0', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Building2 size={24} color="var(--primary)" /> Core School Details
                  </h2>
                  
                  <div className="settings-grid" style={{ display: 'grid', gap: '24px' }}>
                      <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '20px' }}>
                          <div>
                             <div style={{ width: '100px', height: '100px', borderRadius: '50%', padding: '4px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', boxShadow: '0 8px 16px rgba(0,0,0,0.08)' }}>
                               <img src={settings?.logoUrl || DEFAULT_LOGO_URL} alt="School Logo" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'contain' }} />
                             </div>
                          </div>
                          <div>
                             <h3 style={{ margin: '0 0 8px 0', fontSize: '1.05rem', color: 'var(--text-main)' }}>School Logo</h3>
                             <p style={{ margin: '0 0 12px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>This logo appears on certificates, report cards, login screen, favicon & installed app.</p>
                             <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                               <button onClick={() => fileInputRef.current?.click()} className="btn-secondary" style={{ padding: '8px 16px', borderRadius: '10px' }}>Change Logo</button>
                               {settings?.logoUrl && (
                                 <button onClick={handleResetLogo} disabled={isSaving} className="btn-secondary" style={{ padding: '8px 14px', borderRadius: '10px', color: 'var(--danger)' }}>Reset Default</button>
                               )}
                             </div>
                             <p style={{ margin: '8px 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                               Tip: Agar Windows/Phone par app pehle se install hai, toh naya desktop/home icon turant update karne ke liye app uninstall karke dubara Install karein.
                             </p>
                             <input type="file" ref={fileInputRef} onChange={onFileChange} accept="image/*" style={{ display: 'none' }} />
                          </div>
                      </div>

                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                        <PenTool size={16} /> School Name (Appears on Receipts)
                      </label>
                      <input type="text" className="glass-input" style={{ fontSize: '1.05rem', padding: '14px 20px', borderRadius: '16px' }} value={settings.schoolName} onChange={e => setSettings({...settings, schoolName: e.target.value})} />
                    </div>
                    
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                        <Phone size={16} /> Contact Number
                      </label>
                      <input type="text" className="glass-input" style={{ padding: '14px 20px', borderRadius: '16px' }} value={settings.phone} onChange={e => setSettings({...settings, phone: e.target.value})} />
                    </div>
                    
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                        <Mail size={16} /> Email Address
                      </label>
                      <input type="email" className="glass-input" style={{ padding: '14px 20px', borderRadius: '16px' }} value={settings.email} onChange={e => setSettings({...settings, email: e.target.value})} />
                    </div>

                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                        <Globe size={16} /> Website URL
                      </label>
                      <input type="text" className="glass-input" style={{ padding: '14px 20px', borderRadius: '16px' }} placeholder="e.g. www.schoolwebsite.com" value={settings.website || ''} onChange={e => setSettings({...settings, website: e.target.value})} />
                    </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                          <PenTool size={16} /> Recognition Text (Appears on Certificates)
                        </label>
                        <input type="text" className="glass-input" style={{ fontSize: '1.05rem', padding: '14px 20px', borderRadius: '16px' }} placeholder="e.g. Affiliated to Central Board of Secondary Education (CBSE)" value={settings.recognitionText || ''} onChange={e => setSettings({...settings, recognitionText: e.target.value})} />
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                          <Building2 size={16} /> Full Address
                        </label>
                        <input type="text" className="glass-input" style={{ fontSize: '1.05rem', padding: '14px 20px', borderRadius: '16px' }} placeholder="e.g. 123 Education Lane, School District, City, State, ZIP" value={settings.address || ''} onChange={e => setSettings({...settings, address: e.target.value})} />
                      </div>

                    
                    <div style={{ gridColumn: '1 / -1', height: '1px', background: 'rgba(0,0,0,0.05)', margin: '12px 0' }}></div>
                    
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                        <Calendar size={16} /> Current Academic Session
                      </label>
                      <select 
                        className="glass-input" 
                        style={{ padding: '14px 20px', borderRadius: '16px', fontWeight: 600, color: 'var(--primary)' }}
                        value={settings.activeSession || ''} 
                        onChange={e => setSettings({...settings, activeSession: e.target.value})}
                      >
                        {(settings.academicSessions || []).map(session => (
                          <option key={session} value={session}>{session} {settings.activeSession === session ? '(Active)' : ''}</option>
                        ))}
                      </select>
                    </div>
                    
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                        Add New Session
                      </label>
                      <div style={{ display: 'flex', gap: '12px', background: 'rgba(255,255,255,0.4)', padding: '6px', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.6)' }}>
                        <input 
                          type="text" 
                          style={{ flex: 1, border: 'none', background: 'transparent', padding: '0 20px', outline: 'none', fontWeight: 500 }}
                          placeholder="e.g. 2025-2026" 
                          value={newSessionInput} 
                          onChange={e => setNewSessionInput(e.target.value)} 
                        />
                        <button className="btn-secondary" style={{ borderRadius: '14px', padding: '10px 24px' }} onClick={() => {
                          const trimmed = newSessionInput.trim();
                          if (trimmed && !settings.academicSessions?.includes(trimmed)) {
                            setSettings({
                              ...settings,
                              academicSessions: [...(settings.academicSessions || []), trimmed]
                            });
                            setNewSessionInput('');
                          }
                        }}>
                          Add Session
                        </button>
                      </div>
                    </div>

                    <div style={{ gridColumn: '1 / -1', background: 'linear-gradient(135deg, rgba(99,102,241,0.08), rgba(168,85,247,0.08))', padding: '18px 20px', borderRadius: '18px', border: '1px solid rgba(99,102,241,0.2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-main)' }}>Annual Session Rollover & Student Promotion</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                          Naya saal shuru karne par baccho ko next class me promote karein aur passed-out / left students ko lifetime alumni archive me save rakhein.
                        </div>
                      </div>
                      <button type="button" className="btn-primary" style={{ borderRadius: '12px', padding: '10px 18px', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={openRolloverModal}>
                        <ArrowUpRight size={18} /> Promote & Start Next Session
                      </button>
                    </div>
                    
                    <div style={{ gridColumn: '1 / -1', marginTop: '16px' }}>
                        <button className="btn-primary" style={{ width: '100%', padding: '16px', borderRadius: '16px', fontSize: '1.05rem', display: 'flex', justifyContent: 'center', gap: '8px', boxShadow: '0 8px 20px rgba(99, 102, 241, 0.3)', position: 'relative', overflow: 'hidden' }} disabled={isSaving} onClick={async () => {
                          setIsSaving(true);
                          try {
                            for (let i = 0; i <= 100; i += 10) {
                              setSaveProgress(i);
                              await new Promise(r => setTimeout(r, 40));
                            }
                            await saveSchoolSettings(settings);
                            if (settings.activeSession) {
                              try { localStorage.setItem('activeSession', settings.activeSession); } catch { /* ignore */ }
                            }
                            applySchoolBranding(settings);
                            window.dispatchEvent(new Event('settingsUpdated'));
                            await handleSave('Core');
                          } catch (err) {
                            console.error('Failed to save settings:', err);
                            toast.error('Failed to save settings. Please try again.');
                          } finally {
                            setSaveProgress(0);
                            setIsSaving(false);
                          }
                        }}>
                          {isSaving && saveProgress > 0 && (
                            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${saveProgress}%`, background: 'rgba(255,255,255,0.2)', transition: 'width 0.1s' }}></div>
                          )}
                          <span style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {isSaving ? `Uploading & Saving... ${Math.min(saveProgress, 100)}%` : <><Save size={20} /> Save All Changes</>}
                          </span>
                        </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'credentials' && authUser.role === 'Super Admin' && (
              <motion.div key="credentials" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
                <div className="glass-panel" style={{ padding: '32px', borderRadius: '24px' }}>
                  <h2 style={{ margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Lock size={24} color="var(--primary)" /> System Credentials
                  </h2>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '32px', fontSize: '0.95rem' }}>Manage secure access for top-level administrators. Passwords are securely hashed with bcrypt encryption.</p>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {admins.map(admin => (
                      <div key={admin.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px', borderRadius: '16px', background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.8)', boxShadow: '0 4px 15px rgba(0,0,0,0.02)', transition: 'all 0.2s' }}>
                        
                        {editingAdmin === admin.id ? (
                          <div style={{ flex: 1, display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'var(--primary-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 'bold' }}>
                              {admin.role.substring(0, 2).toUpperCase()}
                            </div>
                            <div style={{ flex: 1, minWidth: '200px' }}>
                              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>Email Address</label>
                              <input 
                                type="email" 
                                className="glass-input" 
                                style={{ padding: '10px 16px', borderRadius: '12px', width: '100%' }}
                                value={editAdminData.email}
                                onChange={e => setEditAdminData({...editAdminData, email: e.target.value})}
                                placeholder="New Email"
                              />
                            </div>
                            <div style={{ flex: 1, minWidth: '200px' }}>
                              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>New Password</label>
                              <input 
                                type="text" 
                                className="glass-input" 
                                style={{ padding: '10px 16px', borderRadius: '12px', width: '100%' }}
                                value={editAdminData.password}
                                onChange={e => setEditAdminData({...editAdminData, password: e.target.value})}
                                placeholder="Leave blank to keep current"
                              />
                            </div>
                            <div style={{ display: 'flex', gap: '8px', alignSelf: 'flex-end', paddingBottom: '2px' }}>
                              <button className="btn-primary" disabled={isSaving} style={{ padding: '10px 20px', borderRadius: '12px' }} onClick={async () => {
                                if (isSaving) return;
                                setIsSaving(true);
                                try {
                                  await updateAdminCredentials(admin.id, editAdminData.email, editAdminData.name, editAdminData.password);
                                  setAdmins(await getAllAdmins());
                                  if (admin.id === authUser.id) {
                                    const updatedUser = { ...authUser, name: editAdminData.name.trim() || authUser.name };
                                    try {
                                      const hasLocal = !!localStorage.getItem('authUser');
                                      const hasSession = !!sessionStorage.getItem('authUser');
                                      if (hasLocal) localStorage.setItem('authUser', JSON.stringify(updatedUser));
                                      if (hasSession || !hasLocal) sessionStorage.setItem('authUser', JSON.stringify(updatedUser));
                                    } catch { /* ignore */ }
                                    window.dispatchEvent(new Event('storage'));
                                  }
                                  toast.success('Credentials updated successfully!');
                                  setEditingAdmin(null);
                                  await handleSave('Credentials');
                                } catch (err) {
                                  console.error('Failed to update admin credentials:', err);
                                  toast.error('Failed to update credentials.');
                                } finally {
                                  setIsSaving(false);
                                }
                              }}>
                                <Save size={16} /> Save
                              </button>
                              <button className="btn-secondary" style={{ padding: '10px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setEditingAdmin(null)}>
    <XIcon size={16} /> Cancel
  </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                              <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(99, 102, 241, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', fontWeight: 'bold', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                                {admin.role.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <h4 style={{ margin: '0 0 4px 0', fontSize: '1.05rem', color: 'var(--text-main)' }}>{admin.role}</h4>
                                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <Mail size={14} /> {admin.email}
                                </div>
                              </div>
                            </div>
                            <button className="btn-secondary" onClick={() => {
                              setEditingAdmin(admin.id);
                              setEditAdminData({ name: admin.name || '', email: admin.email, password: '' });
                            }} style={{ padding: '10px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Edit size={16} /> Edit Access
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'whatsapp' && (
              <motion.div key="whatsapp" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
                <WhatsAppSetup />
              </motion.div>
            )}

            {activeTab === 'email_otp' && (
              <motion.div key="email_otp" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
                <div className="glass-panel" style={{ padding: '32px', borderRadius: '24px' }}>
                  <h2 style={{ margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Mail size={24} color="var(--primary)" /> Email OTP Configuration (Student &amp; Teacher Login / Reset)
                  </h2>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.92rem' }}>
                    When a Student or Teacher enters their <strong>Email ID</strong> for OTP Login or Forgot Password, the verification OTP goes strictly to their Email via this configuration. Mobile Numbers automatically receive OTP on WhatsApp.
                  </p>

                  {emailOtpCfg.envFallbackActive && (
                    <div style={{ marginBottom: '18px', padding: '12px 16px', borderRadius: '12px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: '0.88rem', fontWeight: 600 }}>
                      Email OTP is currently active via server environment variables (`SMTP_*` / `RESEND_API_KEY`).
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>Email Provider</label>
                      <select
                        className="glass-input"
                        value={emailOtpCfg.provider}
                        onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, provider: e.target.value === 'resend' ? 'resend' : 'smtp' })}
                      >
                        <option value="smtp">Gmail / Custom SMTP (Nodemailer)</option>
                        <option value="resend">Resend Email API</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>Sender Display Name</label>
                      <input
                        type="text"
                        className="glass-input"
                        value={emailOtpCfg.fromName}
                        onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, fromName: e.target.value })}
                        placeholder="e.g. MN Public School"
                      />
                    </div>
                  </div>

                  {emailOtpCfg.provider === 'smtp' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                      <div>
                        <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>SMTP Host</label>
                        <input
                          type="text"
                          className="glass-input"
                          value={emailOtpCfg.smtpHost}
                          onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, smtpHost: e.target.value })}
                          placeholder="smtp.gmail.com"
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>SMTP Port</label>
                        <input
                          type="number"
                          className="glass-input"
                          value={emailOtpCfg.smtpPort}
                          onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, smtpPort: Number(e.target.value) || 465 })}
                          placeholder="465"
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>Gmail / SMTP Email ID</label>
                        <input
                          type="email"
                          className="glass-input"
                          value={emailOtpCfg.smtpUser}
                          onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, smtpUser: e.target.value, fromEmail: e.target.value })}
                          placeholder="school@gmail.com"
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>
                          Gmail App Password {emailOtpCfg.hasSmtpPass ? '(Saved — leave blank to keep)' : ''}
                        </label>
                        <input
                          type="password"
                          className="glass-input"
                          value={emailOtpCfg.smtpPass}
                          onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, smtpPass: e.target.value })}
                          placeholder={emailOtpCfg.hasSmtpPass ? '••••••••••••' : '16-character Google App Password'}
                        />
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                      <div>
                        <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>Sender Email (Verified Domain)</label>
                        <input
                          type="email"
                          className="glass-input"
                          value={emailOtpCfg.fromEmail}
                          onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, fromEmail: e.target.value })}
                          placeholder="noreply@yourschool.com"
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.88rem' }}>
                          Resend API Key {emailOtpCfg.hasResendKey ? '(Saved — leave blank to keep)' : ''}
                        </label>
                        <input
                          type="password"
                          className="glass-input"
                          value={emailOtpCfg.resendApiKey}
                          onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, resendApiKey: e.target.value })}
                          placeholder={emailOtpCfg.hasResendKey ? '••••••••••••' : 're_...'}
                        />
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={emailOtpCfg.enabled}
                        onChange={(e) => setEmailOtpCfg({ ...emailOtpCfg, enabled: e.target.checked })}
                        style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                      />
                      Enable Email OTP Delivery
                    </label>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={savingEmailOtp}
                      onClick={async () => {
                        setSavingEmailOtp(true);
                        try {
                          const res = await fetch('/api/auth-otp', {
                            method: 'POST',
                            headers: getErpAuthHeaders({ 'Content-Type': 'application/json' }),
                            body: JSON.stringify({ action: 'save-email-config', ...emailOtpCfg }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data?.error || 'Failed to save Email OTP settings');
                          toast.success(data.message || 'Email OTP settings saved!');
                          setEmailOtpCfg((prev) => ({
                            ...prev,
                            smtpPass: '',
                            resendApiKey: '',
                            hasSmtpPass: prev.hasSmtpPass || Boolean(prev.smtpPass),
                            hasResendKey: prev.hasResendKey || Boolean(prev.resendApiKey),
                          }));
                          await handleSave('Email OTP');
                        } catch (err: any) {
                          toast.error(err?.message || 'Failed to save Email OTP settings');
                        } finally {
                          setSavingEmailOtp(false);
                        }
                      }}
                    >
                      <Save size={16} /> {savingEmailOtp ? 'Saving...' : 'Save Email OTP Config'}
                    </button>
                  </div>

                  <div style={{ padding: '18px', borderRadius: '16px', background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.18)' }}>
                    <div style={{ fontWeight: 700, marginBottom: '10px', fontSize: '0.95rem' }}>Send Test OTP Email</div>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      <input
                        type="email"
                        className="glass-input"
                        style={{ flex: 1, minWidth: '220px', marginBottom: 0, background: 'white' }}
                        placeholder="Enter test email address"
                        value={testOtpEmail}
                        onChange={(e) => setTestOtpEmail(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={sendingTestEmail}
                        onClick={async () => {
                          setSendingTestEmail(true);
                          try {
                            const res = await fetch('/api/auth-otp', {
                              method: 'POST',
                              headers: getErpAuthHeaders({ 'Content-Type': 'application/json' }),
                              body: JSON.stringify({ action: 'test-email-config', testEmail: testOtpEmail }),
                            });
                            const data = await res.json();
                            if (!res.ok) throw new Error(data?.error || 'Test email failed');
                            toast.success(data.message || 'Test email sent!');
                          } catch (err: any) {
                            toast.error(err?.message || 'Test email failed');
                          } finally {
                            setSendingTestEmail(false);
                          }
                        }}
                      >
                        {sendingTestEmail ? 'Sending...' : 'Send Test Email'}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
            
            {activeTab === 'rbac' && (
              <motion.div key="rbac" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
                <div className="glass-panel" style={{ padding: '32px', borderRadius: '24px' }}>
                  <h2 style={{ margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <ShieldCheck size={24} color="var(--primary)" /> Role Management
                  </h2>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '32px', fontSize: '0.95rem' }}>The system uses 6 structured user roles across Admin leadership, Teachers, and Student portals.</p>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                    
                    {/* Admin Card */}
                    <div style={{ background: 'rgba(255,255,255,0.7)', padding: '24px', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.8)', display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative', overflow: 'hidden' }}>
                      <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'var(--success)' }}></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <h3 style={{ margin: '0 0 4px 0', fontSize: '1.2rem' }}>Super Admin / Principal / Manager / Admin</h3>
                          <span className="badge success" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>Full Access</span>
                        </div>
                        <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '10px', borderRadius: '12px' }}>
                          <Shield size={20} color="var(--success)" />
                        </div>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                        Complete control over the entire system including financials, users, settings, and administrative actions (Audit Logs &amp; Credentials restricted to Super Admin).
                      </div>
                      <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid rgba(0,0,0,0.05)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={14} color="var(--primary)" /> {Math.max(1, staff.filter(s => ['Super Admin', 'Principal', 'Manager', 'Admin'].includes(s.role)).length)} Admin Users
                      </div>
                    </div>

                    {/* Teacher Card */}
                    <div style={{ background: 'rgba(255,255,255,0.7)', padding: '24px', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.8)', display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative', overflow: 'hidden' }}>
                      <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'var(--warning)' }}></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <h3 style={{ margin: '0 0 4px 0', fontSize: '1.2rem' }}>Teacher</h3>
                          <span className="badge warning" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>Restricted Access</span>
                        </div>
                        <div style={{ background: 'rgba(245, 158, 11, 0.1)', padding: '10px', borderRadius: '12px' }}>
                          <User size={20} color="var(--warning)" />
                        </div>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                        Can manage their assigned class, take attendance, view student profiles, and see their own salary ledger.
                      </div>
                      <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid rgba(0,0,0,0.05)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={14} color="var(--primary)" /> {staff.filter(s => s.role === 'Teacher' || !s.role).length} Active Users
                      </div>
                    </div>

                    {/* Student Card */}
                    <div style={{ background: 'rgba(255,255,255,0.7)', padding: '24px', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.8)', display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative', overflow: 'hidden' }}>
                      <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'var(--primary)' }}></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <h3 style={{ margin: '0 0 4px 0', fontSize: '1.2rem' }}>Student / Parent</h3>
                          <span className="badge" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>View Only</span>
                        </div>
                        <div style={{ background: 'rgba(99, 102, 241, 0.1)', padding: '10px', borderRadius: '12px' }}>
                          <User size={20} color="var(--primary)" />
                        </div>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                        Can view their own profile, fee receipts, payment ledger, daily attendance, and class timetable.
                      </div>
                      <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid rgba(0,0,0,0.05)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={14} color="var(--primary)" /> All Registered Students
                      </div>
                    </div>

                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

        </div>
      </div>
    </motion.div>
    
      <AnimatePresence>
        {saved && (
          <motion.div 
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            style={{
              position: 'fixed', bottom: '40px', right: '40px',
              background: 'var(--success)', color: 'white',
              padding: '16px 24px', borderRadius: '16px',
              boxShadow: '0 10px 30px rgba(16, 185, 129, 0.4)',
              display: 'flex', alignItems: 'center', gap: '12px',
              fontWeight: 600, zIndex: 1000
            }}
          >
            <div style={{ background: 'rgba(255,255,255,0.2)', padding: '6px', borderRadius: '50%' }}>
              <Check size={20} />
            </div>
            Settings saved successfully!
          </motion.div>
        )}
      </AnimatePresence>

      {cropImageSrc && (
        <ImageCropperModal
          imageSrc={cropImageSrc}
          onClose={() => {
            if (cropImageSrc.startsWith('blob:')) URL.revokeObjectURL(cropImageSrc);
            setCropImageSrc(null);
          }}
          onCropComplete={onCropComplete}
        />
      )}

      <Modal isOpen={rolloverOpen} onClose={() => !rolloverRunning && setRolloverOpen(false)} title="Annual Session Rollover & Promotion">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ background: 'rgba(99,102,241,0.08)', padding: '12px 14px', borderRadius: '12px', fontSize: '0.85rem', color: '#3730a3' }}>
            Current active students get promoted to their next class in the new session with full history preserved. Graduated students stay safely saved forever in the Alumni Archive (using zero extra daily reads).
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>From Session</label>
              <input type="text" className="glass-input" value={rolloverSource} readOnly style={{ opacity: 0.8 }} />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>To New Session</label>
              <input type="text" className="glass-input" value={rolloverTarget} onChange={e => setRolloverTarget(e.target.value)} placeholder="e.g. 2027-2028" />
            </div>
          </div>

          {rolloverMappings.length > 0 && (
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', display: 'block', marginBottom: '8px' }}>Class Progression Mapping</label>
              <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '4px' }}>
                {rolloverMappings.map((m, idx) => (
                  <div key={m.sourceClassName} style={{ display: 'flex', alignItems: 'center', gap: '10px', background: '#f8fafc', padding: '8px 12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <span style={{ flex: 1, fontWeight: 600, fontSize: '0.9rem' }}>{m.sourceClassName}</span>
                    <span style={{ color: '#64748b' }}>→</span>
                    <select
                      className="glass-input"
                      style={{ flex: 1, marginBottom: 0, padding: '6px 10px' }}
                      value={m.targetClassName}
                      onChange={e => {
                        const updated = [...rolloverMappings];
                        updated[idx] = { ...updated[idx], targetClassName: e.target.value };
                        setRolloverMappings(updated);
                      }}
                    >
                      {availableClassNames.map(cName => (
                        <option key={cName} value={cName}>{cName}</option>
                      ))}
                      <option value="__GRADUATED__">Graduated / Alumni (Archive Forever)</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer', padding: '8px 4px' }}>
            <input type="checkbox" checked={rolloverCarryDues} onChange={e => setRolloverCarryDues(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }} />
            Carry forward unpaid dues from {rolloverSource} as opening balance in {rolloverTarget}
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
            <button type="button" className="btn-secondary" disabled={rolloverRunning} onClick={() => setRolloverOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" disabled={rolloverRunning} onClick={handleRunRollover}>
              {rolloverRunning ? 'Promoting & Saving...' : 'Confirm & Promote Session'}
            </button>
          </div>
        </div>
      </Modal>

    </>
  );
};

export default SystemSettings;
