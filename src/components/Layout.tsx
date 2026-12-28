import React, { useState, useEffect, useRef } from 'react';
import { Outlet, NavLink, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Briefcase, Users, LogOut, Bell, Settings, BookOpen, UserPlus, CalendarCheck, ShieldAlert, FileText, AlertTriangle, Bus, Clock, Library as LibraryIcon, Menu, X, User, Megaphone } from 'lucide-react'; 
import { LiveClock } from './LiveClock';
import { motion, AnimatePresence } from 'framer-motion';
import { getSchoolSettings } from '../services/settingsService';
import { applySchoolBranding, DEFAULT_LOGO_URL } from '../lib/branding';
import ProfileSidebar from './ProfileSidebar';
import { runAutomatedBilling } from '../services/billingService';
import { migrateMissingSessions } from '../services/migrationService';
import { getAuditLogs, autoLog, clearAuditCache, cleanupExpiredAuditLogsOncePerDay } from '../services/auditService';
import { getStoredAuthUser } from '../services/authService';
import { clearAllErpCache } from '../lib/erpCache';
import { CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

const Layout: React.FC = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      Notification.requestPermission()?.catch?.(() => {});
    }
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);
  const [activeSession, setActiveSession] = useState(() => {
    try {
      return localStorage.getItem('activeSession') || '2026-2027';
    } catch {
      return '2026-2027';
    }
  });
  const [schoolSettings, setSchoolSettings] = useState<any>(null);
  const [billingNotification, setBillingNotification] = useState('');
  const [authUser, setAuthUser] = useState<any>(() => getStoredAuthUser());
  const schoolSettingsRef = useRef<any>(null);
  schoolSettingsRef.current = schoolSettings;
  const authUserRef = useRef<any>(authUser);
  authUserRef.current = authUser;

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileSidebar, setShowProfileSidebar] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

    const fetchNotifications = async () => {
    try {
      const currentAuth = authUserRef.current || {};
      const currentSettings = schoolSettingsRef.current;
      let notifs = [];
      
      // Check for Drafts (only show to roles that have Admission access)
      let draftStr: string | null = null;
      if (['Admin', 'Principal', 'Manager', 'Super Admin', 'Teacher'].includes(currentAuth.role)) {
        try { draftStr = localStorage.getItem('admission_drafts'); } catch { draftStr = null; }
      }
      if (draftStr && location.pathname !== '/admission') {
        try {
          const draftsObj = JSON.parse(draftStr);
          if (draftsObj && typeof draftsObj === 'object' && !Array.isArray(draftsObj)) {
            const draftEntries = Object.values(draftsObj) as any[];
            if (draftEntries.length > 0) {
              const latestDraftTime = Math.max(...draftEntries.map((d) => Number(d?.timestamp) || Date.now()));
              notifs.push({
                id: 'draft',
                title: 'Draft Forms Pending',
                message: `You have ${draftEntries.length} admission form(s) saved in draft. Don't forget to complete them.`,
                time: new Date(latestDraftTime).toISOString(),
                type: 'warning'
              });
            }
          }
        } catch {
          // ignore corrupted admission drafts JSON
        }
      }

      // Fetch Audit Logs (bounded to recent 25 & 1-doc peek cached)
      if (['Admin', 'Principal', 'Manager', 'Super Admin'].includes(currentAuth.role)) {
        cleanupExpiredAuditLogsOncePerDay().catch(() => {});
        let logs = await getAuditLogs(25);
        
        // ROLE-BASED FILTERING: Hide Super Admin activities from everyone else
        if (currentAuth.role !== 'Super Admin') {
          logs = logs.filter(log => log.role !== 'Super Admin');
        }

        // EXCLUDE Auth (login/logout) from bell notifications
        logs = logs.filter(log => !log.action.toLowerCase().includes('logged'));

        const recentLogs = logs.slice(0, 10).map(log => ({
          id: log.id,
          title: log.action,
          message: `By ${log.user} (${log.role})`,
          time: log.time,
          type: log.status === 'Success' ? 'info' : 'error'
        }));
        notifs = [...notifs, ...recentLogs];

        // OS PUSH NOTIFICATIONS LOGIC
        const hasNotificationApi = typeof Notification !== 'undefined';
        if (hasNotificationApi && Notification.permission === 'granted' && logs.length > 0) {
          let lastNotifiedTimeStr: string | null = null;
          try { lastNotifiedTimeStr = localStorage.getItem('last_os_notification_time'); } catch { /* ignore */ }
          
          if (!lastNotifiedTimeStr) {
             // First run (or after clearing data) with permission already granted.
             // Just set baseline so we don't spam past logs.
             try { localStorage.setItem('last_os_notification_time', new Date(logs[0].time).toISOString()); } catch { /* ignore */ }
          } else {
            const lastNotifiedTime = new Date(lastNotifiedTimeStr).getTime();
            let latestLogTime = lastNotifiedTime;

            logs.forEach(log => {
              const logTime = new Date(log.time).getTime();
              if (logTime > lastNotifiedTime) {
                // Send native push notification (guard against Android PWA Illegal constructor)
                try {
                  new Notification(`${currentSettings?.schoolName || 'School ERP'} Alert`, {
                    body: `${log.action} by ${log.user} (${log.role})`,
                    icon: currentSettings?.logoUrl || DEFAULT_LOGO_URL
                  });
                } catch {
                  // Ignore Notification constructor errors on mobile/PWA contexts
                }
                if (logTime > latestLogTime) latestLogTime = logTime;
              }
            });

            // Update the last notified time if we sent new ones
            if (latestLogTime > lastNotifiedTime) {
              try { localStorage.setItem('last_os_notification_time', new Date(latestLogTime).toISOString()); } catch { /* ignore */ }
            }
          }
        } else if (hasNotificationApi && Notification.permission !== 'denied') {
           // If they haven't explicitly denied, request on mount will handle it, 
           // but we can ensure first run sets the baseline time so we don't spam 50 old logs when they accept.
           try {
             if (!localStorage.getItem('last_os_notification_time') && logs.length > 0) {
                localStorage.setItem('last_os_notification_time', new Date(logs[0].time).toISOString());
             }
           } catch { /* ignore */ }
        }
      }

      setNotifications(notifs);
      
        let lastRead = 0;
        try {
          lastRead = parseInt(localStorage.getItem('lastReadTimestamp_' + currentAuth.id) || '0', 10) || 0;
        } catch { /* ignore */ }
        const unread = notifs.filter(n => new Date(n.time).getTime() > lastRead).length;
        setUnreadCount(unread);

    } catch (err) {
      console.error("Failed to load notifications", err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const handleAuditAdded = () => {
      fetchNotifications();
    };
    window.addEventListener('auditLogAdded', handleAuditAdded);

    // Poll at most once per 10 minutes (with 1-doc peek in getAuditLogs) to protect Spark quota
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 600000);

    return () => {
      clearInterval(interval);
      window.removeEventListener('auditLogAdded', handleAuditAdded);
    };
  }, []);

  useEffect(() => {
    if (!authUser || !authUser.role) {
      navigate('/login');
    }
  }, [authUser, navigate]);

  useEffect(() => {
    if (schoolSettings) {
      applySchoolBranding(schoolSettings);
    }
  }, [schoolSettings]);

  useEffect(() => {
    const fetchSessionAndRunBilling = async () => {
      try {
        const settings = await getSchoolSettings();
        if (settings) { setSchoolSettings(settings); }
        if (settings && settings.activeSession) {
          setActiveSession(settings.activeSession);
          try { localStorage.setItem('activeSession', settings.activeSession); } catch { /* ignore */ }
          
          if (['Admin', 'Principal', 'Manager', 'Super Admin'].includes(authUser.role)) {
            let migrationDone = false;
            try { migrationDone = localStorage.getItem('session_migration_v1_done') === 'true'; } catch { /* ignore */ }
            if (!settings.sessionMigrationDone && !migrationDone) {
              const migratedCount = await migrateMissingSessions();
              if (migratedCount > 0) {
                console.log(`Migrated ${migratedCount} entities to active session.`);
              }
            }
            const count = await runAutomatedBilling();
            if (count > 0) {
              window.dispatchEvent(new CustomEvent('billingCompleted', { detail: { count } }));
              setBillingNotification(`Auto-Billing: ${count} invoices generated.`);
              setTimeout(() => setBillingNotification(''), 5000);
            }
          }
        }
      } catch (err) {
        console.error("Error setting up session", err);
      }
    };

    const handleSettingsUpdate = () => {
      fetchSessionAndRunBilling();
    };
    
    window.addEventListener('settingsUpdated', handleSettingsUpdate);
    fetchSessionAndRunBilling();
    return () => window.removeEventListener('settingsUpdated', handleSettingsUpdate);
  }, [authUser.role]);

  const handleLogout = async () => {
    await autoLog('User logged out', 'Success').catch(() => {});
    try {
      (window as any).latestLocation = undefined;
      localStorage.removeItem('authUser');
      sessionStorage.removeItem('authUser');
      localStorage.removeItem('mn_last_location');
      localStorage.removeItem('mn_last_location_ts');
      sessionStorage.removeItem('mn_client_info_cache');
    } catch {
      // ignore storage errors
    }
    clearAuditCache();
    await clearAllErpCache().catch(() => {});
    window.dispatchEvent(new Event('storage'));
    navigate('/login', { replace: true });
  };

  const navLinkStyle = ({isActive}: {isActive: boolean}) => ({
    padding: '12px 12px', borderRadius: '12px', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '12px',
    color: isActive ? 'white' : 'var(--text-main)',
    background: isActive ? 'var(--primary-gradient)' : 'transparent',
    fontWeight: isActive ? 600 : 500,
    boxShadow: isActive ? '0 4px 15px rgba(99, 102, 241, 0.3)' : 'none',
    transition: 'var(--transition)'
  });
  useEffect(() => {
    const handleStorage = () => {
      setAuthUser(getStoredAuthUser());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);


  const role = authUser.role || '';

  if (!authUser || !role) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="app-container">
      {/* Mobile Overlay */}
      <div className={`mobile-overlay ${mobileMenuOpen ? 'open' : ''}`} onClick={() => setMobileMenuOpen(false)}></div>

      {/* Sidebar */}
      <aside
        className={`glass-panel sidebar-container ${mobileMenuOpen ? 'open' : ''}`}
        style={{ 
          width: '280px', 
          height: '100vh', 
          position: 'fixed', 
          top: 0, 
          left: 0, 
          borderRadius: 0,
          borderRight: '1px solid var(--glass-border)',
          display: 'flex',
          flexDirection: 'column',
          padding: '32px 16px',
          zIndex: 9999
        }}
      >
        <button 
          className="mobile-menu-btn" 
          style={{ 
            position: 'absolute', 
            top: '16px', 
            right: '16px', 
            background: 'var(--glass-bg)', 
            border: '1px solid var(--glass-border)', 
            color: 'var(--text-main)', 
            cursor: 'pointer',
            padding: '6px',
            borderRadius: '50%',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
          }} 
          onClick={(e) => { e.stopPropagation(); setMobileMenuOpen(false); }}
        >
          <X size={20} />
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "32px" }}>
          <img src={schoolSettings?.logoUrl || DEFAULT_LOGO_URL} alt="School Logo" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'contain', flexShrink: 0, boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: "0.95rem", margin: 0, whiteSpace: "normal", lineHeight: 1.2, wordBreak: 'break-word', color: 'var(--text-main)' }}>{schoolSettings?.schoolName || 'School ERP'}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--success)' }}></div>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", whiteSpace: "nowrap" }}>Session {activeSession}</span>
            </div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, overflowY: 'auto' }} onClick={() => setMobileMenuOpen(false)}>
          
          {['Admin', 'Principal', 'Manager', 'Super Admin', 'Teacher'].includes(role) && (
            <NavLink to="/dashboard" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><LayoutDashboard size={20} /> Dashboard</NavLink>
          )}
          
          {['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && (
            <>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '12px', paddingLeft: '16px', textTransform: 'uppercase', letterSpacing: '1px' }}>Core System</div>
              <NavLink to="/admission" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><UserPlus size={20} /> New Admission</NavLink>
              <NavLink to="/students" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Users size={20} /> Students Directory</NavLink>
              <NavLink to="/staff" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Briefcase size={20} /> Staff Directory</NavLink>
              <NavLink to="/attendance" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><CalendarCheck size={20} /> Daily Attendance</NavLink>
              
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '12px', paddingLeft: '16px', textTransform: 'uppercase', letterSpacing: '1px' }}>Academics & Operations</div>
              <NavLink to="/announcements" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Megaphone size={20} /> Announcements</NavLink>
              <NavLink to="/classes" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><BookOpen size={20} /> Classes & Sections</NavLink>
              <NavLink to="/exam" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><FileText size={20} /> Exams & Results</NavLink>
              <NavLink to="/timetable" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Clock size={20} /> Class Timetable</NavLink>
              <NavLink to="/transport" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Bus size={20} /> Transport Fleet</NavLink>
              <NavLink to="/library" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><LibraryIcon size={20} /> Library Management</NavLink>

              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '12px', paddingLeft: '16px', textTransform: 'uppercase', letterSpacing: '1px' }}>Financials</div>
              <NavLink to="/ledger" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><BookOpen size={20} /> Master Ledger</NavLink>
                <NavLink to="/defaulters" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><AlertTriangle size={20} /> Fee Defaulters</NavLink>
              
              {role === 'Super Admin' && (
                <>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '12px', paddingLeft: '16px', textTransform: 'uppercase', letterSpacing: '1px' }}>Security & Config</div>
                  <NavLink to="/audit" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><ShieldAlert size={20} /> Audit Logs</NavLink>
                </>
              )}
            </>
          )}

          {role === 'Teacher' && (
            <>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '12px', paddingLeft: '16px', textTransform: 'uppercase', letterSpacing: '1px' }}>My Work</div>
              <NavLink to="/admission" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><UserPlus size={20} /> New Admission</NavLink>
              <NavLink to="/attendance" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><CalendarCheck size={20} /> Daily Attendance</NavLink>
              <NavLink to="/timetable" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Clock size={20} /> Class Timetable</NavLink>
              <NavLink to="/students" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Users size={20} /> Students Directory</NavLink>
              <NavLink to="/exam" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><FileText size={20} /> Exams & Results</NavLink>
              <NavLink to={`/staff/${authUser.id}`} style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><User size={20} /> My Profile & Ledger</NavLink>
            </>
          )}

          {role === 'Student' && (
            <>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginTop: '12px', paddingLeft: '16px', textTransform: 'uppercase', letterSpacing: '1px' }}>My Dashboard</div>
              <NavLink to={`/student/${authUser.id}`} style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><User size={20} /> My Profile & Ledger</NavLink>
              <NavLink to="/attendance" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><CalendarCheck size={20} /> My Attendance</NavLink>
              <NavLink to="/timetable" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Clock size={20} /> Class Timetable</NavLink>
            </>
          )}
        </nav>

        <div style={{ marginTop: 'auto', borderTop: '1px solid var(--glass-border)', paddingTop: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }} onClick={() => setMobileMenuOpen(false)}>
          {['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && (
            <NavLink to="/settings" style={navLinkStyle} onClick={() => setMobileMenuOpen(false)}><Settings size={20} /> System Settings</NavLink>
          )}
          <button onClick={handleLogout} className="btn-secondary" style={{ width: '100%', justifyContent: 'flex-start', border: 'none', background: 'transparent', color: 'var(--danger)' }}>
            <LogOut size={18} /> Logout
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="top-header" style={{ background: 'rgba(255, 255, 255, 0.6)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.8)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1 }}>
            <button className="mobile-menu-btn" style={{ border: 'none', color: 'var(--text-main)', cursor: 'pointer', padding: '8px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.4)' }} onClick={() => setMobileMenuOpen(true)}>
              <Menu size={20} />
            </button>
             
              <LiveClock />
              <motion.button 
                whileHover={{ scale: 1.05, rotate: 180, backgroundColor: 'rgba(99, 102, 241, 0.1)' }}
                whileTap={{ scale: 0.9 }}
                onClick={async () => {
                  try {
                    await clearAllErpCache();
                  } catch {
                    // ignore cache errors
                  }
                  if ('caches' in window) {
                    const names = await caches.keys().catch(() => [] as string[]);
                    await Promise.all(names.map((name) => caches.delete(name)));
                  }
                  window.location.reload();
                }}
                title="Sync & Hard Refresh App"
                style={{
                  background: 'white',
                  border: '1px solid rgba(0,0,0,0.05)',
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                  color: '#64748b',
                  marginLeft: '4px',
                  transition: 'color 0.2s'
                }}
              >
                <RefreshCw size={16} />
              </motion.button>

          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <div style={{ position: 'relative' }}>
              <button 
                onClick={() => { setShowNotifications(!showNotifications); if(!showNotifications) fetchNotifications(); }}
                style={{ width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(0,0,0,0.05)', cursor: 'pointer', position: 'relative', background: showNotifications ? 'rgba(99, 102, 241, 0.1)' : 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', transition: 'all 0.2s' }}
              >
                <Bell size={18} color={showNotifications ? "var(--primary-color)" : "#64748b"} />
                {unreadCount > 0 && (
                  <div style={{ position: 'absolute', top: '-4px', right: '-4px', width: '20px', height: '20px', borderRadius: '50%', background: 'linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)', border: '2px solid white', color: 'white', fontSize: '0.65rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', boxShadow: '0 2px 4px rgba(239,68,68,0.3)' }}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </div>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <>
                    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9990 }} onClick={() => setShowNotifications(false)}></div>
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }} 
                      animate={{ opacity: 1, y: 0, scale: 1 }} 
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      style={{ 
                        position: 'absolute', top: 'calc(100% + 12px)', right: 0, width: 'min(340px, calc(100vw - 24px))', 
                        background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(20px)',
                        borderRadius: '20px', boxShadow: '0 10px 40px rgba(0,0,0,0.15)', border: '1px solid var(--glass-border)',
                        zIndex: 9991, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '80vh'
                      }}
                    >
                      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(99, 102, 241, 0.05)' }}>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}><Bell size={18} color="var(--primary-color)"/> Notifications</h3>
                        <span style={{ fontSize: '0.8rem', color: 'var(--primary-color)', fontWeight: 600, cursor: 'pointer' }} onClick={() => { try { localStorage.setItem('lastReadTimestamp_' + authUser.id, Date.now().toString()); } catch { /* ignore */ } setUnreadCount(0); }}>Mark all read</span>
                      </div>
                      <div style={{ overflowY: 'auto', flex: 1, padding: '8px 0' }}>
                        {notifications.length === 0 ? (
                          <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            <div style={{ background: 'var(--glass-bg)', width: '48px', height: '48px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                              <Bell size={24} color="var(--text-muted)" opacity={0.5} />
                            </div>
                            No new notifications
                          </div>
                        ) : (
                          notifications.map((notif, idx) => (
                            <div key={idx} style={{ padding: '12px 20px', borderBottom: idx < notifications.length - 1 ? '1px solid var(--glass-border)' : 'none', display: 'flex', gap: '12px', transition: 'background 0.2s', cursor: 'pointer' }} onMouseOver={e => e.currentTarget.style.background = 'var(--glass-bg)'} onMouseOut={e => e.currentTarget.style.background = 'transparent'} onClick={() => { if(notif.id === 'draft') { navigate('/admission'); setShowNotifications(false); } }}>
                              <div style={{ marginTop: '2px' }}>
                                {notif.type === 'warning' && <AlertCircle size={18} color="var(--warning)" />}
                                {notif.type === 'error' && <AlertCircle size={18} color="var(--danger)" />}
                                {notif.type === 'info' && <CheckCircle2 size={18} color="var(--success)" />}
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>{notif.title}</div>
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>{notif.message}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '6px', opacity: 0.7 }}>
                                  {new Date(notif.time).toLocaleDateString()} at {new Date(notif.time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
            <div onClick={() => setShowProfileSidebar(true)} style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', padding: '4px 8px', borderRadius: '12px', transition: 'background 0.2s' }} className="hover-highlight">
                <div className="hide-on-mobile" style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{authUser.name || 'User'}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{authUser.role || 'Role'}</div>
                </div>
                <img src={authUser.photoUrl || `https://ui-avatars.com/api/?name=${authUser.name || 'U'}&background=6366f1&color=fff`} alt="Profile" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }} />
              </div>
          </div>
        </header>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          style={{ flex: 1, paddingBottom: '40px' }}
        >
          <Outlet />
        </motion.div>
      </main>

      <AnimatePresence>
        {billingNotification && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -50 }}
            style={{
              position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', background: 'var(--success)', color: 'white',
              padding: '12px 24px', borderRadius: '24px', display: 'flex', alignItems: 'center', gap: '8px',
              fontWeight: 600, zIndex: 9999, boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
            }}
          >
            <Bell size={18} /> {billingNotification}
          </motion.div>
        )}
      </AnimatePresence>

      <ProfileSidebar isOpen={showProfileSidebar} onClose={() => setShowProfileSidebar(false)} authUser={authUser} />
    </div>
  );
};

export default Layout;
