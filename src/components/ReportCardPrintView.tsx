import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { getSchoolSettings, resolveActiveSession, type SchoolSettingsData } from '../services/settingsService';
import { formatDOBDisplay, dobToWords } from '../utils/dateUtils';
import { resolveClassSubjects, findStudentClass } from '../utils/subjectUtils';
import type { StudentData } from '../services/studentService';
import { getExamMarksByStudentIds, batchSaveExamMarks, type ExamMarkData } from '../services/examService';
import { getAllReportCardMeta, getReportCardMetaByStudent, batchSaveReportCardMeta, type ReportCardMetaData } from '../services/reportCardService';
import { getAllAttendanceForClass } from '../services/attendanceService';
import type { ClassData } from '../services/classService';
import { ArrowLeft, Printer } from 'lucide-react';

interface ReportCardProps {
  students: StudentData[];
  classes: ClassData[];
  className: string;
  maxMarks: number;
  onClose: () => void;
}

const getTieredRemark = (hasAnyMarks: boolean, grandTotal: number, possibleTotal: number): string => {
  if (!hasAnyMarks || possibleTotal <= 0) return '';
  const pct = (grandTotal / possibleTotal) * 100;
  if (pct >= 90) return 'OUTSTANDING';
  if (pct >= 80) return 'EXCELLENT';
  if (pct >= 65) return 'VERY GOOD';
  if (pct >= 50) return 'GOOD';
  if (pct >= 33) return 'SATISFACTORY - CAN DO BETTER';
  return 'NEEDS IMPROVEMENT';
};

const roundMark = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

