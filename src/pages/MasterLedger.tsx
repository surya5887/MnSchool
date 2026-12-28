import { verifyAdminPassword } from '../services/authService';
import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import Loader from '../components/Loader';
import { motion } from 'framer-motion';
import { Download, TrendingUp, TrendingDown, BookOpen, Plus, Trash2, Edit } from 'lucide-react';
import { getTransactions, addTransaction, deleteTransaction, deleteTransactionsBatch, updateTransaction, type TransactionData } from '../services/financeService';
import { getStudents, type StudentData } from '../services/studentService';
import { getClasses, type ClassData } from '../services/classService';
import { getStaffIncludingSuperAdmin, type StaffData } from '../services/staffService';
import { getSchoolSettings, resolveActiveSession } from '../services/settingsService';
import Modal from '../components/Modal';

const getISTDateTimeLocalString = () => {
  const now = new Date();
  const istTime = new Date(now.toLocaleString('en-US', {timeZone: 'Asia/Kolkata'}));
  const yyyy = istTime.getFullYear();
  const mm = String(istTime.getMonth() + 1).padStart(2, '0');
  const dd = String(istTime.getDate()).padStart(2, '0');
  const hh = String(istTime.getHours()).padStart(2, '0');
  const min = String(istTime.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
};

const parseLocalDayBoundary = (dateStr: string, endOfDay: boolean): number => {
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && !parts.some(isNaN)) {
    const [y, m, d] = parts;
    return endOfDay
      ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime()
      : new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  }
  const parsed = new Date(dateStr).getTime();
  return isNaN(parsed) ? 0 : (endOfDay ? parsed + 86400000 - 1 : parsed);
};

const parseLedgerTime = (rawDate?: string): number => {
  if (!rawDate) return NaN;
  const s = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  return new Date(s).getTime();
};

