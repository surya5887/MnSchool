import React, { useState, useEffect } from 'react';
import { exportToCSV } from '../utils/exportUtils';
import { Download } from 'lucide-react';

import { useNavigate } from 'react-router-dom';
// { useState, useEffect } from 'react';
import Loader from '../components/Loader';
import { motion } from 'framer-motion';
import { AlertCircle, IndianRupee, Phone, Search, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';

import { getStudents } from '../services/studentService';
import type { StudentData } from '../services/studentService';
import { getSchoolSettings } from '../services/settingsService';
import { getTransactions } from '../services/financeService';
import type { TransactionData } from '../services/financeService';
import { getClasses } from '../services/classService';
import { pickStudentPhone, formatWhatsAppPhone, getErpAuthHeaders, parseWhatsAppApiResponse } from '../lib/whatsappPhone';

interface Defaulter {
  student: StudentData;
  className: string;
  totalDue: number;
}

const DefaultersList: React.FC = () => {
  const navigate = useNavigate();
  const [defaulters, setDefaulters] = useState<Defaulter[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [settings, setSettings] = useState<any>(null);
  const [totalOutstanding, setTotalOutstanding] = useState(0);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setFetchError('');
      try {
        const [students, txns, classes, settingsData] = await Promise.all([
          getStudents(includeArchived ? { session: 'ALL' } : undefined),
          getTransactions(includeArchived ? { session: 'ALL' } : undefined),
          getClasses(includeArchived ? 'ALL' : undefined),
          getSchoolSettings().catch(() => null),
        ]);
        if (settingsData) setSettings(settingsData);

        const classMap = new Map<string, string>();
        classes.forEach(c => {
          if (c.id) classMap.set(c.id, c.className);
          if (c.className) {
            classMap.set(c.className, c.className);
            classMap.set(c.className.trim().toLowerCase(), c.className);
          }
        });
        const targetStudents = includeArchived
          ? students
          : students.filter(s => s.status === 'Active' || !s.status);
        
        let totalDueSchool = 0;
        const defaultersList: Defaulter[] = [];

        // Group transactions by student
        const studentTxns = new Map<string, TransactionData[]>();
        txns.forEach(t => {
          if (t.studentId) {
            if (!studentTxns.has(t.studentId)) studentTxns.set(t.studentId, []);
            studentTxns.get(t.studentId)!.push(t);
          }
        });

        for (const student of targetStudents) {
          if (!student.id) continue;
          const sTxns = studentTxns.get(student.id) || [];
          
          let balance = 0;
          sTxns.forEach(t => {
            const amt = Number(t.amount) || 0;
            if (t.type === 'Charge') balance += amt;
            else if (t.type === 'Income' || t.type === 'Discount') balance -= amt;
          });

          const roundedBalance = Math.round(balance * 100) / 100;
          if (roundedBalance > 0) {
            totalDueSchool += roundedBalance;
            defaultersList.push({
              student,
              className: classMap.get(student.classId) || classMap.get((student.classId || '').trim().toLowerCase()) || student.classId || 'Unknown',
              totalDue: roundedBalance
            });
          }
        }

        // Sort by highest due first
        defaultersList.sort((a, b) => b.totalDue - a.totalDue);

        setDefaulters(defaultersList);
        setTotalOutstanding(Math.round(totalDueSchool * 100) / 100);
      } catch (error) {
        console.error("Error fetching defaulters:", error);
        setFetchError('Failed to load fee defaulters list. Please check your connection and retry.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [includeArchived, reloadNonce]);

  const filteredDefaulters = defaulters.filter(d => {
    const searchTrim = (searchTerm || '').trim();
    const searchLower = searchTrim.toLowerCase();
    if (!searchLower) return true;
    const fullName = `${d.student?.firstName || ''} ${d.student?.lastName || ''}`.trim().toLowerCase();
    const nameMatch = fullName.includes(searchLower);
    const admMatch = (d.student?.admissionNo || (d.student as any)?.admissionNumber || '')
      .toString()
      .toLowerCase()
      .includes(searchLower);
    const fatherMatch = (d.student?.parentName || (d.student as any)?.fatherName || '')
      .toString()
      .toLowerCase()
      .includes(searchLower);
    const classMatch = d.className?.toLowerCase()?.includes(searchLower);
    const pickedPhone = pickStudentPhone(d.student);
    const phoneMatch =
      String(d.student?.parentPhone || '').includes(searchTrim) ||
      String(d.student?.phone || '').includes(searchTrim) ||
      String(d.student?.motherPhone || '').includes(searchTrim) ||
      String(d.student?.emergencyContact || '').includes(searchTrim) ||
      pickedPhone.includes(searchTrim);
    return nameMatch || admMatch || fatherMatch || classMatch || phoneMatch;
  });

    const [sendingWaIds, setSendingWaIds] = useState<Set<string>>(() => new Set());

    const openWhatsApp = async (studentId: string, phone: string, name: string, due: number) => {
      const cleanPhone = formatWhatsAppPhone(phone);
      if (!cleanPhone) return toast.error("No valid 10-digit mobile number available for this student.");

      const activeSettings = settings ?? (await getSchoolSettings().catch(() => null));
      if (!settings && activeSettings) setSettings(activeSettings);

      const schoolLabel = activeSettings?.schoolName || 'our school';
      const defaultTemplate = `Dear Parent,\nThis is a gentle reminder from ${schoolLabel} that Rs. {{due}} is currently outstanding for your ward {{name}}. Kindly clear the dues at the earliest.\nThank you.`;
      const configuredTpl = activeSettings?.feeReminderTemplate;
      const templateStr =
        typeof configuredTpl === 'string' && configuredTpl.trim() !== ''
          ? configuredTpl
          : defaultTemplate;
      const message = templateStr
        .replace(/\{\{\s*name\s*\}\}/gi, name)
        .replace(/\{\{\s*due\s*\}\}/gi, String(due))
        .replace(/\{\{\s*amount\s*\}\}/gi, String(due))
        .replace(/\{\{\s*school\s*\}\}/gi, schoolLabel);

      setSendingWaIds((prev) => new Set(prev).add(studentId));
      try {
        const res = await fetch('/api/send-message', {
          method: 'POST',
          headers: getErpAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ phone: cleanPhone, message })
        });

        const data = await parseWhatsAppApiResponse(res);

        if (res.ok && data.success) {
          toast.success("WhatsApp message sent successfully!", { icon: (<svg viewBox="0 0 24 24" width="20" height="20" fill="white">  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>), style: { background: "#25D366", color: "#fff", fontWeight: "bold", padding: '12px 20px', borderRadius: '12px' } });
        } else {
          toast.error(data.error || "Failed to send WhatsApp message.");
        }
      } catch (error: any) {
        toast.error(error.message || "Network error sending WhatsApp message.");
        console.error(error);
      } finally {
        setSendingWaIds((prev) => {
          const next = new Set(prev);
          next.delete(studentId);
          return next;
        });
      }
    };

  
  const handleExport = () => {
    const dataToExport = filteredDefaulters.map(d => ({
      'Admission No': d.student?.admissionNo || (d.student as any)?.admissionNumber || '',
      'Roll No': d.student?.rollNumber || '',
      'Student Name': `${d.student?.firstName || ''} ${d.student?.lastName || ''}`.trim(),
      'Class': d.className || d.student?.classId || '',
      'Section': d.student?.sectionId || '',
      'Pending Amount (₹)': d.totalDue || 0,
      'Father Name': d.student?.parentName || (d.student as any)?.fatherName || '',
      'Phone': pickStudentPhone(d.student) || d.student?.phone || d.student?.parentPhone || ''
    }));
    exportToCSV(dataToExport, `Fee_Defaulters_List`);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '24px' }}>
        <div style={{ flex: '1 1 auto', minWidth: '250px' }}>
          <h1 style={{ fontSize: '1.8rem', color: 'var(--text-main)', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <AlertCircle size={28} color="var(--danger)" /> Fee Defaulters
          </h1>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>List of students with pending fee dues.</p>
        </div>
        
        <div style={{ flex: '0 0 auto', background: 'var(--danger)', color: 'white', padding: '16px 24px', borderRadius: '16px', boxShadow: '0 10px 25px rgba(239, 68, 68, 0.25)' }}>
          <span style={{ fontSize: '0.9rem', opacity: 0.9, fontWeight: 500, display: 'block', marginBottom: '4px' }}>Total Outstanding Dues</span>
          <h2 style={{ margin: 0, fontSize: '2rem', display: 'flex', alignItems: 'center' }}>
            <IndianRupee size={24} /> {totalOutstanding.toLocaleString()}
          </h2>
        </div>
      </div>

      <div className="glass-panel" style={{ marginTop: '24px' }}>
        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap', alignItems: 'center' }}>
          
          <button onClick={handleExport} className="btn-secondary" style={{ height: '48px', padding: '0 24px', flexShrink: 0 }}>
            <Download size={20} /> Export
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '12px', background: 'rgba(255,255,255,0.7)', border: '1px solid var(--glass-border)', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>
            <input type="checkbox" checked={includeArchived} onChange={e => setIncludeArchived(e.target.checked)} />
            Include Left / Archived Students
          </label>
          <div style={{ position: 'relative', flex: 1, minWidth: '250px' }}>
            <Search size={18} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              className="glass-input" 
              placeholder="Search by student name, class, or phone..." 
              style={{ paddingLeft: '44px', width: '100%', margin: 0 }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <Loader message="Loading data..." />
        ) : fetchError ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', background: '#fef2f2', borderRadius: '16px', border: '1px solid #fecaca' }}>
            <AlertCircle size={36} color="#dc2626" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ color: '#991b1b', margin: '0 0 8px 0' }}>Could not load defaulters</h3>
            <p style={{ color: '#b91c1c', margin: '0 0 16px 0' }}>{fetchError}</p>
            <button type="button" className="btn-primary" onClick={() => setReloadNonce((n) => n + 1)}>
              Retry
            </button>
          </div>
        ) : filteredDefaulters.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center' }}>
            <div style={{ background: 'var(--success)', width: '64px', height: '64px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', opacity: 0.2 }}>
              <CheckCircle2 size={32} color="var(--success)" />
            </div>
            <h3 style={{ color: 'var(--text-main)', margin: '0 0 8px 0' }}>
              {defaulters.length === 0 ? 'All Clear!' : 'No Matching Students'}
            </h3>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              {defaulters.length === 0 ? 'There are currently no students with pending dues.' : 'Try adjusting your search query.'}
            </p>
          </div>
        ) : (
          
            <>
<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))', gap: '24px', marginTop: '16px' }}>
                {filteredDefaulters.map((d) => (
                  <div key={d.student.id} style={{ 
                    background: '#ffffff',
                    border: 'none',
                    borderLeft: '5px solid #ef4444',
                    borderRadius: '12px', 
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '16px',
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                    position: 'relative',
                    overflow: 'hidden'
                  }}>
                    <div style={{ position: 'absolute', top: '-20px', right: '-20px', width: '100px', height: '100px', background: 'radial-gradient(circle, rgba(239,68,68,0.1) 0%, rgba(255,255,255,0) 70%)', borderRadius: '50%' }}></div>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
                       <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 'bold', flexShrink: 0, fontSize: '1.4rem', boxShadow: '0 4px 10px rgba(239,68,68,0.3)' }}>
                            {(d.student.firstName || '')[0]}{(d.student.lastName || '')[0]}
                          </div>
                          <div>
                            <div 
                                onClick={() => navigate(`/student/${d.student.id}`)}
                                style={{ fontWeight: 700, color: '#1e293b', fontSize: '1.15rem', letterSpacing: '-0.3px', cursor: 'pointer', textDecoration: 'none' }}
                                onMouseEnter={(e) => e.currentTarget.style.textDecoration = 'underline'}
                                onMouseLeave={(e) => e.currentTarget.style.textDecoration = 'none'}
                              >
                                {[d.student.firstName, d.student.lastName].filter(Boolean).join(' ')}
                              </div>
                            <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ background: '#f1f5f9', padding: '2px 10px', borderRadius: '20px', color: '#475569', fontWeight: 600, fontSize: '0.75rem', letterSpacing: '0.5px' }}>{d.className}</span>
                              {d.student.status === 'Inactive' && (
                                <span style={{ background: '#fee2e2', padding: '2px 8px', borderRadius: '20px', color: '#b91c1c', fontWeight: 700, fontSize: '0.7rem' }}>{d.student.alumniStatus || 'Inactive'}</span>
                              )}
                              <span style={{ opacity: 0.7 }}>Roll: {d.student.rollNumber || 'N/A'}</span>
                            </div>
                          </div>
                       </div>
                    </div>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fef2f2', padding: '16px', borderRadius: '12px', border: '1px dashed rgba(239,68,68,0.3)', position: 'relative', zIndex: 1 }}>
                       <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b91c1c', fontWeight: 600, fontSize: '0.95rem' }}>
                          <AlertCircle size={18} /> Due Amount
                       </div>
                       <div style={{ fontWeight: 800, color: '#b91c1c', fontSize: '1.4rem', display: 'flex', alignItems: 'center', letterSpacing: '-0.5px' }}>
                          <IndianRupee size={20} />{d.totalDue.toLocaleString()}
                       </div>
                    </div>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 1, paddingTop: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#475569', fontSize: '0.95rem', fontWeight: 500 }}>
                        <div style={{ background: '#f1f5f9', padding: '8px', borderRadius: '50%' }}>
                           <Phone size={16} color="#64748b" />
                        </div>
                        {pickStudentPhone(d.student) || 'N/A'}
                      </div>
                      <button 
                        disabled={sendingWaIds.has(d.student.id || '')}
                        onClick={() => openWhatsApp(d.student.id || '', pickStudentPhone(d.student), [d.student.firstName, d.student.lastName].filter(Boolean).join(' '), d.totalDue)}
                        style={{ 
                          background: sendingWaIds.has(d.student.id || '') ? '#e2e8f0' : 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)', 
                          color: sendingWaIds.has(d.student.id || '') ? '#64748b' : 'white', 
                          border: 'none', padding: '10px 20px', 
                          borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '8px', 
                          cursor: sendingWaIds.has(d.student.id || '') ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: '0.95rem',
                          boxShadow: sendingWaIds.has(d.student.id || '') ? 'none' : '0 6px 16px rgba(37, 211, 102, 0.4)',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {sendingWaIds.has(d.student.id || '') ? 'Sending...' : (
                          <>
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="white">
                              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                            </svg>
                            Send
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
        )}
      </div>
    </motion.div>
  );
};

export default DefaultersList;
