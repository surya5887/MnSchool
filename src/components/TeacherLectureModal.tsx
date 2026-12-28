import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Clock, Calendar, BookOpen, Printer, Search, GraduationCap } from 'lucide-react';
import {
  DEFAULT_LECTURE_SLOTS,
  DEFAULT_TIMETABLE_DAYS,
  doesEntryMatchTeacher,
  formatLectureLabel,
  type TimetableEntry,
  type TimetableStructure,
} from '../services/timetableService';
import type { ClassData } from '../services/classService';

interface TeacherLectureItem {
  id: string;
  day: string;
  lectureIndex: number;
  lectureLabel: string;
  classId: string;
  className: string;
  subject: string;
  teacherLabel: string;
}

interface TeacherLectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  teacherName: string;
  teacherId?: string;
  classes: ClassData[];
  timetables: TimetableEntry[];
  structures: Record<string, TimetableStructure>;
  schoolName?: string;
}

const WEEK_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const getTodayDayName = () => {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[new Date().getDay()];
};

export const TeacherLectureModal: React.FC<TeacherLectureModalProps> = ({
  isOpen,
  onClose,
  teacherName,
  teacherId,
  classes,
  timetables,
  structures,
  schoolName,
}) => {
  const todayName = getTodayDayName();
  const [selectedDay, setSelectedDay] = useState<string>('ALL');
  const [aliasFilter, setAliasFilter] = useState<string>('');

  const { allLectures, dayNames, maxLectureIndex, todayLectures } = useMemo(() => {
    const classMap = new Map<string, ClassData>();
    classes.forEach((c) => {
      if (c.id) classMap.set(c.id, c);
    });

    const matched: TeacherLectureItem[] = [];
    const daySet = new Set<string>(DEFAULT_TIMETABLE_DAYS.filter((d) => !d.isHoliday).map((d) => d.name));
    let maxIdx = 6;

    timetables.forEach((entry) => {
      if (!doesEntryMatchTeacher(entry, teacherName, teacherId, aliasFilter)) return;

      const cls = classMap.get(entry.classId);
      if (!cls) return; // Ignore deleted / past-session classes not in active session
      const classLabel = `${cls.className}${cls.sections?.length ? ` (${cls.sections.join(', ')})` : ''}`;

      const struct = structures[entry.classId];
      if (struct?.days) {
        const dayObj = struct.days.find((d: any) =>
          (typeof d === 'string' ? d : d?.name)?.toLowerCase() === (entry.day || '').toLowerCase()
        );
        if (dayObj && typeof dayObj === 'object' && dayObj.isHoliday) return;
      }
      const slots = struct?.periods || DEFAULT_LECTURE_SLOTS;
      const slotObj = slots[entry.periodIndex];
      if (slotObj?.isBreak) return;
      const lectureLabel = formatLectureLabel(slotObj?.name || '', entry.periodIndex);

      if (entry.periodIndex > maxIdx) maxIdx = entry.periodIndex;
      if (entry.day) daySet.add(entry.day);

      matched.push({
        id: entry.id || `${entry.classId}-${entry.day}-${entry.periodIndex}`,
        day: entry.day,
        lectureIndex: entry.periodIndex,
        lectureLabel,
        classId: entry.classId,
        className: classLabel,
        subject: entry.subject,
        teacherLabel: entry.teacher,
      });
    });

    matched.sort((a, b) => {
      const da = WEEK_ORDER.indexOf(a.day);
      const db = WEEK_ORDER.indexOf(b.day);
      if (da !== db) return (da === -1 ? 99 : da) - (db === -1 ? 99 : db);
      return a.lectureIndex - b.lectureIndex;
    });

    const sortedDays = Array.from(daySet).sort((a, b) => {
      const ia = WEEK_ORDER.indexOf(a);
      const ib = WEEK_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const todayList = matched.filter((m) => m.day.toLowerCase() === todayName.toLowerCase());

    return {
      allLectures: matched,
      dayNames: sortedDays,
      maxLectureIndex: maxIdx,
      todayLectures: todayList,
    };
  }, [classes, timetables, structures, teacherName, teacherId, aliasFilter, todayName]);

  if (!isOpen) return null;

  const visibleDays =
    selectedDay === 'ALL'
      ? dayNames
      : selectedDay === 'TODAY'
        ? [todayName]
        : [selectedDay];

  // Collect global lecture headers aligned accurately across active class structures
  const activeClassStructures = classes
    .map((c) => (c.id ? structures[c.id] : undefined))
    .filter((s): s is TimetableStructure => Boolean(s && Array.isArray(s.periods) && s.periods.length > 0));
  const nonBreakColumns: { index: number; label: string }[] = [];
  for (let i = 0; i <= maxLectureIndex; i++) {
    const matchedAtIndex = allLectures.filter((l) => l.lectureIndex === i);
    const activeSlotsAtIndex = activeClassStructures
      .map((s) => s.periods[i])
      .filter((p): p is { name: string; isBreak: boolean } => Boolean(p));

    const hasNonBreakActiveSlot =
      activeSlotsAtIndex.length > 0
        ? activeSlotsAtIndex.some((p) => !p.isBreak)
        : !DEFAULT_LECTURE_SLOTS[i]?.isBreak;

    if (matchedAtIndex.length === 0 && !hasNonBreakActiveSlot) continue;

    const distinctLabels = Array.from(
      new Set(
        matchedAtIndex.length > 0
          ? matchedAtIndex.map((m) => m.lectureLabel)
          : activeSlotsAtIndex
              .filter((p) => !p.isBreak)
              .map((p) => formatLectureLabel(p.name, i))
      )
    ).filter(Boolean);

    const colLabel =
      distinctLabels.length === 1
        ? distinctLabels[0]
        : distinctLabels.length > 1
          ? `Lecture ${i + 1}`
          : formatLectureLabel(DEFAULT_LECTURE_SLOTS[i]?.name || '', i);

    nonBreakColumns.push({ index: i, label: colLabel });
  }
  nonBreakColumns.sort((a, b) => a.index - b.index);

  return createPortal(
    <div
      className="teacher-lecture-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(6px)',
        zIndex: 100000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          #root { display: none !important; }
          .teacher-lecture-modal-backdrop {
            position: static !important;
            inset: auto !important;
            display: block !important;
            background: white !important;
            backdrop-filter: none !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
          }
          .teacher-lecture-print-root {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            max-height: none !important;
            height: auto !important;
            background: white !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .teacher-lecture-print-scroll {
            overflow: visible !important;
            max-height: none !important;
            background: white !important;
            padding: 12px 0 !important;
          }
          .teacher-lecture-print-table {
            min-width: 0 !important;
            width: 100% !important;
            table-layout: fixed;
          }
          .teacher-lecture-print-table tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div
        className="teacher-lecture-print-root"
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          width: '96vw',
          maxWidth: '1160px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 26px',
            background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
            color: 'white',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ background: 'rgba(255,255,255,0.2)', padding: '12px', borderRadius: '14px', display: 'flex' }}>
              <Clock size={26} color="white" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>
                {schoolName ? `${schoolName} — ` : ''}My Lecture Timetable
              </h2>
              <div style={{ fontSize: '0.88rem', opacity: 0.92, marginTop: '2px' }}>
                Teacher: <strong>{teacherName}</strong> &bull; {todayLectures.length} Lecture{todayLectures.length === 1 ? '' : 's'} Today ({todayName}) &bull; {allLectures.length} Weekly Lectures
              </div>
            </div>
          </div>

          <div className="no-print" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => window.print()}
              style={{
                background: 'rgba(255,255,255,0.2)',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: '10px',
                padding: '8px 14px',
                fontWeight: 600,
                fontSize: '0.88rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Printer size={16} /> Print Lectures
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'rgba(255,255,255,0.2)',
                color: 'white',
                border: 'none',
                borderRadius: '10px',
                padding: '8px 10px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
              }}
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="teacher-lecture-print-scroll" style={{ padding: '22px 26px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px', background: '#f8fafc' }}>
          {/* Today's Lectures Quick Summary */}
          <div style={{ background: 'white', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Calendar size={18} color="#4f46e5" /> Today&apos;s Lectures ({todayName})
              </h3>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, padding: '4px 12px', borderRadius: '20px', background: '#eef2ff', color: '#4338ca' }}>
                {todayLectures.length} {todayLectures.length === 1 ? 'Lecture' : 'Lectures'} Scheduled
              </span>
            </div>

            {todayLectures.length === 0 ? (
              <div style={{ padding: '14px', borderRadius: '12px', background: '#f8fafc', color: '#64748b', fontSize: '0.9rem', textAlign: 'center' }}>
                Aaj ({todayName}) ke liye aapka koi Lecture assigned nahi hai.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
                {todayLectures.map((lec) => (
                  <div
                    key={lec.id}
                    style={{
                      background: 'linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%)',
                      border: '1px solid #c7d2fe',
                      borderRadius: '14px',
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#4338ca', textTransform: 'uppercase', letterSpacing: '0.3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Clock size={13} /> {lec.lectureLabel}
                    </div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <GraduationCap size={16} color="#4f46e5" /> Class: {lec.className}
                    </div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <BookOpen size={14} color="#6366f1" /> Subject: {lec.subject}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Filter & Day Selector Bar */}
          <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: 'Full Week' },
                { id: 'TODAY', label: `Today (${todayName})` },
                ...dayNames.map((d) => ({ id: d, label: d.slice(0, 3) })),
              ].map((tab) => {
                const active = selectedDay === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedDay(tab.id)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '20px',
                      border: active ? 'none' : '1px solid #cbd5e1',
                      background: active ? '#4f46e5' : 'white',
                      color: active ? 'white' : '#475569',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div style={{ position: 'relative', minWidth: '240px' }}>
              <Search size={14} color="#64748b" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Match initials if needed (e.g. R.K.)"
                value={aliasFilter}
                onChange={(e) => setAliasFilter(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 30px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: 'white',
                  fontSize: '0.84rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          {/* Full Weekly / Day-wise Lecture Timetable Matrix */}
          <div style={{ background: 'white', borderRadius: '16px', padding: '18px 20px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: '1.05rem', color: '#0f172a' }}>
              {selectedDay === 'ALL' ? 'Weekly Lecture Routine (All Classes)' : `${selectedDay === 'TODAY' ? todayName : selectedDay} — Lecture Schedule`}
            </h3>

            {allLectures.length === 0 ? (
              <div style={{ padding: '28px', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '12px' }}>
                <p style={{ margin: '0 0 6px 0', fontWeight: 700, color: '#334155' }}>
                  Abhi tak &quot;{teacherName}&quot; ke naam se koi Lecture assign nahi mila.
                </p>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>
                  Agar Admin ne Timetable mein aapke initials (jaise <em>A.K.</em>) daale hon, to upar search box mein apna initial likhkar check karein, ya Admin se Class Timetable mein apna naam assign karne kahein.
                </p>
              </div>
            ) : (
              <table className="teacher-lecture-print-table" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '720px' }}>
                <thead>
                  <tr>
                    <th style={{ padding: '10px 12px', background: '#f1f5f9', border: '1px solid #e2e8f0', textAlign: 'left', fontSize: '0.82rem', color: '#475569', width: '115px' }}>
                      Day
                    </th>
                    {nonBreakColumns.map((col) => (
                      <th key={col.index} style={{ padding: '10px 8px', background: '#eef2ff', border: '1px solid #c7d2fe', textAlign: 'center', fontSize: '0.8rem', color: '#3730a3' }}>
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleDays.map((day) => {
                    const isToday = day.toLowerCase() === todayName.toLowerCase();
                    return (
                      <tr key={day} style={{ background: isToday ? '#faf5ff' : 'white' }}>
                        <td style={{ padding: '12px', border: '1px solid #e2e8f0', fontWeight: 800, color: isToday ? '#6d28d9' : '#1e293b', fontSize: '0.88rem' }}>
                          {day}
                          {isToday && (
                            <div style={{ fontSize: '0.68rem', color: '#6d28d9', fontWeight: 700, textTransform: 'uppercase' }}>
                              Today
                            </div>
                          )}
                        </td>
                        {nonBreakColumns.map((col) => {
                          const matches = allLectures.filter(
                            (l) => l.day.toLowerCase() === day.toLowerCase() && l.lectureIndex === col.index
                          );
                          return (
                            <td
                              key={`${day}-${col.index}`}
                              style={{
                                padding: '8px',
                                border: '1px solid #e2e8f0',
                                textAlign: 'center',
                                verticalAlign: 'middle',
                                background: matches.length > 0 ? '#f0fdf4' : 'transparent',
                              }}
                            >
                              {matches.length === 0 ? (
                                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Free</span>
                              ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  {matches.map((m) => (
                                    <div key={m.id} style={{ padding: '4px 6px', borderRadius: '8px', background: '#dcfce7', border: '1px solid #bbf7d0' }}>
                                      <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#14532d' }}>
                                        {m.className}
                                      </div>
                                      <div style={{ fontWeight: 600, fontSize: '0.76rem', color: '#166534' }}>
                                        {m.subject}
                                      </div>
                                      <div style={{ fontSize: '0.68rem', color: '#15803d', opacity: 0.9 }}>
                                        {m.lectureLabel}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TeacherLectureModal;
