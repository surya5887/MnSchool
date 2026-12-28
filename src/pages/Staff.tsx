import { verifyAdminPassword, getStoredAuthUser } from '../services/authService';
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, Briefcase, Trash2, Mail, Phone, Search, Users, Shield, GraduationCap, Truck, Settings, Coffee, BookOpen, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { exportToCSV } from '../utils/exportUtils';
import { Download } from 'lucide-react';
import { getStaff, addStaff, deleteStaffBatch, type StaffData } from '../services/staffService';
import { getClasses, type ClassData } from '../services/classService';
import { uploadImageToCloudinary, uploadFileToCloudinary } from '../lib/cloudinary';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import Loader from '../components/Loader';

const ROLES = [
  
  { name: 'Teachers', icon: GraduationCap, filter: 'Teacher' },
  { name: 'Admins', icon: Shield, filter: 'Admin' },
  { name: 'Accountants', icon: Briefcase, filter: 'Accountant' },
  { name: 'Drivers', icon: Truck, filter: 'Driver' },
  { name: 'Support / Peon', icon: Coffee, filter: 'Support Staff' },
  { name: 'Other', icon: Settings, filter: 'Other' }
];

const Staff: React.FC = () => {
  const authUser = getStoredAuthUser(true);
  const userRole = authUser.role || '';
  const navigate = useNavigate();
  
  const [allStaff, setAllStaff] = useState<StaffData[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('Teacher');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [isAddModalOpen, setAddModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const [newStaff, setNewStaff] = useState<Partial<StaffData>>({
    name: '', role: 'Teacher', department: '', subject: '', assignedClass: '', assignedSection: '', experience: '', salary: '' as any, status: 'Active',
    customId: '', email: '', phone: '', address: '', aadharNumber: '', cast: '', religion: '', qualification: ''
  });
  
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [docFiles, setDocFiles] = useState<File[]>([]);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const docsInputRef = useRef<HTMLInputElement>(null);

  const resetAddModalState = (closeModal = true) => {
    if (closeModal) setAddModalOpen(false);
    setNewStaff({
      name: '', role: activeTab === 'Admin' ? 'Admin' : activeTab, department: '', subject: '', assignedClass: '', assignedSection: '', experience: '', salary: '' as any, status: 'Active',
      customId: '', email: '', phone: '', address: '', aadharNumber: '', cast: '', religion: '', qualification: ''
    });
    setPhotoFile(null);
    setDocFiles([]);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (docsInputRef.current) docsInputRef.current.value = '';
  };

  const resetDeleteModalState = (clearSelection = false) => {
    setIsDeleteModalOpen(false);
    if (clearSelection) setStaffToDelete([]);
    setDeletePassword('');
    setDeleteError('');
  };

  const [staffToDelete, setStaffToDelete] = useState<string[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchStaff = async () => {
    try {
      const [data, classData] = await Promise.all([getStaff(), getClasses().catch(() => [] as ClassData[])]);
      setAllStaff(data || []);
      setClasses(classData || []);
      setLoading(false);
    } catch (error) {
      console.error('Error fetching staff', error);
      setLoading(false);
      setAllStaff([]);
    }
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleAddStaff = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newStaff.name?.trim() || !newStaff.role) {
      toast.error("Name and Role are required");
      return;
    }
    if (newStaff.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newStaff.email.trim())) {
      toast.error("Please enter a valid email address");
      return;
    }
    setIsSaving(true);
    try {
      let photoUrl = '';
      if (photoFile) {
        photoUrl = await uploadImageToCloudinary(photoFile);
      }
      
      const docsPayload: { name: string; url: string }[] = [];
      for (const file of docFiles) {
        const url = await uploadFileToCloudinary(file);
        docsPayload.push({ name: file.name, url });
      }

      await addStaff({
        ...newStaff as StaffData,
        salary: Math.max(0, Number(newStaff.salary) || 0),
        joinDate: new Date().toISOString(),
        photoUrl,
        documents: docsPayload
      });
      resetAddModalState(true);
      fetchStaff();
    } catch (error) {
      console.error(error);
      alert('Failed to save staff member');
    }
    setIsSaving(false);
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      const isValid = await verifyAdminPassword(deletePassword);
      if (!isValid) {
        setDeleteError('Invalid admin password');
        return;
      }
      setDeleteError('');
      await deleteStaffBatch(staffToDelete);
      setStaffToDelete([]);
      setIsDeleteModalOpen(false);
      setDeletePassword('');
      fetchStaff();
    } catch (error) {
      setDeleteError('Failed to delete staff');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredStaff = useMemo(() => {
    if (!Array.isArray(allStaff)) return [];
    
    return allStaff.filter(s => {
      try {
        const roleClean = String(s.role || '').trim();
          const matchesTab = activeTab === 'All' || (activeTab === 'Admin' ? ['Admin', 'Principal', 'Manager'].includes(roleClean) : roleClean === activeTab);
        const searchStr = (searchQuery || '').toLowerCase();
        
        if (!searchStr) return matchesTab;
        
        const safeName = s.name ? String(s.name).toLowerCase() : '';
        const safeId = s.customId ? String(s.customId).toLowerCase() : '';
        const safeRole = s.role ? String(s.role).toLowerCase() : '';
        
        const matchesSearch = safeName.includes(searchStr) || 
                              safeId.includes(searchStr) ||
                              safeRole.includes(searchStr);
                              
        return matchesTab && matchesSearch;
      } catch (e) {
        return false;
      }
      }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }, [allStaff, activeTab, searchQuery]);

  
  const handleExport = () => {
    const dataToExport = filteredStaff.map(s => ({
      'ID': s.customId || '',
      'Name': s.name || '',
      'Role': s.role || '',
      'Department': s.department || '',
      'Subject': s.subject || '',
      'Assigned Class': s.assignedClass || '',
      'Phone': s.phone || '',
      'Email': s.email || '',
      'Status': s.status || 'Active',
      'Base Salary': s.salary || 0
    }));
    exportToCSV(dataToExport, `Staff_Directory_${activeTab}`);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="page-container" style={{ paddingTop: '0px', maxWidth: '1400px', margin: '0 auto' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 className="page-title">Staff Directory</h1>
          <p className="page-subtitle" style={{ margin: 0 }}>Manage school staff, their roles, and system access.</p>

        </div>
        {(activeTab === 'Admin' ? userRole === 'Super Admin' : ['Principal', 'Manager', 'Super Admin', 'Admin'].includes(userRole)) && (
            <div style={{ display: 'flex', gap: '12px' }}>
            {staffToDelete.length > 0 && (
              <button className="btn-secondary" style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={() => setIsDeleteModalOpen(true)}>
                <Trash2 size={18} /> Delete Selected ({staffToDelete.length})
              </button>
            )}
            <button className="btn-primary" onClick={() => { resetAddModalState(false); setAddModalOpen(true); }}>
              <UserPlus size={20} style={{ marginRight: '8px' }} /> Add {activeTab === 'Support Staff' ? 'Support' : activeTab}
            </button>
          </div>
        )}
      </div>

      {/* Tabs and Search */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px', background: 'var(--glass-bg)', padding: '16px', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
        <div className="hide-scrollbar" style={{ display: 'flex', gap: '8px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', maxWidth: '100%', paddingBottom: '4px' }}>
          {ROLES.filter(r => r.filter !== 'Admin' || userRole === 'Super Admin').map(r => (
            <button 
              key={r.filter} 
              onClick={() => { setActiveTab(r.filter); setStaffToDelete([]); }}
              style={{ 
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 16px', 
                background: activeTab === r.filter ? 'var(--primary-color)' : 'transparent', 
                color: activeTab === r.filter ? 'white' : 'var(--text-muted)', 
                border: 'none', borderRadius: '10px', cursor: 'pointer', 
                fontWeight: 600, transition: 'all 0.2s', whiteSpace: 'nowrap' 
              }}
            >
              <r.icon size={16} />
              {r.name}
            </button>
          ))}
        </div>
        
          <button onClick={handleExport} className="btn-secondary" style={{ height: '48px', padding: '0 24px' }}>
            <Download size={20} /> Export
          </button>
          <div style={{ position: 'relative', minWidth: 'min(250px, 100%)', flex: '1 1 auto', maxWidth: '400px' }}>
          <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input 
            type="text" 
            placeholder="Search staff by name or ID..." 
            className="glass-input" 
            style={{ paddingLeft: '40px', width: '100%' }}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Staff Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '24px' }}>
        <AnimatePresence>
          {filteredStaff.map((staff, idx) => {
            const COLOR_THEMES = [
              { gradient: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)', bg: 'rgba(99, 102, 241, 0.1)', text: '#6366f1' },
              { gradient: 'linear-gradient(135deg, #3b82f6 0%, #2dd4bf 100%)', bg: 'rgba(59, 130, 246, 0.1)', text: '#3b82f6' },
              { gradient: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)', bg: 'rgba(245, 158, 11, 0.1)', text: '#d97706' },
              { gradient: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)', bg: 'rgba(236, 72, 153, 0.1)', text: '#db2777' },
              { gradient: 'linear-gradient(135deg, #10b981 0%, #3b82f6 100%)', bg: 'rgba(16, 185, 129, 0.1)', text: '#059669' },
            ];
            // We use the index to assign a playful color theme just like the old UI, 
            // but we can also use role if we want. Old UI used index for variety!
            const theme = COLOR_THEMES[idx % COLOR_THEMES.length];

            return (
            <motion.div
              layout
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2, delay: (idx % 10) * 0.05 }}
              key={staff.id || `staff-row-${staff.customId || staff.email || idx}`}
              whileHover={{ scale: 1.02, translateY: -4 }}
              whileTap={{ scale: 0.98 }}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('.checkbox-container')) return;
                
                const isAdminCard = ['Admin', 'Principal', 'Manager', 'Super Admin'].includes(String(staff.role));
                // Only Super Admin can edit other admins. (Users can always edit themselves, which is handled in Profile, but we can allow navigation if it's their own id)
                // Actually, let's just restrict navigation.
                if (isAdminCard && userRole !== 'Super Admin' && staff.id !== authUser.id) {
                    toast.error("Only Super Admin can view or edit other Administrator profiles.");
                    return;
                }
                
                if (staff.id) navigate(`/staff/${staff.id}`);
              }}
              style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  cursor: 'pointer',
                  borderRadius: '24px',
                  overflow: 'hidden',
                  background: 'rgba(255, 255, 255, 0.8)',
                  boxShadow: '0 10px 30px rgba(0,0,0,0.06)',
                  border: '1px solid rgba(255,255,255,0.6)',
                  backdropFilter: 'blur(10px)',
                  position: 'relative'
              }}
            >
              {(['Admin', 'Principal', 'Manager'].includes(String(staff.role)) ? userRole === 'Super Admin' : ['Principal', 'Manager', 'Super Admin', 'Admin'].includes(userRole)) && staff.id && (
                <div className="checkbox-container" style={{ position: 'absolute', top: '16px', left: '16px', zIndex: 10 }}>
                  <input 
                    type="checkbox" 
                    style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: 'white' }}
                    checked={staffToDelete.includes(staff.id)}
                    onChange={(e) => {
                      if (e.target.checked) setStaffToDelete(prev => [...prev, staff.id!]);
                      else setStaffToDelete(prev => prev.filter(id => id !== staff.id));
                    }}
                  />
                </div>
              )}
              
              {/* Header / Avatar Area */}
              <div style={{ background: theme.gradient, padding: '32px 24px 24px', color: 'white', position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <div style={{ position: 'absolute', top: '-20px', right: '-20px', width: '120px', height: '120px', borderRadius: '50%', background: 'rgba(255,255,255,0.1)' }}></div>
                  <div style={{ position: 'absolute', bottom: '-30px', left: '-30px', width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.1)' }}></div>
                  
                  <div style={{ width: '80px', height: '80px', borderRadius: '24px', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '3px solid rgba(255,255,255,0.3)', boxShadow: '0 8px 16px rgba(0,0,0,0.1)', marginBottom: '12px', position: 'relative', zIndex: 1, backgroundImage: staff.photoUrl ? `url(${staff.photoUrl})` : 'none', backgroundSize: 'cover', backgroundPosition: 'center' }}>
                    {!staff.photoUrl && (
                      <span style={{ fontSize: '2.5rem', color: theme.text, fontWeight: 700 }}>
                        {staff.name ? String(staff.name).charAt(0).toUpperCase() : '?'}
                      </span>
                    )}
                  </div>
                  
                  <h2 style={{ fontSize: '1.4rem', margin: '0 0 4px 0', fontWeight: 800, textShadow: '0 2px 4px rgba(0,0,0,0.1)', position: 'relative', zIndex: 1 }}>{staff.name || 'Unknown'}</h2>
                  <div style={{ fontSize: '0.85rem', opacity: 0.9, letterSpacing: '0.5px', textTransform: 'uppercase', fontWeight: 600, position: 'relative', zIndex: 1 }}>{String(staff.role || 'STAFF').toUpperCase()}</div>
              </div>

              {/* Content Area */}
              <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
                
                {/* Status Badge */}
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: '-40px', position: 'relative', zIndex: 2, marginBottom: '8px' }}>
                  <span className={`badge ${staff.status === 'Active' ? 'success' : 'danger'}`} style={{ boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                    {staff.status || 'Active'}
                  </span>
                </div>

                <div style={{ flex: 1 }}></div>

                {/* Info Grid */}
                {staff.role === 'Teacher' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div style={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', padding: '12px', borderRadius: '16px' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '4px' }}><BookOpen size={12}/> Subject</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{staff.subject || 'N/A'}</div>
                    </div>
                    <div style={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', padding: '12px', borderRadius: '16px' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={12}/> Experience</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{staff.experience || 'N/A'}</div>
                    </div>
                  </div>
                )}
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {staff.phone && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      <Phone size={14} /> {staff.phone}
                    </div>
                  )}
                  {staff.email && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      <Mail size={14} /> {staff.email}
                    </div>
                  )}
                </div>
                
                {staff.customId && (
                  <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'center' }}>
                    <span style={{ background: 'var(--glass-bg)', padding: '4px 12px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', border: '1px solid var(--glass-border)' }}>
                      ID: {staff.customId}
                    </span>
                  </div>
                )}
              </div>
            </motion.div>
          );
          })}
        </AnimatePresence>
        
        {loading ? <Loader message="Loading staff directory..." /> : filteredStaff.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '64px 24px', background: 'var(--glass-bg)', borderRadius: '24px' }}>
            <Users size={48} color="var(--text-muted)" style={{ marginBottom: '16px', opacity: 0.5 }} />
            <h3 style={{ color: 'var(--text-main)', margin: '0 0 8px 0' }}>No staff found</h3>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>Try adjusting your search or role filters.</p>
          </div>
        ) : null}
      </div>

      {/* Add Staff Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => resetAddModalState(true)} title={`Register New ${activeTab}`}>
        <form onSubmit={handleAddStaff} style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '70vh', overflowY: 'auto', paddingRight: '8px' }}>
          
          
            {activeTab === 'Admin' && (
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Admin Role Type</label>
                <select className="glass-input" value={newStaff.role} onChange={e => setNewStaff({...newStaff, role: e.target.value})} required>
                  <option value="Admin">Admin</option>
                  <option value="Principal">Principal</option>
                  <option value="Manager">Manager</option>
                </select>
              </div>
            )}
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Full Name</label>
              <input type="text" className="glass-input" value={newStaff.name} onChange={e => setNewStaff({...newStaff, name: e.target.value})} required />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Custom ID</label>
              <input type="text" className="glass-input" value={newStaff.customId} onChange={e => setNewStaff({...newStaff, customId: e.target.value})} placeholder="e.g. STF-001" />
            </div>
          </div>
          
          <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Department</label>
              <input type="text" className="glass-input" value={newStaff.department} onChange={e => setNewStaff({...newStaff, department: e.target.value})} placeholder="e.g. Academics" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Phone / Contact</label>
              <input type="text" className="glass-input" value={newStaff.phone} onChange={e => setNewStaff({...newStaff, phone: e.target.value})} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Email</label>
              <input type="email" className="glass-input" value={newStaff.email} onChange={e => setNewStaff({...newStaff, email: e.target.value})} />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Address</label>
            <textarea className="glass-input" value={newStaff.address} onChange={e => setNewStaff({...newStaff, address: e.target.value})} rows={2}></textarea>
          </div>

          {newStaff.role === 'Teacher' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', background: 'rgba(99,102,241,0.05)', padding: '16px', borderRadius: '12px', border: '1px dashed rgba(99,102,241,0.2)' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--primary-color)', fontWeight: 600 }}>Subject</label>
                <input type="text" className="glass-input" style={{ background: 'white' }} value={newStaff.subject} onChange={e => setNewStaff({...newStaff, subject: e.target.value})} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--primary-color)', fontWeight: 600 }}>Assigned Class</label>
                <select className="glass-input" style={{ background: 'white' }} value={newStaff.assignedClass || ''} onChange={e => setNewStaff({...newStaff, assignedClass: e.target.value, assignedSection: ''})}>
                  <option value="">-- Select Class --</option>
                  {Array.from(new Set(classes.map(c => c.className))).map(clsName => (
                    <option key={clsName} value={clsName}>{clsName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--primary-color)', fontWeight: 600 }}>Section</label>
                <select className="glass-input" style={{ background: 'white' }} value={newStaff.assignedSection || ''} onChange={e => setNewStaff({...newStaff, assignedSection: e.target.value})} disabled={!newStaff.assignedClass}>
                  <option value="">-- Section --</option>
                  {Array.from(new Set(classes.filter(c => c.className === newStaff.assignedClass).flatMap(c => c.sections || []))).map(sec => (
                    <option key={sec} value={sec}>{sec}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Base Salary (₹)</label>
              <input type="number" min={0} className="glass-input" value={newStaff.salary === 0 ? '' : newStaff.salary} onChange={e => setNewStaff({...newStaff, salary: e.target.value === '' ? '' as any : Math.max(0, Number(e.target.value))})} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Status</label>
              <select className="glass-input" value={newStaff.status} onChange={e => setNewStaff({...newStaff, status: e.target.value as any})}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Photo Upload</label>
              <input ref={photoInputRef} type="file" className="glass-input" accept="image/*" onChange={e => {
                if (e.target.files && e.target.files[0]) setPhotoFile(e.target.files[0]);
                else setPhotoFile(null);
              }} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Documents (PDF/JPG)</label>
              <input ref={docsInputRef} type="file" className="glass-input" multiple accept=".pdf,.doc,.docx,.jpg,.png" onChange={e => {
                if (e.target.files) setDocFiles(Array.from(e.target.files));
                else setDocFiles([]);
              }} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '16px', borderTop: '1px solid var(--glass-border)', paddingTop: '0px' }}>
            <button type="button" className="btn-secondary" onClick={() => resetAddModalState(true)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save Staff Profile'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Staff Modal */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => resetDeleteModalState(true)} title="Delete Staff">
        <form onSubmit={handleDelete} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="alert-warning" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', fontSize: '0.9rem' }}>
            Warning: This action cannot be undone and will permanently remove the {staffToDelete.length > 1 ? `${staffToDelete.length} selected staff members` : "staff member"} from the system.
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Admin Password</label>
            <input required type="password" className="glass-input" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} placeholder="Enter admin password" />
            {deleteError && <p style={{ color: 'var(--danger)', fontSize: '0.8rem', marginTop: '4px' }}>{deleteError}</p>}
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => resetDeleteModalState(false)}>Cancel</button>
            <button type="submit" disabled={isDeleting} className="btn-primary" style={{ background: 'var(--danger)' }}>{isDeleting ? 'Deleting...' : 'Confirm Delete'}</button>
          </div>
        </form>
      </Modal>

    </motion.div>
  );
};

export default Staff;

