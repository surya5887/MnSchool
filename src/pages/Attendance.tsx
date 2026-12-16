import React, { useState, useEffect, useMemo, useRef } from 'react';
import Loader from '../components/Loader';
import Modal from '../components/Modal';
import { motion } from 'framer-motion';
import { CalendarCheck, Save, Search, Download, CheckCircle, XCircle, Circle } from 'lucide-react';
import { getStudents, getStudentById, type StudentData } from '../services/studentService';
import { getClasses, type ClassData, getSequenceIndex } from '../services/classService';
import { exportToCSV } from '../utils/exportUtils';
import { getAllAttendanceForClass, getAttendance, saveAttendance, type AttendanceStatus, type AttendanceRecord } from '../services/attendanceService';
import { resolveActiveSession } from '../services/settingsService';
import { getStoredAuthUser } from '../services/authService';

const getLocalDateString = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const parseLocalDateSafe = (raw: string): Date => {
  const s = (raw || '').trim();
  const ym = s.match(/^(\d{4})-(\d{2})$/);
  if (ym) return new Date(Number(ym[1]), Number(ym[2]) - 1, 1);
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
  return new Date(s);
};

const Attendance: React.FC = () => {
  const authUser = getStoredAuthUser(true);
  const role = authUser.role || '';
  
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [date, setDate] = useState(() => getLocalDateString());
  const [searchQuery, setSearchQuery] = useState('');
  
  const [students, setStudents] = useState<StudentData[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const [hasPendingChanges, setHasPendingChanges] = useState(false);
  
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportClass, setExportClass] = useState('');
  const [exportSection, setExportSection] = useState('');
  const [exportMonth, setExportMonth] = useState(() => getLocalDateString().substring(0, 7));
  const [loading, setLoading] = useState(true);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<{
    date: string;
    classId: string;
    sectionId: string;
    session: string;
    records: Record<string, AttendanceStatus>;
  } | null>(null);
  const activeSessionRef = useRef<string>('');

  const flushPendingSave = async () => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    const payload = pendingSaveRef.current;
    if (!payload) return;
    pendingSaveRef.current = null;
    setHasPendingChanges(false);
    setSaving(true);
    try {
      await saveAttendance(payload);
    } catch (error) {
      console.error("Failed to save attendance:", error);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    resolveActiveSession().then((s) => {
      if (s) activeSessionRef.current = s;
    });
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      if (pendingSaveRef.current) {
        const payload = pendingSaveRef.current;
        pendingSaveRef.current = null;
        saveAttendance(payload).catch((err) => console.error('Failed unmount attendance flush:', err));
      }
    };
  }, []);

  const [studentMonth, setStudentMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [studentRecords, setStudentRecords] = useState<AttendanceRecord[]>([]);

  useEffect(() => {
    if (role === 'Student' && authUser.id) {
      const studentInfo = students.find(s => s.id === authUser.id);
      if (studentInfo && studentInfo.classId && studentInfo.sectionId) {
        const fetchStudentAtt = async () => {
          const activeSession = (await resolveActiveSession()) || '2026-2027';
          try {
            const realClassId = classes.find(c => c.id === studentInfo.classId || c.className === studentInfo.classId)?.id || studentInfo.classId;
            const allAtt = await getAllAttendanceForClass(realClassId, studentInfo.sectionId, activeSession);
            const filtered = allAtt.filter(r => (r.date || '').startsWith(studentMonth));
            setStudentRecords(filtered);
          } catch (e) {
            console.error("Error fetching student attendance", e);
          }
        };
        fetchStudentAtt();
      }
    }
  }, [role, authUser.id, studentMonth, students, classes]);

  const uniqueClasses = useMemo(() => {
    const list: { className: string; sections: string[] }[] = [];
      classes.forEach(c => {
        let existing = list.find(x => x.className === c.className);
        if (!existing) {
          existing = { className: c.className, sections: [] };
          list.push(existing);
        }
        if (c.sections) {
          const secs = Array.isArray(c.sections) ? c.sections : (typeof c.sections === 'string' ? [c.sections] : []);
          secs.forEach(s => {
            if (!existing.sections.includes(s)) existing.sections.push(s);
          });
        }
      });
    return list.sort((a, b) => getSequenceIndex(a.className) - getSequenceIndex(b.className));
  }, [classes]);

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        if (role === 'Student' && authUser.id) {
          const [studentData, classData] = await Promise.all([
            getStudentById(authUser.id),
            getClasses(),
          ]);
          setStudents(studentData ? [studentData] : []);
          setClasses(classData);
        } else {
          const [studentData, classData] = await Promise.all([
            getStudents(),
            getClasses(),
          ]);
          setStudents(studentData);
          setClasses(classData);
        }
        setLoading(false);
      } catch (error) {
        console.error("Error fetching data", error);
        setLoading(false);
      }
    };
    fetchInitialData();
  }, []);

  const teacherFallback = useMemo(() => {
    if (role !== 'Teacher') return { class: '', section: '' };
    const myClassByMapping = classes.find(c => c.classTeacher === authUser.name);
    const isValidAssigned = authUser.assignedClass && classes.some(c => c.className === authUser.assignedClass);
    return {
      class: isValidAssigned ? authUser.assignedClass : (myClassByMapping?.className || authUser.assignedClass || ''),
      section: authUser.assignedSection || (myClassByMapping?.sections?.[0] || '')
    };
  }, [classes, role, authUser]);

  useEffect(() => {
    if (uniqueClasses.length > 0 && !selectedClass) {
      if (role === 'Teacher') {
        setSelectedClass(teacherFallback.class);
        setSelectedSection(teacherFallback.section);
      } else {
        const defaultClass = uniqueClasses[0].className;
        setSelectedClass(defaultClass);
        const matchedClass = uniqueClasses.find(c => c.className === defaultClass);
        setSelectedSection(matchedClass?.sections[0] || '');
      }
    }
  }, [uniqueClasses, selectedClass]);

  useEffect(() => {
    const fetchAttendanceData = async () => {
      if (!selectedClass || !selectedSection || !date) return;
      if (pendingSaveRef.current) {
        await flushPendingSave();
      }
      const activeSession = (await resolveActiveSession()) || '2026-2027';
      activeSessionRef.current = activeSession;
      try {
        const resolvedClassId = classes.find(c => c.className === selectedClass && (c.sections || []).includes(selectedSection))?.id || selectedClass;
        const record = await getAttendance(date, resolvedClassId, selectedSection, activeSession);
        if (record && record.records) {
          setAttendance(record.records);
        } else {
          setAttendance({});
        }
      } catch (error) {
        console.error("Failed to load attendance", error);
      }
    };
    fetchAttendanceData();
  }, [selectedClass, selectedSection, date, classes]);

  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setSelectedClass(val);
    const matchedClass = uniqueClasses.find(c => c.className === val);
    setSelectedSection(matchedClass?.sections[0] || '');
  };

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    const newAttendance = { ...attendance, [studentId]: status };
    setAttendance(newAttendance);

    if (selectedClass && selectedSection && date) {
      const resolvedClassId =
        classes.find(c => c.className === selectedClass && (c.sections || []).includes(selectedSection))?.id || selectedClass;
      const sessionVal = activeSessionRef.current || localStorage.getItem('activeSession') || '2026-2027';
      pendingSaveRef.current = {
        date,
        classId: resolvedClassId,
        sectionId: selectedSection,
        session: sessionVal,
        records: newAttendance,
      };
      setHasPendingChanges(true);
    }

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      flushPendingSave();
    }, 2500);
  };

  const saveAttendanceToDB = async (recordsToSave: Record<string, AttendanceStatus>) => {
    if (!selectedClass || !selectedSection || !date) return;
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    pendingSaveRef.current = null;
    setHasPendingChanges(false);
    setSaving(true);
    const activeSession = (await resolveActiveSession()) || '2026-2027';
    activeSessionRef.current = activeSession;
    try {
      await saveAttendance({
        date,
        classId: classes.find(c => c.className === selectedClass && (c.sections || []).includes(selectedSection))?.id || selectedClass,
        sectionId: selectedSection,
        session: activeSession,
        records: recordsToSave
      });
    } catch (error) {
      console.error("Failed to save attendance:", error);
    } finally {
      setSaving(false);
    }
  };

  const activeStudents = useMemo(() => {
    return students.filter(s => {
      const matchStatus = s.status === 'Active' || !s.status;
      const matchClass = (() => {
        const matchingClassIds = classes.filter(c => c.className === selectedClass).map(c => c.id);
        return matchingClassIds.includes(s.classId) || (s.classId && s.classId.trim().toLowerCase() === selectedClass.trim().toLowerCase());
      })();
      const matchSection = (!selectedSection || s.sectionId === selectedSection);
      const fullName = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
      const matchSearch = fullName.includes(searchQuery.toLowerCase().trim());
      return matchStatus && matchClass && matchSection && matchSearch;
    }).sort((a, b) => {
      const rollA = Number(a.rollNumber) || 0;
      const rollB = Number(b.rollNumber) || 0;
      return rollA - rollB;
    });
  }, [students, classes, selectedClass, selectedSection, searchQuery]);

  const presentCount = activeStudents.filter(s => s.id && attendance[s.id] === 'Present').length;
  const absentCount = activeStudents.filter(s => s.id && attendance[s.id] === 'Absent').length;
  const unmarkedCount = activeStudents.length - presentCount - absentCount;

  if (role === 'Student') {
    let present = 0;
    let absent = 0;
    
    // Only show records where the student was explicitly marked Present or Absent
    const studentSpecificRecords = studentRecords.filter(r => r.records[authUser.id] === 'Present' || r.records[authUser.id] === 'Absent');
    const sortedRecords = [...studentSpecificRecords].sort((a,b) => a.date.localeCompare(b.date));
    
    sortedRecords.forEach(r => {
      const status = r.records[authUser.id];
      if (status === 'Present') present++;
      else if (status === 'Absent') absent++;
    });

    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="flex-responsive" style={{ marginBottom: "32px" }}>
          <div>
            <h1 className="page-title"><CalendarCheck size={28} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }}/> My Attendance</h1>
            <p className="page-subtitle">View your daily attendance history.</p>
          </div>
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            <label style={{ fontWeight: 600, color: 'var(--text-muted)' }}>Month:</label>
            <input type="month" className="glass-input" style={{ marginBottom: 0 }} value={studentMonth} onChange={e => setStudentMonth(e.target.value)} />
          </div>
        </div>

        <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
          <div style={{ background: 'rgba(99, 102, 241, 0.08)', padding: '24px', borderRadius: '16px', border: '1px solid rgba(99,102,241,0.2)' }}>
            <div style={{ fontSize: '0.9rem', color: '#6366f1', textTransform: 'uppercase', fontWeight: 700, marginBottom: '8px' }}>Total Working Days</div>
            <div style={{ fontSize: '2.5rem', fontWeight: 800, color: '#6366f1' }}>{sortedRecords.length}</div>
          </div>
          <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(16,185,129,0.2)' }}>
            <div style={{ fontSize: '0.85rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Present</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: '#10b981' }}>{present}</div>
          </div>
          <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(239,68,68,0.2)' }}>
            <div style={{ fontSize: '0.85rem', color: '#ef4444', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Absent</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: '#ef4444' }}>{absent}</div>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 20px 0', color: 'var(--text-main)', fontSize: '1.2rem' }}>Attendance Details - {parseLocalDateSafe(studentMonth).toLocaleString('default', { month: 'long', year: 'numeric' })}</h3>
          
          {sortedRecords.length === 0 ? (
             <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px' }}>No attendance records found for this month.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <th style={{ padding: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Date</th>
                    <th style={{ padding: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRecords.map(r => {
                    const status = r.records[authUser.id] || 'Unmarked';
                    return (
                      <tr key={r.date} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ padding: '12px', color: 'var(--text-main)', fontWeight: 500 }}>
                          {parseLocalDateSafe(r.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td style={{ padding: '12px' }}>
                          {status === 'Present' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--success)', background: 'rgba(16,185,129,0.1)', padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}><CheckCircle size={14} /> Present</span>}
                          {status === 'Absent' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--danger)', background: 'rgba(239,68,68,0.1)', padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}><XCircle size={14} /> Absent</span>}
                          {status === 'Unmarked' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', background: 'var(--glass-bg)', padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}><Circle size={14} /> Not Marked</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  
  const handleExportMonthly = async () => {
    if (!exportClass || !exportSection || !exportMonth) {
      alert("Please select Class, Section, and Month.");
      return;
    }
    const currentMonth = exportMonth; // YYYY-MM
    const activeSession = (await resolveActiveSession()) || '2026-2027';
    const allRecords = await getAllAttendanceForClass(
      classes.find(c => c.className === exportClass && (c.sections || []).includes(exportSection))?.id || exportClass,
      exportSection,
      activeSession
    );
    
    // Filter records by selected month (based on current date picker value)
    const monthRecords = allRecords.filter(r => (r.date || '').startsWith(currentMonth));
    if (monthRecords.length === 0) {
      alert(`No attendance records found for ${currentMonth}`);
      return;
    }
    
    // Get all days in that month that have records
    const daysWithRecords = Array.from(new Set(monthRecords.map(r => r.date))).sort();
    
    // Filter students for the exported class
    const exportStudents = students.filter(s => {
      const tfC = classes.find(c => c.className === exportClass && (c.sections || []).includes(exportSection))
        || classes.find(c => c.className === exportClass);
      const isActive = s.status === 'Active' || !s.status;
      const classMatch = s.classId === tfC?.id || (s.classId && s.classId.trim().toLowerCase() === exportClass.trim().toLowerCase());
      const sectionMatch = (s.sectionId || '').trim().toLowerCase() === exportSection.trim().toLowerCase();
      return isActive && classMatch && sectionMatch;
    });
    
    const dataToExport = exportStudents.map(s => {
      const row: any = {
        'Admission No': s.admissionNo || '',
        'Roll No': s.rollNumber || '',
        'Name': `${s.firstName} ${s.lastName}`.trim(),
        'Class': `${exportClass} - ${exportSection}`
      };
      
      let presentCount = 0;
      let totalCount = daysWithRecords.length;
      
      daysWithRecords.forEach(d => {
        const recordForDay = monthRecords.find(r => r.date === d);
        const status = recordForDay?.records[s.id!] || 'Unmarked';
        row[d] = status;
        if (status === 'Present') presentCount++;
      });
      
      row['Total Present'] = presentCount;
      row['Total Days'] = totalCount;
      row['Attendance %'] = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) + '%' : '0%';
      return row;
    }).sort((a, b) => Number(a['Roll No'] || 0) - Number(b['Roll No'] || 0));
    
    exportToCSV(dataToExport, `Attendance_${exportClass}_${exportSection}_${currentMonth}`);
    setIsExportModalOpen(false);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="flex-responsive" style={{ marginBottom: "32px" }}>
        <div>
          <h1 className="page-title"><CalendarCheck size={28} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }}/> Smart Attendance System</h1>
          <p className="page-subtitle">Mark daily attendance. Auto-saves to database instantly.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {saving && <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Saving...</span>}
          {!saving && hasPendingChanges && (
            <button
              className="btn-primary"
              onClick={() => flushPendingSave()}
              style={{ padding: '8px 14px', fontSize: '0.85rem' }}
            >
              <Save size={16} /> Save Now
            </button>
          )}
          <button className="btn-secondary" onClick={() => {
            const defCls = selectedClass || uniqueClasses[0]?.className || '';
            const defSec = selectedSection || uniqueClasses.find(c => c.className === defCls)?.sections[0] || '';
            setExportClass(defCls);
            setExportSection(defSec);
            setIsExportModalOpen(true);
          }}>
            <Download size={18} /> Export Monthly Report
          </button>
        </div>
      </div>

      
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
        <div className="dashboard-grid">
          {role === 'Teacher' ? (
              <div style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', justifyContent: 'center', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', padding: '16px 24px', borderRadius: '12px', color: 'white', boxShadow: '0 4px 6px rgba(16,185,129,0.2)' }}>
                <div style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.9, marginBottom: '4px', fontWeight: 600 }}>Marking Attendance For</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{teacherFallback.class || 'No Class'} {teacherFallback.section ? `- Section ${teacherFallback.section}` : ''}</div>
              </div>
            ) : (
              <>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 600 }}>Select Class</label>
                  <select className="glass-input" style={{ width: '100%' }} value={selectedClass} onChange={handleClassChange}>
                     {uniqueClasses.map(c => <option key={c.className} value={c.className}>{c.className}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 600 }}>Section</label>
                  <select className="glass-input" style={{ width: '100%' }} value={selectedSection} onChange={e => setSelectedSection(e.target.value)}>
                     {uniqueClasses.find(c => c.className === selectedClass)?.sections.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </>
            )}
          <div>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 600 }}>Date</label>
            <input type="date" className="glass-input" style={{ width: '100%' }} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div style={{ position: 'relative' }}>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 600 }}>Search Student</label>
            <Search size={18} style={{ position: 'absolute', left: '16px', top: '42px', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              placeholder="Search name..." 
              value={searchQuery} 
              onChange={e => setSearchQuery(e.target.value)} 
              className="glass-input"
              style={{ paddingLeft: '44px', width: '100%' }} 
            />
          </div>
        </div>
      </div>

            {loading ? <Loader message="Loading attendance data..." /> : activeStudents.length === 0 ? (
        <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', marginBottom: '24px' }}>
          No students found for the selected class/section.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px', marginBottom: '24px' }}>
          {activeStudents.map(student => {
            if (!student.id) return null;
            const status = attendance[student.id] || 'Unmarked';
            
            return (
              <div key={student.id} className="glass-panel" style={{ 
                padding: '20px', 
                display: 'flex', 
                flexDirection: 'column', 
                gap: '16px',
                borderLeft: `6px solid ${status === 'Present' ? 'var(--success)' : status === 'Absent' ? 'var(--danger)' : 'var(--text-muted)'}`
              }}>
                 {/* Top row: Profile */}
                 <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <img src={student.photoUrl || `https://ui-avatars.com/api/?name=${student.firstName}+${student.lastName}&background=random&size=50`} alt={student.firstName} style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--glass-border)' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{student.firstName} {student.lastName}</div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Roll No: {student.rollNumber || '-'} | Father: {student.parentName || 'N/A'}</div>
                    </div>
                 </div>
                 
                 {/* Bottom row: Action Buttons */}
                 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    <button 
                      onClick={() => setStudentStatus(student.id, 'Unmarked')} 
                      style={{ 
                        padding: '12px 4px', 
                        borderRadius: '12px', 
                        border: `1px solid ${status === 'Unmarked' ? 'transparent' : 'var(--glass-border)'}`, 
                        background: status === 'Unmarked' ? 'var(--text-muted)' : 'var(--glass-bg)', 
                        color: status === 'Unmarked' ? 'white' : 'var(--text-color)', 
                        fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', transition: '0.2s',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px'
                      }}>
                      <Circle size={16} /> Unmarked
                    </button>
                    
                    <button 
                      onClick={() => setStudentStatus(student.id, 'Present')} 
                      style={{ 
                        padding: '12px 4px', 
                        borderRadius: '12px', 
                        border: `1px solid ${status === 'Present' ? 'transparent' : 'var(--glass-border)'}`, 
                        background: status === 'Present' ? 'var(--success)' : 'var(--glass-bg)', 
                        color: status === 'Present' ? 'white' : 'var(--success)', 
                        fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', transition: '0.2s',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px'
                      }}>
                      <CheckCircle size={16} /> Present
                    </button>
                    
                    <button 
                      onClick={() => setStudentStatus(student.id, 'Absent')} 
                      style={{ 
                        padding: '12px 4px', 
                        borderRadius: '12px', 
                        border: `1px solid ${status === 'Absent' ? 'transparent' : 'var(--glass-border)'}`, 
                        background: status === 'Absent' ? 'var(--danger)' : 'var(--glass-bg)', 
                        color: status === 'Absent' ? 'white' : 'var(--danger)', 
                        fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', transition: '0.2s',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px'
                      }}>
                      <XCircle size={16} /> Absent
                    </button>
                 </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="glass-panel" style={{ padding: '24px', borderTop: '4px solid var(--primary)' }}>
        <h3 style={{ margin: '0 0 20px 0', color: 'var(--text-main)', fontSize: '1.2rem' }}>Attendance Summary</h3>
        <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
          <div style={{ background: 'rgba(99, 102, 241, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(99,102,241,0.2)' }}>
            <div style={{ fontSize: '0.85rem', color: '#6366f1', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Total Students</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: '#6366f1' }}>{activeStudents.length}</div>
          </div>
          <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(16,185,129,0.2)' }}>
            <div style={{ fontSize: '0.85rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Present</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: '#10b981' }}>{presentCount}</div>
          </div>
          <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(239,68,68,0.2)' }}>
            <div style={{ fontSize: '0.85rem', color: '#ef4444', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Absent</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: '#ef4444' }}>{absentCount}</div>
          </div>
          <div style={{ background: 'rgba(107, 114, 128, 0.08)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(107,114,128,0.2)' }}>
            <div style={{ fontSize: '0.85rem', color: '#6b7280', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Unmarked</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: '#6b7280' }}>{unmarkedCount}</div>
          </div>
        </div>
        
        <button className="btn-primary" style={{ padding: '16px', width: '100%', justifyContent: 'center', fontSize: '1.1rem' }} onClick={() => saveAttendanceToDB(attendance)} disabled={saving}>
          <Save size={20} /> {saving ? 'Saving...' : 'Submit & Save Attendance'}
        </button>
      </div>

      <Modal isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)} title="Export Monthly Attendance Report">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600 }}>Class</label>
            <select
              className="glass-input"
              value={exportClass}
              onChange={e => {
                const cls = e.target.value;
                setExportClass(cls);
                const matched = uniqueClasses.find(c => c.className === cls);
                setExportSection(matched?.sections[0] || '');
              }}
            >
              <option value="">-- Select Class --</option>
              {uniqueClasses.map(c => (
                <option key={c.className} value={c.className}>{c.className}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600 }}>Section</label>
            <select className="glass-input" value={exportSection} onChange={e => setExportSection(e.target.value)}>
              <option value="">-- Select Section --</option>
              {(uniqueClasses.find(c => c.className === exportClass)?.sections || []).map(sec => (
                <option key={sec} value={sec}>{sec}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600 }}>Month</label>
            <input type="month" className="glass-input" value={exportMonth} onChange={e => setExportMonth(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '8px' }}>
            <button type="button" className="btn-secondary" onClick={() => setIsExportModalOpen(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={handleExportMonthly}>
              <Download size={16} /> Export CSV
            </button>
          </div>
        </div>
      </Modal>
    </motion.div>

  );
};

export default Attendance;




