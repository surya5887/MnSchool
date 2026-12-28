import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, ArrowLeft, Save, CheckCircle, Award, FileOutput, Printer, ShieldAlert, User, Calendar, FileSignature, Plus, Trash2, Search } from 'lucide-react';
import { getStudents, type StudentData } from '../services/studentService';
import { getClasses, type ClassData } from '../services/classService';
import { getExamMarksByStudent, batchSaveExamMarks, saveExamSchedule, deleteExamSchedule, getExamSchedulesByClass, saveQuestionPaper, getAllQuestionPapers, deleteQuestionPaper, type ExamMarkData, type ExamScheduleData, type QuestionPaperData } from '../services/examService';
import { resolveActiveSession } from '../services/settingsService';
import { resolveClassSubjects, findStudentClass } from '../utils/subjectUtils';
import ReportCardPrintView from '../components/ReportCardPrintView';
import DocumentBuilder from '../components/DocumentBuilder';
import TransferCertificatePrintView from '../components/TransferCertificatePrintView';
import CharacterCertificatePrintView from '../components/CharacterCertificatePrintView';
import BirthCertificatePrintView from '../components/BirthCertificatePrintView';
import DateSheetPrintView from '../components/DateSheetPrintView';
import MasterScheduleConfig from '../components/MasterScheduleConfig';
import QuestionPaperPrintView from '../components/QuestionPaperPrintView';
import Loader from '../components/Loader';
import LivePaperBuilder from '../components/LivePaperBuilder';
import { getStoredAuthUser } from '../services/authService';

