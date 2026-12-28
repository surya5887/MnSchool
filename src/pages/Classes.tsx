import React, { useState, useEffect, useMemo } from 'react';
import Loader from '../components/Loader';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Check, Trash2, Edit2, Users, BookOpen, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getClasses, type ClassData, getSequenceIndex, addClass, updateClass, deleteClass } from '../services/classService';
import { getStaff, type StaffData } from '../services/staffService';
import { getStudents, type StudentData } from '../services/studentService';
import { resolveActiveSession } from '../services/settingsService';
import { verifyAdminPassword } from '../services/authService';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';

const Classes: React.FC = () => {
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [loading, setLoading] = useState(true);
  const [isClassModalOpen, setClassModalOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    className: string;
    section: string;
    isMultiSection: boolean;
    enrolledCount: number;
  } | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isSavingClass, setIsSavingClass] = useState(false);
  const [isDeletingClass, setIsDeletingClass] = useState(false);
  const [staffList, setStaffList] = useState<StaffData[]>([]);
  const [students, setStudents] = useState<StudentData[]>([]);

  const [newClassData, setNewClassData] = useState({
    className: '',
    sections: '',
    subjects: '',
    classTeacher: '',
    feeName: 'Monthly Tuition',
    feeAmount: '',
    monthlyBaseFee: 1000
  });

  const navigate = useNavigate();

  const fetchData = async () => {
    try {
      const [classData, staffData, studentData] = await Promise.all([
          getClasses(),
          getStaff(),
          getStudents()
        ]);
        setClasses(classData);
        setStaffList(staffData);
        setStudents(studentData);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) => {
      const classDiff = getSequenceIndex(a.className) - getSequenceIndex(b.className);
      if (classDiff !== 0) return classDiff;
      // If class names are the same, sort by the first section name
      const sectionA = a.sections && a.sections.length > 0 ? a.sections[0] : '';
      const sectionB = b.sections && b.sections.length > 0 ? b.sections[0] : '';
      return sectionA.localeCompare(sectionB);
    });
  }, [classes]);

  const handleOpenEdit = (e: React.MouseEvent, c: ClassData) => {
    e.stopPropagation(); // Prevent row click
    setEditingClassId(c.id || null);
    setNewClassData({
      className: c.className,
      sections: Array.isArray(c.sections) ? c.sections.join(', ') : (c.sections || ''),
      subjects: Array.isArray(c.subjects) ? c.subjects.join(', ') : (c.subjects || ''),
      classTeacher: c.classTeacher,
      feeName: c.fees && c.fees.length > 0 ? c.fees[0].feeName : 'Monthly Tuition',
      feeAmount: c.fees && c.fees.length > 0 ? c.fees[0].amount.toString() : '',
      monthlyBaseFee: c.fees?.[0]?.amount !== undefined && c.fees?.[0]?.amount !== null ? Number(c.fees[0].amount) : (c.monthlyBaseFee ?? 1000)
    });
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingClass) return;
    setIsSavingClass(true);
    try {
      const activeSession = (await resolveActiveSession()) || '2026-2027';
      const trimmedName = newClassData.className.trim();
      const parsedSections = String(newClassData.sections || '')
        .split(',')
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);
      const uniqueSections = Array.from(new Set(parsedSections));
      const finalSections = uniqueSections.length > 0 ? uniqueSections : ['A'];
      const duplicate = classes.find(c =>
        c.id !== editingClassId &&
        (c.session || activeSession) === activeSession &&
        (c.className || '').trim().toLowerCase() === trimmedName.toLowerCase() &&
        (c.sections && c.sections.length > 0 ? c.sections : ['A']).some(sec =>
          finalSections.includes(String(sec).trim().toUpperCase())
        )
      );
      if (duplicate) {
        toast.error(`Class "${trimmedName}" with overlapping section already exists in session ${activeSession}.`);
        setIsSavingClass(false);
        return;
      }

      const existingClass = editingClassId ? classes.find(c => c.id === editingClassId) : undefined;
      const rawFeeStr = String(newClassData.monthlyBaseFee ?? '').trim();
      const parsedFee = rawFeeStr === '' || Number.isNaN(Number(newClassData.monthlyBaseFee))
        ? 1000
        : Math.max(0, Number(newClassData.monthlyBaseFee));
      const existingFees = existingClass?.fees && Array.isArray(existingClass.fees) ? [...existingClass.fees] : [];
      const updatedFees = existingFees.length > 1
        ? [{ ...existingFees[0], feeName: existingFees[0].feeName || 'Monthly Tuition', amount: parsedFee }, ...existingFees.slice(1)]
        : [{ feeName: existingFees[0]?.feeName || 'Monthly Tuition', amount: parsedFee }];
      const seqOrder = getSequenceIndex(trimmedName);
        const dataToSave = {
          className: trimmedName,
          order: existingClass?.order ?? (seqOrder !== 999 ? seqOrder + 1 : classes.length + 1),
          sections: finalSections,
          subjects: newClassData.subjects.split(',').map(s => s.trim()).filter(s => s),
          classTeacher: newClassData.classTeacher,
          monthlyBaseFee: parsedFee,
          fees: updatedFees,
          session: activeSession
        };

      if (editingClassId) {
        await updateClass(editingClassId, dataToSave);
      } else {
        await addClass(dataToSave);
      }
      
      setClassModalOpen(false);
      setNewClassData({ className: '', sections: '', subjects: '', classTeacher: '', feeName: 'Monthly Tuition', feeAmount: '', monthlyBaseFee: 1000 });
      setEditingClassId(null);
      setSaved(true);
      fetchData();
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      console.error("Error saving class", error);
      toast.error('Failed to save class. Please try again.');
    } finally {
      setIsSavingClass(false);
    }
  };

  const handleDeleteClass = (e: React.MouseEvent, cls: ClassData, section: string, enrolledCount: number) => {
    e.stopPropagation(); // Prevent row click
    if (!cls.id) return;
    const secList = cls.sections && cls.sections.length > 0 ? cls.sections : ['A'];
    setDeleteTarget({
      id: cls.id,
      className: cls.className,
      section,
      isMultiSection: secList.length > 1,
      enrolledCount,
    });
    setDeletePassword('');
    setDeleteError('');
  };

  const confirmDeleteClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeletingClass || !deleteTarget) return;
    if (deleteTarget.enrolledCount > 0) {
      setDeleteError(`Cannot delete: ${deleteTarget.enrolledCount} active student(s) are currently enrolled in Class ${deleteTarget.className} - Section ${deleteTarget.section}. Transfer or deactivate them first.`);
      return;
    }
    setIsDeletingClass(true);
    try {
      const isValid = await verifyAdminPassword(deletePassword);
      if (isValid) {
        const cls = classes.find(c => c.id === deleteTarget.id);
        if (deleteTarget.isMultiSection && cls?.sections && cls.sections.length > 1) {
          const remaining = cls.sections.filter(s => s.trim().toUpperCase() !== deleteTarget.section.trim().toUpperCase());
          if (remaining.length > 0) {
            await updateClass(deleteTarget.id, { sections: remaining });
          } else {
            await deleteClass(deleteTarget.id);
          }
        } else {
          await deleteClass(deleteTarget.id);
        }
        toast.success(`Removed Class ${deleteTarget.className} - Section ${deleteTarget.section}`);
        fetchData();
        setDeleteTarget(null);
      } else {
        setDeleteError('Incorrect password! Deletion cancelled.');
      }
    } catch (error) {
      console.error("Error deleting class", error);
      setDeleteError('Failed to delete class.');
    } finally {
      setIsDeletingClass(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="flex-responsive" style={{ marginBottom: '32px' }}>
          <div>
            <h1 className="page-title">Classes & Sections</h1>
            <p className="page-subtitle">Manage school classes, sections, assigned teachers, and base fees.</p>
          </div>
          <button className="btn-primary" onClick={() => {
            setEditingClassId(null);
            setNewClassData({ className: '', sections: '', subjects: '', classTeacher: '', feeName: 'Monthly Tuition', feeAmount: '', monthlyBaseFee: 1000 });
            setClassModalOpen(true);
          }}>
            <Plus size={20} /> Add New Class
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: '24px', marginBottom: '40px' }}>
          {loading ? (
            <Loader message="Loading data..." />
          ) : sortedClasses.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No classes found. Add a class to get started.</div>
          ) : (
            sortedClasses.flatMap((c, classIndex) => {
              const COLOR_THEMES = [
                { gradient: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)', bg: 'rgba(99, 102, 241, 0.1)', text: '#6366f1' },
                { gradient: 'linear-gradient(135deg, #3b82f6 0%, #2dd4bf 100%)', bg: 'rgba(59, 130, 246, 0.1)', text: '#3b82f6' },
                { gradient: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)', bg: 'rgba(245, 158, 11, 0.1)', text: '#d97706' },
                { gradient: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)', bg: 'rgba(236, 72, 153, 0.1)', text: '#db2777' },
                { gradient: 'linear-gradient(135deg, #10b981 0%, #3b82f6 100%)', bg: 'rgba(16, 185, 129, 0.1)', text: '#059669' },
              ];
              const theme = COLOR_THEMES[classIndex % COLOR_THEMES.length];
              const baseFee = c.fees && c.fees.length > 0 ? c.fees[0].amount : (c.monthlyBaseFee || 0);

              // Ensure there's at least one section to map over, fallback to 'A' if empty
              const sections = c.sections && c.sections.length > 0 ? c.sections : ['A'];
              return sections.map(section => {
                const studentCount = students.filter(s => (s.status === 'Active' || !s.status) && (s.classId === c.id || (s.classId && c.className && s.classId.trim().toLowerCase() === c.className.trim().toLowerCase())) && (s.sectionId || '').trim().toLowerCase() === (section || '').trim().toLowerCase()).length;
                return (
                  <motion.div
                    key={`${c.id}-${section}`}
                    whileHover={{ scale: 1.02, translateY: -4 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => navigate(`/classes/${c.id}?section=${section}`)}
                    style={{ 
                      display: 'flex', 
                      flexDirection: 'column', 
                      cursor: 'pointer',
                      borderRadius: '24px',
                      overflow: 'hidden',
                      background: 'rgba(255, 255, 255, 0.7)',
                      boxShadow: '0 10px 30px rgba(0,0,0,0.06)',
                      border: '1px solid rgba(255,255,255,0.6)',
                      backdropFilter: 'blur(10px)'
                    }}
                  >
                    {/* Beautiful Gradient Header */}
                    <div style={{ background: theme.gradient, padding: '24px', color: 'white', position: 'relative' }}>
                      <div style={{ position: 'absolute', top: '-20px', right: '-20px', width: '120px', height: '120px', borderRadius: '50%', background: 'rgba(255,255,255,0.1)' }}></div>
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
                        <div>
                          <div style={{ fontSize: '0.85rem', opacity: 0.9, marginBottom: '4px', letterSpacing: '1px', textTransform: 'uppercase', fontWeight: 600 }}>Section {section}</div>
                          <h2 style={{ fontSize: '2.2rem', margin: 0, fontWeight: 800, textShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>{c.className}</h2>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleOpenEdit(e, c); }}
                            style={{ color: 'white', background: 'rgba(255,255,255,0.2)', border: 'none', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', backdropFilter: 'blur(4px)' }}
                          >
                            <Edit2 size={16} />
                          </button>
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleDeleteClass(e, c, section, studentCount); }}
                            style={{ color: 'white', background: 'rgba(255,255,255,0.2)', border: 'none', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', backdropFilter: 'blur(4px)' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Card Content */}
                    <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', flex: 1 }}>
                      
                      {/* Subjects */}
                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', textTransform: 'uppercase' }}>
                          <BookOpen size={14} /> Subjects
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {c.subjects && c.subjects.length > 0 ? c.subjects.map((sub, i) => (
                            <span key={i} style={{ background: theme.bg, color: theme.text, padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600 }}>{sub}</span>
                          )) : <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No subjects added</span>}
                        </div>
                      </div>

                      <div style={{ flex: 1 }}></div>

                      {/* Stats Grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div style={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', padding: '12px', borderRadius: '16px' }}>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px', textTransform: 'uppercase' }}>Base Fee</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)' }}>₹{baseFee}</div>
                        </div>
                        <div style={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', padding: '12px', borderRadius: '16px' }}>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '4px', textTransform: 'uppercase' }}>Students</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Users size={16} color={theme.text} /> {studentCount}
                          </div>
                        </div>

                        {/* Teacher */}
                        <div style={{ gridColumn: '1 / -1', background: theme.bg, padding: '12px 16px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: theme.gradient, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', flexShrink: 0 }}>
                            <User size={16} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '0.7rem', color: theme.text, fontWeight: 700, textTransform: 'uppercase', opacity: 0.8 }}>Class Teacher</div>
                            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: theme.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {c.classTeacher || 'Not Assigned'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              });
            })
          )}
        </div>

        <Modal isOpen={isClassModalOpen} onClose={() => setClassModalOpen(false)} title={editingClassId ? "Edit Class" : "Add New Class"}>
        <form onSubmit={handleSaveClass} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Class Name</label>
              <input required type="text" className="glass-input" value={newClassData.className} onChange={e => setNewClassData({...newClassData, className: e.target.value.toUpperCase()})} placeholder="e.g. 10TH" />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Section(s)</label>
              <input
                required
                type="text"
                list="class-section-presets"
                className="glass-input"
                value={newClassData.sections || ''}
                onChange={e => setNewClassData({...newClassData, sections: e.target.value.toUpperCase()})}
                placeholder="e.g. A or A, B"
              />
              <datalist id="class-section-presets">
                {['A','B','C','D','E','F','G','H','I','J','A, B','A, B, C'].map(sec => (
                  <option key={sec} value={sec} />
                ))}
              </datalist>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Monthly Base Fee (₹)</label>
              <input required type="number" min={0} className="glass-input" value={newClassData.monthlyBaseFee} onChange={e => setNewClassData({...newClassData, monthlyBaseFee: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value))})} placeholder="e.g. 1000" />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Subjects (comma-separated)</label>
              <input type="text" className="glass-input" value={newClassData.subjects} onChange={e => setNewClassData({...newClassData, subjects: e.target.value})} placeholder="e.g. English, Math, Science" />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px' }}>Class Teacher</label>
                <select 
                  className="glass-input" 
                  value={newClassData.classTeacher} 
                  onChange={e => setNewClassData({...newClassData, classTeacher: e.target.value})}
                >
                  <option value="">Select a Teacher</option>
                  {staffList.filter(s => s.status !== 'Inactive' && (s.role === 'Teacher' || s.role === 'Principal' || s.role === 'Vice Principal')).map(staff => (
                    <option key={staff.id} value={staff.name}>{staff.name}</option>
                  ))}
                </select>
            </div>
            <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
              <button type="button" className="btn-secondary" onClick={() => setClassModalOpen(false)}>Cancel</button>
              <button type="submit" disabled={isSavingClass} className="btn-primary">{isSavingClass ? "Saving..." : (editingClassId ? "Update Class" : "Save Class")}</button>
            </div>
          </form>
      </Modal>

      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title={deleteTarget ? `Remove ${deleteTarget.className} - Section ${deleteTarget.section}` : 'Confirm Deletion'}>
        <form onSubmit={confirmDeleteClass} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {deleteTarget && deleteTarget.enrolledCount > 0 ? (
            <div style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '12px', borderRadius: '10px', fontSize: '0.9rem', fontWeight: 500 }}>
              Blocked: <strong>{deleteTarget.enrolledCount}</strong> active student(s) are currently enrolled in Class {deleteTarget.className} - Section {deleteTarget.section}. Please transfer or update those students before removing this class/section.
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)' }}>
              {deleteTarget?.isMultiSection
                ? `Are you sure you want to remove Section ${deleteTarget.section} from Class ${deleteTarget.className}? Other sections will stay intact.`
                : `Are you sure you want to delete Class ${deleteTarget?.className || ''}? This action cannot be undone.`}
            </p>
          )}
          <div>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-primary)' }}>Admin Password</label>
            <input type="password" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} placeholder="Enter admin password to confirm" style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--bg)', outline: 'none' }} required disabled={!!(deleteTarget && deleteTarget.enrolledCount > 0)} />
            {deleteError && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '8px' }}>{deleteError}</p>}
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
            <button type="submit" disabled={isDeletingClass || !!(deleteTarget && deleteTarget.enrolledCount > 0)} className="btn-primary" style={{ background: 'var(--danger)', opacity: deleteTarget && deleteTarget.enrolledCount > 0 ? 0.5 : 1 }}>{isDeletingClass ? "Deleting..." : (deleteTarget?.isMultiSection ? "Remove Section" : "Delete Class")}</button>
          </div>
        </form>
      </Modal>

      <AnimatePresence>
        {saved && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 50 }}
            style={{
              position: 'fixed', bottom: '40px', right: '40px', background: 'var(--success)', color: 'white',
              padding: '16px 24px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '12px',
              fontWeight: 600, zIndex: 1000
            }}
          >
            <Check size={24} /> Class {editingClassId ? 'updated' : 'saved'} successfully!
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .clickable-row:hover {
          background: rgba(255, 255, 255, 0.5);
        }
      `}</style>
    </motion.div>
  );
};

export default Classes;
