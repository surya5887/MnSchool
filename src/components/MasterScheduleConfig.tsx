import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Plus, Trash2, Save, Printer, Settings, Check, Calendar, Edit3 } from 'lucide-react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  getExamSchedulesByClass,
  saveExamSchedule,
  deleteExamSchedule,
  type ExamScheduleData
} from '../services/examService';
import { resolveActiveSession } from '../services/settingsService';
import { resolveClassSubjects } from '../utils/subjectUtils';

const PRESET_EXAM_TERMS = [
  'Unit Test 1',
  'Quarterly Exam',
  'Half Yearly Exam',
  'Unit Test 2',
  'Pre-Board Exam',
  'Annual Exam',
];

const CUSTOM_TERM_VALUE = '__CUSTOM__';

const safeParseMasterRow = (rawSubject: string): { classes?: string[]; subjects?: Record<string, string> } => {
  try {
    const parsed = JSON.parse(rawSubject || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

interface Props {
  examTerm: string;
  allClasses: { className: string; subjects?: unknown }[];
  onBack: () => void;
  onPreview: (data: ExamScheduleData) => void;
  onTermChange?: (newTerm: string) => void;
}

const MasterScheduleConfig: React.FC<Props> = ({ examTerm, allClasses, onBack, onPreview, onTermChange }) => {
  const [loading, setLoading] = useState(true);
  const [savedSchedules, setSavedSchedules] = useState<ExamScheduleData[]>([]);
  const [selectedTerm, setSelectedTerm] = useState(examTerm || 'Half Yearly Exam');
  const [isCustomTerm, setIsCustomTerm] = useState(false);
  const [customTermName, setCustomTermName] = useState('');

  const [masterClasses, setMasterClasses] = useState<string[]>([]);
  const [rows, setRows] = useState<{ date: string; subjects: Record<string, string> }[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeSessionName, setActiveSessionName] = useState('2026-2027');

  // Flexible Print Header, Timing, Fee Due & Rules options
  const [showPrintOptions, setShowPrintOptions] = useState(false);
  const [customHeading, setCustomHeading] = useState('');
  const [examTiming, setExamTiming] = useState('8:00 am to 11:00 am');
  const [feeDueText, setFeeDueText] = useState('');
  const [customRulesEnabled, setCustomRulesEnabled] = useState(false);
  const [engRulesText, setEngRulesText] = useState('');
  const [hinRulesText, setHinRulesText] = useState('');

  const uniqueClassNames = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    allClasses.forEach(c => {
      const name = (c.className || '').trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    });
    return list;
  }, [allClasses]);

  const availableClassNames = useMemo(() => {
    const set = new Set<string>([...uniqueClassNames, ...masterClasses]);
    return Array.from(set);
  }, [uniqueClassNames, masterClasses]);

  const allTermOptions = useMemo(() => {
    const set = new Set<string>(PRESET_EXAM_TERMS);
    savedSchedules.forEach(s => {
      if (s.examTerm?.trim()) set.add(s.examTerm.trim());
    });
    if (examTerm?.trim()) set.add(examTerm.trim());
    return Array.from(set);
  }, [savedSchedules, examTerm]);

  const subjectSuggestions = useMemo(() => {
    const set = new Set<string>([
      'English', 'Hindi', 'Maths', 'Science', 'S.ST.', 'E.V.S.', 'Urdu',
      'G.K.', 'Drawing', 'Computer', 'Oral', 'Writing', 'Phonics', 'N/A',
    ]);
    allClasses.forEach(c => {
      resolveClassSubjects(c.subjects, []).forEach(sub => set.add(sub.toUpperCase()));
    });
    return Array.from(set);
  }, [allClasses]);

  const effectiveTerm = isCustomTerm ? customTermName.trim() : selectedTerm;
  const normalizedEffectiveTerm = effectiveTerm.toLowerCase();
  const activeSavedSchedule = savedSchedules.find(
    s => (s.examTerm || '').trim().toLowerCase() === normalizedEffectiveTerm
  );

  const sessionStartYear = (activeSessionName || '').split('-')[0] || String(new Date().getFullYear());

  const applyScheduleToEditor = (termName: string, list: ExamScheduleData[], sessYear = sessionStartYear) => {
    const targetLower = (termName || '').trim().toLowerCase();
    const termSched = list.find(s => (s.examTerm || '').trim().toLowerCase() === targetLower);
    if (termSched) {
      if (termSched.schedule && termSched.schedule.length > 0) {
        const firstRow = safeParseMasterRow(termSched.schedule[0].subject);
        const parsedClasses = Array.from(new Set((firstRow.classes || []) as string[]));
        setMasterClasses(parsedClasses.length > 0 ? parsedClasses : uniqueClassNames);

        const loadedRows = termSched.schedule.map(item => {
          const parsed = safeParseMasterRow(item.subject);
          return {
            date: item.date || '',
            subjects: parsed.subjects || {}
          };
        });
        setRows(loadedRows);
      } else {
        setMasterClasses(uniqueClassNames);
        setRows([{ date: '', subjects: {} }]);
      }

      setCustomHeading(termSched.customHeading || '');
      setExamTiming(termSched.examTiming || '8:00 am to 11:00 am');
      setFeeDueText(
        termSched.feeDueText !== undefined
          ? termSched.feeDueText
          : (termName.toLowerCase().includes('half yearly') ? `SEP ${sessYear}` : '')
      );

      if ((termSched.engRules && termSched.engRules.length > 0) || (termSched.hinRules && termSched.hinRules.length > 0)) {
        setCustomRulesEnabled(true);
        setEngRulesText((termSched.engRules || []).join('\n'));
        setHinRulesText((termSched.hinRules || []).join('\n'));
      } else {
        setCustomRulesEnabled(false);
        setEngRulesText('');
        setHinRulesText('');
      }
    } else {
      setMasterClasses(uniqueClassNames);
      setRows([{ date: '', subjects: {} }]);
      setCustomHeading('');
      setExamTiming('8:00 am to 11:00 am');
      setFeeDueText(termName.toLowerCase().includes('half yearly') ? `SEP ${sessYear}` : '');
      setCustomRulesEnabled(false);
      setEngRulesText('');
      setHinRulesText('');
    }
  };

  useEffect(() => {
    const loadMaster = async () => {
      try {
        const [existing, activeSess] = await Promise.all([
          getExamSchedulesByClass('MASTER'),
          resolveActiveSession(),
        ]);
        const resolvedSess = activeSess || '2026-2027';
        const yr = resolvedSess.split('-')[0] || String(new Date().getFullYear());
        setActiveSessionName(resolvedSess);
        setSavedSchedules(existing);
        const initialTerm = examTerm?.trim() || 'Half Yearly Exam';
        setSelectedTerm(initialTerm);
        setIsCustomTerm(false);
        applyScheduleToEditor(initialTerm, existing, yr);
      } catch (err) {
        console.error("Error loading master schedules:", err);
        setMasterClasses(uniqueClassNames);
        setRows([{ date: '', subjects: {} }]);
      } finally {
        setLoading(false);
      }
    };
    loadMaster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectTerm = (val: string) => {
    if (val === CUSTOM_TERM_VALUE) {
      setIsCustomTerm(true);
      setCustomTermName('');
      setCustomHeading('');
      setFeeDueText('');
      return;
    }
    setIsCustomTerm(false);
    setSelectedTerm(val);
    onTermChange?.(val);
    applyScheduleToEditor(val, savedSchedules);
  };

  const handleCopyFromSchedule = (sourceTerm: string) => {
    if (!sourceTerm) return;
    const source = savedSchedules.find(s => (s.examTerm || '').trim().toLowerCase() === sourceTerm.trim().toLowerCase());
    if (!source || !source.schedule) return;
    const firstRow = source.schedule.length > 0 ? safeParseMasterRow(source.schedule[0].subject) : { classes: uniqueClassNames };
    const parsedClasses = Array.from(new Set((firstRow.classes || []) as string[]));
    setMasterClasses(parsedClasses.length > 0 ? parsedClasses : uniqueClassNames);
    const copiedRows = source.schedule.map(item => {
      const parsed = safeParseMasterRow(item.subject);
      return { date: item.date || '', subjects: { ...(parsed.subjects || {}) } };
    });
    if (copiedRows.length > 0) setRows(copiedRows);
    if (source.examTiming) setExamTiming(source.examTiming);
    toast.success(`Copied layout & subjects from "${sourceTerm}"`);
  };

  const toggleClass = (cName: string) => {
    if (masterClasses.includes(cName)) {
      setMasterClasses(prev => prev.filter(c => c !== cName));
    } else {
      const next = [...masterClasses, cName];
      const ordered = availableClassNames.filter(name => next.includes(name));
      setMasterClasses(ordered);
    }
  };

  const addRow = () => setRows(prev => [...prev, { date: '', subjects: {} }]);
  const removeRow = (index: number) => setRows(prev => prev.filter((_, i) => i !== index));

  const sortRowsByDate = () => {
    setRows(prev => [...prev].sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return a.date.localeCompare(b.date);
    }));
    toast.success('Sorted rows by date');
  };

  const updateDate = (index: number, val: string) => {
    const newRows = [...rows];
    newRows[index] = { ...newRows[index], date: val };
    setRows(newRows);
  };

  const updateSubject = (rowIndex: number, cName: string, val: string) => {
    const newRows = [...rows];
    const currentSubjects = { ...(newRows[rowIndex].subjects || {}) };
    currentSubjects[cName] = val;
    newRows[rowIndex] = { ...newRows[rowIndex], subjects: currentSubjects };
    setRows(newRows);
  };

  const getDayOfWeek = (dateString: string) => {
    if (!dateString) return '';
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const parts = dateString.split('-');
    const d = (parts.length === 3 && parts[0].length === 4)
      ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      : new Date(dateString);
    if (isNaN(d.getTime())) return '';
    return days[d.getDay()];
  };

  const buildScheduleData = (): ExamScheduleData | null => {
    if (!effectiveTerm) {
      toast.error('Please select or enter an Exam Term name first.');
      return null;
    }
    if (masterClasses.length === 0) {
      toast.error('Please select at least one class to include.');
      return null;
    }
    if (rows.length === 0) {
      toast.error('Please add at least one exam date row.');
      return null;
    }
    const seenDates = new Set<string>();
    for (let idx = 0; idx < rows.length; idx++) {
      const d = (rows[idx].date || '').trim();
      if (!d) {
        toast.error(`Row #${idx + 1} is missing an exam date.`);
        return null;
      }
      if (seenDates.has(d)) {
        toast.error(`Duplicate exam date detected: ${d}. Each row must have a unique date.`);
        return null;
      }
      seenDates.add(d);
    }
    const schedule = rows.map(r => ({
      date: r.date.trim(),
      startTime: '',
      endTime: '',
      subject: JSON.stringify({
        classes: masterClasses,
        subjects: r.subjects
      })
    }));

    return {
      classId: 'MASTER',
      examTerm: effectiveTerm,
      session: activeSessionName,
      schedule,
      customHeading: customHeading.trim(),
      examTiming: examTiming.trim() || '8:00 am to 11:00 am',
      feeDueText: feeDueText.trim(),
      engRules: customRulesEnabled ? engRulesText.split('\n').map(s => s.trim()).filter(Boolean) : [],
      hinRules: customRulesEnabled ? hinRulesText.split('\n').map(s => s.trim()).filter(Boolean) : [],
    };
  };

  const persistSchedule = async (data: ExamScheduleData) => {
    const savedId = await saveExamSchedule(data);
    const savedRecord: ExamScheduleData = { ...data, id: savedId };
    setSavedSchedules(prev => {
      const targetLower = data.examTerm.trim().toLowerCase();
      const idx = prev.findIndex(s => (s.examTerm || '').trim().toLowerCase() === targetLower);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = savedRecord;
        return updated;
      }
      return [...prev, savedRecord];
    });
    setIsCustomTerm(false);
    setSelectedTerm(data.examTerm);
    onTermChange?.(data.examTerm);
    return savedRecord;
  };

  const handleSave = async () => {
    const data = buildScheduleData();
    if (!data) return;
    setIsSaving(true);
    try {
      await persistSchedule(data);
      toast.success(`Saved Master Date Sheet for "${data.examTerm}"!`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to save master schedule.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreviewUnsaved = () => {
    const data = buildScheduleData();
    if (!data) return;
    onPreview(data);
  };

  const handlePreviewClick = async () => {
    const data = buildScheduleData();
    if (!data) return;
    setIsSaving(true);
    try {
      const savedRecord = await persistSchedule(data);
      onPreview(savedRecord);
    } catch (err) {
      console.error(err);
      toast.error('Failed to save before preview.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCurrentTerm = async () => {
    if (isDeleting || isSaving || !activeSavedSchedule?.id) return;
    if (!window.confirm(`Delete saved Master Date Sheet for "${activeSavedSchedule.examTerm}"?`)) return;
    setIsDeleting(true);
    try {
      await deleteExamSchedule(activeSavedSchedule.id);
      const updated = savedSchedules.filter(s => s.id !== activeSavedSchedule.id);
      setSavedSchedules(updated);
      applyScheduleToEditor(effectiveTerm, updated);
      toast.success(`Deleted "${activeSavedSchedule.examTerm}" date sheet.`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete date sheet.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) return <div>Loading master schedule...</div>;

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button className="btn-secondary" style={{ padding: '8px 12px' }} onClick={onBack}>
            <ArrowLeft size={20} /> Back
          </button>
          <div>
            <h2 style={{ margin: 0 }}>Master Date Sheet Editor</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              Active Exam: <strong>{effectiveTerm || 'Custom Exam (enter name below)'}</strong>
            </p>
          </div>
        </div>

        <button
          className="btn-secondary"
          onClick={() => setShowPrintOptions(prev => !prev)}
          style={{ padding: '8px 16px', fontSize: '0.9rem' }}
        >
          <Settings size={16} /> {showPrintOptions ? 'Hide Print Options' : 'Heading, Timing & Rules'}
        </button>
      </div>

      {/* Exam Term Selection & Saved Date Sheets */}
      <div className="glass-panel" style={{ padding: '20px 24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 240px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              <Edit3 size={15} /> Exam Term / Type
            </label>
            <select
              className="glass-input"
              style={{ width: '100%', margin: 0, fontWeight: 600 }}
              value={isCustomTerm ? CUSTOM_TERM_VALUE : selectedTerm}
              onChange={e => handleSelectTerm(e.target.value)}
            >
              {allTermOptions.map(term => {
                const isSaved = savedSchedules.some(s => s.examTerm === term);
                return (
                  <option key={term} value={term}>
                    {term}{isSaved ? ' (Saved)' : ''}
                  </option>
                );
              })}
              <option value={CUSTOM_TERM_VALUE}>+ Custom Exam Name...</option>
            </select>
          </div>

          {isCustomTerm && (
            <div style={{ flex: '1 1 260px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                Enter Custom Exam Name
              </label>
              <input
                type="text"
                className="glass-input"
                style={{ width: '100%', margin: 0 }}
                placeholder="e.g. Monthly Test Dec, 1st Terminal Exam"
                value={customTermName}
                onChange={e => setCustomTermName(e.target.value)}
                autoFocus
              />
            </div>
          )}

          {savedSchedules.some(s => s.examTerm !== effectiveTerm) && (
            <div style={{ flex: '1 1 220px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Copy Layout From Existing
              </label>
              <select
                className="glass-input"
                style={{ width: '100%', margin: 0 }}
                value=""
                onChange={e => handleCopyFromSchedule(e.target.value)}
              >
                <option value="">-- Copy classes & rows --</option>
                {savedSchedules
                  .filter(s => s.examTerm !== effectiveTerm)
                  .map(s => (
                    <option key={s.examTerm} value={s.examTerm}>{s.examTerm}</option>
                  ))}
              </select>
            </div>
          )}

          {activeSavedSchedule?.id && (
            <div>
              <button
                className="btn-secondary"
                disabled={isDeleting || isSaving}
                onClick={handleDeleteCurrentTerm}
                style={{ color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)', padding: '10px 14px', opacity: isDeleting ? 0.6 : 1 }}
                title="Delete this saved date sheet"
              >
                <Trash2 size={16} /> {isDeleting ? 'Deleting...' : 'Delete Saved'}
              </button>
            </div>
          )}
        </div>

        {savedSchedules.length > 0 && (
          <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid rgba(0,0,0,0.06)', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', marginRight: '4px' }}>
              Saved Date Sheets:
            </span>
            {savedSchedules.map(s => {
              const isActive = !isCustomTerm && selectedTerm === s.examTerm;
              return (
                <button
                  key={s.examTerm}
                  onClick={() => handleSelectTerm(s.examTerm)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 12px',
                    borderRadius: '20px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid ' + (isActive ? 'var(--primary-color)' : 'rgba(99, 102, 241, 0.25)'),
                    background: isActive ? 'var(--primary-color)' : 'rgba(255,255,255,0.7)',
                    color: isActive ? 'white' : 'var(--text-main)'
                  }}
                >
                  <Check size={13} /> {s.examTerm}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsible Print Heading, Timing & Rules Settings */}
      {showPrintOptions && (
        <div className="glass-panel" style={{ padding: '20px 24px', marginBottom: '24px' }}>
          <h3 style={{ marginTop: 0, marginBottom: '16px', fontSize: '1.05rem' }}>
            Print Heading, Timing & Rules (Optional)
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Custom Date Sheet Heading (optional)
              </label>
              <input
                type="text"
                className="glass-input"
                style={{ width: '100%', margin: 0 }}
                placeholder={`Auto: ${effectiveTerm ? `${effectiveTerm.toUpperCase()} DATE SHEET` : 'DATE SHEET'}`}
                value={customHeading}
                onChange={e => setCustomHeading(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Exam Timing
              </label>
              <input
                type="text"
                className="glass-input"
                style={{ width: '100%', margin: 0 }}
                placeholder="e.g. 8:00 am to 11:00 am"
                value={examTiming}
                onChange={e => setExamTiming(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Fee Clearance Month (optional)
              </label>
              <input
                type="text"
                className="glass-input"
                style={{ width: '100%', margin: 0 }}
                placeholder="e.g. SEP 2026, FEB 2027 (blank = generic)"
                value={feeDueText}
                onChange={e => setFeeDueText(e.target.value)}
              />
            </div>
          </div>

          <div style={{ marginTop: '16px' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
              <input
                type="checkbox"
                checked={customRulesEnabled}
                onChange={e => setCustomRulesEnabled(e.target.checked)}
              />
              Override Default English & Hindi Rules Text
            </label>

            {customRulesEnabled && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginTop: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    English Rules (one per line)
                  </label>
                  <textarea
                    rows={4}
                    className="glass-input"
                    style={{ width: '100%', resize: 'vertical' }}
                    placeholder="Enter custom English rules..."
                    value={engRulesText}
                    onChange={e => setEngRulesText(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Hindi Rules (one per line)
                  </label>
                  <textarea
                    rows={4}
                    className="glass-input"
                    style={{ width: '100%', resize: 'vertical' }}
                    placeholder="Enter custom Hindi rules..."
                    value={hinRulesText}
                    onChange={e => setHinRulesText(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Class Selection */}
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ marginTop: 0 }}>Select Classes to Include</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {availableClassNames.map(cName => (
            <button
              key={cName}
              onClick={() => toggleClass(cName)}
              style={{
                padding: '6px 12px',
                borderRadius: '20px',
                border: '1px solid ' + (masterClasses.includes(cName) ? 'var(--primary-color)' : '#ddd'),
                background: masterClasses.includes(cName) ? 'var(--primary-color)' : 'transparent',
                color: masterClasses.includes(cName) ? 'white' : 'var(--text-main)',
                cursor: 'pointer'
              }}
            >
              {cName}
            </button>
          ))}
        </div>
      </div>

      {/* Master Schedule Table */}
      <div className="glass-panel" style={{ padding: '24px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '800px' }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: '12px', borderBottom: '2px solid #eee', minWidth: '160px' }}>Date</th>
              {masterClasses.map(c => (
                <th key={c} style={{ textAlign: 'center', padding: '12px', borderBottom: '2px solid #eee', minWidth: '140px' }}>{c}</th>
              ))}
              <th style={{ padding: '12px', borderBottom: '2px solid #eee', width: '60px' }}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td style={{ padding: '8px', borderBottom: '1px solid #eee', verticalAlign: 'top' }}>
                  <input type="date" className="glass-input" style={{ width: '100%', margin: 0 }} value={row.date} onChange={e => updateDate(i, e.target.value)} />
                  <div style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '4px', fontWeight: 500 }}>
                    {getDayOfWeek(row.date)}
                  </div>
                </td>
                {masterClasses.map(c => (
                  <td key={c} style={{ padding: '8px', borderBottom: '1px solid #eee', verticalAlign: 'top' }}>
                    <input type="text" list="master-schedule-subjects" className="glass-input" style={{ width: '100%', margin: 0, textAlign: 'center' }} placeholder="Subject" value={row.subjects[c] || ''} onChange={e => updateSubject(i, c, e.target.value)} />
                  </td>
                ))}
                <td style={{ padding: '8px', borderBottom: '1px solid #eee', textAlign: 'center' }}>
                  <button className="btn-secondary" style={{ padding: '6px', color: 'red' }} onClick={() => removeRow(i)}><Trash2 size={16}/></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <datalist id="master-schedule-subjects">
          {subjectSuggestions.map(sub => (
            <option key={sub} value={sub} />
          ))}
        </datalist>
        
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '16px' }}>
          <button className="btn-secondary" onClick={addRow}>
            <Plus size={16} /> Add Row
          </button>
          <button className="btn-secondary" onClick={sortRowsByDate}>
            <Calendar size={16} /> Sort Rows by Date
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '16px', marginTop: '24px', flexWrap: 'wrap' }}>
        <button className="btn-primary" onClick={handleSave} disabled={isSaving || isDeleting}>
          <Save size={20} /> {isSaving ? 'Saving...' : 'Save Master Schedule'}
        </button>
        <button className="btn-secondary" onClick={handlePreviewClick} disabled={isSaving || isDeleting}>
          <Printer size={20} /> Save &amp; Preview
        </button>
        <button className="btn-secondary" onClick={handlePreviewUnsaved} disabled={isSaving || isDeleting}>
          <Printer size={20} /> Preview Unsaved
        </button>
      </div>
    </motion.div>
  );
};

export default MasterScheduleConfig;
