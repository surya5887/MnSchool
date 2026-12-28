import { verifyAdminPassword, getStoredAuthUser } from '../services/authService';
import toast from 'react-hot-toast';
import React, { useEffect, useRef, useState } from 'react';
import Loader from '../components/Loader';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { IndianRupee, ArrowLeft, Trash2, Edit, Save, Plus } from 'lucide-react';
import { getStaffById, updateStaff, deleteStaff, type StaffData } from '../services/staffService';
import { getTransactions, addTransaction, deleteTransaction, type TransactionData } from '../services/financeService';
import { getClasses, type ClassData } from '../services/classService';
import { uploadImageToCloudinary, uploadFileToCloudinary } from '../lib/cloudinary';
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

const normalizeStaffDoc = (docItem: string | { name?: string; url?: string }, idx: number) =>
  typeof docItem === 'string'
    ? { name: `Document ${idx + 1}`, url: docItem }
    : { name: docItem?.name || `Document ${idx + 1}`, url: docItem?.url || '' };

const StaffProfile: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const authUser = getStoredAuthUser(true);
  const role = authUser.role || '';
  const [staff, setStaff] = useState<StaffData | null>(null);
  const [loading, setLoading] = useState(true);
  const [classes, setClasses] = useState<ClassData[]>([]);

  // Edit State
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<Partial<StaffData>>({});
  const [saving, setSaving] = useState(false);
  
  const [newPhotoFile, setNewPhotoFile] = useState<File | null>(null);
  const [newDocFiles, setNewDocFiles] = useState<File[]>([]);
  const [docsToRemove, setDocsToRemove] = useState<number[]>([]);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const docsInputRef = useRef<HTMLInputElement>(null);

  // Delete State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');

  // Ledger State
  const [transactions, setTransactions] = useState<TransactionData[]>([]);
  const [filterMonth, setFilterMonth] = useState('All');
  
  // Payment Modal
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [newTxn, setNewTxn] = useState({
    type: 'Expense',
    category: 'Salary',
    description: '',
    amount: '',
    date: getISTDateTimeLocalString()
  });

  // Delete Txn
  const [deleteTxnId, setDeleteTxnId] = useState<string | null>(null);
  const [isDeleteTxnModalOpen, setIsDeleteTxnModalOpen] = useState(false);
  const [deleteTxnPassword, setDeleteTxnPassword] = useState('');
  const [deleteTxnError, setDeleteTxnError] = useState('');
  const [isDeletingStaff, setIsDeletingStaff] = useState(false);
  const [isSubmittingTxn, setIsSubmittingTxn] = useState(false);

  const parseDateMs = (raw?: string) => {
    if (!raw) return 0;
    const s = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split('-').map(Number);
      return new Date(y, m - 1, d).getTime();
    }
    return new Date(s).getTime() || 0;
  };

  const fetchLedger = async () => {
    if (!id) return;
    try {
      const data = await getTransactions({ staffId: id, session: 'ALL' });
      const sorted = [...data].sort((a, b) => parseDateMs(b.date) - parseDateMs(a.date));
      setTransactions(sorted);
    } catch (error) {
      console.error('Error fetching ledger', error);
    }
  };

  useEffect(() => {
    const unauthorizedStudent = role === 'Student' && !!authUser.id;
    const unauthorizedTeacher = role === 'Teacher' && !!authUser.id && id !== authUser.id;
    if (unauthorizedStudent || unauthorizedTeacher) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const loadProfileAndLedger = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      try {
        const staffData = await getStaffById(id);
        if (cancelled) return;
        if (staffData) {
          setStaff(staffData);
          setEditData(staffData);
          const isTargetAdminRole = ['Admin', 'Principal', 'Manager', 'Super Admin'].includes(String(staffData.role || ''));
          if (isTargetAdminRole && role !== 'Super Admin' && id !== authUser.id) {
            return;
          }
          await fetchLedger();
          if (['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role)) {
            getClasses().then(cls => { if (!cancelled) setClasses(cls); }).catch(() => {});
          }
        }
      } catch (error) {
        console.error('Error fetching staff details', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadProfileAndLedger();
    return () => { cancelled = true; };
  }, [id]);

  const handleSaveProfile = async () => {
    if (!id || !staff) return;
    setSaving(true);
    try {
      let photoUrl = editData.photoUrl || '';
      if (newPhotoFile) {
        photoUrl = await uploadImageToCloudinary(newPhotoFile);
      }
      
      const existingDocs = (editData.documents || [])
        .filter((_, idx) => !docsToRemove.includes(idx))
        .map((d, idx) => normalizeStaffDoc(d as any, idx));
      let newDocs = [...existingDocs];
      for (const file of newDocFiles) {
        const url = await uploadFileToCloudinary(file);
        newDocs.push({ name: file.name, url });
      }

      const updatedData = {
        ...editData,
        salary: Math.max(0, Number(editData.salary) || 0),
        photoUrl,
        documents: newDocs,
      };
      if (!updatedData.password || updatedData.password.startsWith('$2a$') || updatedData.password.startsWith('$2b$')) {
        delete updatedData.password;
      }

      await updateStaff(id, updatedData);
      const { password: _ignoredPwd, ...safeLocal } = updatedData;
      const mergedStaff = { ...staff, ...safeLocal } as StaffData;
      setStaff(mergedStaff);
      setEditData(mergedStaff);
      setIsEditing(false);
      setNewPhotoFile(null);
      setNewDocFiles([]);
      setDocsToRemove([]);
      if (photoInputRef.current) photoInputRef.current.value = '';
      if (docsInputRef.current) docsInputRef.current.value = '';
      toast.success('Profile updated successfully');
    } catch (e) {
      console.error('Error updating profile', e);
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeletingStaff || !id) return;
    setIsDeletingStaff(true);
    try {
      const isValid = await verifyAdminPassword(deletePassword);
      if (!isValid) {
        setDeleteError('Incorrect admin password.');
        return;
      }
      await deleteStaff(id);
      navigate('/staff');
    } catch (err) {
      console.error('Error deleting staff', err);
      setDeleteError('Failed to delete staff member.');
    } finally {
      setIsDeletingStaff(false);
    }
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingTxn || !id || !newTxn.description.trim()) return;
    const amt = Number(newTxn.amount);
    if (!(amt > 0)) {
      toast.error('Please enter a valid amount greater than 0');
      return;
    }
    setIsSubmittingTxn(true);
    try {
      await addTransaction({
        type: newTxn.type as 'Income' | 'Expense',
        amount: Math.round(amt * 100) / 100,
        description: newTxn.description.trim(),
        category: newTxn.category,
        date: newTxn.date,
        staffId: id
      });
      setIsPaymentModalOpen(false);
      setNewTxn({ type: 'Expense', category: 'Salary', description: '', amount: '', date: getISTDateTimeLocalString() });
      toast.success('Transaction recorded');
      fetchLedger();
    } catch (err) {
      console.error('Error adding transaction', err);
      toast.error('Failed to add transaction');
    } finally {
      setIsSubmittingTxn(false);
    }
  };

  const handleDeleteTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingTxn || !deleteTxnId) return;
    setIsSubmittingTxn(true);
    try {
      const isValid = await verifyAdminPassword(deleteTxnPassword);
      if (!isValid) {
        setDeleteTxnError('Incorrect admin password.');
        return;
      }
      await deleteTransaction(deleteTxnId);
      setIsDeleteTxnModalOpen(false);
      setDeleteTxnId(null);
      setDeleteTxnPassword('');
      setDeleteTxnError('');
      toast.success('Transaction deleted');
      fetchLedger();
    } catch (err) {
      console.error('Error deleting transaction', err);
      setDeleteTxnError('Failed to delete transaction.');
    } finally {
      setIsSubmittingTxn(false);
    }
  };

  const toggleStatus = async () => {
    if (!id || !staff) return;
    const newStatus = staff.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await updateStaff(id, { status: newStatus });
      setStaff({ ...staff, status: newStatus });
      setEditData({ ...editData, status: newStatus });
    } catch (e) {
      console.error('Error updating status', e);
    }
  };

  if (role === 'Student' && authUser.id) return <Navigate to={`/student/${authUser.id}`} replace />;
  if (role === 'Teacher' && authUser.id && id !== authUser.id) return <Navigate to={`/staff/${authUser.id}`} replace />;

  if (loading) return <Loader message="Loading data..." />;
  if (!staff) return <div style={{ padding: '24px' }}>Staff not found</div>;

  const isTargetAdmin = ['Admin', 'Principal', 'Manager', 'Super Admin'].includes(String(staff.role || ''));
  if (isTargetAdmin && role !== 'Super Admin' && id !== authUser.id) {
    return <Navigate to="/staff" replace />;
  }
  const canManageThisStaff = ['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && (!isTargetAdmin || role === 'Super Admin');

  const availableMonths = Array.from(new Set(transactions.map(t => (t.date || '').substring(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))).sort().reverse();
  const displayedRows = filterMonth === 'All' 
    ? transactions 
    : transactions.filter(t => (t.date || '').startsWith(filterMonth));

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="flex-responsive" style={{ marginBottom: "24px" }}>
        <button className="btn-secondary" onClick={() => navigate('/staff')} style={{ padding: '8px 16px' }}>
          <ArrowLeft size={18} /> Back to Staff
        </button>
        <div className="staff-action-buttons">
          {canManageThisStaff && (
            <button className="btn-primary" style={{ background: 'var(--danger)' }} onClick={() => setIsDeleteModalOpen(true)}>
              <Trash2 size={16} /> Delete Staff
            </button>
          )}
          {!isEditing ? (
            canManageThisStaff && (
              <button className="btn-primary" onClick={() => setIsEditing(true)}>
                <Edit size={16} /> Edit Profile
              </button>
            )
          ) : (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn-secondary" onClick={() => { setIsEditing(false); setEditData(staff); setNewPhotoFile(null); setNewDocFiles([]); setDocsToRemove([]); if (photoInputRef.current) photoInputRef.current.value = ''; if (docsInputRef.current) docsInputRef.current.value = ''; }}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleSaveProfile} disabled={saving}>
                <Save size={16} /> {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="profile-layout">
        
        {/* Left Column - ID & Quick Info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="glass-panel" style={{ textAlign: 'center', padding: '32px 20px' }}>
            <div style={{ width: '120px', height: '120px', margin: '0 auto 20px', borderRadius: '16px', background: 'var(--glass-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '2px solid var(--glass-border)' }}>
              {staff.photoUrl ? (
                <img src={staff.photoUrl} alt={staff.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span style={{ fontSize: '3rem', color: 'var(--primary)', fontWeight: 600 }}>{(staff.name ? String(staff.name).charAt(0).toUpperCase() : '?')}</span>
              )}
            </div>
            <h2 style={{ margin: '0 0 4px 0', fontSize: '1.5rem', color: 'var(--text-color)' }}>{staff.name}</h2>
            <p style={{ margin: '0 0 16px 0', color: 'var(--text-muted)' }}>{staff.email ? `${staff.email} • ` : ''}{staff.role} - {staff.department}</p>
            
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <span className={`badge ${staff.status === 'Active' ? 'success' : 'danger'}`}>
                {staff.status || 'Active'}
              </span>
              {canManageThisStaff && (
                <button onClick={toggleStatus} style={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', borderRadius: '4px', padding: '4px 8px', fontSize: '0.75rem', cursor: 'pointer', color: 'var(--text-color)' }}>
                  Toggle Status
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column - Detailed Info & Ledger */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="glass-panel">
            <h3 style={{ margin: '0 0 20px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
               Staff Details
            </h3>
            {isEditing ? (
              <div className="settings-grid" style={{ gap: '16px' }}>
                <div><label className="form-label">Name</label><input type="text" className="glass-input" value={editData.name || ''} onChange={e => setEditData({...editData, name: e.target.value})} /></div>
                
              {role === 'Super Admin' && ['Admin', 'Principal', 'Manager'].includes(staff.role) && (
                <div>
                  <label className="form-label">Admin Role Type</label>
                  <select className="glass-input" value={editData.role || ''} onChange={e => setEditData({...editData, role: e.target.value})}>
                    <option value="Admin">Admin</option>
                    <option value="Principal">Principal</option>
                    <option value="Manager">Manager</option>
                  </select>
                </div>
              )}
              <div><label className="form-label">Custom ID</label><input type="text" className="glass-input" value={editData.customId || ''} onChange={e => setEditData({...editData, customId: e.target.value})} /></div>
                <div><label className="form-label">Phone / Contact</label><input type="text" className="glass-input" value={editData.phone || ''} onChange={e => setEditData({...editData, phone: e.target.value})} /></div>
                <div><label className="form-label">Email</label><input type="email" className="glass-input" value={editData.email || ''} onChange={e => setEditData({...editData, email: e.target.value})} /></div>
                <div style={{ gridColumn: '1 / -1' }}><label className="form-label">Address</label><textarea className="glass-input" value={editData.address || ''} onChange={e => setEditData({...editData, address: e.target.value})} rows={2} /></div>
                <div><label className="form-label">Aadhar Number</label><input type="text" className="glass-input" value={editData.aadharNumber || ''} onChange={e => setEditData({...editData, aadharNumber: e.target.value})} /></div>
                <div><label className="form-label">Cast</label><input type="text" className="glass-input" value={editData.cast || ''} onChange={e => setEditData({...editData, cast: e.target.value})} /></div>
                <div><label className="form-label">Religion</label><input type="text" className="glass-input" value={editData.religion || ''} onChange={e => setEditData({...editData, religion: e.target.value})} /></div>
                <div><label className="form-label">Qualification</label><input type="text" className="glass-input" value={editData.qualification || ''} onChange={e => setEditData({...editData, qualification: e.target.value})} /></div>
                <div><label className="form-label">Subject</label><input type="text" className="glass-input" value={editData.subject || ''} onChange={e => setEditData({...editData, subject: e.target.value})} /></div>
                <div>
                      <label className="form-label">Assigned Class</label>
                      <select className="glass-input" value={editData.assignedClass || ''} onChange={e => {
                        setEditData({...editData, assignedClass: e.target.value, assignedSection: ''});
                      }}>
                        <option value="">None</option>
                        {Array.from(new Map(classes.map(c => [c.className, c])).values()).map(c => <option key={c.id} value={c.className}>{c.className}</option>)}
                      </select>
                    </div>
                    {editData.assignedClass && (
                      <div>
                        <label className="form-label">Assigned Section</label>
                        <select className="glass-input" value={editData.assignedSection || ''} onChange={e => setEditData({...editData, assignedSection: e.target.value})}>
                          <option value="">None</option>
                          {Array.from(new Set(classes.filter(c => c.className === editData.assignedClass).flatMap(c => c.sections || []))).map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </div>
                  )}
                <div><label className="form-label">Experience</label><input type="text" className="glass-input" value={editData.experience || ''} onChange={e => setEditData({...editData, experience: e.target.value})} /></div>
                <div><label className="form-label">Base Salary (₹)</label><input type="number" className="glass-input" value={editData.salary === 0 ? '' : (editData.salary || '')} onChange={e => setEditData({...editData, salary: e.target.value === '' ? '' as any : Number(e.target.value)})} /></div>
                {role === 'Super Admin' && (
                  <div style={{ gridColumn: '1 / -1', background: 'rgba(99, 102, 241, 0.05)', padding: '16px', borderRadius: '12px', marginTop: '4px' }}>
                    <div className="detail-label" style={{ color: 'var(--primary-color)', marginBottom: '8px' }}>System Credentials (Super Admin Only)</div>
                    <div className="settings-grid" style={{ gap: '16px' }}>
                      <div>
                        <label className="form-label">Login ID (Email)</label>
                        <input type="email" className="glass-input" value={editData.email || ''} onChange={e => setEditData({...editData, email: e.target.value})} />
                      </div>
                      <div>
                        <label className="form-label">Reset Password</label>
                        <input type="text" className="glass-input" placeholder="Leave blank to keep current password" value={editData.password && !editData.password.startsWith('$2a$') && !editData.password.startsWith('$2b$') ? editData.password : ''} onChange={e => setEditData({...editData, password: e.target.value})} />
                      </div>
                    </div>
                  </div>
                )}
                
                <div>
                  <label className="form-label">Update Photo</label>
                  <input ref={photoInputRef} type="file" className="glass-input" accept="image/*" onChange={e => {
                    if (e.target.files && e.target.files[0]) setNewPhotoFile(e.target.files[0]);
                    else setNewPhotoFile(null);
                  }} />
                  {editData.photoUrl && !newPhotoFile && (
                    <button
                      type="button"
                      onClick={() => setEditData({ ...editData, photoUrl: '' })}
                      style={{ marginTop: '6px', background: 'rgba(239,68,68,0.08)', color: 'var(--danger)', border: '1px solid rgba(239,68,68,0.25)', padding: '4px 10px', borderRadius: '6px', fontSize: '0.78rem', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Remove Current Photo
                    </button>
                  )}
                </div>
                <div>
                  <label className="form-label">Upload New Documents</label>
                  <input ref={docsInputRef} type="file" className="glass-input" multiple onChange={e => {
                    if (e.target.files) setNewDocFiles(Array.from(e.target.files));
                  }} />
                </div>
                {editData.documents && editData.documents.length > 0 && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Existing Documents</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
                      {editData.documents.map((doc, idx) => {
                        const norm = normalizeStaffDoc(doc as any, idx);
                        const marked = docsToRemove.includes(idx);
                        return (
                          <div key={`${norm.url || norm.name}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 12px', borderRadius: '8px', background: marked ? 'rgba(239,68,68,0.08)' : 'rgba(99,102,241,0.08)', border: `1px solid ${marked ? 'rgba(239,68,68,0.3)' : 'rgba(99,102,241,0.2)'}`, fontSize: '0.82rem' }}>
                            <span style={{ textDecoration: marked ? 'line-through' : 'none', color: marked ? 'var(--danger)' : 'var(--text-color)' }}>{norm.name}</span>
                            <button
                              type="button"
                              onClick={() => setDocsToRemove(prev => marked ? prev.filter(x => x !== idx) : [...prev, idx])}
                              style={{ background: 'transparent', border: 'none', color: marked ? 'var(--primary)' : 'var(--danger)', fontWeight: 700, cursor: 'pointer', fontSize: '0.78rem', padding: 0 }}
                            >
                              {marked ? 'Restore' : 'Remove'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="settings-grid" style={{ gap: '20px' }}>
                <div><div className="detail-label">Phone</div><div className="detail-value">{staff.phone || 'N/A'}</div></div>
                <div><div className="detail-label">Email</div><div className="detail-value">{staff.email || 'N/A'}</div></div>
                <div style={{ gridColumn: '1 / -1' }}><div className="detail-label">Address</div><div className="detail-value">{staff.address || 'N/A'}</div></div>
                <div><div className="detail-label">Aadhar Number</div><div className="detail-value">{staff.aadharNumber || 'N/A'}</div></div>
                <div><div className="detail-label">Cast</div><div className="detail-value">{staff.cast || 'N/A'}</div></div>
                <div><div className="detail-label">Religion</div><div className="detail-value">{staff.religion || 'N/A'}</div></div>
                <div><div className="detail-label">Qualification</div><div className="detail-value">{staff.qualification || 'N/A'}</div></div>
                <div><div className="detail-label">Subject</div><div className="detail-value">{staff.subject || 'N/A'}</div></div>
                <div><div className="detail-label">Assigned Class</div><div className="detail-value">{staff.assignedClass ? `${staff.assignedClass} ${staff.assignedSection ? '('+staff.assignedSection+')' : ''}` : 'N/A'}</div></div>
                <div><div className="detail-label">Experience</div><div className="detail-value">{staff.experience || 'N/A'}</div></div>
                <div><div className="detail-label">Base Salary</div><div className="detail-value">₹{staff.salary || 0}</div></div>
                
                {role === 'Super Admin' && (
                  <div style={{ gridColumn: '1 / -1', background: 'rgba(99, 102, 241, 0.05)', padding: '16px', borderRadius: '12px', marginTop: '12px' }}>
                    <div className="detail-label" style={{ color: 'var(--primary-color)' }}>System Credentials (Admin Only)</div>
                    <div className="settings-grid" style={{ gap: '20px', marginTop: '8px' }}>
                      <div>
                        <div className="detail-label">Login ID (Email)</div>
                        <div className="detail-value" style={{ fontFamily: 'monospace' }}>{staff.email || 'N/A'}</div>
                      </div>
                      <div>
                        <div className="detail-label">Password</div>
                        <div className="detail-value" style={{ fontFamily: 'monospace' }}>********</div>
                      </div>
                    </div>
                  </div>
                )}
                
                {staff.documents && staff.documents.length > 0 && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div className="detail-label">Documents</div>
                    <div className="detail-value" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {staff.documents.map((doc, idx) => (
                        <a key={idx} href={typeof doc === 'string' ? doc : doc.url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', padding: '6px 12px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', borderRadius: '6px', fontSize: '0.85rem', textDecoration: 'none', color: 'var(--primary)' }}>
                          {typeof doc === 'string' ? 'Document ' + (idx + 1) : doc.name}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="glass-panel">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <IndianRupee size={20} className="text-primary" /> Salary & Payroll Ledger
              </h3>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                {availableMonths.length > 0 && (
                  <select 
                    className="glass-input" 
                    style={{ width: 'auto', padding: '6px 12px', margin: 0 }}
                    value={filterMonth}
                    onChange={e => setFilterMonth(e.target.value)}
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
                {canManageThisStaff && (
                  <button className="btn-primary" style={{ background: 'var(--success)' }} onClick={() => { setNewTxn({ type: 'Expense', category: 'Salary', description: '', amount: '', date: getISTDateTimeLocalString() }); setIsPaymentModalOpen(true); }}>
                    <Plus size={16} /> Record Transaction
                  </button>
                )}
              </div>
            </div>

            <div className="glass-table-container">
              <table style={{ width: '100%', minWidth: '600px' }}>
                <thead>
                  <tr>
                    <th style={{ whiteSpace: 'nowrap' }}>Date</th>
                    <th>Description</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Credit (In)</th>
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Debit (Out)</th>
                    {canManageThisStaff && <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {displayedRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>No records found.</td>
                    </tr>
                  ) : displayedRows.map((t) => (
                    <tr key={t.id}>
                      <td style={{ fontSize: '0.9rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || '').trim())
                          ? new Date(parseDateMs(t.date)).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })
                          : new Date(t.date).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td style={{ fontWeight: 500 }}>
                        {t.description}
                      </td>
                      <td style={{ textAlign: 'right', color: 'var(--success)', fontWeight: 600 }}>
                        {t.type === 'Income' || t.type === 'Discount' ? `₹${(Number(t.amount) || 0).toLocaleString()}` : '-'}
                      </td>
                      <td style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 600 }}>
                        {t.type === 'Expense' || t.type === 'Charge' ? `₹${(Number(t.amount) || 0).toLocaleString()}` : '-'}
                      </td>
                      {canManageThisStaff && (
                        <td style={{ textAlign: 'center' }}>
                          <button className="icon-btn" onClick={() => { setDeleteTxnId(t.id || null); setIsDeleteTxnModalOpen(true); }} style={{ color: 'var(--danger)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                            <Trash2 size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Staff Modal */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => { setIsDeleteModalOpen(false); setDeletePassword(''); setDeleteError(''); }} title="Delete Staff">
        <form onSubmit={handleDeleteStaff} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="alert-warning" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', fontSize: '0.9rem' }}>
            Warning: This action cannot be undone and will permanently remove this staff member from the system.
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Admin Password</label>
            <input required type="password" className="glass-input" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} placeholder="Enter admin password" />
            {deleteError && <p style={{ color: 'var(--danger)', fontSize: '0.8rem', marginTop: '4px' }}>{deleteError}</p>}
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => { setIsDeleteModalOpen(false); setDeletePassword(''); setDeleteError(''); }}>Cancel</button>
            <button type="submit" disabled={isDeletingStaff} className="btn-primary" style={{ background: 'var(--danger)' }}>{isDeletingStaff ? 'Deleting...' : 'Confirm Delete'}</button>
          </div>
        </form>
      </Modal>

      {/* Payment / Ledger Modal */}
      <Modal isOpen={isPaymentModalOpen} onClose={() => { setIsPaymentModalOpen(false); setNewTxn({ type: 'Expense', category: 'Salary', description: '', amount: '', date: getISTDateTimeLocalString() }); }} title="Record Transaction">
        <form onSubmit={handleAddTransaction} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="settings-grid" style={{ gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Type</label>
              <select className="glass-input" value={newTxn.type} onChange={e => setNewTxn({...newTxn, type: e.target.value})}>
                <option value="Expense">Debit (Expense / Paid to Staff)</option>
                <option value="Income">Credit (Income / Deduction)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Category</label>
              <select
                className="glass-input"
                value={newTxn.category}
                onChange={e => {
                  const cat = e.target.value;
                  setNewTxn(prev => ({
                    ...prev,
                    category: cat,
                    type: cat === 'Deduction' ? 'Income' : (cat === 'Salary' || cat === 'Bonus') ? 'Expense' : prev.type
                  }));
                }}
              >
                <option value="Salary">Salary</option>
                <option value="Bonus">Bonus</option>
                <option value="Deduction">Deduction</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Description</label>
            <input required type="text" className="glass-input" value={newTxn.description} onChange={e => setNewTxn({...newTxn, description: e.target.value})} placeholder="e.g. October Salary" />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Amount (₹)</label>
            <input required type="number" min="0.01" step="0.01" className="glass-input" value={newTxn.amount} onChange={e => setNewTxn({...newTxn, amount: e.target.value})} placeholder="e.g. 15000" />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Date</label>
            <input required type="datetime-local" className="glass-input" value={newTxn.date} onChange={e => setNewTxn({...newTxn, date: e.target.value})} />
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => { setIsPaymentModalOpen(false); setNewTxn({ type: 'Expense', category: 'Salary', description: '', amount: '', date: getISTDateTimeLocalString() }); }}>Cancel</button>
            <button type="submit" disabled={isSubmittingTxn} className="btn-primary" style={{ background: 'var(--success)' }}>{isSubmittingTxn ? 'Saving...' : 'Record Entry'}</button>
          </div>
        </form>
      </Modal>

      {/* Delete Transaction Modal */}
      <Modal isOpen={isDeleteTxnModalOpen} onClose={() => { setIsDeleteTxnModalOpen(false); setDeleteTxnId(null); setDeleteTxnPassword(''); setDeleteTxnError(''); }} title="Delete Transaction">
        <form onSubmit={handleDeleteTransaction} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="alert-warning" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', fontSize: '0.9rem' }}>
            Warning: This action cannot be undone and will permanently remove this record from the system.
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Admin Password</label>
            <input required type="password" className="glass-input" value={deleteTxnPassword} onChange={e => setDeleteTxnPassword(e.target.value)} placeholder="Enter admin password" />
            {deleteTxnError && <p style={{ color: 'var(--danger)', fontSize: '0.8rem', marginTop: '4px' }}>{deleteTxnError}</p>}
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => { setIsDeleteTxnModalOpen(false); setDeleteTxnId(null); setDeleteTxnPassword(''); setDeleteTxnError(''); }}>Cancel</button>
            <button type="submit" disabled={isSubmittingTxn} className="btn-primary" style={{ background: 'var(--danger)' }}>{isSubmittingTxn ? 'Deleting...' : 'Confirm Delete'}</button>
          </div>
        </form>
      </Modal>

    </motion.div>
  );
};

export default StaffProfile;