const formatLedgerDate = (rawDate?: string): string => {
  if (!rawDate) return 'N/A';
  const s = String(rawDate).trim();
  const ts = parseLedgerTime(s);
  if (isNaN(ts)) return rawDate;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return new Date(ts).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
  }
  return new Date(ts).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const toISTDateTimeInput = (rawDate?: string): string => {
  if (!rawDate) return getISTDateTimeLocalString();
  const s = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T12:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (isNaN(d.getTime())) return getISTDateTimeLocalString();
  const ist = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}T${String(ist.getHours()).padStart(2, '0')}:${String(ist.getMinutes()).padStart(2, '0')}`;
};

const readActiveSessionSafe = (): string => {
  try {
    return localStorage.getItem('activeSession') || '';
  } catch {
    return '';
  }
};

const MasterLedger: React.FC = () => {
  const [session, setSession] = useState(() => readActiveSessionSafe());
  const [academicSessions, setAcademicSessions] = useState<string[]>(() => {
    const cached = readActiveSessionSafe();
    return cached ? [cached] : [];
  });
  const [transactions, setTransactions] = useState<TransactionData[]>([]);
  const [students, setStudents] = useState<StudentData[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [staffList, setStaffList] = useState<StaffData[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMonth, setFilterMonth] = useState('All');
  
  // Date and Stats State
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statsPeriod, setStatsPeriod] = useState('filtered'); // 'filtered', '30', '60', '90', '180', '365', 'all'

  // Add Entry State
  const [isAddEntryOpen, setIsAddEntryOpen] = useState(false);
  const [newEntry, setNewEntry] = useState({
    type: 'Expense',
    amount: '',
    description: '',
    category: 'General',
    paymentMethod: 'Cash',
    date: getISTDateTimeLocalString()
  });

  // Delete State
  const [deleteTxnId, setDeleteTxnId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTxnData, setEditTxnData] = useState<TransactionData | null>(null);
  const [editPassword, setEditPassword] = useState('');
  const [editError, setEditError] = useState('');

  // Export State
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportOption, setExportOption] = useState('current');
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      const settings = await getSchoolSettings();
      const fallbackSess = (await resolveActiveSession()) || '2026-2027';
      const sessionsList =
        settings?.academicSessions && settings.academicSessions.length > 0
          ? settings.academicSessions
          : [settings?.activeSession || fallbackSess];
      setAcademicSessions(sessionsList);

      const targetSession = session || settings?.activeSession || fallbackSess;
      if (!session) {
        setSession(targetSession);
        return;
      }

      const [data, stData, clData, staffData] = await Promise.all([
        getTransactions({ session: targetSession }),
        getStudents({ session: 'ALL' }),
        getClasses(targetSession === 'ALL' ? 'ALL' : targetSession),
        getStaffIncludingSuperAdmin().catch(() => [] as StaffData[]),
      ]);
      const sorted = [...data].sort((a, b) => (parseLedgerTime(a.date) || 0) - (parseLedgerTime(b.date) || 0));
      setTransactions(sorted);
      setStudents(stData);
      setClasses(clData);
      setStaffList(staffData);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching transactions', error);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [session]);

  const getExtendedDescription = (row: TransactionData) => {
    let desc = row.description;
    if (row.receiptNo) {
      desc = `[Rcpt #${row.receiptNo}] ${desc}`;
    }
    if (row.studentId) {
      const student = students.find(s => s.id === row.studentId);
      if (student) {
        const studentClass = classes.find(c => c.id === student.classId || c.className === student.classId);
        const className = studentClass ? studentClass.className : student.classId;
        const section = student.sectionId ? `-${student.sectionId}` : '';
        const rollNo = student.rollNumber ? ` (Roll: ${student.rollNumber})` : '';
        desc = `${desc} - ${student.firstName} ${student.lastName || ''} [${className}${section}]${rollNo}`;
      } else {
        desc = `${desc} - [Deleted Student: ${row.studentId.slice(-6)}]`;
      }
    } else if (row.staffId) {
      const staffMember = staffList.find(st => st.id === row.staffId);
      desc = staffMember ? `${desc} - ${staffMember.name} (${staffMember.role})` : `${desc} - [Staff: ${row.staffId.slice(-6)}]`;
    }
    return desc;
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !newEntry.description.trim()) return;
    const amt = Number(newEntry.amount);
    if (!(amt > 0)) {
      toast.error('Please enter a valid amount greater than 0.');
      return;
    }
    setIsSubmitting(true);
    try {
      await addTransaction({
        type: newEntry.type as 'Income' | 'Expense',
        amount: Math.round(amt * 100) / 100,
        description: newEntry.description.trim(),
        category: newEntry.category.trim() || 'General',
        paymentMethod: newEntry.paymentMethod || 'Cash',
        date: newEntry.date,
        session: session === 'ALL' ? undefined : session
      });
      setIsAddEntryOpen(false);
      setNewEntry({ type: 'Expense', amount: '', description: '', category: 'General', paymentMethod: 'Cash', date: getISTDateTimeLocalString() });
      toast.success('Entry added to Master Ledger');
      fetchData();
    } catch (err) {
      console.error('Error adding entry', err);
      toast.error('Failed to add entry. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  
  const handleBulkDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || selectedIds.length === 0) return;
    setIsSubmitting(true);
    try {
      const isValid = await verifyAdminPassword(deletePassword);
      if (!isValid) {
        setDeleteError('Incorrect admin password.');
        return;
      }
      await deleteTransactionsBatch(selectedIds);
      setIsBulkDeleteModalOpen(false);
      setSelectedIds([]);
      setDeletePassword('');
      setDeleteError('');
      fetchData();
    } catch (err) {
      console.error('Error bulk deleting transactions', err);
      setDeleteError('Failed to delete selected transactions.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !deleteTxnId) return;
    setIsSubmitting(true);
    try {
      const isValid = await verifyAdminPassword(deletePassword);
      if (!isValid) {
        setDeleteError('Incorrect admin password.');
        return;
      }
      await deleteTransaction(deleteTxnId);
      setIsDeleteModalOpen(false);
      setDeleteTxnId(null);
      setDeletePassword('');
      setDeleteError('');
      fetchData();
    } catch (err) {
      console.error('Error deleting transaction', err);
      setDeleteError('Failed to delete transaction.');
    } finally {
      setIsSubmitting(false);
    }
  };

  
  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !editTxnData || !editTxnData.id) return;
    const amt = Number(editTxnData.amount);
    if (!(amt > 0)) {
      setEditError('Amount must be greater than 0.');
      return;
    }
    setIsSubmitting(true);
    try {
      const isValid = await verifyAdminPassword(editPassword);
      if (!isValid) {
        setEditError('Incorrect admin password.');
        return;
      }
      await updateTransaction(editTxnData.id, {
        amount: Math.round(amt * 100) / 100,
        description: editTxnData.description,
        category: editTxnData.category,
        paymentMethod: editTxnData.paymentMethod,
        date: editTxnData.date,
        type: editTxnData.type,
      });
      setIsEditModalOpen(false);
      setEditTxnData(null);
      setEditPassword('');
      setEditError('');
      fetchData();
    } catch (err) {
      console.error('Error updating transaction', err);
      setEditError('Failed to update transaction.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const safeCsvCell = (raw: string): string => {
    const str = String(raw ?? '');
    const trimmed = str.trim();
    const isNegNum = /^-\d+(\.\d+)?$/.test(trimmed);
    const val = /^[\t\r=@+]/.test(str) || /^[=@+]/.test(trimmed) || (trimmed.startsWith('-') && !isNegNum) ? `'${str}` : str;
    return `"${val.replace(/"/g, '""')}"`;
  };

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const processedData = transactions.map(t => {
    const rawAmt = Number(t.amount) || 0;
    const amt = round2(rawAmt);
    return {
      ...t,
      amtValue: amt,
    };
  });

  const availableMonths = Array.from(
    new Set(processedData.map(t => (t.date || '').substring(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))
  ).sort().reverse();
  
  let displayedRows = processedData.slice().reverse();

  if (startDate || endDate) {
    const startT = startDate ? parseLocalDayBoundary(startDate, false) : -Infinity;
    const endT = endDate ? parseLocalDayBoundary(endDate, true) : Infinity;
    displayedRows = displayedRows.filter(t => {
      const dt = parseLedgerTime(t.date);
      return !isNaN(dt) && dt >= startT && dt <= endT;
    });
  } else if (filterMonth !== 'All') {
    displayedRows = displayedRows.filter(t => (t.date || '').startsWith(filterMonth));
  }

  const handleExportData = () => {
    let filtered: TransactionData[] = displayedRows;

    if (exportOption === 'custom') {
      filtered = transactions;
      if (exportStartDate || exportEndDate) {
        const start = exportStartDate ? parseLocalDayBoundary(exportStartDate, false) : -Infinity;
        const end = exportEndDate ? parseLocalDayBoundary(exportEndDate, true) : Infinity;
        filtered = filtered.filter(t => {
          const dt = parseLedgerTime(t.date);
          return !isNaN(dt) && dt >= start && dt <= end;
        });
      }
    } else if (exportOption !== 'current') {
      filtered = transactions;
      const days = parseInt(exportOption, 10);
      const threshold = new Date();
      threshold.setDate(threshold.getDate() - days);
      threshold.setHours(0, 0, 0, 0);
      const thresholdTime = threshold.getTime();
      filtered = filtered.filter(t => {
        const dt = parseLedgerTime(t.date);
        return !isNaN(dt) && dt >= thresholdTime;
      });
    }

    if (filtered.length === 0) {
      toast.error("No data found for the selected range/view.");
      return;
    }

    // Generate CSV
    const headers = ["Date", "Time", "Type", "Category", "Method", "Receipt No", "Description", "Credit (In)", "Debit (Out)", "Billed / Waiver"];
    const rows = filtered.map(t => {
      const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || '').trim());
      const ts = parseLedgerTime(t.date);
      const validDate = !isNaN(ts);
      const dateObj = validDate ? new Date(ts) : null;
      const dateStr = dateObj ? dateObj.toLocaleDateString('en-GB') : (t.date || 'N/A');
      const timeStr = dateObj && !isDateOnly ? dateObj.toLocaleTimeString('en-US', {hour: '2-digit', minute:'2-digit'}) : '-';
      const amtNum = round2(Number(t.amount) || 0);
      const credit = t.type === 'Income' ? amtNum : 0;
      const debit = t.type === 'Expense' ? amtNum : 0;
      const memo = t.type === 'Charge' ? `Fee Billed: ${amtNum}` : t.type === 'Discount' ? `Waiver: ${amtNum}` : '';
      const extDesc = getExtendedDescription(t);
      
      return [
        safeCsvCell(dateStr),
        safeCsvCell(timeStr),
        safeCsvCell(t.type),
        safeCsvCell(t.category || ''),
        safeCsvCell(t.paymentMethod || ''),
        safeCsvCell(t.receiptNo ? `#${t.receiptNo}` : ''),
        safeCsvCell(extDesc),
        credit,
        debit,
        safeCsvCell(memo),
      ].join(",");
    });
    
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Master_Ledger_${exportOption === 'custom' ? 'Custom' : exportOption === 'current' ? 'Filtered' : `Last_${exportOption}_Days`}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setIsExportModalOpen(false);
  };

  // Stats Calculations (Cash Accounting: Income in, Expense out; Charges/Discounts are non-cash ledger memos)
  const statsTransactions = (() => {
    if (statsPeriod === 'filtered') return displayedRows;
    if (statsPeriod === 'all') return transactions;
    const periodDays = parseInt(statsPeriod, 10) || 30;
    const thresholdDate = new Date();
    thresholdDate.setDate(thresholdDate.getDate() - periodDays);
    thresholdDate.setHours(0, 0, 0, 0);
    const thresholdTime = thresholdDate.getTime();
    return transactions.filter(t => {
      const dt = parseLedgerTime(t.date);
      return !isNaN(dt) && dt >= thresholdTime;
    });
  })();
  const totalCredit = round2(statsTransactions.filter(t => t.type === 'Income').reduce((sum, t) => sum + (Number(t.amount) || 0), 0));
  const totalDebit = round2(statsTransactions.filter(t => t.type === 'Expense').reduce((sum, t) => sum + (Number(t.amount) || 0), 0));
  const netBalance = round2(totalCredit - totalDebit);

  const periodLabel = statsPeriod === 'filtered' ? 'Filtered View' :
                      statsPeriod === 'all' ? 'All Session' :
                      statsPeriod === '30' ? 'Last 30 Days' : 
                      statsPeriod === '60' ? 'Last 2 Months' :
                      statsPeriod === '90' ? 'Last 3 Months' :
                      statsPeriod === '180' ? 'Last 6 Months' : 'Last 1 Year';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="flex-responsive" style={{ marginBottom: "32px" }}>
        <div>
          <h1 className="page-title"><BookOpen size={28} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }}/> Master Ledger (Bahi Khata)</h1>
          <p className="page-subtitle">A complete chronological record of all money in and money out.</p>
        </div>
        
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <select className="glass-input" value={session} onChange={(e) => { setSession(e.target.value); setSelectedIds([]); setFilterMonth('All'); }} style={{ width: 'auto', minWidth: '150px' }}>
            {academicSessions.map(s => (
              <option key={s} value={s}>Session: {s}</option>
            ))}
            <option value="ALL">All Sessions</option>
          </select>
          <button className="btn-secondary" onClick={() => setIsExportModalOpen(true)}>
            <Download size={18} /> Export Excel
          </button>
        </div>
      </div>

      {/* Stats Dropdown */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px', alignItems: 'center', gap: '12px' }}>
        <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Stats Period:</span>
        <select className="glass-input" style={{ width: 'auto', padding: '6px 12px' }} value={statsPeriod} onChange={(e) => setStatsPeriod(e.target.value)}>
          <option value="filtered">Current Filtered View</option>
          <option value="all">Full Session</option>
          <option value="30">Last 30 Days</option>
          <option value="60">Last 2 Months</option>
          <option value="90">Last 3 Months</option>
          <option value="180">Last 6 Months</option>
          <option value="365">Last 1 Year</option>
        </select>
      </div>

      {/* Summary Cards */}
      <div className="dashboard-grid" style={{ marginBottom: "32px" }}>
        <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div style={{ padding: '16px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
            <TrendingUp size={28} />
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Total Credit ({periodLabel})</div>
            <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--success)' }}>₹{totalCredit.toLocaleString()}</div>
          </div>
        </div>
        <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div style={{ padding: '16px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
            <TrendingDown size={28} />
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Total Debit ({periodLabel})</div>
            <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--danger)' }}>₹{totalDebit.toLocaleString()}</div>
          </div>
        </div>
        <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '20px', background: 'linear-gradient(135deg, #6366f1, #a855f7)', color: 'white' }}>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.9rem' }}>Net Balance ({periodLabel})</div>
            <div style={{ fontSize: '2rem', fontWeight: 700 }}>₹{netBalance.toLocaleString()}</div>
          </div>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="filter-bar" style={{ padding: "20px 24px", borderBottom: "1px solid var(--glass-border)", justifyContent: "space-between" }}>
           <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
             {availableMonths.length > 0 && (
                <select 
                  className="glass-input" 
                  style={{ width: 'auto', padding: '6px 12px', margin: 0 }}
                  value={filterMonth}
                  onChange={e => {
                    setFilterMonth(e.target.value);
                    setStartDate('');
                    setEndDate('');
                    setSelectedIds([]);
                  }}
                >
                  <option value="All">All Months</option>
                  {availableMonths.map(m => {
                    const [y, mo] = m.split('-').map(Number);
                    const d = y && mo ? new Date(y, mo - 1, 1) : new Date(m + '-01');
                    return (
                      <option key={m} value={m}>
                        {isNaN(d.getTime()) ? m : d.toLocaleDateString('default', { month: 'short', year: 'numeric' })}
                      </option>
                    );
                  })}
                </select>
              )}
           </div>
           
           <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginLeft: 'auto', flexWrap: 'wrap' }}>
             <input 
               type="date" 
               className="glass-input" 
               style={{ width: 'auto', padding: '6px 12px', margin: 0 }} 
               value={startDate} 
               onChange={e => { setStartDate(e.target.value); setFilterMonth('All'); setSelectedIds([]); }} 
             />
             <span style={{ color: 'var(--text-muted)' }}>to</span>
             <input 
               type="date" 
               className="glass-input" 
               style={{ width: 'auto', padding: '6px 12px', margin: 0 }} 
               value={endDate} 
               onChange={e => { setEndDate(e.target.value); setFilterMonth('All'); setSelectedIds([]); }} 
             />
             
               {selectedIds.length > 0 && (
                 <button 
                   className="btn-primary" 
                   style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)' }}
                   onClick={() => setIsBulkDeleteModalOpen(true)}
                 >
                   <Trash2 size={16}/> Delete Selected ({selectedIds.length})
                 </button>
               )}
               <button className="btn-primary" onClick={() => setIsAddEntryOpen(true)}>

               <Plus size={16}/> Add Entry
             </button>
           </div>
        </div>

        <div className="glass-table-container">
          <div className="desktop-table-view">
            <table style={{ width: '100%' }}>
            <thead>
              <tr>
                <th style={{ width: '40px', textAlign: 'center' }}>
                    <input 
                      type="checkbox" 
                      style={{ cursor: 'pointer' }}
                      checked={displayedRows.length > 0 && selectedIds.length === displayedRows.length}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(displayedRows.map(r => r.id).filter((id): id is string => Boolean(id)));
                        } else {
                          setSelectedIds([]);
                        }
                      }}
                    />
                  </th>
                  <th style={{ whiteSpace: 'normal' }}>Date</th>
                <th>Description</th>
                <th style={{ textAlign: 'right', whiteSpace: 'normal' }}>Credit (In)</th>
                <th style={{ textAlign: 'right', whiteSpace: 'normal' }}>Debit (Out)</th>
                <th style={{ textAlign: 'center', whiteSpace: 'normal' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><Loader message="Loading ledger..." /></td></tr>
              ) : displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>No records found.</td>
                </tr>
              ) : displayedRows.map((row) => (
                <tr key={row.id}>
                  <td style={{ textAlign: 'center' }}>
                    <input 
                      type="checkbox"
                      style={{ cursor: 'pointer' }}
                      checked={selectedIds.includes(row.id as string)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(prev => [...prev, row.id as string]);
                        } else {
                          setSelectedIds(prev => prev.filter(id => id !== row.id));
                        }
                      }}
                    />
                  </td>
                  <td style={{ fontSize: '0.9rem', color: 'var(--text-muted)', whiteSpace: 'normal' }}>
                    {formatLedgerDate(row.date)}
                  </td>
                  <td style={{ fontWeight: 500 }}>
                    <div style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                      {row.description}
                      {row.receiptNo && (
                        <span style={{ marginLeft: '8px', fontSize: '0.72rem', background: '#ecfdf5', color: '#047857', padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
                          Rcpt #{row.receiptNo}
                        </span>
                      )}
                      {row.category && (
                        <span style={{ marginLeft: '6px', fontSize: '0.72rem', background: '#f1f5f9', color: '#475569', padding: '2px 7px', borderRadius: '6px', fontWeight: 600 }}>
                          {row.category}
                        </span>
                      )}
                    </div>
                    {row.studentId && (() => {
                      const student = students.find(s => s.id === row.studentId);
                      if (student) {
                        const studentClass = classes.find(c => c.id === student.classId || c.className === student.classId);
                        const className = studentClass ? studentClass.className : student.classId;
                        const section = student.sectionId ? `-${student.sectionId}` : '';
                        const rollNo = student.rollNumber ? `(Roll: ${student.rollNumber})` : '';
                        return (
                          <div style={{ fontSize: '0.8rem', color: 'var(--primary-color)', marginTop: '4px', fontWeight: 700, opacity: 0.9 }}>
                            {student.firstName} {student.lastName || ''} <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>[{className}{section}] {rollNo}</span>
                          </div>
                        );
                      }
                      return (
                        <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '4px', fontStyle: 'italic' }}>
                          Deleted Student (ID: {row.studentId.slice(-6)})
                        </div>
                      );
                    })()}
                    {!row.studentId && row.staffId && (() => {
                      const st = staffList.find(s => s.id === row.staffId);
                      return (
                        <div style={{ fontSize: '0.8rem', color: '#4f46e5', marginTop: '4px', fontWeight: 600 }}>
                          {st ? `${st.name} (${st.role})` : `Staff (ID: ${row.staffId.slice(-6)})`}
                        </div>
                      );
                    })()}
                  </td>
                  <td style={{ textAlign: 'right', color: row.type === 'Discount' ? '#6366f1' : 'var(--success)', fontWeight: 600 }}>
                    {row.type === 'Income' ? `₹${row.amtValue}` : row.type === 'Discount' ? <span style={{ fontSize: '0.82rem' }}>₹{row.amtValue} (Waiver)</span> : '-'}
                  </td>
                  <td style={{ textAlign: 'right', color: row.type === 'Charge' ? '#d97706' : 'var(--danger)', fontWeight: 600 }}>
                    {row.type === 'Expense' ? `₹${row.amtValue}` : row.type === 'Charge' ? <span style={{ fontSize: '0.82rem' }}>₹{row.amtValue} (Bill Due)</span> : '-'}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                      <button className="icon-btn" onClick={() => { setEditTxnData({ ...row, date: toISTDateTimeInput(row.date) }); setEditPassword(''); setEditError(''); setIsEditModalOpen(true); }} style={{ color: 'var(--primary-color)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                        <Edit size={16} />
                      </button>
                      <button className="icon-btn" onClick={() => { setDeleteTxnId(row.id || null); setIsDeleteModalOpen(true); }} style={{ color: 'var(--danger)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          </div>

          <div className="mobile-card-view">
            {loading ? <Loader message="Loading ledger..." /> : displayedRows.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>No records found.</div>
            ) : displayedRows.map((row) => (
              <div key={row.id} style={{ background: 'var(--glass-bg)', padding: '16px', borderRadius: '12px', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <input 
                      type="checkbox"
                      style={{ cursor: 'pointer', transform: 'scale(1.2)' }}
                      checked={selectedIds.includes(row.id as string)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(prev => [...prev, row.id as string]);
                        } else {
                          setSelectedIds(prev => prev.filter(id => id !== row.id));
                        }
                      }}
                    />
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      {formatLedgerDate(row.date)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="icon-btn" onClick={() => { setEditTxnData({ ...row, date: toISTDateTimeInput(row.date) }); setEditPassword(''); setEditError(''); setIsEditModalOpen(true); }} style={{ color: 'var(--primary-color)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                      <Edit size={16} />
                    </button>
                    <button className="icon-btn" onClick={() => { setDeleteTxnId(row.id as string); setIsDeleteModalOpen(true); }} style={{ color: 'var(--danger)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div style={{ fontWeight: 500, fontSize: '1rem', marginTop: '4px' }}>
                  {row.description}
                  {row.receiptNo && (
                    <span style={{ marginLeft: '8px', fontSize: '0.72rem', background: '#ecfdf5', color: '#047857', padding: '2px 7px', borderRadius: '6px', fontWeight: 700 }}>
                      Rcpt #{row.receiptNo}
                    </span>
                  )}
                </div>
                
                {row.studentId && (() => {
                  const student = students.find(s => s.id === row.studentId);
                  if (student) {
                    const studentClass = classes.find(c => c.id === student.classId || c.className === student.classId);
                    const className = studentClass ? studentClass.className : student.classId;
                    const section = student.sectionId ? `-${student.sectionId}` : '';
                    const rollNo = student.rollNumber ? `(Roll: ${student.rollNumber})` : '';
                    return (
                      <div style={{ fontSize: '0.85rem', color: 'var(--primary-color)', fontWeight: 700, opacity: 0.9 }}>
                        {student.firstName} {student.lastName || ''} <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>[{className}{section}] {rollNo}</span>
                      </div>
                    );
                  }
                  return (
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>
                      Deleted Student (ID: {row.studentId.slice(-6)})
                    </div>
                  );
                })()}
                {!row.studentId && row.staffId && (() => {
                  const st = staffList.find(s => s.id === row.staffId);
                  return (
                    <div style={{ fontSize: '0.82rem', color: '#4f46e5', fontWeight: 600 }}>
                      {st ? `${st.name} (${st.role})` : `Staff (ID: ${row.staffId.slice(-6)})`}
                    </div>
                  );
                })()}

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--glass-border)' }}>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block' }}>{row.type === 'Discount' ? 'Fee Waiver' : 'Credit (In)'}</span>
                    <span style={{ color: row.type === 'Discount' ? '#6366f1' : 'var(--success)', fontWeight: 700, fontSize: '1.1rem' }}>
                      {row.type === 'Income' || row.type === 'Discount' ? `₹${row.amtValue}` : '-'}
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block' }}>{row.type === 'Charge' ? 'Fee Bill (Due)' : 'Debit (Out)'}</span>
                    <span style={{ color: row.type === 'Charge' ? '#d97706' : 'var(--danger)', fontWeight: 700, fontSize: '1.1rem' }}>
                      {row.type === 'Expense' || row.type === 'Charge' ? `₹${row.amtValue}` : '-'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
      </div>

      
        {/* Bulk Delete Modal */}
        <Modal isOpen={isBulkDeleteModalOpen} onClose={() => { setIsBulkDeleteModalOpen(false); setDeletePassword(''); setDeleteError(''); }} title="Confirm Bulk Delete">
          <form onSubmit={handleBulkDelete} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p style={{ color: 'var(--danger)', fontWeight: 600, margin: 0 }}>
              Warning: You are about to delete {selectedIds.length} records. This action cannot be undone.
            </p>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Admin Password to Confirm</label>
              <input 
                type="password" 
                required
                className="glass-input" 
                value={deletePassword} 
                onChange={e => { setDeletePassword(e.target.value); setDeleteError(''); }} 
                placeholder="Enter password" 
              />
              {deleteError && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '8px' }}>{deleteError}</p>}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
              <button type="button" className="glass-button" onClick={() => { setIsBulkDeleteModalOpen(false); setDeletePassword(''); setDeleteError(''); }}>Cancel</button>
              <button type="submit" disabled={isSubmitting} className="glass-button" style={{ background: 'var(--danger)', color: 'white', border: 'none' }}>{isSubmitting ? 'Deleting...' : 'Confirm Delete'}</button>
            </div>
          </form>
        </Modal>

        {/* Export Modal */}
      <Modal isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)} title="Export Master Ledger">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Select Date Range</label>
            <select className="glass-input" value={exportOption} onChange={e => setExportOption(e.target.value)}>
              <option value="current">Current Table Filter ({displayedRows.length} rows)</option>
              <option value="30">Last 30 Days</option>
              <option value="60">Last 2 Months</option>
              <option value="90">Last 3 Months</option>
              <option value="180">Last 6 Months</option>
              <option value="365">Last 1 Year</option>
              <option value="custom">Custom Date Range</option>
            </select>
          </div>
          
          {exportOption === 'custom' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px' }}>Start Date</label>
                <input type="date" className="glass-input" value={exportStartDate} onChange={e => setExportStartDate(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px' }}>End Date</label>
                <input type="date" className="glass-input" value={exportEndDate} onChange={e => setExportEndDate(e.target.value)} />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: '12px', marginTop: '16px', justifyContent: 'flex-end' }}>
            <button type="button" className="btn-secondary" onClick={() => setIsExportModalOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={handleExportData}>Download Excel (CSV)</button>
          </div>
        </div>
      </Modal>

      {/* Add Entry Modal */}
      <Modal isOpen={isAddEntryOpen} onClose={() => setIsAddEntryOpen(false)} title="Add New Entry (Credit/Debit)">
        <form onSubmit={handleAddEntry} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Type</label>
              <select className="glass-input" value={newEntry.type} onChange={e => setNewEntry({...newEntry, type: e.target.value})}>
                <option value="Income">Credit (Income)</option>
                <option value="Expense">Debit (Expense)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Amount (₹)</label>
              <input required type="number" min="0.01" step="0.01" className="glass-input" value={newEntry.amount} onChange={e => setNewEntry({...newEntry, amount: e.target.value})} placeholder="e.g. 1500" />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Category</label>
              <select className="glass-input" value={newEntry.category} onChange={e => setNewEntry({...newEntry, category: e.target.value})}>
                <option value="General">General</option>
                <option value="Fee Collection">Fee Collection</option>
                <option value="Salary">Salary</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Utility Bill">Utility Bill</option>
                <option value="Stationery & Supplies">Stationery &amp; Supplies</option>
                <option value="Transport">Transport</option>
                <option value="Event / Activity">Event / Activity</option>
                <option value="Donation / Grant">Donation / Grant</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Payment Method</label>
              <select className="glass-input" value={newEntry.paymentMethod} onChange={e => setNewEntry({...newEntry, paymentMethod: e.target.value})}>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Description</label>
            <input required type="text" className="glass-input" value={newEntry.description} onChange={e => setNewEntry({...newEntry, description: e.target.value})} placeholder="e.g. Purchased supplies" />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Date</label>
            <input required type="datetime-local" className="glass-input" value={newEntry.date} onChange={e => setNewEntry({...newEntry, date: e.target.value})} />
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => setIsAddEntryOpen(false)}>Cancel</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary">{isSubmitting ? 'Saving...' : 'Add Entry'}</button>
          </div>
        </form>
      </Modal>

      {/* Delete Transaction Modal */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => { setIsDeleteModalOpen(false); setDeleteTxnId(null); setDeletePassword(''); setDeleteError(''); }} title="Delete Transaction">
        <form onSubmit={handleDelete} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="alert-warning" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', fontSize: '0.9rem' }}>
            Warning: This action cannot be undone and will permanently remove this record from the system.
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Admin Password</label>
            <input required type="password" className="glass-input" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} placeholder="Enter admin password" />
            {deleteError && <p style={{ color: 'var(--danger)', fontSize: '0.8rem', marginTop: '4px' }}>{deleteError}</p>}
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => { setIsDeleteModalOpen(false); setDeleteTxnId(null); setDeletePassword(''); setDeleteError(''); }}>Cancel</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ background: 'var(--danger)' }}>{isSubmitting ? 'Deleting...' : 'Confirm Delete'}</button>
          </div>
        </form>
      </Modal>

    
      {/* Edit Transaction Modal */}
      <Modal isOpen={isEditModalOpen} onClose={() => { setIsEditModalOpen(false); setEditTxnData(null); setEditPassword(''); setEditError(''); }} title="Edit Transaction">
        {editTxnData && (
          <form onSubmit={handleEdit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px' }}>Type</label>
                <select
                  className="glass-input"
                  disabled={Boolean(editTxnData.studentId || editTxnData.staffId || editTxnData.receiptNo)}
                  value={editTxnData.type}
                  onChange={e => setEditTxnData({...editTxnData, type: e.target.value as any})}
                >
                  <option value="Income">Credit (Income)</option>
                  <option value="Expense">Debit (Expense)</option>
                  <option value="Charge">Debit (Charge/Due)</option>
                  <option value="Discount">Discount</option>
                </select>
                {(editTxnData.studentId || editTxnData.staffId || editTxnData.receiptNo) && (
                  <small style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Type locked on student/staff/receipt entries</small>
                )}
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px' }}>Amount (₹)</label>
                <input required type="number" min="0.01" step="0.01" className="glass-input" value={editTxnData.amount} onChange={e => setEditTxnData({...editTxnData, amount: Number(e.target.value)})} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px' }}>Category</label>
                <input type="text" className="glass-input" value={editTxnData.category || ''} onChange={e => setEditTxnData({...editTxnData, category: e.target.value})} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px' }}>Payment Method</label>
                <select className="glass-input" value={editTxnData.paymentMethod || 'Cash'} onChange={e => setEditTxnData({...editTxnData, paymentMethod: e.target.value})}>
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Description</label>
              <input required type="text" className="glass-input" value={editTxnData.description} onChange={e => setEditTxnData({...editTxnData, description: e.target.value})} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Date</label>
              <input required type="datetime-local" className="glass-input" value={editTxnData.date || ''} onChange={e => setEditTxnData({...editTxnData, date: e.target.value})} />
            </div>
            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px' }}>Admin Password to Save</label>
              <input required type="password" className="glass-input" value={editPassword} onChange={e => setEditPassword(e.target.value)} placeholder="Enter admin password" />
              {editError && <p style={{ color: 'var(--danger)', fontSize: '0.8rem', marginTop: '4px' }}>{editError}</p>}
            </div>
            <div style={{ display: 'flex', gap: '12px', marginTop: '16px', justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => { setIsEditModalOpen(false); setEditTxnData(null); setEditPassword(''); setEditError(''); }}>Cancel</button>
              <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ background: '#d97706' }}>{isSubmitting ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        )}
      </Modal>

    </motion.div>
  );
};

export default MasterLedger;
