import { verifyAdminPassword, getStoredAuthUser } from '../services/authService';
import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Plus, Trash2, Eye, Download, Archive, RotateCcw } from 'lucide-react';
import { getStudents, getAlumniStudents, deleteStudentsBatch, restoreStudentToActiveSession, type StudentData } from '../services/studentService';
import toast from 'react-hot-toast';
import { exportToCSV } from '../utils/exportUtils';
import { pickStudentPhone } from '../lib/whatsappPhone';
import { getClasses, addClass, type ClassData, getSequenceIndex } from '../services/classService';
import Modal from '../components/Modal';
import Loader from '../components/Loader';

const Students: React.FC = () => {
  const authUser = getStoredAuthUser(true);
  const role = authUser.role || '';

  const [viewMode, setViewMode] = useState<'active_session' | 'alumni_archive'>('active_session');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClass, setSelectedClass] = useState('All');
  const [selectedSection, setSelectedSection] = useState('All');
  const [students, setStudents] = useState<StudentData[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  // Add Class State
  const [isClassModalOpen, setClassModalOpen] = useState(false);
  const [newClassData, setNewClassData] = useState({
    className: '',
    sections: '',
    feeName: 'Monthly Tuition',
    feeAmount: ''
  });

  // Secure Delete State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [studentToDelete, setStudentToDelete] = useState<string[]>([]);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isAddingClass, setIsAddingClass] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (viewMode === 'alumni_archive') {
        const [alumniData, classData] = await Promise.all([
          getAlumniStudents(),
          getClasses()
        ]);
        setStudents(alumniData);
        setClasses(classData);
      } else {
        const [studentData, classData] = await Promise.all([
          getStudents(),
          getClasses()
        ]);
        setStudents(studentData);
        setClasses(classData);
      }
    } catch (error) {
      console.error("Error fetching data", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [viewMode]);

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingClass || !newClassData.className || !newClassData.sections) return;
    const trimmedClassName = newClassData.className.trim().toUpperCase();
    const sectionsArray = Array.from(new Set(newClassData.sections.split(',').map(s => s.trim().toUpperCase()).filter(s => s)));
    const targetSections = sectionsArray.length > 0 ? sectionsArray : ['A'];

    const duplicate = classes.find(
      c =>
        c.className?.trim().toLowerCase() === trimmedClassName.toLowerCase() &&
        (c.sections || []).some(sec => targetSections.includes(String(sec).trim().toUpperCase()))
    );
    if (duplicate) {
      toast.error(`Class "${trimmedClassName}" with overlapping section already exists.`);
      return;
    }

    setIsAddingClass(true);
    try {
      const seqOrder = getSequenceIndex(trimmedClassName);
      await addClass({
        className: trimmedClassName,
        order: seqOrder !== 999 ? seqOrder + 1 : classes.length + 1,
        sections: targetSections,
        subjects: [],
        classTeacher: '',
        monthlyBaseFee: Math.max(0, Number(newClassData.feeAmount) || 0),
        fees: [{ feeName: newClassData.feeName || 'Monthly Tuition', amount: Math.max(0, Number(newClassData.feeAmount) || 0) }]
      });
      toast.success(`Class "${trimmedClassName}" added!`);
      setClassModalOpen(false);
      setNewClassData({ className: '', sections: '', feeName: 'Monthly Tuition', feeAmount: '' });
      fetchData();
    } catch (error) {
      console.error("Error adding class", error);
      toast.error('Failed to add class. Please try again.');
    } finally {
      setIsAddingClass(false);
    }
  };

  const handleSecureDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeleting || studentToDelete.length === 0) return;
    setIsDeleting(true);
    try {
      const isValid = await verifyAdminPassword(deletePassword);
      if (!isValid) {
        setDeleteError('Incorrect admin password.');
        return;
      }
      await deleteStudentsBatch(studentToDelete);
      setDeleteModalOpen(false);
      setStudentToDelete([]);
      setSelectedStudents([]);
      setDeletePassword('');
      setDeleteError('');
      fetchData();
    } catch (err) {
      console.error("Error deleting student", err);
      setDeleteError('Failed to delete student(s). Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const sortedClasses = useMemo(() => {
    const unique = new Map<string, ClassData>();
    classes.forEach(c => {
      if (!unique.has(c.className)) unique.set(c.className, c);
    });
    return Array.from(unique.values()).sort((a, b) => getSequenceIndex(a.className) - getSequenceIndex(b.className));
  }, [classes]);

  const availableSections = useMemo(() => {
    if (selectedClass === 'All') return [];
    const sectionsSet = new Set<string>();
    classes.forEach(c => {
      if (c.className === selectedClass) {
        const secs = Array.isArray(c.sections) ? c.sections : (typeof c.sections === 'string' ? [c.sections] : []);
        secs.forEach(s => sectionsSet.add(s));
      }
    });
    return Array.from(sectionsSet).sort();
  }, [selectedClass, classes]);

  useEffect(() => {
    if (availableSections.length > 0 && !availableSections.includes(selectedSection) && selectedSection !== 'All') {
      setSelectedSection('All');
    }
  }, [availableSections, selectedSection]);

  const teacherFallback = useMemo(() => {
    if (role !== 'Teacher') return { class: '', section: '' };
    const normTeacher = String(authUser.name || '').trim().toLowerCase();
    const assignedNorm = String(authUser.assignedClass || '').trim().toLowerCase();
    const matchingClasses = classes.filter(c => String(c.classTeacher || '').trim().toLowerCase() === normTeacher);
    const isValidAssigned = Boolean(assignedNorm && classes.some(c => c.className?.trim().toLowerCase() === assignedNorm || c.id === authUser.assignedClass));
    return {
      class: isValidAssigned ? authUser.assignedClass : (matchingClasses[0]?.className || authUser.assignedClass || ''),
      section: authUser.assignedSection || (matchingClasses.length === 1 ? (matchingClasses[0]?.sections?.[0] || '') : '')
    };
  }, [classes, role, authUser]);

  const filteredStudents = useMemo(() => {
    return students.filter(student => {
      // Role Restriction
      if (role === 'Teacher') {
          if (!teacherFallback.class) return false;
          const tfC = classes.find(c => c.id === teacherFallback.class || c.className === teacherFallback.class);
          if (!tfC || (student.classId !== tfC.id && (!student.classId || !tfC.className || student.classId.trim().toLowerCase() !== tfC.className.trim().toLowerCase()))) return false;
          if (teacherFallback.section && (student.sectionId || '').trim().toLowerCase() !== (teacherFallback.section || '').trim().toLowerCase()) return false;
      }
      
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = 
        (student.firstName?.toLowerCase().includes(searchLower)) ||
        (student.lastName?.toLowerCase().includes(searchLower)) ||
        (student.admissionNo?.toLowerCase().includes(searchLower));
        
      const matchesClass = selectedClass === 'All' || (() => {
      // Find all class document IDs that have the selected class name
      const matchingClassIds = classes.filter(c => c.className === selectedClass).map(c => c.id);
      const lastHistClass = student.sessionHistory?.[student.sessionHistory.length - 1]?.className;
      // Student matches if their classId is one of the matching IDs, legacy string name, or archived session className
      return (
        matchingClassIds.includes(student.classId) ||
        (student.classId && student.classId.trim().toLowerCase() === selectedClass.trim().toLowerCase()) ||
        (lastHistClass && lastHistClass.trim().toLowerCase() === selectedClass.trim().toLowerCase())
      );
    })();
      const matchesSection = (selectedSection === 'All' || !selectedSection) || (student.sectionId || '').trim().toLowerCase() === selectedSection.trim().toLowerCase();
      
      return matchesSearch && matchesClass && matchesSection;
    }).sort((a, b) => {
        if (selectedClass === 'All') {
           const rawA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
           const rawB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
           return (isNaN(rawB) ? 0 : rawB) - (isNaN(rawA) ? 0 : rawA);
        } else {
           const nameA = (a.firstName || '').toLowerCase();
           const nameB = (b.firstName || '').toLowerCase();
           if (nameA < nameB) return -1;
           if (nameA > nameB) return 1;
           return 0;
        }
      });
  }, [students, classes, searchTerm, selectedClass, selectedSection, role, teacherFallback]);

  
  const handleExport = () => {
    const dataToExport = filteredStudents.map(s => {
      const lastHistClass = s.sessionHistory?.[s.sessionHistory.length - 1]?.className;
      const clsName = classes.find(c => c.id === s.classId || c.className === s.classId)?.className || lastHistClass || s.classId || '';
      return {
        'Admission No': s.admissionNo || '',
        'Roll No': s.rollNumber || '',
        'First Name': s.firstName || '',
        'Last Name': s.lastName || '',
        'Gender': s.gender || '',
        'Date of Birth': s.dob || '',
        'Class': clsName,
        'Section': s.sectionId || '',
        'Status': s.status === 'Inactive' && s.alumniStatus ? `${s.alumniStatus} (${s.leftSession || s.session || ''})` : (s.status || 'Active'),
        'Father Name': s.parentName || (s as any).fatherName || '',
        'Mother Name': s.motherName || '',
        'Phone Number': pickStudentPhone(s) || ''
      };
    });
    exportToCSV(dataToExport.sort((a, b) => a['Class'].localeCompare(b['Class']) || a['Section'].localeCompare(b['Section']) || Number(a['Roll No'] || 0) - Number(b['Roll No'] || 0)), `Students_Directory_${selectedClass === 'All' ? 'All' : selectedClass}`);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="flex-responsive" style={{ marginBottom: "32px" }}>
        <div>
          <h1 className="page-title">Students Directory</h1>
          <p className="page-subtitle">View and manage all registered students across the school.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && (
            <>
              <button
                className={viewMode === 'alumni_archive' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => {
                  setSelectedStudents([]);
                  setSelectedClass('All');
                  setSelectedSection('All');
                  setViewMode(viewMode === 'active_session' ? 'alumni_archive' : 'active_session');
                }}
              >
                <Archive size={18} />
                {viewMode === 'alumni_archive' ? 'Back to Active Session' : 'Alumni / Left Students'}
              </button>
              <button className="btn-secondary" onClick={() => setClassModalOpen(true)}>
                <Plus size={20} /> Add Class
              </button>
              <button className="btn-primary" onClick={() => navigate('/admission')}>
                <Plus size={20} /> New Admission
              </button>
            </>
          )}
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
        <div className="filter-bar" style={{ padding: "24px", borderBottom: "1px solid var(--glass-border)" }}>
          {['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && selectedStudents.length > 0 && (
            <button 
              className="btn-primary" 
              style={{ background: 'var(--danger)', padding: '0 16px', height: '42px' }}
              onClick={() => {
                setStudentToDelete(selectedStudents);
                setDeleteModalOpen(true);
              }}
            >
              <Trash2 size={18} /> Delete Selected ({selectedStudents.length})
            </button>
          )}
          
            <button onClick={handleExport} className="btn-secondary" style={{ height: '48px', padding: '0 24px' }}>
              <Download size={20} /> Export
            </button>
            <div style={{ flex: 1, minWidth: 'min(260px, 100%)', position: 'relative' }}>
            <Search size={20} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              className="glass-input" 
              placeholder="Search by name or Admission No..." 
              style={{ paddingLeft: '48px', width: '100%', margin: 0 }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          
          {role === 'Teacher' ? (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', background: 'linear-gradient(135deg, #e0e7ff 0%, #c7d2fe 100%)', padding: '10px 20px', borderRadius: '12px', border: '1px solid #a5b4fc', color: '#3730a3', fontWeight: 700, boxShadow: '0 4px 6px rgba(99,102,241,0.1)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>👩‍🏫 My Class: <span style={{ background: '#3730a3', color: 'white', padding: '2px 8px', borderRadius: '6px', fontSize: '0.9rem' }}>{teacherFallback.class || 'Not Assigned'}</span></span>
                {teacherFallback.section && <span style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '12px' }}>Section: <span style={{ background: '#3730a3', color: 'white', padding: '2px 8px', borderRadius: '6px', fontSize: '0.9rem' }}>{teacherFallback.section}</span></span>}
              </div>
            ) : (
              <>
                <select 
                  className="glass-input" 
                  style={{ width: '200px', margin: 0 }}
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setSelectedSection('All');
                    setSelectedStudents([]);
                  }}
                >
                  <option value="All">All Classes</option>
                  {sortedClasses.map(c => (
                    <option key={c.id} value={c.className}>{c.className}</option>
                  ))}
                </select>
                <select 
                  className="glass-input" 
                  style={{ width: '150px', margin: 0 }}
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  disabled={selectedClass === 'All'}
                >
                  <option value="All">All Sections</option>
                  {availableSections.map(s => (
                    <option key={s} value={s}>Section {s}</option>
                  ))}
                </select>
              </>
            )}
        </div>

                  {/* Select All Controls for Admin */}
          {['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && filteredStudents.length > 0 && (
            <div style={{ padding: '16px 24px', display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid var(--glass-border)', background: 'rgba(255,255,255,0.4)' }}>
              <input 
                type="checkbox" 
                checked={filteredStudents.length > 0 && selectedStudents.length === filteredStudents.length}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedStudents(filteredStudents.map(s => s.id).filter((id): id is string => Boolean(id)));
                  } else {
                    setSelectedStudents([]);
                  }
                }}
                style={{ cursor: 'pointer', width: '18px', height: '18px', accentColor: 'var(--primary)' }}
              />
              <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Select All Students</span>
              {selectedStudents.length > 0 && (
                 <span style={{ marginLeft: 'auto', fontSize: '0.9rem', color: 'var(--primary)', fontWeight: 600 }}>{selectedStudents.length} selected</span>
              )}
            </div>
          )}

          <div className="students-grid" style={{ padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '16px' }}>
            {loading ? <Loader message="Loading students..." /> : filteredStudents.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                No students found matching your criteria.
              </div>
            ) : filteredStudents.map((student, index) => (
              <motion.div 
                key={student.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: Math.min(index * 0.05, 0.5) }}
                style={{ 
                  background: 'linear-gradient(145deg, #ffffff, #f8fafc)', 
                  borderRadius: '16px', 
                  padding: '16px',
                  boxShadow: selectedStudents.includes(student.id as string) ? '0 0 0 2px var(--primary), 0 8px 20px rgba(37,99,235,0.15)' : '0 4px 12px rgba(0,0,0,0.03)',
                  border: selectedStudents.includes(student.id as string) ? '1px solid transparent' : '1px solid rgba(226, 232, 240, 0.8)',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  transform: selectedStudents.includes(student.id as string) ? 'translateY(-2px)' : 'none'
                }}
              >
                {/* Top Header Row: Avatar + Info */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  {['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && (
                    <div style={{ position: 'absolute', top: '16px', right: '16px', zIndex: 2 }}>
                      <input 
                        type="checkbox" 
                        checked={selectedStudents.includes(student.id as string)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedStudents([...selectedStudents, student.id as string]);
                          } else {
                            setSelectedStudents(selectedStudents.filter(id => id !== student.id));
                          }
                        }}
                        style={{ cursor: 'pointer', width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                      />
                    </div>
                  )}
                  
                  <Link to={['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) ? `/student/${student.id}` : '#'} style={{ textDecoration: 'none' }}>
                    <img src={student.photoUrl || `https://ui-avatars.com/api/?name=${student.firstName}+${student.lastName}&background=random`} alt="" style={{ width: '42px', height: '42px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)', objectFit: 'cover' }} />
                  </Link>
                  
                  <div style={{ flex: 1, paddingRight: '24px', minWidth: 0 }}>
                    <Link to={['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) ? `/student/${student.id}` : '#'} style={{ textDecoration: 'none' }}>
                      <h4 style={{ margin: '0 0 4px 0', fontSize: '1rem', color: '#1e293b', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {student.firstName} {student.lastName}
                      </h4>
                    </Link>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.65rem', background: '#e0e7ff', color: '#4338ca', padding: '3px 8px', borderRadius: '6px', fontWeight: 700 }}>
                        {classes.find(c => c.id === student.classId || c.className === student.classId)?.className
                          || student.sessionHistory?.[student.sessionHistory.length - 1]?.className
                          || student.classId}-{student.sectionId}
                      </span>
                      <span style={{ fontSize: '0.65rem', background: student.status === 'Active' ? '#dcfce7' : '#fee2e2', color: student.status === 'Active' ? '#15803d' : '#b91c1c', padding: '3px 8px', borderRadius: '6px', fontWeight: 700 }}>
                        {student.status === 'Inactive' && student.alumniStatus
                          ? `${student.alumniStatus}${student.leftSession || student.session ? ` (${student.leftSession || student.session})` : ''}`
                          : (student.status || 'Active')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Info Row: Roll & Adm */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f1f5f9', padding: '10px 12px', borderRadius: '10px', marginTop: 'auto' }}>
                  <div style={{ display: 'flex', gap: '16px' }}>
                    <div>
                      <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Roll No</div>
                      <div style={{ fontSize: '0.85rem', color: '#0f172a', fontWeight: 700 }}>{student.rollNumber || '-'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Adm No</div>
                      <div style={{ fontSize: '0.85rem', color: '#0f172a', fontWeight: 700 }}>{student.admissionNo || '-'}</div>
                    </div>
                  </div>
                  
                  {['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role) && (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {viewMode === 'alumni_archive' && (
                        <button
                          type="button"
                          title="Restore Student to Active Session"
                          onClick={async () => {
                            if (!window.confirm(`Restore ${student.firstName} ${student.lastName || ''} to Active Session?`)) return;
                            try {
                              await restoreStudentToActiveSession(student);
                              toast.success(`${student.firstName} restored to Active Session!`);
                              fetchData();
                            } catch (err) {
                              console.error(err);
                              toast.error('Failed to restore student.');
                            }
                          }}
                          style={{ width: '32px', height: '32px', display: 'flex', justifyContent: 'center', alignItems: 'center', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', color: '#059669', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
                        >
                          <RotateCcw size={15} />
                        </button>
                      )}
                      <Link to={`/student/${student.id}`} style={{ width: '32px', height: '32px', display: 'flex', justifyContent: 'center', alignItems: 'center', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', color: '#3b82f6', transition: 'all 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                        <Eye size={16} />
                      </Link>
                      <button onClick={() => { if(student.id) { setStudentToDelete([student.id]); setDeleteModalOpen(true); } }} style={{ width: '32px', height: '32px', display: 'flex', justifyContent: 'center', alignItems: 'center', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#ef4444', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </div>

      {/* Class Modal */}
      <Modal isOpen={isClassModalOpen} onClose={() => setClassModalOpen(false)} title="Add New Class & Sections">
        <form onSubmit={handleAddClass} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Class Name</label>
            <input required type="text" className="glass-input" value={newClassData.className} onChange={e => setNewClassData({...newClassData, className: e.target.value})} placeholder="e.g. 10th" />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Sections (Comma separated)</label>
            <input required type="text" className="glass-input" value={newClassData.sections} onChange={e => setNewClassData({...newClassData, sections: e.target.value})} placeholder="e.g. A, B, C" />
          </div>
          <div style={{ background: 'rgba(255,255,255,0.3)', padding: '16px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
            <h4 style={{ margin: '0 0 12px 0' }}>Default Base Fee</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.85rem' }}>Fee Name</label>
                <input required type="text" className="glass-input" value={newClassData.feeName} onChange={e => setNewClassData({...newClassData, feeName: e.target.value})} placeholder="Monthly Tuition" />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '0.85rem' }}>Amount (₹)</label>
                <input required type="number" min="0" className="glass-input" value={newClassData.feeAmount} onChange={e => setNewClassData({...newClassData, feeAmount: e.target.value})} placeholder="e.g. 1500" />
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => setClassModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={isAddingClass} className="btn-primary">{isAddingClass ? 'Adding...' : 'Add Class'}</button>
          </div>
        </form>
      </Modal>

      {/* Secure Delete Modal */}
      <style>{`
        @media (max-width: 768px) {
          .students-grid {
            grid-template-columns: 1fr !important;
            padding: 16px !important;
          }
        }
      `}</style>
      <Modal isOpen={deleteModalOpen} onClose={() => { setDeleteModalOpen(false); setDeletePassword(''); setDeleteError(''); }} title="Delete Student Record">
        <form onSubmit={handleSecureDelete} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="alert-warning" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', fontSize: '0.9rem' }}>
            Warning: This action will permanently remove the {studentToDelete.length > 1 ? `${studentToDelete.length} selected students` : "student"} and all associated records (fees, attendance) from the system.
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Admin Password</label>
            <input required type="password" className="glass-input" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} placeholder="Enter admin password to confirm" />
            {deleteError && <p style={{ color: 'var(--danger)', fontSize: '0.8rem', marginTop: '4px' }}>{deleteError}</p>}
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
            <button type="button" className="btn-secondary" onClick={() => { setDeleteModalOpen(false); setDeletePassword(''); setDeleteError(''); }}>Cancel</button>
            <button type="submit" disabled={isDeleting} className="btn-primary" style={{ background: 'var(--danger)' }}>{isDeleting ? 'Deleting...' : 'Confirm Delete'}</button>
          </div>
        </form>
      </Modal>
    </motion.div>
  );
};

export default Students;