const ReportCardPrintView: React.FC<ReportCardProps> = ({ students, classes, className, onClose }) => {
  const [settings, setSettings] = useState<SchoolSettingsData | null>(null);
  const [marks, setMarks] = useState<ExamMarkData[]>([]);
  const [meta, setMeta] = useState<ReportCardMetaData[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activePrintFace, setActivePrintFace] = useState<'both' | 'front' | 'back' | null>(null);

  const getCurrentSession = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    if (month >= 3) return `${year}-${(year + 1).toString().slice(-2)}`;
    return `${year - 1}-${year.toString().slice(-2)}`;
  };
  const session = getCurrentSession();
  const [resolvedSession, setResolvedSession] = useState<string>('');

  const [localMarks, setLocalMarks] = useState<Record<string, { halfYearlyTerm: number, halfYearlyPeriodic: number, annualTerm: number, annualPeriodic: number }>>({});
  const [localMeta, setLocalMeta] = useState<Record<string, { work: string, art: string, health: string, remarks: string, date: string, attendance: string }>>({});

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const set = await getSchoolSettings();
      if (set) setSettings(set);
      const activeSession =
        set?.activeSession ||
        students[0]?.session ||
        (await resolveActiveSession()) ||
        session;
      setResolvedSession(activeSession);

      const targetIds = students.map(s => s.id!).filter(Boolean);
      let [allMarks, allMeta] = await Promise.all([
        getExamMarksByStudentIds(targetIds),
        targetIds.length === 1
          ? getReportCardMetaByStudent(targetIds[0], activeSession)
          : getAllReportCardMeta(activeSession),
      ]);
      if (allMeta.length === 0 && activeSession !== session) {
        allMeta = targetIds.length === 1
          ? await getReportCardMetaByStudent(targetIds[0], session)
          : await getAllReportCardMeta(session);
      }
      
      const pairKeys = new Map<string, { classId: string; sectionId: string }>();
      students.forEach(s => {
        const matchedClassId = findStudentClass(s, classes, className)?.id || s.classId;
        if (matchedClassId && s.sectionId) {
          pairKeys.set(`${matchedClassId}|||${s.sectionId}`, { classId: matchedClassId, sectionId: s.sectionId });
        }
      });
      const attChunks = await Promise.all(
        Array.from(pairKeys.values()).map(({ classId, sectionId }) =>
          getAllAttendanceForClass(classId, sectionId, activeSession)
        )
      );
      const allAtt = attChunks.flat();
      
      setMarks(allMarks);
      setMeta(allMeta);

      const newLocalMarks: typeof localMarks = {};
      const newLocalMeta: typeof localMeta = {};

      students.forEach(student => {
        const studentClass = findStudentClass(student, classes, className);
        const subjects = resolveClassSubjects(studentClass?.subjects);
        const allowUntagged = !(student.sessionHistory && student.sessionHistory.length > 0);
        const matchesSession = (m: ExamMarkData) =>
          !activeSession || m.session === activeSession || (!m.session && allowUntagged);
        
        subjects.forEach(subj => {
          const key = `${student.id}_${subj}`;
          const hy = allMarks.find(m => m.studentId === student.id && m.examTerm === 'Half Yearly Exam' && m.subject === subj && matchesSession(m));
          const an = allMarks.find(m => m.studentId === student.id && m.examTerm === 'Annual Exam' && m.subject === subj && matchesSession(m));
          newLocalMarks[key] = {
            halfYearlyTerm: hy?.theoryMarks || 0,
            halfYearlyPeriodic: hy?.practicalMarks || 0,
            annualTerm: an?.theoryMarks || 0,
            annualPeriodic: an?.practicalMarks || 0
          };
        });

        const m = allMeta.find(x => x.studentId === student.id);
        const todayStr = new Date().toLocaleDateString('en-IN').replace(/\//g, '-');
        
        // Auto Attendance logic: count only explicitly marked Present / Absent days (exclude Unmarked & Holiday)
        const resolvedAttClassId = studentClass?.id || student.classId;
        const studentAtt = allAtt.filter(r => {
          const st = r.records?.[student.id!];
          return (
            (r.classId === resolvedAttClassId || r.classId === student.classId) &&
            (r.sectionId || '').trim().toLowerCase() === (student.sectionId || '').trim().toLowerCase() &&
            (st === 'Present' || st === 'Absent')
          );
        });
        const totalDays = studentAtt.length;
        const presentDays = studentAtt.filter(r => r.records?.[student.id!] === 'Present').length;
        const autoAttendance = totalDays > 0 ? `${presentDays}/${totalDays}` : '';
        
        newLocalMeta[student.id!] = {
          work: m?.workEducation || 'A',
          art: m?.artEducation || 'A',
          health: m?.healthEducation || 'A',
          remarks: m?.teacherRemarks || '',
          date: m?.issueDate || todayStr,
          attendance: m?.attendance || autoAttendance || ''
        };
      });

      setLocalMarks(newLocalMarks);
      setLocalMeta(newLocalMeta);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load report card data.');
    } finally {
      setLoading(false);
    }
  };

  const calculateGrade = (total: number, max: number) => {
    if(max === 0) return '';
    const percent = (total / max) * 100;
    if (percent >= 91) return 'A1';
    if (percent >= 81) return 'A2';
    if (percent >= 71) return 'B1';
    if (percent >= 61) return 'B2';
    if (percent >= 51) return 'C1';
    if (percent >= 41) return 'C2';
    if (percent >= 33) return 'D';
    return 'E';
  };

  const handleSaveAndPrint = async (mode: 'both' | 'front' | 'back') => {
    setActivePrintFace(mode);
    setSaving(true);
    try {
      const targetSession = resolvedSession || session;
      const marksToSave: ExamMarkData[] = [];
      const metaToSave: ReportCardMetaData[] = [];
      for (const student of students) {
        const studentClass = findStudentClass(student, classes, className);
        const subjects = resolveClassSubjects(studentClass?.subjects);
        const allowUntagged = !(student.sessionHistory && student.sessionHistory.length > 0);
        const matchesSession = (m: ExamMarkData) =>
          !targetSession || m.session === targetSession || (!m.session && allowUntagged);

        for (const subj of subjects) {
          const key = `${student.id}_${subj}`;
          const m = localMarks[key];
          if (m) {
            const existingHy = marks.find(x => x.studentId === student.id && x.examTerm === 'Half Yearly Exam' && x.subject === subj && matchesSession(x));
            if (m.halfYearlyTerm > 0 || m.halfYearlyPeriodic > 0 || existingHy) {
              marksToSave.push({
                studentId: student.id as string,
                examTerm: 'Half Yearly Exam',
                subject: subj,
                theoryMarks: m.halfYearlyTerm,
                practicalMarks: m.halfYearlyPeriodic,
                session: targetSession
              });
            }
            const existingAn = marks.find(x => x.studentId === student.id && x.examTerm === 'Annual Exam' && x.subject === subj && matchesSession(x));
            if (m.annualTerm > 0 || m.annualPeriodic > 0 || existingAn) {
              marksToSave.push({
                studentId: student.id as string,
                examTerm: 'Annual Exam',
                subject: subj,
                theoryMarks: m.annualTerm,
                practicalMarks: m.annualPeriodic,
                session: targetSession
              });
            }
          }
        }

        const hasAnnual = subjects.some(subj => {
          const mk = localMarks[`${student.id}_${subj}`];
          return mk && (mk.annualPeriodic > 0 || mk.annualTerm > 0);
        });
        const hasHalfYearly = subjects.some(subj => {
          const mk = localMarks[`${student.id}_${subj}`];
          return mk && (mk.halfYearlyPeriodic > 0 || mk.halfYearlyTerm > 0);
        });
        const hasMarks = hasAnnual || hasHalfYearly;
        const hasBoth = hasAnnual && hasHalfYearly;

        const mt = localMeta[student.id!];
        const existingMetaRecord = meta.find(x => x.studentId === student.id);
        const hasCustomMeta = Boolean(mt && (mt.remarks || mt.attendance || mt.work !== 'A' || mt.art !== 'A' || mt.health !== 'A'));
        if (mt && (hasMarks || existingMetaRecord || hasCustomMeta)) {
          let finalRemarks = mt.remarks;
          if (!finalRemarks && hasMarks) {
            let grandTotal = 0;
            let possibleTotal = 0;
            subjects.forEach(subj => {
              const mk = localMarks[`${student.id}_${subj}`];
              if (mk) {
                if (hasBoth) {
                  grandTotal += mk.halfYearlyPeriodic + mk.halfYearlyTerm + mk.annualPeriodic + mk.annualTerm;
                  possibleTotal += 200;
                } else if (hasAnnual) {
                  grandTotal += mk.annualPeriodic + mk.annualTerm;
                  possibleTotal += 100;
                } else if (hasHalfYearly) {
                  grandTotal += mk.halfYearlyPeriodic + mk.halfYearlyTerm;
                  possibleTotal += 100;
                }
              }
            });
            finalRemarks = getTieredRemark(hasMarks, grandTotal, possibleTotal);
          }
          metaToSave.push({
            studentId: student.id as string,
            session: targetSession,
            workEducation: mt.work,
            artEducation: mt.art,
            healthEducation: mt.health,
            teacherRemarks: finalRemarks,
            issueDate: mt.date,
            attendance: mt.attendance
          });
        }
      }

      const [savedMarks, savedMeta] = await Promise.all([
        marksToSave.length > 0 ? batchSaveExamMarks(marksToSave, marks, targetSession) : Promise.resolve(marks),
        metaToSave.length > 0 ? batchSaveReportCardMeta(metaToSave, meta) : Promise.resolve(meta),
      ]);
      setMarks(savedMarks);
      setMeta(savedMeta);

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        setActivePrintFace(null);
      };
      window.addEventListener('afterprint', cleanup, { once: true });
      setTimeout(cleanup, 30000);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.print();
          setSaving(false);
        });
      });

    } catch (err) {
      console.error(err);
      toast.error('Error saving data.');
      setActivePrintFace(null);
      setSaving(false);
    }
  };

  if (loading) return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(229, 231, 235, 0.8)', backdropFilter: 'blur(10px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: 'white', padding: '40px 60px', borderRadius: '24px', boxShadow: '0 20px 40px rgba(0,0,0,0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px', minWidth: 'min(350px, 90vw)' }}>
         <img src={settings?.logoUrl || "/images/logo_circular.png"} alt="Logo" style={{ width: '80px', height: '80px', objectFit: 'contain', animation: 'pulse-slow 2s infinite' }} onError={(e) => { if (!e.currentTarget.src.endsWith('/images/logo_circular.png')) e.currentTarget.src = '/images/logo_circular.png'; }} />
         <div style={{ fontSize: '1.3rem', fontWeight: 'bold', color: '#1e3a8a', letterSpacing: '0.5px' }}>Generating Report Card...</div>
         <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
            <div style={{ width: '50%', height: '100%', background: 'linear-gradient(90deg, #1e3a8a, #b91c1c)', borderRadius: '10px', animation: 'loading-slide 1.5s infinite ease-in-out' }}></div>
         </div>
         <div style={{ fontSize: '0.95rem', color: '#64748b', fontWeight: 500 }}>Fetching student records &amp; attendance</div>
         <button type="button" onClick={onClose} style={{ marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', border: '1px solid #d1d5db', background: 'white', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, color: '#334155' }}>
           <ArrowLeft size={16} /> Back
         </button>
      </div>
      <style>{`
        @keyframes pulse-slow {
          0% { transform: scale(0.95); opacity: 0.8; }
          50% { transform: scale(1.05); opacity: 1; }
          100% { transform: scale(0.95); opacity: 0.8; }
        }
        @keyframes loading-slide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(200%); }
        }
      `}</style>
    </div>
  );
  return (
    <div className="preview-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: '#e5e7eb', zIndex: 9999, overflowY: 'auto', padding: '24px' }}>
      <style>{`
        @media print {
            @page { size: A4 portrait; margin: 5mm; }
            html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; background: white !important; }
            body * { visibility: hidden; }
            
            .preview-overlay { position: static !important; background: white !important; padding: 0 !important; width: 100% !important; }
            .preview-overlay * { visibility: visible; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            .preview-toolbar { display: none !important; }
            
            ${activePrintFace === 'front' ? '.rc-back-page { display: none !important; }' : ''}
            ${activePrintFace === 'back' ? '.rc-front-page { display: none !important; }' : ''}
            
            .report-card-page {
              margin: 0 auto !important;
              padding: 8mm 10mm !important;
              width: 198mm !important;
              max-width: 198mm !important;
              box-sizing: border-box !important;
              page-break-after: always;
              break-after: page;
              min-height: 277mm !important;
              height: auto !important;
              max-height: none !important;
              overflow: visible !important;
              box-shadow: none !important;
              border: none !important;
            }
            .report-card-page:last-child {
              page-break-after: auto !important;
              break-after: auto !important;
            }
            .rc-compact .rc-table { margin-bottom: 12px !important; }
            .rc-compact .rc-table th, .rc-compact .rc-table td { padding: 4px 3px !important; font-size: 11px !important; }
            .rc-compact .rc-footer-info { margin-bottom: 12px !important; }
            .rc-compact .rc-footer-info td { padding: 5px 10px !important; font-size: 12px !important; }
            .rc-compact .rc-grading-scale { font-size: 11px !important; }
            .rc-compact .rc-grading-scale th, .rc-compact .rc-grading-scale td { padding: 4px 6px !important; }
            
            .rc-table, .rc-profile, .rc-footer-info, .rc-grading-scale table {
              width: 100% !important;
              max-width: 100% !important;
              table-layout: fixed !important;
            }
            
            .rc-table th, .rc-table td.label, .rc-profile td.label, .rc-grading-scale th { 
              -webkit-print-color-adjust: exact; color-adjust: exact; 
            }
            
            /* Hide input styling when printing and fix width issues */
            input.editable-cell { 
              border: none !important; background: transparent !important; padding: 0 !important; outline: none !important; box-shadow: none !important; 
              min-width: 0 !important; width: 100% !important; font-size: 13px !important; font-weight: bold !important; color: #000 !important; -webkit-appearance: none; appearance: none;
            }
            input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
          }
        
        .rc-container { font-family: 'Times New Roman', Times, serif; color: #000; }

          
          img.rc-watermark {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 500px;
            height: 500px;
            object-fit: contain;
            opacity: 0.15;
            z-index: 0;
            pointer-events: none;
            -webkit-print-color-adjust: exact;
            color-adjust: exact;
          }


        .editable-cell {
          width: 100%; height: 100%; border: 1px solid transparent; text-align: center; font-size: 12px; font-weight: bold; background: #f8fafc; font-family: 'Arial', sans-serif; transition: 0.2s;
        }
        .editable-cell:hover, .editable-cell:focus { border-color: #3b82f6; background: #fff; outline: none; }
        
        .rc-front-page, .rc-back-page {
          position: relative; z-index: 1; overflow: hidden; background: white; max-width: 1000px; margin: 0 auto 32px auto; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1); min-height: 1200px; padding: 50px; display: flex; flex-direction: column;
        }

        /* Screen-only overrides to prevent squishing on any device before printing */
        @media screen {
          .rc-front-page, .rc-back-page {
            width: 800px !important;
            max-width: 800px !important;
            min-height: 1130px !important;
          }
        }

        /* Mobile specific zoom-out, only applied on screen, never on print */
        @media screen and (max-width: 768px) {
          .rc-front-page, .rc-back-page {
            zoom: 0.45;
            -moz-transform: scale(0.45);
            -moz-transform-origin: top center;
          }
          .report-card-container {
            overflow-x: auto;
            width: 100%;
            display: flex;
            flex-direction: column;
            align-items: center;
          }
        }
        .rc-header-flex { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; border-bottom: 4px solid #b91c1c; padding-bottom: 20px; margin-bottom: 40px; }
        .rc-logo-box { flex: 0 0 160px; text-align: center; }
        .rc-logo-box img { width: 160px; height: 160px; object-fit: contain; }
        .rc-header-text { flex: 1; text-align: left; padding: 0 10px 0 30px; }
        .rc-header-text h1 { font-size: 38px; font-weight: 900;  color: #b91c1c; margin: 0 0 10px 0; font-family: 'Arial Black', Impact, sans-serif; letter-spacing: 1px; text-shadow: 2px 2px 4px rgba(0,0,0,0.1); }
        .rc-header-text h3 { font-size: 16px; color: #1e3a8a; margin: 0 0 8px 0; font-weight: bold; font-family: 'Arial', sans-serif;}
        .rc-header-text p { font-size: 13px; margin: 5px 0; font-weight: bold; color: #000; font-family: 'Arial', sans-serif;}
      
        .rc-title-section { position: relative; z-index: 1; text-align: center; margin-bottom: 40px; }
        .rc-session { font-size: 18px; font-weight: bold; background: #e2e8f0; border: 2px solid #b91c1c; display: inline-block; padding: 6px 30px; border-radius: 30px; margin-bottom: 15px; font-family: 'Arial', sans-serif; }
        .rc-report-title { font-size: 24px; font-weight: bold; color: #1e3a8a; text-decoration: underline; text-underline-offset: 6px; font-family: 'Arial', sans-serif; text-transform: uppercase; }
      
        .rc-profile-wrapper { position: relative; z-index: 1; margin-top: 20px; flex-grow: 1; }
        .rc-profile-title { font-size: 18px; font-weight: bold; margin-bottom: 10px; text-decoration: underline; }
        .rc-profile { width: 100%; border-collapse: collapse; border: 2px solid #000; font-family: 'Arial', sans-serif; table-layout: fixed; }
        .rc-profile td { padding: 14px 16px; border: 1px solid #000; font-size: 16px; }
        .rc-profile td.label { font-weight: bold; width: 35%; background-color: rgba(248, 250, 252, 0.7); }
        .rc-profile td.val { font-weight: bold; text-transform: uppercase; }
      
        .rc-signatures { position: relative; z-index: 1; display: flex; justify-content: space-between; align-items: flex-start; padding: 0; font-family: 'Arial', sans-serif; margin-top: 50px;}
        .rc-sig-block { text-align: center; font-size: 14px; font-weight: bold; max-width: 220px; word-wrap: break-word; line-height: 1.3; }
        .rc-sig-line { border-top: 1px solid #000; width: 220px; margin: 18px auto 8px auto; }
      
        .rc-table { position: relative; z-index: 1; width: 100%; border-collapse: collapse; margin-bottom: 25px; border: 2px solid #000; font-family: 'Arial', sans-serif; table-layout: fixed; }
        .rc-table th, .rc-table td { border: 1px solid #000; padding: 6px 4px; text-align: center; font-size: 12px; }
        .rc-table th { background-color: #f1f5f9; font-weight: bold; }
        .rc-table td.subj { text-align: left; font-weight: bold; padding-left: 10px; }
        .rc-table tr.total-row td, .rc-table tr.perc-row td { font-weight: bold; background-color: rgba(248, 250, 252, 0.7); }
      
        .rc-footer-info { position: relative; z-index: 1; width: 100%; border-collapse: collapse; margin-bottom: 25px; border: 2px solid #000; font-family: 'Arial', sans-serif; table-layout: fixed;}
        .rc-footer-info td { padding: 8px 15px; border: 1px solid #000; font-size: 13px; font-weight: bold; }
        .rc-footer-info td.label { width: 40%; background-color: rgba(248, 250, 252, 0.7); }
      
        .rc-grading-scale { position: relative; z-index: 1; margin-top: auto; font-size: 12px; font-family: 'Arial', sans-serif;}
        .rc-grading-scale p { margin: 0 0 10px 0; font-weight: bold; }
        .rc-grading-scale table { width: 100%; border-collapse: collapse; border: 2px solid #000; table-layout: fixed; }
        .rc-grading-scale th, .rc-grading-scale td { border: 1px solid #000; padding: 8px; text-align: center; }
        .rc-grading-scale th { background-color: rgba(248, 250, 252, 0.7); font-weight: bold; }
        
        .pass-text { color: #16a34a; font-weight: 900; }
        .fail-text { color: #dc2626; font-weight: 900; }
      `}</style>

      <div className="preview-toolbar" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', maxWidth: '1000px', margin: '0 auto 24px auto', background: 'white', padding: '16px 24px', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}>
        <button onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', border: '1px solid #d1d5db', background: 'white', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
          <ArrowLeft size={18} /> Back
        </button>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button onClick={() => handleSaveAndPrint('both')} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 20px', border: 'none', background: '#10b981', color: 'white', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
              {saving ? 'Saving...' : <><Printer size={18} /> Print Both</>}
            </button>
            <button onClick={() => handleSaveAndPrint('front')} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 20px', border: 'none', background: '#3b82f6', color: 'white', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
              {saving ? 'Saving...' : <><Printer size={18} /> Print Front</>}
            </button>
            <button onClick={() => handleSaveAndPrint('back')} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 20px', border: 'none', background: '#f59e0b', color: 'white', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
              {saving ? 'Saving...' : <><Printer size={18} /> Print Back</>}
            </button>
          </div>
      </div>

      <div className="report-card-container">
        {students.map((student) => {
          const studentClass = findStudentClass(student, classes, className);
          const displayClassName = studentClass?.className || className || student.classId || '';
          const subjects = resolveClassSubjects(studentClass?.subjects);
          const isCompactBack = subjects.length >= 9;
          
          let grandTotal = 0;
          let possibleTotal = 0;

          const metaData = localMeta[student.id!] || { work: '', art: '', health: '', remarks: '', date: '', attendance: '' };

          // Pre-calculate pass/fail for remark auto-generation (support Half-Yearly only, Annual only, OR Combined)
          const hasAnyAnnual = subjects.some(subj => {
            const mk = localMarks[`${student.id}_${subj}`];
            return mk && (mk.annualPeriodic > 0 || mk.annualTerm > 0);
          });
          const hasAnyHalfYearly = subjects.some(subj => {
            const mk = localMarks[`${student.id}_${subj}`];
            return mk && (mk.halfYearlyPeriodic > 0 || mk.halfYearlyTerm > 0);
          });
          const hasAnyMarks = hasAnyAnnual || hasAnyHalfYearly;
          const hasBothTerms = hasAnyAnnual && hasAnyHalfYearly;

          let tempGrandTotal = 0;
          let tempPossibleTotal = 0;
          subjects.forEach(subj => {
            const k = `${student.id}_${subj}`;
            const mk = localMarks[k];
            if (hasBothTerms) {
              if (mk) tempGrandTotal += mk.halfYearlyPeriodic + mk.halfYearlyTerm + mk.annualPeriodic + mk.annualTerm;
              tempPossibleTotal += 200;
            } else if (hasAnyAnnual) {
              if (mk) tempGrandTotal += mk.annualPeriodic + mk.annualTerm;
              tempPossibleTotal += 100;
            } else if (hasAnyHalfYearly) {
              if (mk) tempGrandTotal += mk.halfYearlyPeriodic + mk.halfYearlyTerm;
              tempPossibleTotal += 100;
            }
          });
          const isPass = tempPossibleTotal > 0 && ((tempGrandTotal / tempPossibleTotal) * 100) >= 33;
          const autoRemark = getTieredRemark(hasAnyMarks, tempGrandTotal, tempPossibleTotal);
          const displayRemark = metaData.remarks || autoRemark;

          return (
            <React.Fragment key={student.id}>
              {/* PAGE 1: FRONT PAGE */}
              {activePrintFace !== 'back' && (
              <div className="report-card-page rc-container rc-front-page">
                  <img className="rc-watermark" src={settings?.logoUrl || "/images/logo_circular.png"} alt="watermark" onError={(e) => { if (!e.currentTarget.src.endsWith('/images/logo_circular.png')) e.currentTarget.src = '/images/logo_circular.png'; }} />
                <div className="rc-header-flex">
                  <div className="rc-logo-box"><img src={settings?.logoUrl || "/images/logo_circular.png"} alt="School Logo" onError={(e) => { if (!e.currentTarget.src.endsWith('/images/logo_circular.png')) e.currentTarget.src = '/images/logo_circular.png'; }} /></div>
                  <div className="rc-header-text">
                    <h1>{settings?.schoolName || 'M.N. PUBLIC SCHOOL'}</h1>
                      <h3>{settings?.recognitionText || 'Recognition from UP Board (CBSE Pattern for English Medium)'}</h3>
                      <p>Email: {settings?.email || 'info@yourschool.com'} &nbsp;&nbsp;|&nbsp;&nbsp; Mobile No.: {settings?.phone || '1234567890'}</p>
                      <p>{settings?.address || 'Your School Address Here'}</p>
                  </div>
                </div>

                <div className="rc-title-section">
                  <div className="rc-session">ACADEMIC SESSION {resolvedSession || session}</div>
                  </div>

                <div className="rc-profile-wrapper">
                  <div className="rc-profile-title">Student Profile:</div>
                  <table className="rc-profile">
                    <tbody>
                      <tr><td className="label">Admission No.</td><td className="val">{student.admissionNo || '-'}</td></tr>
                      <tr><td className="label">Roll No.</td><td className="val">{student.rollNumber || '-'}</td></tr>
                      <tr><td className="label">Class</td><td className="val">{displayClassName}</td></tr>
                      <tr><td className="label">Section</td><td className="val"><input className="editable-cell" defaultValue={student.sectionId || (student as any).section || ""} style={{ textTransform: "uppercase", fontSize: "16px", fontWeight: "bold", width: "100%", background: "transparent", border: "none", outline: "none", textAlign: "left", padding: 0 }} placeholder="-" /></td></tr>
                      <tr><td className="label">Student's Name</td><td className="val">{[student.firstName, student.lastName].filter(Boolean).join(' ')}</td></tr>
                      <tr><td className="label">Father's Name</td><td className="val">{student.parentName || '-'}</td></tr>
                      <tr><td className="label">Mother's Name</td><td className="val">{student.motherName || '-'}</td></tr>
                      <tr><td className="label">Date of Birth (Numeric)</td><td className="val">{formatDOBDisplay(student.dob)}</td></tr>
                      <tr><td className="label">Date of Birth (In Words)</td><td className="val">{dobToWords(student.dob) || '-'}</td></tr>
                    </tbody>
                  </table>
                </div>

                <div style={{ flexGrow: 1 }}></div>

                <div className="rc-signatures">
                  <div className="rc-sig-block" style={{ textAlign: 'left' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-end', marginBottom: '8px' }}>
                      <span style={{ fontWeight: 'bold', fontSize: '15px' }}>Date:</span> 
                        <div style={{ width: '150px', marginLeft: '10px', borderBottom: '1px solid #000' }}>
                          <input type="text" className="editable-cell" style={{width: '100%', textAlign: 'center', background: 'transparent', border: 'none', outline: 'none', fontSize: '15px', fontWeight: 'bold'}} value={metaData.date} onChange={e => setLocalMeta({...localMeta, [student.id!]: {...metaData, date: e.target.value}})} />
                        </div>
                    </div>
                    <div style={{ visibility: 'hidden' }}>Line 1<br/>Line 2</div>
                  </div>
                  <div className="rc-sig-block"><div className="rc-sig-line"></div><div>Signature of<br/>Class Teacher</div></div>
                  <div className="rc-sig-block"><div className="rc-sig-line"></div><div>Principal<br/>{settings?.schoolName || "M.N. Public School"}</div></div>
                </div>
              </div>
              )}

              {/* PAGE 2: BACK PAGE */}
              {activePrintFace !== 'front' && (
              <div className={`report-card-page rc-container rc-back-page${isCompactBack ? ' rc-compact' : ''}`}>
                  <img className="rc-watermark" src={settings?.logoUrl || "/images/logo_circular.png"} alt="watermark" onError={(e) => { if (!e.currentTarget.src.endsWith('/images/logo_circular.png')) e.currentTarget.src = '/images/logo_circular.png'; }} />
                <table className="rc-table">
                  <thead>
                    <tr>
                      <th rowSpan={2} style={{ textAlign: 'left', width: '20%' }}>Scholastic Areas</th>
                      <th colSpan={3} style={{ width: '30%' }}>Half Yearly Examination</th>
                      <th colSpan={3} style={{ width: '30%' }}>Annual Examination</th>
                      <th rowSpan={2} style={{ width: '10%' }}>Total<br/>({hasBothTerms ? 200 : (hasAnyMarks ? 100 : 200)})</th>
                      <th rowSpan={2} style={{ width: '10%' }}>Grade</th>
                    </tr>
                    <tr>
                      <th >Periodic<br/>(20)</th>
                      <th >Half Yr.<br/>(80)</th>
                      <th >Obtained<br/>(100)</th>
                      <th >Periodic<br/>(20)</th>
                      <th >Annual<br/>(80)</th>
                      <th >Obtained<br/>(100)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((subj) => {
                      const key = `${student.id}_${subj}`;
                      const m = localMarks[key] || { halfYearlyPeriodic: 0, halfYearlyTerm: 0, annualPeriodic: 0, annualTerm: 0 };
                      
                      const hyTotal = roundMark(Number(m.halfYearlyPeriodic) + Number(m.halfYearlyTerm));
                      const anTotal = roundMark(Number(m.annualPeriodic) + Number(m.annualTerm));
                      const rowMax = hasBothTerms ? 200 : (hasAnyMarks ? 100 : 200);
                      const rowTotal = roundMark(hasBothTerms ? (hyTotal + anTotal) : hasAnyAnnual ? anTotal : hyTotal);
                      
                      if (hasAnyMarks) {
                        grandTotal = roundMark(grandTotal + rowTotal);
                        possibleTotal += rowMax;
                      }

                      return (
                        <tr key={subj}>
                          <td className="subj">{subj}</td>
                          <td><input type="number" step="0.5" min={0} max={20} className="editable-cell" value={m.halfYearlyPeriodic || ''} onChange={e => setLocalMarks({...localMarks, [key]: {...m, halfYearlyPeriodic: e.target.value === '' ? 0 : Math.max(0, Math.min(20, Number(e.target.value) || 0))}})} /></td>
                          <td><input type="number" step="0.5" min={0} max={80} className="editable-cell" value={m.halfYearlyTerm || ''} onChange={e => setLocalMarks({...localMarks, [key]: {...m, halfYearlyTerm: e.target.value === '' ? 0 : Math.max(0, Math.min(80, Number(e.target.value) || 0))}})} /></td>
                          <td style={{ fontWeight: 'bold' }}>{hyTotal > 0 ? hyTotal : ''}</td>
                          <td><input type="number" step="0.5" min={0} max={20} className="editable-cell" value={m.annualPeriodic || ''} onChange={e => setLocalMarks({...localMarks, [key]: {...m, annualPeriodic: e.target.value === '' ? 0 : Math.max(0, Math.min(20, Number(e.target.value) || 0))}})} /></td>
                          <td><input type="number" step="0.5" min={0} max={80} className="editable-cell" value={m.annualTerm || ''} onChange={e => setLocalMarks({...localMarks, [key]: {...m, annualTerm: e.target.value === '' ? 0 : Math.max(0, Math.min(80, Number(e.target.value) || 0))}})} /></td>
                          <td style={{ fontWeight: 'bold' }}>{anTotal > 0 ? anTotal : ''}</td>
                          <td style={{ fontWeight: 'bold', fontSize: '15px' }}>{hasAnyMarks ? rowTotal : ''}</td>
                          <td style={{ fontWeight: 'bold', fontSize: '15px' }}>{hasAnyMarks ? calculateGrade(rowTotal, rowMax) : ''}</td>
                        </tr>
                      );
                    })}
                    <tr className="total-row">
                      <td className="subj" style={{ textAlign: 'center' }}>Total</td>
                      <td colSpan={6}></td>
                      <td colSpan={2} style={{ fontSize: "15px", fontWeight: "bold" }}>{grandTotal} / {possibleTotal}</td>
                    </tr>
                    <tr className="perc-row">
                      <td className="subj" style={{ textAlign: 'center' }}>Percentage</td>
                      <td colSpan={6}></td>
                      <td colSpan={2} style={{ fontSize: '16px', textAlign: 'center' }}>
                        {possibleTotal > 0 ? ((grandTotal / possibleTotal) * 100).toFixed(2) + '%' : ''}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="rc-table" style={{ marginBottom: '40px' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', width: '75%' }}>Co-Scholastic Areas: [on a five point (A-E) grading scale]</th>
                      <th style={{ width: '25%' }}>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="subj">Work Education</td>
                      <td><input type="text" maxLength={1} className="editable-cell" style={{textTransform:'uppercase'}} value={metaData.work} onChange={e => setLocalMeta({...localMeta, [student.id!]: {...metaData, work: e.target.value.toUpperCase().replace(/[^A-E]/g, '')}})} /></td>
                    </tr>
                    <tr>
                      <td className="subj">Art Education</td>
                      <td><input type="text" maxLength={1} className="editable-cell" style={{textTransform:'uppercase'}} value={metaData.art} onChange={e => setLocalMeta({...localMeta, [student.id!]: {...metaData, art: e.target.value.toUpperCase().replace(/[^A-E]/g, '')}})} /></td>
                    </tr>
                    <tr>
                      <td className="subj">Health & Physical Education</td>
                      <td><input type="text" maxLength={1} className="editable-cell" style={{textTransform:'uppercase'}} value={metaData.health} onChange={e => setLocalMeta({...localMeta, [student.id!]: {...metaData, health: e.target.value.toUpperCase().replace(/[^A-E]/g, '')}})} /></td>
                    </tr>
                  </tbody>
                </table>

                <table className="rc-footer-info">
                  <tbody>
                    <tr>
                      <td className="label">Class Teacher's Remarks</td>
                      <td><input type="text" className="editable-cell" style={{textAlign:'left', paddingLeft:'10px'}} placeholder="Enter remarks..." value={displayRemark} onChange={e => setLocalMeta({...localMeta, [student.id!]: {...metaData, remarks: e.target.value}})} /></td>
                    </tr>
                    <tr>
                      <td className="label">Attendance</td>
                      <td><input type="text" className="editable-cell" style={{textAlign:'left', paddingLeft:'10px'}} placeholder="e.g. 150/200" value={metaData.attendance} onChange={e => setLocalMeta({...localMeta, [student.id!]: {...metaData, attendance: e.target.value}})} /></td>
                    </tr>
                    <tr>
                      <td className="label">Result</td>
                      <td className={!hasAnyMarks ? '' : (isPass ? 'pass-text' : 'fail-text')} style={{ fontSize: '18px' }}>
                        {!hasAnyMarks ? 'AWAITING MARKS' : (isPass ? 'PASSED' : 'FAILED')}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div style={{ flexGrow: 1 }}></div>

                <div className="rc-grading-scale">
                  <p>Instruction: Grading scale for scholastic areas: Grading are awarded on an 8-point grading scale as follows-</p>
                  <div style={{ display: 'flex', gap: '20px' }}>
                    <table style={{ flex: 1 }}>
                      <thead><tr><th>Marks Range</th><th style={{ width: '25%' }}>Grade</th></tr></thead>
                      <tbody><tr><td>91-100</td><td>A1</td></tr><tr><td>81-90</td><td>A2</td></tr><tr><td>71-80</td><td>B1</td></tr><tr><td>61-70</td><td>B2</td></tr></tbody>
                    </table>
                    <table style={{ flex: 1 }}>
                      <thead><tr><th>Marks Range</th><th style={{ width: '25%' }}>Grade</th></tr></thead>
                      <tbody><tr><td>51-60</td><td>C1</td></tr><tr><td>41-50</td><td>C2</td></tr><tr><td>33-40</td><td>D</td></tr><tr><td>32 & Below</td><td>E (Failed)</td></tr></tbody>
                    </table>
                  </div>
                </div>

              </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

export default ReportCardPrintView;
