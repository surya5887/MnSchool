import React, { useState, useEffect } from 'react';
import { getSchoolSettings, type SchoolSettingsData } from '../services/settingsService';
import { ArrowLeft, Printer, Loader } from 'lucide-react';
import { getExamSchedulesByTerm, type ExamScheduleData } from '../services/examService';
import { getSequenceIndex } from '../services/classService';

interface DateSheetProps {
  scheduleData: ExamScheduleData;
  onClose: () => void;
}

const safeParseMasterRow = (rawSubject: string): { classes?: string[]; subjects?: Record<string, string> } => {
  try {
    const parsed = JSON.parse(rawSubject || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const DateSheetPrintView: React.FC<DateSheetProps> = ({ scheduleData, onClose }) => {
  const [settings, setSettings] = useState<SchoolSettingsData | null>(null);
  const [allSchedules, setAllSchedules] = useState<ExamScheduleData[]>([]);
  const [loading, setLoading] = useState(true);
  const viewMode: 'combined' | 'class' = scheduleData.classId === 'MASTER' ? 'combined' : 'class';

  const parseLocalDate = (dateStr: string) => {
    if (!dateStr) return NaN;
    const parts = dateStr.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getTime();
    }
    return new Date(dateStr).getTime();
  };

  const rawTermUpper = (scheduleData.examTerm || 'EXAM').trim().toUpperCase();
  const termPhrase = /\b(EXAM|EXAMINATION|TEST)\b/i.test(rawTermUpper)
    ? rawTermUpper
    : `${rawTermUpper} EXAM`;

  const formatTermHeading = (term: string, session?: string) => {
    const clean = (term || '').trim().toUpperCase();
    const title = !clean
      ? 'DATE SHEET'
      : clean.endsWith('DATE SHEET')
        ? clean
        : `${clean} DATE SHEET`;
    return `${title} (${session || '2026-27'})`;
  };

  const resolvedSession = scheduleData.session || settings?.activeSession || '2026-2027';
  const sessionStartYear = resolvedSession.split('-')[0] || String(new Date().getFullYear());
  const resolvedFeeDueText =
    scheduleData.feeDueText !== undefined
      ? scheduleData.feeDueText.trim()
      : (scheduleData.examTerm || '').trim().toLowerCase().includes('half yearly')
        ? `SEP ${sessionStartYear}`
        : '';
  const resolvedTiming = (scheduleData.examTiming || '').trim() || '8:00 am to 11:00 am';

  const defaultEngRules = [
    `${termPhrase} will start soon.`,
    `Exam timing ${resolvedTiming}.`,
    resolvedFeeDueText
      ? `All guardians are required to clear all the dues till ${resolvedFeeDueText} before examination otherwise the school will not allow your ward to appear in exam.`
      : `All guardians are required to clear all pending dues before examination otherwise the school will not allow your ward to appear in exam.`,
    "Teacher parents meeting will be held soon."
  ];

  const defaultHinRules = [
    `विद्यालय में ${termPhrase} जल्द शुरू हो रहे हैं।`,
    `परीक्षा समय: ${resolvedTiming}।`,
    resolvedFeeDueText
      ? `सभी अभिभावकों से अनुरोध है कि अपना ${resolvedFeeDueText} तक का बकाया शुल्क परीक्षा से पूर्व विद्यालय में जमा कराये।`
      : `सभी अभिभावकों से अनुरोध है कि अपना सभी बकाया शुल्क परीक्षा से पूर्व विद्यालय में जमा कराये।`,
    "Exam Copies शिक्षक अभिभावक मीटिंग में दिखाई जाएंगी।"
  ];

  const engRules = (scheduleData.engRules && scheduleData.engRules.length > 0) ? scheduleData.engRules : defaultEngRules;
  const hinRules = (scheduleData.hinRules && scheduleData.hinRules.length > 0) ? scheduleData.hinRules : defaultHinRules;

  useEffect(() => {
    const fetchData = async () => {
      try {
        const set = await getSchoolSettings();
        if (set) setSettings(set);
        
        if (scheduleData.classId === 'MASTER') {
           setAllSchedules([scheduleData]);
        } else if (scheduleData.examTerm) {
          const schedules = await getExamSchedulesByTerm(scheduleData.examTerm);
          // Filter out any MASTER schedules from the class-wise fetch just in case
          setAllSchedules(schedules.filter(s => s.classId !== 'MASTER'));
        } else {
          setAllSchedules([scheduleData]);
        }
      } catch (err) {
        console.error("Error fetching data:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [scheduleData]);

  let sortedDates: string[] = [];
  let sortedClasses: string[] = [];
  let masterSortedRows: { date: string; subjects: Record<string, string> }[] = [];
  
  if (scheduleData.classId === 'MASTER') {
     if (scheduleData.schedule && scheduleData.schedule.length > 0) {
        const firstRow = safeParseMasterRow(scheduleData.schedule[0].subject);
        sortedClasses = Array.from(new Set((firstRow.classes || []) as string[]));
        masterSortedRows = scheduleData.schedule
          .filter(s => Boolean(s.date))
          .sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date))
          .map(s => {
            const parsed = safeParseMasterRow(s.subject);
            return { date: s.date, subjects: parsed.subjects || {} };
          });
        sortedDates = masterSortedRows.map(r => r.date);
     }
  } else {
    const uniqueDatesSet = new Set<string>();
    allSchedules.forEach(sched => {
      sched.schedule.forEach(item => {
        if (item.date) uniqueDatesSet.add(item.date);
      });
    });
    
    sortedDates = Array.from(uniqueDatesSet).sort((a, b) => parseLocalDate(a) - parseLocalDate(b));
    
    sortedClasses = [...new Set(allSchedules.map(s => s.classId))].sort((a, b) => {
      const seqDiff = getSequenceIndex(a) - getSequenceIndex(b);
      if (seqDiff !== 0) return seqDiff;
      return a.localeCompare(b);
    });
  }

  const getDayOfWeek = (dateString: string) => {
    const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const ts = parseLocalDate(dateString);
    if (isNaN(ts)) return '';
    return days[new Date(ts).getDay()];
  };

  const formatDate = (dateString: string) => {
    const ts = parseLocalDate(dateString);
    if (isNaN(ts)) return dateString;
    const d = new Date(ts);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
  };

  const toRoman = (className: string) => {
    const map: Record<string, string> = {
      'PLAY': 'PLAY',
      'NURSERY': 'NUR',
      'L.K.G.': 'LKG',
      'LKG': 'LKG',
      'U.K.G.': 'UKG',
      'UKG': 'UKG',
      'FIRST (1ST)': 'I',
      'SECOND (2ND)': 'II',
      'THIRD (3RD)': 'III',
      'FOURTH (4TH)': 'IV',
      'FIFTH (5TH)': 'V',
      'SIXTH (6TH)': 'VI',
      'SEVENTH (7TH)': 'VII',
      'EIGHTH (8TH)': 'VIII',
      'NINTH (9TH)': 'IX',
      'TENTH (10TH)': 'X',
      'ELEVENTH (11TH)': 'XI',
      'TWELFTH (12TH)': 'XII'
    };
    const key = (className || '').trim().toUpperCase();
    if (map[key]) return map[key];
    const numMatch = key.match(/^(?:CLASS|STD|STANDARD|GRADE)\s*(\d{1,2}|[IVX]+)$/i);
    if (numMatch) {
      const romans: Record<string, string> = {
        '1': 'I', '2': 'II', '3': 'III', '4': 'IV', '5': 'V', '6': 'VI',
        '7': 'VII', '8': 'VIII', '9': 'IX', '10': 'X', '11': 'XI', '12': 'XII'
      };
      return romans[numMatch[1]] || numMatch[1];
    }
    return (className || '').trim();
  };

  if (loading) {
    return (
      <div className="print-wrapper" style={{ position: 'fixed', inset: 0, background: '#e5e7eb', zIndex: 100000, display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center', justifyContent: 'center' }}>
        <Loader className="animate-spin" size={48} color="var(--primary)" />
        <button className="btn-secondary" onClick={onClose}>
          <ArrowLeft size={16} /> Back
        </button>
      </div>
    );
  }

  // Pre-sort scheduleData.schedule if needed
  const classSortedSchedule = [...scheduleData.schedule].sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date));

  return (
    <div className="print-wrapper" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: '#e5e7eb', zIndex: 100000, overflowY: 'auto' }}>
      <div className="print-hide" style={{ background: 'white', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', position: 'sticky', top: 0, zIndex: 10 }}>
        <button className="btn-secondary" onClick={onClose}>
          <ArrowLeft size={20} /> Back
        </button>
        


        <button className="btn-primary" onClick={() => window.print()}>
          <Printer size={20} /> Print Date Sheet
        </button>
      </div>

      <style>
        {`
          @media print {
            .print-hide { display: none !important; }
            body, html { margin: 0 !important; padding: 0 !important; height: auto !important; overflow: visible !important; background: white !important; }
            body * { visibility: hidden; }
            .print-wrapper { position: static !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; background: white !important; display: block !important; height: auto !important; width: 100% !important; }
            .print-wrapper * { visibility: visible; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { margin: 4mm; size: ${viewMode === 'combined' ? 'A4 landscape' : 'A4 portrait'}; }
          }
          
          .ds-container {
            width: ${viewMode === 'combined' ? '297mm' : '210mm'};
            min-height: ${viewMode === 'combined' ? '210mm' : '297mm'};
            background: white;
            margin: 20px auto;
            padding: 4mm;
            box-sizing: border-box;
            color: black;
            font-family: 'Times New Roman', Times, serif;
          }

          @media print {
            .ds-container { margin: 0 !important; padding: 0 !important; width: 100% !important; min-height: auto !important; box-shadow: none !important; border: none !important; }
          }

          .ds-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; }
          .ds-header-left { flex: 1; text-align: center; padding-top: 5px; }
          .ds-header-left h1 { font-size: 26px; font-weight: bold; text-transform: uppercase; margin: 0 0 5px 0; letter-spacing: 1px; color: #1e3a8a; }
          .ds-header-left h2 { font-size: 16px; text-transform: uppercase; margin: 0; font-weight: bold; letter-spacing: 0.5px; }
          
          .ds-header-right { 
            width: 380px; 
            border: 1px solid #000; 
            padding: 8px; 
            font-size: 13px; 
            font-family: Arial, sans-serif;
            line-height: 1.6;
          }
          .ds-header-right div { border-bottom: 1px dotted #999; margin-bottom: 4px; padding-bottom: 2px; }

          table.ds-table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 10px; text-align: center; font-family: Arial, sans-serif; font-size: 12px; }
          table.ds-table th, table.ds-table td { border: 1px solid #000; padding: 4px 3px; word-wrap: break-word; overflow-wrap: break-word; word-break: normal; white-space: normal; }
          table.ds-table th { font-weight: bold; font-size: 12px; background: #f9fafb; }
          
          .ds-rules-container { display: flex; gap: 10px; font-family: Arial, sans-serif; font-size: 12px; margin-top: 10px; }
          .ds-rule-box { flex: 1; border: 1px solid #000; padding: 6px; }
          .ds-rule-box h3 { margin: 0 0 4px 0; font-size: 13px; font-weight: bold; text-decoration: underline; }
          .ds-rule-box p { margin: 0 0 2px 0; line-height: 1.2; font-size: 11px; }
          
          .ds-class-wise-header {
            text-align: center;
            border-bottom: 2px solid #b91c1c;
            padding-bottom: 20px;
            margin-bottom: 20px;
          }
          .ds-class-wise-header h1 { font-size: 32px; font-weight: 900; color: #b91c1c; margin: 0 0 5px 0; font-family: 'Arial Black', Impact, sans-serif; letter-spacing: 1px; }
        `}
      </style>

      <div className="ds-container">
        
        {viewMode === 'combined' ? (
          <>
            <div className="ds-header">
              <div className="ds-header-left">
                <h1>{settings?.schoolName || 'M.N. PUBLIC SCHOOL'}</h1>
                <h2 contentEditable suppressContentEditableWarning>
                  {scheduleData.customHeading?.trim() || formatTermHeading(scheduleData.examTerm, resolvedSession)}
                </h2>
              </div>
              
              <div className="ds-header-right" contentEditable suppressContentEditableWarning>
                <div>Name: ..................................................................................</div>
                <div>Father's name: Mr. .........................................................</div>
                <div>Class: ..................................................................................</div>
                <div style={{borderBottom: 'none'}}>
                  Fee balance: .................................... {resolvedFeeDueText ? `till ${resolvedFeeDueText}.` : 'before exam.'}
                </div>
              </div>
            </div>

            <table className="ds-table">
              <thead>
                <tr>
                  <th style={{width: '150px', background: 'transparent', textAlign: 'center'}}>
                    <div style={{borderBottom: '1px solid #000', paddingBottom: '2px', fontSize: '13px'}}>CLASS &rarr;</div>
                    <div style={{paddingTop: '2px', fontSize: '13px'}}>DATES/DAY &darr;</div>
                  </th>
                  {sortedClasses.map(c => (
                    <th key={c} style={{background: 'transparent', padding: '4px 2px', textAlign: 'center'}} contentEditable suppressContentEditableWarning>{toRoman(c)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {scheduleData.classId === 'MASTER' ? (
                  masterSortedRows.map((row, idx) => (
                    <tr key={idx}>
                      <td style={{fontWeight: 'bold', fontSize: '14px', textAlign: 'center', padding: '2px 2px'}}>
                        {formatDate(row.date)}<br/>
                        {getDayOfWeek(row.date)}
                      </td>
                      {sortedClasses.map(classId => {
                        const subjectName = row.subjects[classId] || '';
                        return (
                          <td key={classId} style={{ fontWeight: subjectName ? 'bold' : 'normal', textAlign: 'center', fontSize: '11px', padding: '1px 1px' }} contentEditable suppressContentEditableWarning>
                            {subjectName ? subjectName.toUpperCase() : '-'}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                ) : (
                  sortedDates.map((date, idx) => (
                    <tr key={idx}>
                      <td style={{fontWeight: 'bold', fontSize: '14px', textAlign: 'center', padding: '2px 2px'}}>
                        {formatDate(date)}<br/>
                        {getDayOfWeek(date)}
                      </td>
                      {sortedClasses.map(classId => {
                        const classSched = allSchedules.find(s => s.classId === classId);
                        const subjectItem = classSched?.schedule.find(item => item.date === date);
                        const subjectName = subjectItem?.subject || '';
                        return (
                          <td key={classId} style={{ fontWeight: subjectName ? 'bold' : 'normal', textAlign: 'center', fontSize: '11px', padding: '1px 1px' }} contentEditable suppressContentEditableWarning>
                            {subjectName ? subjectName.toUpperCase() : '-'}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </>
        ) : (
          <>
            {/* Class Wise View Layout */}
            <div className="ds-class-wise-header">
              <h1>{settings?.schoolName || 'M.N. PUBLIC SCHOOL'}</h1>
              <p style={{margin: '0 0 10px 0', fontSize: '14px', fontWeight: 'bold'}}>{settings?.recognitionText}</p>
              <h2 style={{ fontSize: '20px', textTransform: 'uppercase', margin: '0', color: '#1e3a8a', textDecoration: 'underline' }} contentEditable suppressContentEditableWarning>
                {scheduleData.customHeading?.trim() || formatTermHeading(scheduleData.examTerm, resolvedSession)}
              </h2>
              <h3 style={{ fontSize: '18px', margin: '10px 0 0 0', color: '#333' }}>Class: {scheduleData.classId}</h3>
            </div>
            
            <table className="ds-table" style={{ fontSize: '14px' }}>
              <thead>
                <tr>
                  <th style={{ padding: '10px', width: '60px' }}>S.NO</th>
                  <th style={{ padding: '10px' }}>DATE / DAY</th>
                  <th style={{ padding: '10px' }}>SUBJECT</th>
                  <th style={{ padding: '10px' }}>TIMING</th>
                </tr>
              </thead>
              <tbody>
                {classSortedSchedule.map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ padding: '10px', fontWeight: 'bold' }}>{idx + 1}</td>
                    <td style={{ padding: '10px', textAlign: 'left', paddingLeft: '20px', fontWeight: 'bold' }} contentEditable suppressContentEditableWarning>
                      {formatDate(item.date)} ({getDayOfWeek(item.date)})
                    </td>
                    <td style={{ padding: '10px', fontWeight: 'bold' }} contentEditable suppressContentEditableWarning>{item.subject.toUpperCase()}</td>
                    <td style={{ padding: '10px' }} contentEditable suppressContentEditableWarning>{item.startTime} to {item.endTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {/* Footer Rules Section (Always present) */}
        <div className="ds-rules-container">
          <div className="ds-rule-box" contentEditable suppressContentEditableWarning>
            <h3>Rules & Regulations-</h3>
            {engRules.map((rule, i) => (
              <p key={i}><strong>{i+1}.</strong> {rule}</p>
            ))}
          </div>
          
          <div className="ds-rule-box" contentEditable suppressContentEditableWarning>
            <h3>नियम व शर्तें-</h3>
            {hinRules.map((rule, i) => (
              <p key={i}><strong>{i+1}.</strong> {rule}</p>
            ))}
          </div>
        </div>
        
      </div>
    </div>
  );
};

export default DateSheetPrintView;