const Examination: React.FC = () => {
  const authUser = getStoredAuthUser(true);
  const role = authUser.role || '';
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [students, setStudents] = useState<StudentData[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Tabs
  const [activeTab, setActiveTab] = useState<'reports' | 'certificates' | 'schedules' | 'papers' | 'doc_builder'>('reports');

  // Main Page Filters
  const [classFilter, setClassFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  
  const [activeSections, setActiveSections] = useState<string[]>([]);
  const [activeSubjects, setActiveSubjects] = useState<string[]>([]);
  const [filteredStudents, setFilteredStudents] = useState<StudentData[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [includeArchivedCerts, setIncludeArchivedCerts] = useState(false);
  const [archivedStudents, setArchivedStudents] = useState<StudentData[]>([]);
  
  // Navigation State
  const [view, setView] = useState<'main' | 'marks_config' | 'report_config' | 'bulk_report_config' | 'tc_config' | 'cc_config' | 'bc_config' | 'schedule_config' | 'master_schedule_config' | 'paper_config'>('main');
  const [selectedStudent, setSelectedStudent] = useState<StudentData | null>(null);

  // Common Config State
  const [examType, setExamType] = useState('Half Yearly Exam');
  const [maxMarks] = useState(100);
  const [marksMap, setMarksMap] = useState<Record<string, { theory: number; practical: number }>>({});
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const [showPrintView, setShowPrintView] = useState(false);

  // Advanced States
  const [scheduleData, setScheduleData] = useState<ExamScheduleData | null>(null);
  const [scheduleMode, setScheduleMode] = useState<'class_wise' | 'combined'>('class_wise');
  const [scheduleTerm, setScheduleTerm] = useState('Half Yearly Exam');
  const [customScheduleTerm, setCustomScheduleTerm] = useState('');
  const [isCustomScheduleTerm, setIsCustomScheduleTerm] = useState(false);
  const [savedMasterSchedules, setSavedMasterSchedules] = useState<ExamScheduleData[]>([]);
  const [paperData, setPaperData] = useState<QuestionPaperData | null>(null);
  const [isCustomPaperClass, setIsCustomPaperClass] = useState(false);
  const [customPaperClass, setCustomPaperClass] = useState('');
  const [paperTerm, setPaperTerm] = useState('Half Yearly Exam');
  const [isCustomPaperTerm, setIsCustomPaperTerm] = useState(false);
  const [customPaperTerm, setCustomPaperTerm] = useState('');
  const [paperSubject, setPaperSubject] = useState('');
  const [isCustomPaperSubject, setIsCustomPaperSubject] = useState(false);
  const [customPaperSubject, setCustomPaperSubject] = useState('');
  const [savedAllPapers, setSavedAllPapers] = useState<QuestionPaperData[]>([]);
  const [isCustomConfigClass, setIsCustomConfigClass] = useState(false);
  const [isCustomConfigTerm, setIsCustomConfigTerm] = useState(false);
  const [isCustomConfigSubject, setIsCustomConfigSubject] = useState(false);
  const [deletingPaperId, setDeletingPaperId] = useState<string | null>(null);
  const [marksRefreshTick, setMarksRefreshTick] = useState(0);

  const scheduleTermOptions = useMemo(() => {
    const set = new Set<string>([
      'Unit Test 1',
      'Quarterly Exam',
      'Half Yearly Exam',
      'Unit Test 2',
      'Pre-Board Exam',
      'Annual Exam',
    ]);
    savedMasterSchedules.forEach(s => {
      if (s.examTerm?.trim()) set.add(s.examTerm.trim());
    });
    return Array.from(set);
  }, [savedMasterSchedules]);

  const paperTermOptions = useMemo(() => {
    const set = new Set<string>(scheduleTermOptions);
    savedAllPapers.forEach(p => {
      if (p.examTerm?.trim()) set.add(p.examTerm.trim());
    });
    return Array.from(set);
  }, [scheduleTermOptions, savedAllPapers]);

  const paperSubjectOptions = useMemo(() => {
    const defaults = ['English', 'Hindi', 'Maths', 'EVS', 'Urdu', 'GK', 'Drawing', 'Science', 'Social Studies', 'Computer'];
    const set = new Set<string>(activeSubjects.length > 0 ? activeSubjects : defaults);
    savedAllPapers.forEach(p => {
      if (p.subject?.trim()) set.add(p.subject.trim());
    });
    return Array.from(set);
  }, [activeSubjects, savedAllPapers]);

  const effectivePaperClass = (activeTab === 'papers' && isCustomPaperClass) ? customPaperClass.trim() : classFilter;
  const effectivePaperTerm = isCustomPaperTerm ? customPaperTerm.trim() : paperTerm;
  const effectivePaperSubject = isCustomPaperSubject ? customPaperSubject.trim() : (paperSubject || paperSubjectOptions[0] || 'English');

  const activeScheduleTerm = isCustomScheduleTerm ? customScheduleTerm.trim() : scheduleTerm;

  
  
  const maxTheory = Math.round(maxMarks * 0.8);
  const maxPractical = Math.round(maxMarks * 0.2);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [cls, stds] = await Promise.all([getClasses(), getStudents()]);
        setClasses(cls);
        setStudents(stds);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'schedules' && view === 'main') {
      getExamSchedulesByClass('MASTER')
        .then(list => setSavedMasterSchedules(list))
        .catch(err => console.error('Error fetching master schedules:', err));
    }
    if (activeTab === 'papers' && view === 'main') {
      getAllQuestionPapers()
        .then(list => setSavedAllPapers(list))
        .catch(err => console.error('Error fetching question papers:', err));
      getExamSchedulesByClass('MASTER')
        .then(list => setSavedMasterSchedules(list))
        .catch(() => {});
    }
    if (activeTab !== 'papers' && isCustomPaperClass) {
      setIsCustomPaperClass(false);
    }
  }, [activeTab, view]);

  useEffect(() => {
    if (activeTab === 'certificates' && includeArchivedCerts && archivedStudents.length === 0) {
      getStudents({ session: 'ALL' })
        .then(setArchivedStudents)
        .catch(err => console.error('Failed loading historical students:', err));
    }
  }, [activeTab, includeArchivedCerts]);

  // Deduplicate classes for the dropdown
  const uniqueClasses = useMemo(() => {
    const unique = new Map<string, ClassData>();
    classes.forEach(c => {
      if (!unique.has(c.className)) unique.set(c.className, c);
    });
    return Array.from(unique.values());
  }, [classes]);

  const isTeacher = role === 'Teacher';
  const teacherFallback = useMemo(() => {
    if (!isTeacher) return { class: '', section: '' };
    const myClassByMapping = classes.find(c => c.classTeacher === authUser.name);
    const isValidAssigned = authUser.assignedClass && classes.some(c => c.className === authUser.assignedClass || c.id === authUser.assignedClass);
    return {
      class: isValidAssigned ? authUser.assignedClass : (myClassByMapping?.className || authUser.assignedClass || ''),
      section: authUser.assignedSection || (myClassByMapping?.sections?.[0] || '')
    };
  }, [classes, isTeacher, authUser.name, authUser.assignedClass, authUser.assignedSection]);

  useEffect(() => {
    if (isTeacher && activeTab === 'reports' && teacherFallback.class && classFilter !== teacherFallback.class) {
      setClassFilter(teacherFallback.class);
    }
  }, [isTeacher, activeTab, teacherFallback.class]);

  useEffect(() => {
    if (classFilter) {
      const matchingClasses = classes.filter(c => c.className === classFilter);
      if (matchingClasses.length > 0) {
        const allSections = new Set<string>();
        const allSubjects = new Set<string>();
        matchingClasses.forEach(cls => {
          const secs = Array.isArray(cls.sections) ? cls.sections : (typeof cls.sections === 'string' ? [cls.sections] : []);
          secs.forEach(s => allSections.add(s));
          resolveClassSubjects(cls.subjects, []).forEach(s => allSubjects.add(s));
        });
        setActiveSections(Array.from(allSections));
        setActiveSubjects(Array.from(allSubjects));
      }
    } else {
      setActiveSections([]);
      setActiveSubjects([]);
    }
    if (isTeacher && activeTab === 'reports' && teacherFallback.section) {
      setSectionFilter(teacherFallback.section);
    } else {
      setSectionFilter('');
    }
    setPaperSubject('');
  }, [classFilter, classes, isTeacher, activeTab, teacherFallback.section]);

  useEffect(() => {
    if (activeTab === 'certificates' && includeArchivedCerts) {
      let filtered = archivedStudents;
      if (classFilter) {
        const matchingIds = classes.filter(c => c.className === classFilter).map(c => c.id);
        filtered = filtered.filter(s => matchingIds.includes(s.classId) || (s.classId && s.classId.trim().toLowerCase() === classFilter.trim().toLowerCase()));
      }
      if (sectionFilter) {
        filtered = filtered.filter(s => (s.sectionId || '').trim().toLowerCase() === sectionFilter.trim().toLowerCase());
      }
      if (studentSearch.trim()) {
        const searchLower = studentSearch.toLowerCase();
        filtered = filtered.filter(s =>
          (s.firstName?.toLowerCase().includes(searchLower)) ||
          (s.lastName?.toLowerCase().includes(searchLower)) ||
          (s.admissionNo?.toLowerCase().includes(searchLower)) ||
          (String(s.rollNumber || '').toLowerCase().includes(searchLower))
        );
      } else if (!classFilter) {
        setFilteredStudents([]);
        return;
      }
      setFilteredStudents(filtered);
      return;
    }

    if (isTeacher && activeTab === 'reports') {
      if (!teacherFallback.class) {
        setFilteredStudents([]);
        return;
      }
      const matchingIds = classes.filter(c => c.className === teacherFallback.class).map(c => c.id);
      let filtered = students.filter(s =>
        (s.status === 'Active' || !s.status) &&
        (matchingIds.includes(s.classId) || (s.classId && s.classId.trim().toLowerCase() === teacherFallback.class.trim().toLowerCase())) &&
        (!teacherFallback.section || (s.sectionId || '').trim().toLowerCase() === teacherFallback.section.trim().toLowerCase())
      );
      if (studentSearch.trim()) {
        const searchLower = studentSearch.toLowerCase();
        filtered = filtered.filter(s =>
          (s.firstName?.toLowerCase().includes(searchLower)) ||
          (s.lastName?.toLowerCase().includes(searchLower)) ||
          (s.admissionNo?.toLowerCase().includes(searchLower)) ||
          (String(s.rollNumber || '').toLowerCase().includes(searchLower))
        );
      }
      setFilteredStudents(filtered);
      return;
    }

    if (!classFilter && !studentSearch.trim()) {
      setFilteredStudents([]); 
      return;
    }
    let filtered = students;
    if (classFilter) {
      filtered = filtered.filter(s => (() => { const matchingIds = classes.filter(c => c.className === classFilter).map(c => c.id); return matchingIds.includes(s.classId) || (s.classId && s.classId.trim().toLowerCase() === classFilter.trim().toLowerCase()); })());
    }
    if (sectionFilter) {
      filtered = filtered.filter(s => (s.sectionId || '').trim().toLowerCase() === sectionFilter.trim().toLowerCase());
    }
    if (studentSearch.trim()) {
      const searchLower = studentSearch.toLowerCase();
      filtered = filtered.filter(s => 
        (s.firstName?.toLowerCase().includes(searchLower)) || 
        (s.lastName?.toLowerCase().includes(searchLower)) || 
        (s.admissionNo?.toLowerCase().includes(searchLower)) ||
        (String(s.rollNumber || '').toLowerCase().includes(searchLower))
      );
    }
    setFilteredStudents(filtered);
  }, [classFilter, sectionFilter, studentSearch, students, archivedStudents, includeArchivedCerts, activeTab, classes, isTeacher, teacherFallback]);

  useEffect(() => {
    let cancelled = false;
    if ((view === 'marks_config' || view === 'report_config') && selectedStudent?.id && examType) {
      setMarksMap({});
      const fetchMarks = async () => {
        try {
          const activeSession = (await resolveActiveSession()) || selectedStudent.session || '';
          const allowUntagged = !(selectedStudent.sessionHistory && selectedStudent.sessionHistory.length > 0);
          const allStudentMarks = await getExamMarksByStudent(selectedStudent.id!);
          if (cancelled) return;
          const studentMarks = allStudentMarks.filter(
            m =>
              m.examTerm === examType &&
              (!activeSession || m.session === activeSession || (!m.session && allowUntagged))
          );
          const newMap: Record<string, { theory: number; practical: number }> = {};
          studentMarks.forEach(m => {
            newMap[m.subject] = { theory: m.theoryMarks, practical: m.practicalMarks };
          });
          setMarksMap(newMap);
        } catch (err) {
          if (!cancelled) {
            console.error('Error fetching student marks:', err);
            setMarksMap({});
          }
        }
      };
      fetchMarks();
    }
    return () => { cancelled = true; };
  }, [view, selectedStudent, examType, marksRefreshTick]);

  const handleMarkChange = (subject: string, type: 'theory' | 'practical', value: string) => {
    let numVal = value.trim() === '' ? 0 : parseFloat(value);
    if (isNaN(numVal)) numVal = 0;
    if (type === 'theory' && numVal > maxTheory) numVal = maxTheory;
    if (type === 'practical' && numVal > maxPractical) numVal = maxPractical;
    if (numVal < 0) numVal = 0;
    numVal = Math.round(numVal * 100) / 100;

    setMarksMap(prev => ({
      ...prev,
      [subject]: {
        ...(prev[subject] || { theory: 0, practical: 0 }),
        [type]: numVal
      }
    }));
  };

  const updatePaperIdentity = (patch: Partial<QuestionPaperData>) => {
    setPaperData(prev => {
      if (!prev) return null;
      const changed =
        (patch.classId !== undefined && patch.classId !== prev.classId) ||
        (patch.examTerm !== undefined && patch.examTerm !== prev.examTerm) ||
        (patch.subject !== undefined && patch.subject !== prev.subject) ||
        (patch.sectionId !== undefined && patch.sectionId !== prev.sectionId);
      const next: QuestionPaperData = { ...prev, ...patch };
      if (changed) delete next.id;
      return next;
    });
  };

  const loadClassScheduleForTerm = async (targetClass: string, targetTerm: string) => {
    if (!targetClass || !targetTerm) return;
    try {
      const existing = await getExamSchedulesByClass(targetClass);
      const termSched = existing.find(
        s => (s.examTerm || '').trim().toLowerCase() === targetTerm.trim().toLowerCase()
      );
      if (termSched) {
        setScheduleData(termSched);
      } else {
        setScheduleData({
          classId: targetClass,
          examTerm: targetTerm,
          schedule: activeSubjects.map(s => ({ subject: s, date: '', startTime: '09:00 AM', endTime: '12:00 PM' })),
        });
      }
    } catch (err) {
      console.error('Error loading class schedule:', err);
      toast.error('Failed to load schedule for this term.');
    }
  };

  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (activeTab === 'papers' && val === '__CUSTOM__') {
      setIsCustomPaperClass(true);
      setCustomPaperClass('');
    } else {
      setIsCustomPaperClass(false);
      setClassFilter(val);
    }
  };

  const openPaperInConfig = (paper: QuestionPaperData) => {
    setIsCustomConfigClass(Boolean(paper.classId) && !uniqueClasses.some(c => c.className === paper.classId));
    setIsCustomConfigTerm(Boolean(paper.examTerm) && !paperTermOptions.includes(paper.examTerm));
    setIsCustomConfigSubject(Boolean(paper.subject) && !paperSubjectOptions.includes(paper.subject));
    setPaperData(JSON.parse(JSON.stringify(paper)));
    setView('paper_config');
  };

  const calculateGrade = (total: number) => {
    const percent = (total / maxMarks) * 100;
    if (percent >= 91) return 'A1';
    if (percent >= 81) return 'A2';
    if (percent >= 71) return 'B1';
    if (percent >= 61) return 'B2';
    if (percent >= 51) return 'C1';
    if (percent >= 41) return 'C2';
    if (percent >= 33) return 'D';
    return 'E';
  };

  const handleSaveStudentMarks = async () => {
    if (!selectedStudent) return;
    setIsSaving(true);
    try {
      const activeSession = (await resolveActiveSession()) || selectedStudent.session || '';
      const marksToSave: ExamMarkData[] = Object.keys(marksMap).map(subject => {
        const marks = marksMap[subject];
        return {
          studentId: selectedStudent.id!,
          examTerm: examType,
          subject,
          theoryMarks: marks.theory || 0,
          practicalMarks: marks.practical || 0,
          ...(activeSession ? { session: activeSession } : {})
        };
      });
      await batchSaveExamMarks(marksToSave, undefined, activeSession || undefined);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      toast.success(`${examType} marks saved!`);
      if (view === 'marks_config') setView('main');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save marks');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrintReportCard = () => {
    setShowPrintView(true);
  };

  const resolvedSelectedClassName =
    classFilter ||
    (selectedStudent
      ? classes.find(c => c.id === selectedStudent.classId || c.className === selectedStudent.classId)?.className ||
        selectedStudent.classId ||
        ''
      : '');

  // --- PRINT VIEWS ---
  if (showPrintView) {
    if (view === 'report_config' && selectedStudent) {
      return <ReportCardPrintView students={[selectedStudent]} classes={classes} className={resolvedSelectedClassName} maxMarks={maxMarks} onClose={() => { setShowPrintView(false); setMarksRefreshTick(t => t + 1); }} />;
    }
    if (view === 'bulk_report_config') {
      return <ReportCardPrintView students={filteredStudents} classes={classes} className={classFilter} maxMarks={maxMarks} onClose={() => { setShowPrintView(false); setMarksRefreshTick(t => t + 1); }} />;
    }
    if (view === 'tc_config' && selectedStudent) return <TransferCertificatePrintView student={selectedStudent} className={resolvedSelectedClassName} classes={classes} onClose={() => {setShowPrintView(false); setView('main');}} />;
    if (view === 'cc_config' && selectedStudent) return <CharacterCertificatePrintView student={selectedStudent} className={resolvedSelectedClassName} onClose={() => {setShowPrintView(false); setView('main');}} />;
    if (view === 'bc_config' && selectedStudent) return <BirthCertificatePrintView student={selectedStudent} className={resolvedSelectedClassName} onClose={() => {setShowPrintView(false); setView('main');}} />;
    if ((view === 'schedule_config' || view === 'master_schedule_config') && scheduleData) return <DateSheetPrintView scheduleData={scheduleData} onClose={() => setShowPrintView(false)} />;
    if (view === 'paper_config' && paperData) return <QuestionPaperPrintView paperData={paperData} onClose={() => setShowPrintView(false)} />;
  }

  // --- SUB-VIEWS ---
  if (view === 'bulk_report_config') {
    return (
      <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <button className="btn-secondary" style={{ padding: '8px 12px' }} onClick={() => setView('main')}>
            <ArrowLeft size={20} /> Back
          </button>
          <div>
            <h2 style={{ margin: 0 }}>Generate Bulk Report Cards</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Class: {classFilter} {sectionFilter} ({filteredStudents.length} students)</p>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
            Opens combined Half Yearly &amp; Annual Report Cards for all <strong>{filteredStudents.length}</strong> listed student(s). You can also edit or fill any marks directly before printing.
          </p>
          {role !== 'Teacher' && (
            <button className="btn-primary" style={{ padding: '16px 32px', fontSize: '1.2rem' }} onClick={handlePrintReportCard}>
              <Printer size={24} /> Preview All {filteredStudents.length} Report Cards
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  if (view === 'report_config' && selectedStudent) {
    const matchedStudentClass = findStudentClass(selectedStudent, classes, resolvedSelectedClassName);
    const displaySubjects = resolveClassSubjects(
      matchedStudentClass?.subjects,
      activeSubjects.length > 0 ? activeSubjects : undefined
    );
    return (
      <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <button className="btn-secondary" style={{ padding: '8px 12px' }} onClick={() => setView('main')}>
            <ArrowLeft size={20} /> Back
          </button>
          <div>
            <h2 style={{ margin: 0 }}>Generate Report Card: {selectedStudent.firstName} {selectedStudent.lastName}</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>Class: {resolvedSelectedClassName || classFilter} {sectionFilter || selectedStudent.sectionId || ''}</p>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: 1, minWidth: '200px', maxWidth: '300px' }}>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Select Term for Marks Entry</label>
              <select className="glass-input" value={examType} onChange={e => setExamType(e.target.value)}>
                <option value="Half Yearly Exam">Half Yearly Exam</option>
                <option value="Annual Exam">Annual Exam</option>
              </select>
            </div>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end' }}>
              {role !== 'Teacher' && (
                <button className="btn-primary" style={{ padding: '12px 32px', fontSize: '1.1rem' }} onClick={handlePrintReportCard}>
                  <Printer size={20} style={{ marginRight: '8px' }} /> Preview Full Report Card
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 24px 0' }}>Enter Marks for {examType}</h3>
          
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '16px', marginBottom: '16px', color: 'var(--text-muted)', fontWeight: 600, padding: '0 16px' }}>
              <div>Subject</div>
              <div>Periodic Test (Max 20)</div>
              <div>Term Marks (Max 80)</div>
              <div>Total & Grade</div>
            </div>
            {displaySubjects.map(subj => {
              const theory = marksMap[subj]?.theory || 0;
              const prac = marksMap[subj]?.practical || 0;
              const total = theory + prac;
              const grade = calculateGrade(total);
              return (
                <div key={subj} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '16px', alignItems: 'center', background: 'var(--bg-color)', padding: '12px 16px', borderRadius: '12px', marginBottom: '12px' }}>
                  <div style={{ fontWeight: 600 }}>{subj}</div>
                  <div><input type="number" step="0.5" max={20} min="0" placeholder="0" value={prac ? prac.toString() : ''} onChange={e => handleMarkChange(subj, 'practical', e.target.value)} className="glass-input marks-input" /></div>
                  <div><input type="number" step="0.5" max={80} min="0" placeholder="0" value={theory ? theory.toString() : ''} onChange={e => handleMarkChange(subj, 'theory', e.target.value)} className="glass-input marks-input" /></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontWeight: 700, fontSize: '1.1rem' }}>{Number(total.toFixed(2))}</span>
                    <span className={`badge ${(total/100*100) >= 33 ? 'success' : 'danger'}`}>{grade}</span>
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'flex', gap: '16px', justifyContent: 'flex-end', marginTop: '24px' }}>
              <button className="btn-primary" style={{ padding: '12px 24px', background: '#10b981' }} onClick={handleSaveStudentMarks} disabled={isSaving}>
                {isSaving ? 'Saving...' : <><Save size={18} style={{ marginRight: '8px' }} /> Save {examType} Marks</>}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  if ((view === 'tc_config' || view === 'cc_config' || view === 'bc_config') && selectedStudent) {
    const certType = view === 'tc_config' ? 'Transfer Certificate' : view === 'cc_config' ? 'Character Certificate' : 'Date of Birth Certificate';
    return (
      <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <button className="btn-secondary" style={{ padding: '8px 12px' }} onClick={() => setView('main')}><ArrowLeft size={20} /> Back</button>
          <div><h2 style={{ margin: 0 }}>Generate {certType}: {selectedStudent.firstName} {selectedStudent.lastName}</h2></div>
        </div>
        <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
          <button className="btn-primary" style={{ padding: '16px 32px', fontSize: '1.2rem' }} onClick={() => setShowPrintView(true)}>
            <Printer size={24} /> Preview {certType}
          </button>
        </div>
      </motion.div>
    );
  }

  // --- SCHEDULE CONFIG VIEW ---
  if (view === 'schedule_config') {
    const classScheduleSubjects = Array.from(new Set([
      ...activeSubjects,
      ...paperSubjectOptions,
      ...(scheduleData?.schedule || []).map(r => r.subject).filter(Boolean),
    ]));
    return (
      <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button className="btn-secondary" style={{ padding: '8px 12px' }} onClick={() => setView('main')}><ArrowLeft size={20} /> Back</button>
            <div><h2 style={{ margin: 0 }}>Create Exam Schedule</h2><p style={{ margin: 0, color: 'var(--text-muted)' }}>Class: {classFilter}</p></div>
          </div>
          {scheduleData?.id && (
            <button
              type="button"
              className="btn-secondary"
              disabled={isSaving}
              style={{ color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.35)' }}
              onClick={async () => {
                if (!scheduleData?.id) return;
                if (!window.confirm(`Delete saved schedule for "${scheduleData.examTerm}"?`)) return;
                setIsSaving(true);
                try {
                  await deleteExamSchedule(scheduleData.id);
                  setScheduleData({
                    classId: classFilter,
                    examTerm: scheduleData.examTerm,
                    schedule: activeSubjects.map(s => ({ subject: s, date: '', startTime: '09:00 AM', endTime: '12:00 PM' })),
                  });
                  toast.success(`Deleted schedule for "${scheduleData.examTerm}"`);
                } catch (err) {
                  console.error('Error deleting schedule:', err);
                  toast.error('Failed to delete schedule.');
                } finally {
                  setIsSaving(false);
                }
              }}
            >
              <Trash2 size={16} /> Delete Saved
            </button>
          )}
        </div>
        
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', gap: '24px', marginBottom: '24px' }}>
            <div style={{ flex: "1 1 120px" }}>
                <label style={{ display: "block", marginBottom: "8px", color: "var(--text-muted)" }}>Exam Term</label>
              <select
                className="glass-input"
                value={scheduleData?.examTerm || activeScheduleTerm || 'Half Yearly Exam'}
                onChange={e => loadClassScheduleForTerm(classFilter, e.target.value)}
              >
                {Array.from(new Set([...scheduleTermOptions, ...(scheduleData?.examTerm ? [scheduleData.examTerm] : [])])).map(term => (
                  <option key={term} value={term}>{term}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ margin: 0 }}>Date Sheet</h3>
              <button className="btn-secondary" onClick={() => {
                setScheduleData(prev => prev ? { ...prev, schedule: [...prev.schedule, { subject: '', date: '', startTime: '09:00 AM', endTime: '12:00 PM' }] } : null);
              }}><Plus size={18} /> Add Subject</button>
            </div>

            {scheduleData?.schedule.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginBottom: '12px', background: 'var(--bg-color)', padding: '12px', borderRadius: '12px' }}>
                <input
                  type="date"
                  value={item.date}
                  onChange={e => {
                    const val = e.target.value;
                    setScheduleData(prev => prev ? {
                      ...prev,
                      schedule: prev.schedule.map((row, rIdx) => rIdx === idx ? { ...row, date: val } : row),
                    } : null);
                  }}
                  className="glass-input schedule-input"
                />
                
                <input
                  type="text"
                  list="class-schedule-subjects"
                  placeholder="Subject (type or pick)"
                  value={item.subject}
                  onChange={e => {
                    const val = e.target.value;
                    setScheduleData(prev => prev ? {
                      ...prev,
                      schedule: prev.schedule.map((row, rIdx) => rIdx === idx ? { ...row, subject: val } : row),
                    } : null);
                  }}
                  className="glass-input schedule-input"
                />

                <input
                  type="text"
                  placeholder="Start Time"
                  value={item.startTime}
                  onChange={e => {
                    const val = e.target.value;
                    setScheduleData(prev => prev ? {
                      ...prev,
                      schedule: prev.schedule.map((row, rIdx) => rIdx === idx ? { ...row, startTime: val } : row),
                    } : null);
                  }}
                  className="glass-input schedule-input"
                />
                
                <input
                  type="text"
                  placeholder="End Time"
                  value={item.endTime}
                  onChange={e => {
                    const val = e.target.value;
                    setScheduleData(prev => prev ? {
                      ...prev,
                      schedule: prev.schedule.map((row, rIdx) => rIdx === idx ? { ...row, endTime: val } : row),
                    } : null);
                  }}
                  className="glass-input schedule-input"
                />

                <button className="btn-secondary" style={{ padding: '8px', color: 'var(--danger)' }} onClick={() => {
                  setScheduleData(prev => prev ? {
                    ...prev,
                    schedule: prev.schedule.filter((_, rIdx) => rIdx !== idx),
                  } : null);
                }}><Trash2 size={18} /></button>
              </div>
            ))}
            <datalist id="class-schedule-subjects">
              {classScheduleSubjects.map(s => <option key={s} value={s} />)}
            </datalist>
          </div>

          <div style={{ display: 'flex', gap: '16px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
             <button className="btn-primary" onClick={async () => {
               if (!scheduleData) return;
               const filledRows = scheduleData.schedule.filter(r => r.subject.trim() || r.date.trim());
               if (filledRows.length === 0) {
                 toast.error('Please add at least one exam subject and date.');
                 return;
               }
               const missingDateIdx = filledRows.findIndex(r => !r.date.trim() || !r.subject.trim());
               if (missingDateIdx >= 0) {
                 toast.error(`Row #${missingDateIdx + 1} needs both Date and Subject.`);
                 return;
               }
               setIsSaving(true);
               try {
                 const cleanPayload = { ...scheduleData, schedule: filledRows.map(r => ({ ...r, subject: r.subject.trim() })) };
                 const savedId = await saveExamSchedule(cleanPayload);
                 setScheduleData({ ...cleanPayload, id: savedId });
                 toast.success('Exam schedule saved!');
                 setSaved(true);
                 setTimeout(() => setSaved(false), 3000);
               } catch (err) {
                 console.error('Error saving schedule:', err);
                 toast.error('Failed to save schedule. Please try again.');
               } finally {
                 setIsSaving(false);
               }
             }} disabled={isSaving}>{isSaving ? 'Saving...' : 'Save Schedule'}</button>
             <button className="btn-secondary" onClick={() => setShowPrintView(true)}><Printer size={18} style={{ marginRight: '8px' }} /> Preview Date Sheet</button>
          </div>
        </div>
      </motion.div>
    );
  }

  // --- PAPER CONFIG VIEW ---
  if (view === 'master_schedule_config') {
    return <MasterScheduleConfig 
      examTerm={activeScheduleTerm || 'Half Yearly Exam'} 
      allClasses={uniqueClasses} 
      onBack={() => setView('main')} 
      onTermChange={(newTerm) => {
        setIsCustomScheduleTerm(false);
        setScheduleTerm(newTerm);
      }}
      onPreview={(data) => {
        setScheduleData(data);
        setShowPrintView(true);
      }} 
    />;
  }

  if (view === 'paper_config') {
    return (
      <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <button className="btn-secondary" style={{ padding: '8px 12px' }} onClick={() => setView('main')}><ArrowLeft size={20} /> Back</button>
          <div>
            <h2 style={{ margin: 0 }}>Question Paper Generator</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              Class: {paperData?.classId || effectivePaperClass} {paperData?.sectionId || sectionFilter}
            </p>
          </div>
        </div>
          
          <div className="glass-panel" style={{ padding: '24px' }}>
            {/* Header Info */}
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '24px' }}>
            <div style={{ flex: '1 1 180px' }}>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Class / Group</label>
              <select
                className="glass-input"
                value={isCustomConfigClass ? '__CUSTOM__' : (paperData?.classId || '')}
                onChange={e => {
                  if (e.target.value === '__CUSTOM__') {
                    setIsCustomConfigClass(true);
                  } else {
                    setIsCustomConfigClass(false);
                    updatePaperIdentity({ classId: e.target.value });
                  }
                }}
              >
                <option value="">Select Class</option>
                {uniqueClasses.map(c => <option key={c.id} value={c.className}>{c.className}</option>)}
                <option value="__CUSTOM__">+ Custom Class Name...</option>
              </select>
              {isCustomConfigClass && (
                <input
                  type="text"
                  className="glass-input"
                  style={{ marginTop: '8px', marginBottom: 0 }}
                  placeholder="e.g. PLAY & NURSERY, Class 9"
                  value={paperData?.classId || ''}
                  onChange={e => updatePaperIdentity({ classId: e.target.value })}
                />
              )}
            </div>
            <div style={{ flex: "1 1 190px" }}>
              <label style={{ display: "block", marginBottom: "8px", color: "var(--text-muted)" }}>Exam Term</label>
              <select
                className="glass-input"
                value={isCustomConfigTerm ? '__CUSTOM__' : (paperData?.examTerm || effectivePaperTerm)}
                onChange={e => {
                  if (e.target.value === '__CUSTOM__') {
                    setIsCustomConfigTerm(true);
                  } else {
                    setIsCustomConfigTerm(false);
                    updatePaperIdentity({ examTerm: e.target.value });
                  }
                }}
              >
                {paperTermOptions.map(term => <option key={term} value={term}>{term}</option>)}
                <option value="__CUSTOM__">+ Custom Exam Name...</option>
              </select>
              {isCustomConfigTerm && (
                <input
                  type="text"
                  className="glass-input"
                  style={{ marginTop: '8px', marginBottom: 0 }}
                  placeholder="e.g. Unit 2, Monthly Test"
                  value={paperData?.examTerm || ''}
                  onChange={e => updatePaperIdentity({ examTerm: e.target.value })}
                />
              )}
            </div>
            <div style={{ flex: "1 1 180px" }}>
              <label style={{ display: "block", marginBottom: "8px", color: "var(--text-muted)" }}>Subject</label>
              <select
                className="glass-input"
                value={isCustomConfigSubject ? '__CUSTOM__' : (paperData?.subject || '')}
                onChange={e => {
                  if (e.target.value === '__CUSTOM__') {
                    setIsCustomConfigSubject(true);
                  } else {
                    setIsCustomConfigSubject(false);
                    updatePaperIdentity({ subject: e.target.value });
                  }
                }}
              >
                <option value="">Select Subject</option>
                {paperSubjectOptions.map(s => <option key={s} value={s}>{s}</option>)}
                <option value="__CUSTOM__">+ Custom Subject...</option>
              </select>
              {isCustomConfigSubject && (
                <input
                  type="text"
                  className="glass-input"
                  style={{ marginTop: '8px', marginBottom: 0 }}
                  placeholder="e.g. GK & Drawing, Phonics"
                  value={paperData?.subject || ''}
                  onChange={e => updatePaperIdentity({ subject: e.target.value })}
                />
              )}
            </div>
            <div style={{ flex: "1 1 120px" }}>
                <label style={{ display: "block", marginBottom: "8px", color: "var(--text-muted)" }}>Time Allowed</label>
              <input type="text" className="glass-input" value={paperData?.timeAllowed || '3 Hours'} onChange={e => setPaperData(prev => prev ? {...prev, timeAllowed: e.target.value} : null)} />
            </div>
            <div style={{ flex: "1 1 120px" }}>
                <label style={{ display: "block", marginBottom: "8px", color: "var(--text-muted)" }}>Max Marks</label>
              <input type="number" className="glass-input" value={paperData?.maxMarks === undefined || paperData?.maxMarks === '' ? '' : paperData.maxMarks} onChange={e => setPaperData(prev => prev ? {...prev, maxMarks: e.target.value === '' ? '' : Number(e.target.value)} : null)} placeholder="E.g. 100" />
            </div>
            <div style={{ flex: "1 1 120px" }}>
                <label style={{ display: "block", marginBottom: "8px", color: "var(--text-muted)" }}>Min Marks (Pass)</label>
              <input type="number" className="glass-input" value={paperData?.minMarks === undefined || paperData?.minMarks === '' ? '' : paperData.minMarks} onChange={e => setPaperData(prev => prev ? {...prev, minMarks: e.target.value === '' ? '' : Number(e.target.value)} : null)} placeholder="E.g. 33" />
            </div>
          </div>

          <div style={{ marginBottom: '32px' }}>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 'bold' }}>General Instructions (One per line)</label>
            <textarea className="glass-input" rows={3} style={{ width: '100%', resize: 'vertical' }} value={paperData?.generalInstructions.join('\n') || ''} onChange={e => setPaperData(prev => prev ? {...prev, generalInstructions: e.target.value.split('\n')} : null)} placeholder="E.g. All questions are compulsory."></textarea>
          </div>

          <div style={{ marginBottom: '32px', display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={paperData?.includeOMR || false} onChange={e => setPaperData(prev => prev ? {...prev, includeOMR: e.target.checked} : null)} />
              Attach OMR Sheet at the end
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={paperData?.hideStandardHeader || false} onChange={e => setPaperData(prev => prev ? {...prev, hideStandardHeader: e.target.checked} : null)} />
              Hide Standard School Header
            </label>
          </div>

          <div style={{ marginTop: '24px' }}>
              <LivePaperBuilder paperData={paperData!} setPaperData={setPaperData as any} />
            </div>

          <div style={{ display: 'flex', gap: '16px', justifyContent: 'flex-end', marginTop: '32px' }}>
             <button className="btn-primary" onClick={async () => {
               if (!paperData) return;
               if (!paperData.classId?.trim() || !paperData.examTerm?.trim() || !paperData.subject?.trim()) {
                 toast.error('Please fill Class, Exam Term, and Subject first.');
                 return;
               }
               setIsSaving(true);
               try {
                 const savedId = await saveQuestionPaper(paperData);
                 setPaperData(prev => prev ? { ...prev, id: savedId } : null);
                 getAllQuestionPapers().then(setSavedAllPapers).catch(() => {});
                 setSaved(true);
                 setTimeout(() => setSaved(false), 3000);
               } catch (err) {
                 console.error('Error saving paper:', err);
                 toast.error('Failed to save question paper. Please try again.');
               } finally {
                 setIsSaving(false);
               }
             }} disabled={isSaving}>{isSaving ? 'Saving...' : 'Save to Server'}</button>
             <button className="btn-secondary" onClick={() => setShowPrintView(true)}><Printer size={18} style={{ marginRight: '8px' }} /> Preview & Print Paper</button>
          </div>
        </div>
      </motion.div>
    );
  }

  // --- MAIN VIEW: TABS & GRID ---
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
        <div>
          <h1 className="page-title"><FileText size={28} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '8px' }}/> Examinations & Results</h1>
          <p className="page-subtitle">Manage marks, schedules, papers, and certificates.</p>
        </div>
      </div>

      <div className="hide-scrollbar" style={{ display: 'flex', gap: '12px', marginBottom: '32px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '16px', overflowX: 'auto' }}>
        
        <button className={activeTab === 'reports' ? 'btn-primary' : 'btn-secondary'} onClick={() => setActiveTab('reports')}><Award size={18} style={{whiteSpace:'nowrap'}}/> Report Cards</button>
        {role !== 'Teacher' && <button className={activeTab === 'schedules' ? 'btn-primary' : 'btn-secondary'} onClick={() => setActiveTab('schedules')}><Calendar size={18} style={{whiteSpace:'nowrap'}}/> Schedules</button>}
        <button className={activeTab === 'papers' ? 'btn-primary' : 'btn-secondary'} onClick={() => setActiveTab('papers')}><FileSignature size={18} style={{whiteSpace:'nowrap'}}/> Paper Builder</button>
        {role !== 'Teacher' && (
          <>
            <button className={activeTab === 'certificates' ? 'btn-primary' : 'btn-secondary'} onClick={() => setActiveTab('certificates')}><ShieldAlert size={18} style={{whiteSpace:'nowrap'}}/> Certificates</button>
            <button className={activeTab === 'doc_builder' ? 'btn-primary' : 'btn-secondary'} onClick={() => setActiveTab('doc_builder')}><FileText size={18} style={{whiteSpace:'nowrap'}}/> Custom Docs</button>
          </>
        )}
      </div>

        {activeTab !== 'doc_builder' && (
          <>
          {!(activeTab === 'schedules' && scheduleMode === 'combined') && (
          <div className="glass-panel" style={{ padding: '20px', marginBottom: '32px', display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '200px' }}>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Class</label>
              <select
                className="glass-input"
                disabled={isTeacher && activeTab === 'reports'}
                value={activeTab === 'papers' && isCustomPaperClass ? '__CUSTOM__' : classFilter}
                onChange={handleClassChange}
              >
                <option value="">Select Class</option>
                {uniqueClasses.map(c => <option key={c.id} value={c.className}>{c.className}</option>)}
                {activeTab === 'papers' && <option value="__CUSTOM__">+ Custom Class / Group...</option>}
              </select>
              {activeTab === 'papers' && isCustomPaperClass && (
                <input
                  type="text"
                  className="glass-input"
                  style={{ width: '100%', marginTop: '10px', marginBottom: 0 }}
                  placeholder="e.g. PLAY & NURSERY, Combined Primary, Class 9"
                  value={customPaperClass}
                  onChange={e => setCustomPaperClass(e.target.value)}
                  autoFocus
                />
              )}
          </div>
          <div style={{ flex: 1, minWidth: '200px' }}>
            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Section</label>
            <select className="glass-input" value={sectionFilter} onChange={e => setSectionFilter(e.target.value)} disabled={(isTeacher && activeTab === 'reports') || !classFilter || (activeTab === 'papers' && isCustomPaperClass)}>
              <option value="">All Sections</option>
              {activeSections.map(sec => <option key={sec} value={sec}>{sec}</option>)}
            </select>
          </div>
          {activeTab === 'certificates' && (
            <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '6px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>
                <input type="checkbox" checked={includeArchivedCerts} onChange={e => setIncludeArchivedCerts(e.target.checked)} />
                Include Alumni / Left Students
              </label>
            </div>
          )}
          {(activeTab === 'reports' || activeTab === 'certificates') && (
            <div style={{ flex: 1, minWidth: '250px' }}>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Search Student</label>
              <div style={{ position: 'relative' }}>
                <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input 
                  type="text" 
                  placeholder="Search by name or Admission No..." 
                  className="glass-input" 
                  style={{ paddingLeft: '40px', width: '100%', margin: 0 }}
                  value={studentSearch}
                  onChange={e => setStudentSearch(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>
        )}

      {((!classFilter && !(activeTab === 'papers' && isCustomPaperClass) && activeTab === 'papers') || (!classFilter && activeTab !== 'schedules' && activeTab !== 'papers' && !studentSearch.trim())) ? (
        <div className="glass-panel" style={{ padding: '64px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <FileText size={48} style={{ opacity: 0.2, marginBottom: '16px' }} />
          <h3>{activeTab === 'papers' ? 'No Class Selected' : 'No Class or Student Selected'}</h3>
          <p>Please select a Class {activeTab === 'papers' ? '' : 'or search for a student '}to continue.</p>
        </div>
      ) : (
        <>
          {/* Schedules Tab */}
          {activeTab === 'schedules' && (
              <div className="glass-panel" style={{ padding: '32px', textAlign: 'center' }}>
                <Calendar size={48} style={{ opacity: 0.2, marginBottom: '16px' }} />
                <h3>Manage Exam Schedules</h3>
                
                <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginBottom: '24px' }}>
                  <button 
                    className={scheduleMode === 'class_wise' ? 'btn-primary' : 'btn-secondary'} 
                    onClick={() => setScheduleMode('class_wise')}
                    style={{ padding: '8px 24px', borderRadius: '8px' }}>
                    Class-Wise
                  </button>
                  <button 
                    className={scheduleMode === 'combined' ? 'btn-primary' : 'btn-secondary'} 
                    onClick={() => setScheduleMode('combined')}
                    style={{ padding: '8px 24px', borderRadius: '8px' }}>
                    Combined
                  </button>
                </div>

                {/* Flexible Exam Term Selector for Schedules */}
                <div style={{ maxWidth: '520px', margin: '0 auto 24px auto', textAlign: 'left', background: 'rgba(255,255,255,0.45)', padding: '16px', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                    Select Exam Term (or enter custom name)
                  </label>
                  <select
                    className="glass-input"
                    style={{ width: '100%', margin: 0, fontWeight: 600 }}
                    value={isCustomScheduleTerm ? '__CUSTOM__' : scheduleTerm}
                    onChange={e => {
                      if (e.target.value === '__CUSTOM__') {
                        setIsCustomScheduleTerm(true);
                        setCustomScheduleTerm('');
                      } else {
                        setIsCustomScheduleTerm(false);
                        setScheduleTerm(e.target.value);
                      }
                    }}
                  >
                    {scheduleTermOptions.map(term => (
                      <option key={term} value={term}>
                        {term}{scheduleMode === 'combined' && savedMasterSchedules.some(s => s.examTerm === term) ? ' (Saved)' : ''}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Custom Exam Name...</option>
                  </select>

                  {isCustomScheduleTerm && (
                    <input
                      type="text"
                      className="glass-input"
                      style={{ width: '100%', marginTop: '10px', marginBottom: 0 }}
                      placeholder="e.g. Monthly Test, 1st Terminal Exam, Pre-Board"
                      value={customScheduleTerm}
                      onChange={e => setCustomScheduleTerm(e.target.value)}
                    />
                  )}
                </div>

                {scheduleMode === 'class_wise' ? (
                  <>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
                      Create and print individual date sheets for {classFilter || 'selected class'} ({activeScheduleTerm || 'select exam term'}).
                    </p>
                    <button className="btn-primary" disabled={!classFilter} onClick={async () => {
                      if (!classFilter) return;
                      const targetTerm = activeScheduleTerm || 'Half Yearly Exam';
                      await loadClassScheduleForTerm(classFilter, targetTerm);
                      setView('schedule_config');
                    }}>
                      <Calendar size={20} style={{ marginRight: '8px' }} /> {classFilter ? 'Configure Date Sheet' : 'Select a Class First'}
                    </button>
                  </>
                ) : (
                  <>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
                      Generate a Master Date Sheet containing all classes for <strong>{activeScheduleTerm || 'any exam term'}</strong>.
                    </p>
                    <button className="btn-primary" onClick={() => {
                      if (isCustomScheduleTerm && !customScheduleTerm.trim()) {
                        toast.error('Please enter a custom exam name first, or pick one from the dropdown.');
                        return;
                      }
                      if (isCustomScheduleTerm) {
                        setScheduleTerm(customScheduleTerm.trim());
                        setIsCustomScheduleTerm(false);
                      }
                      setView('master_schedule_config');
                    }}>
                      <Printer size={20} style={{ marginRight: '8px' }} /> Configure Master Date Sheet
                    </button>

                    {savedMasterSchedules.length > 0 && (
                      <div style={{ marginTop: '24px', paddingTop: '18px', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '10px' }}>
                          Saved Combined Date Sheets (click to open):
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
                          {savedMasterSchedules.map(s => (
                            <button
                              key={s.examTerm}
                              className="btn-secondary"
                              style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '0.85rem' }}
                              onClick={() => {
                                setIsCustomScheduleTerm(false);
                                setScheduleTerm(s.examTerm);
                                setView('master_schedule_config');
                              }}
                            >
                              {s.examTerm}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

          {/* Papers Tab */}
          {activeTab === 'papers' && (() => {
            const matchingSavedPapers = effectivePaperClass
              ? savedAllPapers.filter(p => (p.classId || '').trim().toLowerCase() === effectivePaperClass.toLowerCase() && ((p.sectionId || '') === sectionFilter || isCustomPaperClass))
              : savedAllPapers;
            const exactExistingPaper = effectivePaperClass
              ? savedAllPapers.find(
                  p =>
                    (p.classId || '').trim().toLowerCase() === effectivePaperClass.toLowerCase() &&
                    (p.sectionId || '') === sectionFilter &&
                    (p.examTerm || '').trim().toLowerCase() === effectivePaperTerm.toLowerCase() &&
                    (p.subject || '').trim().toLowerCase() === effectivePaperSubject.toLowerCase()
                )
              : undefined;

            return (
              <div className="glass-panel" style={{ padding: '32px', textAlign: 'center' }}>
                <FileSignature size={48} style={{ opacity: 0.2, marginBottom: '12px' }} />
                <h3>Question Paper Builder for {effectivePaperClass || 'Custom Class'}</h3>
                <p style={{ color: 'var(--text-muted)', marginBottom: '22px' }}>
                  Select Exam Term &amp; Subject (ya apna custom naam dalein) aur dynamically question paper banayein.
                </p>

                <div style={{ maxWidth: '720px', margin: '0 auto 24px auto', textAlign: 'left', background: 'rgba(255,255,255,0.45)', padding: '18px', borderRadius: '14px', border: '1px solid var(--glass-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                      Exam Term (or Custom Name)
                    </label>
                    <select
                      className="glass-input"
                      style={{ width: '100%', margin: 0, fontWeight: 600 }}
                      value={isCustomPaperTerm ? '__CUSTOM__' : paperTerm}
                      onChange={e => {
                        if (e.target.value === '__CUSTOM__') {
                          setIsCustomPaperTerm(true);
                          setCustomPaperTerm('');
                        } else {
                          setIsCustomPaperTerm(false);
                          setPaperTerm(e.target.value);
                        }
                      }}
                    >
                      {paperTermOptions.map(term => (
                        <option key={term} value={term}>{term}</option>
                      ))}
                      <option value="__CUSTOM__">+ Custom Exam Name...</option>
                    </select>
                    {isCustomPaperTerm && (
                      <input
                        type="text"
                        className="glass-input"
                        style={{ width: '100%', marginTop: '8px', marginBottom: 0 }}
                        placeholder="e.g. Unit 2, Monthly Test, Pre-Board"
                        value={customPaperTerm}
                        onChange={e => setCustomPaperTerm(e.target.value)}
                      />
                    )}
                  </div>

                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.9rem' }}>
                      Subject (or Custom Name)
                    </label>
                    <select
                      className="glass-input"
                      style={{ width: '100%', margin: 0, fontWeight: 600 }}
                      value={isCustomPaperSubject ? '__CUSTOM__' : (paperSubject || paperSubjectOptions[0] || '')}
                      onChange={e => {
                        if (e.target.value === '__CUSTOM__') {
                          setIsCustomPaperSubject(true);
                          setCustomPaperSubject('');
                        } else {
                          setIsCustomPaperSubject(false);
                          setPaperSubject(e.target.value);
                        }
                      }}
                    >
                      {paperSubjectOptions.map(sub => (
                        <option key={sub} value={sub}>{sub}</option>
                      ))}
                      <option value="__CUSTOM__">+ Custom Subject...</option>
                    </select>
                    {isCustomPaperSubject && (
                      <input
                        type="text"
                        className="glass-input"
                        style={{ width: '100%', marginTop: '8px', marginBottom: 0 }}
                        placeholder="e.g. Phonics, Moral Science, Computer"
                        value={customPaperSubject}
                        onChange={e => setCustomPaperSubject(e.target.value)}
                      />
                    )}
                  </div>
                </div>

                <button
                  className="btn-primary"
                  disabled={!effectivePaperClass || !effectivePaperTerm || !effectivePaperSubject}
                  onClick={() => {
                    if (!effectivePaperClass) {
                      toast.error('Please select or enter a Class name first.');
                      return;
                    }
                    if (!effectivePaperTerm) {
                      toast.error('Please enter an Exam Term name first.');
                      return;
                    }
                    if (!effectivePaperSubject) {
                      toast.error('Please enter a Subject name first.');
                      return;
                    }
                    if (exactExistingPaper) {
                      openPaperInConfig(exactExistingPaper);
                    } else {
                      openPaperInConfig({
                        classId: effectivePaperClass,
                        sectionId: isCustomPaperClass ? '' : sectionFilter,
                        subject: effectivePaperSubject,
                        examTerm: effectivePaperTerm,
                        timeAllowed: '3 Hours',
                        maxMarks: 100,
                        generalInstructions: ['All questions are compulsory.', 'Read the questions carefully before answering.'],
                        sections: [{ sectionTitle: 'SECTION A', questions: [{ text: 'Sample Question', marks: 5 }] }],
                        createdAt: new Date().toISOString()
                      });
                    }
                  }}
                >
                  <FileSignature size={20} style={{ marginRight: '8px' }} />
                  {exactExistingPaper ? `Open Saved (${effectivePaperSubject} • ${effectivePaperTerm})` : 'Create / Open Paper Builder'}
                </button>

                {matchingSavedPapers.length > 0 && (
                  <div style={{ marginTop: '24px', paddingTop: '18px', borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '10px' }}>
                      Saved Papers{effectivePaperClass ? ` for ${effectivePaperClass}` : ''} (click to open):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
                      {matchingSavedPapers.map(p => (
                        <div
                          key={p.id || `${p.classId}-${p.examTerm}-${p.subject}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(255,255,255,0.75)', border: '1px solid rgba(99, 102, 241, 0.25)', borderRadius: '20px', padding: '4px 10px' }}
                        >
                          <button
                            type="button"
                            onClick={() => openPaperInConfig(p)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-main)', padding: '2px 4px' }}
                          >
                            {isCustomPaperClass && !effectivePaperClass ? `${p.classId} • ` : ''}{p.subject} • {p.examTerm}
                          </button>
                          {p.id && (
                            <button
                              type="button"
                              title="Delete saved paper"
                              disabled={deletingPaperId === p.id}
                              onClick={async (e) => {
                                e.stopPropagation();
                                if (deletingPaperId === p.id) return;
                                if (!window.confirm(`Delete saved paper "${p.subject} (${p.examTerm})"?`)) return;
                                setDeletingPaperId(p.id!);
                                try {
                                  await deleteQuestionPaper(p.id!);
                                  setSavedAllPapers(prev => prev.filter(item => item.id !== p.id));
                                } catch (err) {
                                  console.error('Error deleting question paper:', err);
                                  toast.error('Failed to delete saved paper. Please try again.');
                                } finally {
                                  setDeletingPaperId(null);
                                }
                              }}
                              style={{ background: 'none', border: 'none', cursor: deletingPaperId === p.id ? 'not-allowed' : 'pointer', opacity: deletingPaperId === p.id ? 0.5 : 1, color: 'var(--danger)', display: 'inline-flex', padding: '2px' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Marks, Reports, Certificates use Grid */}
          {(activeTab === 'reports' || activeTab === 'certificates') && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', margin: '0 0 20px 0' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)' }}>
                  Students in {classFilter || 'All Classes'} {sectionFilter} ({filteredStudents.length})
                </h3>
                {activeTab === 'reports' && !isTeacher && filteredStudents.length > 0 && (
                  <button className="btn-primary" onClick={() => setView('bulk_report_config')} style={{ padding: '10px 18px' }}>
                    <Printer size={18} /> Bulk Report Cards ({filteredStudents.length})
                  </button>
                )}
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: '24px' }}>
                <AnimatePresence>
                  {loading ? (
                    <Loader message="Loading students..." />
                  ) : filteredStudents.length === 0 ? (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>No students found in this class/section.</div>
                  ) : (
                    filteredStudents.map(student => (
                      <motion.div key={student.id} whileHover={{ y: -5 }} className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', borderRadius: '20px', alignItems: 'center', textAlign: 'center' }}>
                        <div style={{ width: '70px', height: '70px', borderRadius: '35px', background: 'linear-gradient(135deg, #6366f1, #a855f7)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px', fontWeight: 'bold' }}>
                          {(student.firstName || '')[0]}{(student.lastName || '')[0]}
                        </div>
                        <div>
                          <h4 style={{ margin: '0 0 4px 0', fontSize: '1.2rem' }}>{student.firstName} {student.lastName}</h4>
                          <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Roll No: {student.rollNumber || '-'}</div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', marginTop: '8px' }}>
                          
                          {activeTab === 'reports' && <button className="btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '10px', background: 'linear-gradient(135deg, #10b981, #059669)' }} onClick={() => { setSelectedStudent(student); setView('report_config'); }}><Award size={18} /> Report Card</button>}
                          {activeTab === 'certificates' && (
                            <>
                              <button className="btn-secondary" style={{ width: '100%', justifyContent: 'center', padding: '8px', fontSize: '0.9rem' }} onClick={() => { setSelectedStudent(student); setView('tc_config'); }}><FileOutput size={16} /> Generate TC</button>
                              <button className="btn-secondary" style={{ width: '100%', justifyContent: 'center', padding: '8px', fontSize: '0.9rem' }} onClick={() => { setSelectedStudent(student); setView('cc_config'); }}><User size={16} /> Generate CC</button>
                              <button className="btn-secondary" style={{ width: '100%', justifyContent: 'center', padding: '8px', fontSize: '0.9rem' }} onClick={() => { setSelectedStudent(student); setView('bc_config'); }}><FileText size={16} /> Generate BC</button>
                            </>
                          )}
                        </div>
                      </motion.div>
                    ))
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
        </>
      )}

      <AnimatePresence>
        {saved && (
          <motion.div initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 50 }} style={{ position: 'fixed', bottom: '40px', right: '40px', background: 'var(--success)', color: 'white', padding: '16px 24px', borderRadius: '12px', boxShadow: '0 10px 25px rgba(16, 185, 129, 0.4)', display: 'flex', alignItems: 'center', gap: '12px', fontWeight: 600, zIndex: 1000 }}>
            <CheckCircle size={24} /> Data Saved Successfully!
          </motion.div>
        )}
      </AnimatePresence>
      </>)}
      {activeTab === 'doc_builder' && <DocumentBuilder />}
    </motion.div>
  );
};

export default Examination;







