import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  getTimetable,
  assignPeriod,
  removePeriod,
  deleteAndShiftTimetablePeriod,
  renameTimetableDayBatch,
  getTimetableStructure,
  saveTimetableStructure,
  getAllTimetables,
  getAllTimetableStructures,
  doesEntryMatchTeacher,
  formatLectureLabel,
  DEFAULT_TIMETABLE_DAYS,
  DEFAULT_LECTURE_SLOTS,
  type TimetableEntry,
  type TimetableStructure,
} from '../services/timetableService';
import { getClasses, type ClassData } from '../services/classService';
import { getStudentById } from '../services/studentService';
import { getSchoolSettings } from '../services/settingsService';
import { getStaff, type StaffData } from '../services/staffService';
import { getStoredAuthUser } from '../services/authService';
import TeacherLectureModal from '../components/TeacherLectureModal';
import toast from 'react-hot-toast';
import { Plus, Clock, Printer } from 'lucide-react';
import Modal from '../components/Modal';
import './Timetable.css';

const Timetable: React.FC = () => {
  const authUser = getStoredAuthUser(true);
  const role = authUser.role || '';
  const isAdmin = ['Admin', 'Principal', 'Manager', 'Super Admin'].includes(role);
    const [schoolName, setSchoolName] = useState('School ERP');
  useEffect(() => {
    getSchoolSettings().then(s => {
      if(s && s.schoolName) setSchoolName(s.schoolName);
    });
  }, []);
  const [classFilter, setClassFilter] = useState('');
  const [timetable, setTimetable] = useState<TimetableEntry[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [staffList, setStaffList] = useState<StaffData[]>([]);
  const [isCustomTeacher, setIsCustomTeacher] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showMyLecturesModal, setShowMyLecturesModal] = useState(false);
  const [allTimetables, setAllTimetables] = useState<TimetableEntry[]>([]);
  const [allStructures, setAllStructures] = useState<Record<string, TimetableStructure>>({});

  const [assignment, setAssignment] = useState({
    day: '',
    periodIndex: 0,
    subject: '',
    teacher: '',
    teacherId: ''
  });
  const [editingEntryExists, setEditingEntryExists] = useState(false);
  const [isSavingTimetable, setIsSavingTimetable] = useState(false);

  const [days, setDays] = useState<{ name: string, isHoliday: boolean }[]>(DEFAULT_TIMETABLE_DAYS);
  const [periods, setPeriods] = useState<{ name: string, isBreak: boolean }[]>(DEFAULT_LECTURE_SLOTS);

  // Structure Edit Modals State
  const [editPeriodModalOpen, setEditPeriodModalOpen] = useState(false);
  const [editDayModalOpen, setEditDayModalOpen] = useState(false);
  const [editingPeriodIndex, setEditingPeriodIndex] = useState<number | null>(null);
  const [editingDayIndex, setEditingDayIndex] = useState<number | null>(null);
  const [periodFormData, setPeriodFormData] = useState({ name: '', isBreak: false });
  const [dayFormData, setDayFormData] = useState({ name: '', isHoliday: false });
  const timetableReqRef = useRef(0);

  const fetchTimetableAndStructure = async (cid: string) => {
    if (!cid) return;
    const reqId = ++timetableReqRef.current;
    try {
      const [data, structure] = await Promise.all([
        getTimetable(cid),
        getTimetableStructure(cid)
      ]);
      if (reqId !== timetableReqRef.current) return;
      setTimetable(data);
      if (structure) {
        // Map string days to object for backward compatibility
        const mappedDays = structure.days.map((d: any) =>
          typeof d === 'string' ? { name: d, isHoliday: false } : d
        );
        setDays(mappedDays);
        setPeriods(structure.periods);
      } else {
        // Defaults
        setDays(DEFAULT_TIMETABLE_DAYS);
        setPeriods(DEFAULT_LECTURE_SLOTS);
      }
    } catch (error) {
      if (reqId === timetableReqRef.current) console.error("Error fetching timetable data", error);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const initData = async () => {
      try {
        const [classData, staffData] = await Promise.all([
          getClasses(),
          isAdmin ? getStaff() : Promise.resolve([] as StaffData[]),
        ]);
        if (!isMounted) return;
        setClasses(classData);
        setStaffList(staffData.filter(s => s.status === 'Active'));
        if (role === 'Teacher') {
          Promise.all([getAllTimetables(), getAllTimetableStructures()]).then(([tt, st]) => {
            if (!isMounted) return;
            setAllTimetables(tt);
            setAllStructures(st);
          }).catch(() => {});
        }
        if (role === 'Student' && authUser.id) {
          const studentInfo = await getStudentById(authUser.id);
          if (!isMounted) return;
          if (studentInfo) {
            let effectiveClasses = classData;
            if (studentInfo.session && (!studentInfo.classId || !classData.some(c => c.id === studentInfo.classId || c.className === studentInfo.classId))) {
              effectiveClasses = await getClasses(studentInfo.session).catch(() => classData);
              if (!isMounted) return;
              if (effectiveClasses.length > 0) setClasses(effectiveClasses);
            }
            const matchedClass = effectiveClasses.find(c => c.id === studentInfo.classId || c.className === studentInfo.classId);
            if (matchedClass?.id) {
              setClassFilter(matchedClass.id);
              fetchTimetableAndStructure(matchedClass.id);
            }
            return;
          }
        }
        if (classData.length > 0) {
          let defaultClass = classData[0].id || '';
          if (role === 'Teacher') {
            const myClassByMapping = classData.find(c => c.classTeacher === authUser.name);
            const assignedClassDoc = authUser.assignedClass
              ? classData.find(c => c.className === authUser.assignedClass || c.id === authUser.assignedClass)
              : undefined;
            defaultClass = assignedClassDoc?.id || myClassByMapping?.id || '';
          }
          if (defaultClass && isMounted) {
            setClassFilter(defaultClass);
            fetchTimetableAndStructure(defaultClass);
          }
        }
      } catch (error) {
        if (isMounted) console.error("Error fetching classes", error);
      }
    };
    initData();
    return () => { isMounted = false; };
  }, []);

  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setClassFilter(val);
    fetchTimetableAndStructure(val);
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || isSavingTimetable) return;
    setIsSavingTimetable(true);
    try {
      const targetPeriodIdx = Number(assignment.periodIndex);
      if (assignment.teacher.trim() || assignment.teacherId) {
        const [everyoneTimetables, allStructs] = await Promise.all([
          getAllTimetables().catch(() => [] as TimetableEntry[]),
          getAllTimetableStructures().catch(() => ({} as Record<string, TimetableStructure>))
        ]);
        const clash = everyoneTimetables.find(t => {
          if (t.classId === classFilter) return false;
          if (t.day?.toLowerCase() !== assignment.day.toLowerCase()) return false;
          if (Number(t.periodIndex) !== targetPeriodIdx) return false;
          if (!doesEntryMatchTeacher(t, assignment.teacher.trim(), assignment.teacherId || undefined)) return false;

          // Ignore inactive / deleted / past-session classes
          const clashCls = classes.find(c => c.id === t.classId);
          if (!clashCls) return false;

          // Ignore if that class has marked that day Holiday or that slot Break
          const st = allStructs[t.classId];
          if (st?.days) {
            const dObj = st.days.find((d: any) => (typeof d === 'string' ? d : d?.name)?.toLowerCase() === (t.day || '').toLowerCase());
            if (dObj && typeof dObj === 'object' && dObj.isHoliday) return false;
          }
          const slots = st?.periods || DEFAULT_LECTURE_SLOTS;
          if (slots[targetPeriodIdx]?.isBreak) return false;

          return true;
        });
        if (clash) {
          const clashCls = classes.find(c => c.id === clash.classId);
          const clashLabel = clashCls ? `${clashCls.className}${clashCls.sections?.length ? ` (${clashCls.sections.join(', ')})` : ''}` : clash.classId;
          const proceed = window.confirm(
            `Schedule Conflict: "${assignment.teacher}" is already assigned to "${clashLabel}" (${clash.subject}) for Lecture ${targetPeriodIdx + 1} on ${assignment.day}.\n\nAssign here anyway?`
          );
          if (!proceed) {
            setIsSavingTimetable(false);
            return;
          }
        }
      }
      await assignPeriod({
        classId: classFilter,
        ...assignment,
        periodIndex: targetPeriodIdx
      });
      setIsModalOpen(false);
      toast.success('Lecture assigned');
      fetchTimetableAndStructure(classFilter);
    } catch (error) {
      console.error("Error assigning period", error);
      toast.error('Failed to assign lecture. Please try again.');
    } finally {
      setIsSavingTimetable(false);
    }
  };

  const handleClearPeriod = async () => {
    if (!isAdmin || isSavingTimetable) return;
    setIsSavingTimetable(true);
    try {
      await removePeriod(classFilter, assignment.day, assignment.periodIndex);
      setIsModalOpen(false);
      toast.success('Lecture cleared');
      fetchTimetableAndStructure(classFilter);
    } catch (error) {
      console.error("Error clearing period", error);
      toast.error('Failed to clear lecture. Please try again.');
    } finally {
      setIsSavingTimetable(false);
    }
  };

  const saveStructure = async (newDays: { name: string, isHoliday: boolean }[], newPeriods: { name: string, isBreak: boolean }[]): Promise<boolean> => {
    try {
      await saveTimetableStructure(classFilter, { days: newDays, periods: newPeriods });
      return true;
    } catch (error) {
      console.error("Error saving structure", error);
      toast.error('Failed to save timetable structure. Please try again.');
      return false;
    }
  };

  // --- Lecture Management ---
  const handleAddPeriod = () => {
    if (!isAdmin) return;
    setEditingPeriodIndex(null);
    setPeriodFormData({ name: `Lecture ${periods.length + 1}`, isBreak: false });
    setEditPeriodModalOpen(true);
  };

  const handleEditPeriod = (index: number) => {
    if (!isAdmin) return;
    setEditingPeriodIndex(index);
    setPeriodFormData(periods[index]);
    setEditPeriodModalOpen(true);
  };

  const handleSavePeriod = async (e: React.FormEvent) => {
    if (!isAdmin) return;
    e.preventDefault();
    if (isSavingTimetable) return;
    const newPeriods = [...periods];
    if (editingPeriodIndex !== null) {
      newPeriods[editingPeriodIndex] = periodFormData;
    } else {
      newPeriods.push(periodFormData);
    }
    setIsSavingTimetable(true);
    try {
      const ok = await saveStructure(days, newPeriods);
      if (ok) {
        setPeriods(newPeriods);
        setEditPeriodModalOpen(false);
      }
    } finally {
      setIsSavingTimetable(false);
    }
  };

  const handleDeletePeriod = async () => {
    if (!isAdmin) return;
    if (editingPeriodIndex === null || isSavingTimetable) return;
    if (window.confirm("Delete this lecture? Assigned classes in this lecture slot will be removed and later slots shifted.")) {
      const targetIdx = editingPeriodIndex;
      const newPeriods = periods.filter((_, i) => i !== targetIdx);
      setIsSavingTimetable(true);
      try {
        const ok = await saveStructure(days, newPeriods);
        if (ok) {
          await deleteAndShiftTimetablePeriod(classFilter, targetIdx);
          setPeriods(newPeriods);
          setEditPeriodModalOpen(false);
          fetchTimetableAndStructure(classFilter);
        }
      } finally {
        setIsSavingTimetable(false);
      }
    }
  };

  // --- Day Management ---
  const handleAddDay = () => {
    if (!isAdmin) return;
    setEditingDayIndex(null);
    setDayFormData({ name: 'New Day', isHoliday: false });
    setEditDayModalOpen(true);
  };

  const handleEditDay = (index: number) => {
    if (!isAdmin) return;
    setEditingDayIndex(index);
    setDayFormData(days[index]);
    setEditDayModalOpen(true);
  };

  const handleSaveDay = async (e: React.FormEvent) => {
    if (!isAdmin) return;
    e.preventDefault();
    if (isSavingTimetable) return;
    const cleanName = dayFormData.name.trim();
    if (!cleanName) {
      toast.error('Please enter a day name.');
      return;
    }
    if (days.some((d, idx) => idx !== editingDayIndex && d.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      toast.error(`Day "${cleanName}" already exists.`);
      return;
    }
    const oldDayName = editingDayIndex !== null ? days[editingDayIndex]?.name : '';
    const updatedDay = { ...dayFormData, name: cleanName };
    const newDays = [...days];
    if (editingDayIndex !== null) {
      newDays[editingDayIndex] = updatedDay;
    } else {
      newDays.push(updatedDay);
    }
    setIsSavingTimetable(true);
    try {
      const ok = await saveStructure(newDays, periods);
      if (ok) {
        if (oldDayName && oldDayName !== cleanName) {
          await renameTimetableDayBatch(classFilter, oldDayName, cleanName);
          fetchTimetableAndStructure(classFilter);
        }
        setDays(newDays);
        setEditDayModalOpen(false);
      }
    } finally {
      setIsSavingTimetable(false);
    }
  };

  const handleDeleteDay = async () => {
    if (!isAdmin) return;
    if (editingDayIndex === null || isSavingTimetable) return;
    if (window.confirm("Delete this day? Assignments for this day will also be removed.")) {
      const deletedDayName = days[editingDayIndex]?.name;
      const newDays = days.filter((_, i) => i !== editingDayIndex);
      setIsSavingTimetable(true);
      try {
        const ok = await saveStructure(newDays, periods);
        if (ok) {
          if (deletedDayName) {
            const orphaned = timetable.filter(t => t.day === deletedDayName);
            await Promise.all(orphaned.map(t => removePeriod(classFilter, t.day, t.periodIndex)));
          }
          setDays(newDays);
          setEditDayModalOpen(false);
          fetchTimetableAndStructure(classFilter);
        }
      } finally {
        setIsSavingTimetable(false);
      }
    }
  };

  const handleCellClick = (day: string, periodIndex: number, existingEntry: TimetableEntry | undefined) => {
    if (!isAdmin) return;
    const matchedStaff = existingEntry
      ? staffList.find(s => (existingEntry.teacherId && s.id === existingEntry.teacherId) || s.name.toLowerCase() === (existingEntry.teacher || '').trim().toLowerCase())
      : undefined;
    setIsCustomTeacher(Boolean(existingEntry && !matchedStaff && existingEntry.teacher));
    setAssignment({
      day,
      periodIndex,
      subject: existingEntry ? existingEntry.subject : '',
      teacher: existingEntry ? existingEntry.teacher : '',
      teacherId: matchedStaff?.id || existingEntry?.teacherId || ''
    });
    setEditingEntryExists(!!existingEntry);
    setIsModalOpen(true);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="timetable-print-wrapper">
              {!showMyLecturesModal && <style dangerouslySetInnerHTML={{
          __html: `
          @media print {
            @page { size: landscape; margin: 5mm; }
            html, body {
               height: 100vh !important;
               width: 100vw !important;
               overflow: hidden !important;
               margin: 0 !important;
               padding: 0 !important;
               background: white !important;
            }
            .timetable-print-wrapper {
               position: absolute !important;
               left: 0 !important;
               top: 0 !important;
               width: 100vw !important;
               height: 100vh !important;
               background: white !important;
               padding: 5mm !important;
               box-sizing: border-box !important;
               display: flex !important;
               flex-direction: column !important;
               overflow: hidden !important;
               z-index: 9999 !important;
            }
            .timetable-print-wrapper, .timetable-print-wrapper * {
               visibility: visible !important;
            }
            .no-print, .no-print * {
               display: none !important;
               visibility: hidden !important;
               height: 0 !important;
               opacity: 0 !important;
            }
            .print-only {
               display: block !important;
            }
            /* Only target the specific wrapper for the grid */
            .print-grid-wrapper {
               flex: 1 !important;
               padding: 0 !important;
               margin: 0 !important;
               border: none !important;
               box-shadow: none !important;
               background: none !important;
               display: flex !important;
               flex-direction: column !important;
               overflow: hidden !important;
            }
            .timetable-grid {
               flex: 1 !important;
               grid-template-columns: 100px repeat(${periods.length}, 1fr) !important;
               grid-auto-rows: minmax(0, 1fr) !important;
               height: 100% !important;
               min-width: 0 !important;
               width: 100% !important;
               gap: 4px !important;
            }
            .timetable-cell {
               padding: 2px !important;
               display: flex !important;
               flex-direction: column !important;
               justify-content: center !important;
            }
            .holiday-cell {
                grid-column: span ${periods.length} !important;
            }
            .break-cell {
                writing-mode: horizontal-tb !important;
                transform: none !important;
                font-size: 0.8rem !important;
            }
            .timetable-add-cell, .assign-hint {
               display: none !important;
            }
            .timetable-print-wrapper * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }
          }
        `}} />}
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '32px' }}>
        <div className="no-print">
          <h1 className="page-title"><Clock size={28} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }} /> Class Timetable</h1>
          <p className="page-subtitle">Visually manage and print daily schedules for teachers and students.</p>
        </div>
        <div className="no-print" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {role === 'Teacher' && (
            <button
              className="btn-primary"
              onClick={() => setShowMyLecturesModal(true)}
            >
              <Clock size={18} /> My Lecture Timetable
            </button>
          )}
          {role !== 'Student' && (
            <button className="btn-secondary" onClick={() => window.print()}><Printer size={18} /> Print Routine</button>
          )}
        </div>
      </div>

      {role === 'Teacher' ? (
        <div className="glass-panel no-print" style={{ padding: '24px', marginBottom: '24px', background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 4px 6px rgba(245,158,11,0.2)' }}>
          <div>
            <div style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.9, marginBottom: '4px', fontWeight: 600 }}>Viewing Timetable For</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>Class {(() => {
              const matchedAssigned = authUser.assignedClass
                ? classes.find(c => c.className === authUser.assignedClass || c.id === authUser.assignedClass)
                : undefined;
              return matchedAssigned?.className || classes.find(c => c.classTeacher === authUser.name)?.className || authUser.assignedClass || 'Not Assigned';
            })()}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.9, marginBottom: '4px', fontWeight: 600 }}>Class Teacher</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{authUser.name}</div>
          </div>
        </div>
      ) : (
        <div className="glass-panel no-print" style={{ padding: '20px', marginBottom: '24px', display: 'flex', gap: '20px', alignItems: 'center' }}>
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>{role === 'Student' ? 'Your Class Timetable' : 'Select Class to View Timetable'}</label>
            <select className="glass-input" value={classFilter} onChange={handleClassChange} disabled={role === 'Student'}>
              {classes.map(c => <option key={c.id} value={c.id}>{c.className} - {c.sections?.[0] || ''}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', paddingBottom: '4px' }}>
            <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Class Teacher: <strong>{classes.find(c => c.id === classFilter)?.classTeacher || 'Not Assigned'}</strong></div>
          </div>
        </div>
      )}
      <div style={{ display: "none", width: "100%", textAlign: "center", marginBottom: "20px" }} className="print-only">
        <h1 style={{ fontSize: "2.2rem", fontWeight: "900", margin: "0 0 8px 0", color: "#1e3a8a", textTransform: "uppercase" }}>{schoolName}</h1>
        <h2 style={{ fontSize: "1.4rem", fontWeight: "bold", margin: 0, color: "#333", textTransform: "uppercase", borderBottom: "2px solid #ccc", display: "inline-block", paddingBottom: "4px" }}>Class: {(() => { const c = classes.find(cls => cls.id === classFilter); return c ? (c.className + (c.sections?.[0] ? " - " + c.sections[0] : "")) : (authUser.assignedClass || "All"); })()} - Time Table</h2>
      </div>
      <div className="glass-panel print-grid-wrapper" style={{ padding: '24px', overflowX: 'auto' }}>
        <div className="timetable-grid" style={{ display: 'grid', gridTemplateColumns: `100px repeat(${periods.length}, 1fr)${isAdmin ? ' 60px' : ''}`, gap: '8px', minWidth: '800px' }}>

          {/* Header Row */}
          <div style={{ fontWeight: 600, color: 'var(--text-muted)', padding: '12px', textAlign: 'center' }}>Day</div>
          {periods.map((p, i) => (
            <div
              key={i}
              onClick={() => isAdmin && handleEditPeriod(i)}
              className="timetable-header-cell"
              style={{ background: p.isBreak ? 'transparent' : 'rgba(99, 102, 241, 0.1)', color: p.isBreak ? 'var(--text-muted)' : 'var(--primary)', fontWeight: 600, padding: '12px', textAlign: 'center', borderRadius: '8px', cursor: isAdmin ? 'pointer' : 'default', transition: 'var(--transition)' }}
              title={isAdmin ? "Click to Edit Lecture" : undefined}
            >
              {formatLectureLabel(p.name, i)}
            </div>
          ))}
          {isAdmin && (
            <div
              onClick={handleAddPeriod}
              className="timetable-add-cell"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.3)', borderRadius: '8px', cursor: 'pointer', color: 'var(--text-muted)' }}
              title="Add Lecture"
            >
              <Plus size={20} />
            </div>
          )}

          {/* Timetable Rows */}
          {days.map((day, dIndex) => (
            <React.Fragment key={day.name}>
              <div
                className="timetable-header-cell"
                style={{ fontWeight: 600, padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: day.isHoliday ? '#fecaca' : 'white', borderRadius: '8px', border: '1px solid var(--glass-border)', boxShadow: '0 2px 4px rgba(0,0,0,0.02)', cursor: isAdmin ? 'pointer' : 'default' }}
                onClick={() => isAdmin && handleEditDay(dIndex)}
                title={isAdmin ? (day.isHoliday ? "Holiday" : "Edit Day") : undefined}
              >
                {day.name} {day.isHoliday ? '(Holiday)' : ''}
              </div>

              {day.isHoliday ? (
                <div className="glass-card holiday-cell" style={{ gridColumn: `span ${periods.length + (isAdmin ? 1 : 0)}`, padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontWeight: 700, borderRadius: '8px', border: '1px dashed #ef4444' }}>
                  DAY OFF / HOLIDAY
                </div>
              ) : (
                <>
                  {periods.map((p, i) => {
                    const entry = timetable.find(t => t.day === day.name && t.periodIndex === i);
                    return p.isBreak ? (
                      <div key={`${day.name}-break-${i}`} className="glass-card break-cell" style={{ padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', fontWeight: 700, borderRadius: '8px', border: '1px dashed #f59e0b', writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                        BREAK
                      </div>
                    ) : (
                      <div
                        key={`${day.name}-${i}`}
                        className="glass-card timetable-cell"
                        style={{ padding: '12px', textAlign: 'center', position: 'relative', border: '1px solid var(--glass-border)', cursor: isAdmin ? 'pointer' : 'default', transition: 'var(--transition)' }}
                        onClick={() => isAdmin && handleCellClick(day.name, i, entry)}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: entry ? 'var(--text-main)' : 'var(--text-muted)' }}>
                          {entry ? entry.subject : 'Free'}
                        </div>
                        {entry && <div style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 600, marginTop: '4px' }}>{entry.teacher}</div>}
                        {isAdmin && <div className="assign-hint">Assign</div>}
                      </div>
                    );
                  })}
                  {isAdmin && (
                    <div className="timetable-add-cell" style={{ background: 'transparent' }}></div>
                  )}
                </>
              )}
            </React.Fragment>
          ))}

          {/* Add Day Row */}
          {isAdmin && (
            <>
              <div
                onClick={handleAddDay}
                className="timetable-add-cell no-print"
                style={{ fontWeight: 600, padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.3)', borderRadius: '8px', cursor: 'pointer', color: 'var(--text-muted)' }}
                title="Add Day"
              >
                <Plus size={20} />
              </div>
              {periods.map((_, i) => <div key={`empty-${i}`} className="no-print"></div>)}
              <div className="no-print"></div>
            </>
          )}
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={`Assign Lecture: ${assignment.day} - ${formatLectureLabel(periods[assignment.periodIndex]?.name || '', assignment.periodIndex)}`}>
        <form onSubmit={handleAssign} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Subject</label>
            <select required className="glass-input" value={assignment.subject} onChange={e => setAssignment({ ...assignment, subject: e.target.value })}>
              <option value="">-- Select Subject --</option>
              {(() => {
                const rawSubs = classes.find(c => c.id === classFilter)?.subjects as any;
                const subsList: string[] = Array.isArray(rawSubs)
                  ? rawSubs
                  : typeof rawSubs === 'string'
                    ? rawSubs.split(',').map((s: string) => s.trim()).filter(Boolean)
                    : [];
                return subsList.map(s => <option key={s} value={s}>{s}</option>);
              })()}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Assign Teacher</label>
            <select
              className="glass-input"
              value={isCustomTeacher ? '__CUSTOM__' : (assignment.teacherId || (staffList.find(s => s.name === assignment.teacher)?.id || ''))}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__CUSTOM__') {
                  setIsCustomTeacher(true);
                  setAssignment({ ...assignment, teacherId: '', teacher: '' });
                } else {
                  setIsCustomTeacher(false);
                  const chosen = staffList.find(s => s.id === val);
                  setAssignment({ ...assignment, teacherId: chosen?.id || '', teacher: chosen?.name || '' });
                }
              }}
              required={!isCustomTeacher}
            >
              <option value="">-- Select Teacher --</option>
              {staffList.map(s => (
                <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
              ))}
              <option value="__CUSTOM__">+ Enter Custom Name / Initials...</option>
            </select>
            {isCustomTeacher && (
              <input
                required
                type="text"
                className="glass-input"
                style={{ marginTop: '8px', marginBottom: 0 }}
                value={assignment.teacher}
                onChange={e => setAssignment({ ...assignment, teacher: e.target.value, teacherId: '' })}
                placeholder="e.g. Mohd Arif or S.M."
              />
            )}
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px', justifyContent: 'space-between' }}>
            {editingEntryExists ? (
              <button type="button" disabled={isSavingTimetable} className="btn-secondary" style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={handleClearPeriod}>Clear Lecture</button>
            ) : <div></div>}
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
              <button type="submit" disabled={isSavingTimetable} className="btn-primary">{isSavingTimetable ? 'Saving...' : 'Save Lecture'}</button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Lecture Modal */}
      <Modal isOpen={editPeriodModalOpen} onClose={() => setEditPeriodModalOpen(false)} title={editingPeriodIndex !== null ? "Edit Lecture" : "Add Lecture"}>
        <form onSubmit={handleSavePeriod} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Lecture Name &amp; Time</label>
            <input required type="text" className="glass-input" value={periodFormData.name} onChange={e => setPeriodFormData({ ...periodFormData, name: e.target.value })} placeholder="e.g. Lecture 1 (08:00)" />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" id="isBreak" checked={periodFormData.isBreak} onChange={e => setPeriodFormData({ ...periodFormData, isBreak: e.target.checked })} />
            <label htmlFor="isBreak">This is a Break slot (No lectures allowed)</label>
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px', justifyContent: 'space-between' }}>
            {editingPeriodIndex !== null ? (
              <button type="button" disabled={isSavingTimetable} className="btn-secondary" style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={handleDeletePeriod}>Delete Lecture</button>
            ) : <div></div>}
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="button" className="btn-secondary" onClick={() => setEditPeriodModalOpen(false)}>Cancel</button>
              <button type="submit" disabled={isSavingTimetable} className="btn-primary">{isSavingTimetable ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Day Modal */}
      <Modal isOpen={editDayModalOpen} onClose={() => setEditDayModalOpen(false)} title={editingDayIndex !== null ? "Edit Day" : "Add Day"}>
        <form onSubmit={handleSaveDay} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px' }}>Day Name</label>
            <input required type="text" className="glass-input" value={dayFormData.name} onChange={e => setDayFormData({ ...dayFormData, name: e.target.value })} placeholder="e.g. Sunday" />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" id="isHoliday" checked={dayFormData.isHoliday} onChange={e => setDayFormData({ ...dayFormData, isHoliday: e.target.checked })} />
            <label htmlFor="isHoliday">This is a Holiday / Off-Day</label>
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px', justifyContent: 'space-between' }}>
            {editingDayIndex !== null ? (
              <button type="button" disabled={isSavingTimetable} className="btn-secondary" style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }} onClick={handleDeleteDay}>Delete Day</button>
            ) : <div></div>}
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="button" className="btn-secondary" onClick={() => setEditDayModalOpen(false)}>Cancel</button>
              <button type="submit" disabled={isSavingTimetable} className="btn-primary">{isSavingTimetable ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </form>
      </Modal>

      {role === 'Teacher' && (
        <TeacherLectureModal
          isOpen={showMyLecturesModal}
          onClose={() => setShowMyLecturesModal(false)}
          teacherName={authUser.name || 'Teacher'}
          teacherId={authUser.id}
          classes={classes}
          timetables={allTimetables}
          structures={allStructures}
          schoolName={schoolName}
        />
      )}
    </motion.div>
  );
};

export default Timetable;


