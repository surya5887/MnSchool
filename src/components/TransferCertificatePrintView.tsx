import React, { useState, useEffect } from 'react';
import { getSchoolSettings, type SchoolSettingsData } from '../services/settingsService';
import type { StudentData } from '../services/studentService';
import type { ClassData } from '../services/classService';
import { formatDdMmYyyy, dobToWords } from '../utils/dateUtils';
import { resolveClassSubjects, findStudentClass } from '../utils/subjectUtils';
import { ArrowLeft, Printer } from 'lucide-react';

interface TCProps {
  student: StudentData;
  className: string;
  classes?: ClassData[];
  onClose: () => void;
}

const InputLine = ({ name, value, onChange, onSpanBlur, width = '100%', placeholder = '', multiline = false }: any) => (
    <div style={{ display: 'inline-flex', flex: width === '100%' ? 1 : 'none', width: width !== '100%' ? width : 'auto', minWidth: 0, alignItems: multiline ? 'baseline' : 'flex-end', marginLeft: '8px' }}>
      {multiline ? (
        <span
          contentEditable
          suppressContentEditableWarning
          onBlur={(e) => onSpanBlur?.(name, e.currentTarget.textContent || '')}
          className="tc-editable tc-multiline-editable"
          style={{
            flex: 1,
            display: 'inline-block',
            minHeight: '20px',
            borderBottom: '1px solid #000',
            outline: 'none',
            fontSize: '14.5px',
            fontFamily: "'Times New Roman', serif",
            padding: '0 4px',
            color: '#000',
            width: '100%',
            textTransform: 'uppercase',
            lineHeight: 1.35,
            wordBreak: 'break-word',
          }}
        >
          {value}
        </span>
      ) : (
        <input 
          type="text" 
          name={name} 
          value={value} 
          onChange={onChange} 
          placeholder={placeholder}
          className="tc-editable"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            borderBottom: '1px solid #000',
            outline: 'none',
            fontSize: '14.5px',
            fontFamily: 'inherit',
            padding: '0 4px',
            color: '#000',
            width: '100%'
          }}
        />
      )}
    </div>
  );

const TransferCertificatePrintView: React.FC<TCProps> = ({ student, className, classes = [], onClose }) => {
  const [settings, setSettings] = useState<SchoolSettingsData | null>(null);
  useEffect(() => {
    getSchoolSettings().then(set => {
      if(set) setSettings(set);
    }).catch(() => {});
  }, []);

  const admDateFormatted = formatDdMmYyyy(student.originalAdmissionDate || student.admissionDate);
  const rawDobStr = student.dob || (student as any).dateOfBirth;
  const dobFormatted = formatDdMmYyyy(rawDobStr);
  const matchedClass = findStudentClass(student, classes, className);
  const resolvedSubjList = resolveClassSubjects(matchedClass?.subjects, []);
  const dynamicSubjects = resolvedSubjList.length > 0
    ? resolvedSubjList.map(s => String(s).toUpperCase()).join(', ')
    : 'ENGLISH, MATHS, SCIENCE, S.S.T., HINDI';
  const defaultReasonLeaving =
    student.alumniStatus === 'Left'
      ? "PARENT'S REQUEST"
      : student.alumniStatus === 'Graduated'
        ? 'PASSED HIGHEST CLASS'
        : 'NA';

  const [formData, setFormData] = useState({
    admissionNo: student.admissionNo || '',
    studentName: `${student.firstName} ${student.lastName || ''}`.trim(),
    motherName: student.motherName || '',
    fatherName: student.parentName || '',
    admissionDate: admDateFormatted,
    dobNumbers: dobFormatted,
    dobWords: dobToWords(rawDobStr).toUpperCase(),
    lastClass: className || '',
    annualExam: `${className || ''} PASS`.trim(),
    subjects: dynamicSubjects,
    qualifiedPromotion: 'YES',
    result: 'PASS',
    conduct: 'GOOD',
    issueDate: formatDdMmYyyy(new Date().toISOString().slice(0, 10)),
    reasonLeaving: defaultReasonLeaving,
    remarks: (student as any).pen ? `PEN : ${(student as any).pen}` : '',
    aadhaarNo: student.aadharNumber || '',
    preparedBy: '',
    checkedBy: ''
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSpanBlur = (name: string, textValue: string) => {
    setFormData(prev => ({ ...prev, [name]: textValue.trim() }));
  };

  return (
    <div className="tc-preview-overlay" style={{ position: 'fixed', inset: 0, zIndex: 100000, overflowY: 'auto', background: '#e5e7eb', paddingBottom: '40px' }}>
      {/* TOOLBAR */}
      <div className="no-print" style={{ position: 'sticky', top: 0, zIndex: 50, background: 'white', borderBottom: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', padding: '14px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
         <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button onClick={onClose} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', border: '1px solid #d1d5db', background: 'white', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
               <ArrowLeft size={20} color="#475569" /> Back
            </button>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#1e293b' }}>Transfer Certificate Preview</h2>
         </div>
         <button onClick={() => window.print()} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Printer size={20} /> Print TC
         </button>
      </div>

      <div style={{ padding: '0 16px', display: 'flex', justifyContent: 'center' }}>
         <div className="paper-container" style={{ width: '210mm', minHeight: '297mm', background: 'white', position: 'relative', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', boxSizing: 'border-box' }}>
            <style dangerouslySetInnerHTML={{__html: `
               @media print {
                  body { margin: 0 !important; padding: 0 !important; background: white !important; }
                  body * { visibility: hidden; }
                  .tc-preview-overlay { position: absolute !important; inset: 0 !important; background: white !important; padding: 0 !important; }
                  .paper-container { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; min-height: 285mm !important; margin: 0 !important; padding: 8mm !important; box-shadow: none !important; box-sizing: border-box !important; }
                  .paper-container, .paper-container * { visibility: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                  .no-print { display: none !important; }
                  @page { size: A4 portrait; margin: 0; }
               }
               @media screen and (max-width: 768px) {
                  .paper-container {
                      zoom: 0.45;
                  }
               }
               .rc-header-flex { display: flex; align-items: center; justify-content: center; border-bottom: 4px solid #b91c1c; padding-bottom: 20px; margin-bottom: 30px; }
               .rc-logo-box { flex: 0 0 160px; text-align: center; }
               .rc-logo-box img { width: 140px; height: 140px; object-fit: contain; }
               .rc-header-text { flex: 1; text-align: left; padding: 0 10px 0 30px; }
               .rc-header-text h1 { font-size: 38px; font-weight: 900;  color: #b91c1c; margin: 0 0 10px 0; font-family: 'Arial Black', Impact, sans-serif; letter-spacing: 1px; text-shadow: 2px 2px 4px rgba(0,0,0,0.1); }
               .rc-header-text h3 { font-size: 16px; color: #1e3a8a; margin: 0 0 8px 0; font-weight: bold; font-family: 'Arial', sans-serif;}
               .rc-header-text p { font-size: 13px; margin: 5px 0; font-weight: bold; color: #000; font-family: 'Arial', sans-serif;}

               .tc-row { display: flex; align-items: flex-end; margin-bottom: 14px; font-size: 14.5px; color: #333; }
               .tc-label { white-space: nowrap; }
               input.tc-editable { font-family: 'Times New Roman', serif; font-size: 15px !important; text-transform: uppercase; }
            `}} />
            
            <div style={{ padding: '20px' }}>
                {/* HEADER */}
                <div className="rc-header-flex">
                    <div className="rc-logo-box"><img src={settings?.logoUrl || (settings as any)?.logo || "/images/logo_circular.png"} alt="School Logo" onError={(e) => { if (!e.currentTarget.src.endsWith('/images/logo_circular.png')) e.currentTarget.src = '/images/logo_circular.png'; }} /></div>
                    <div className="rc-header-text">
                        <h1>{settings?.schoolName || (settings as any)?.name || 'M.N. PUBLIC SCHOOL'}</h1>
                        <h3>{settings?.recognitionText || 'Recognition from UP Board (CBSE Pattern for English Medium)'}</h3>
                        <p>Email: {settings?.email || 'info@yourschool.com'} &nbsp;&nbsp;|&nbsp;&nbsp; Mobile No.: {settings?.phone || '1234567890'}</p>
                        <p>{settings?.address || 'Your School Address Here'}</p>
                    </div>
                </div>

                {/* TITLE */}
                <div style={{ textAlign: 'center', marginBottom: '40px' }}>
                    <h2 style={{ fontSize: '20px', fontWeight: 'bold', textDecoration: 'underline', letterSpacing: '1px' }}>TRANSFER CERTIFICATE</h2>
                </div>

                {/* CONTENT */}
                <div style={{ padding: '0 20px', fontFamily: 'Arial, sans-serif' }}>
                    <div className="tc-row">
                        <span className="tc-label">1. Admission No:</span>
                        <InputLine name="admissionNo" value={formData.admissionNo} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">2. Name of Pupil:</span>
                        <InputLine name="studentName" value={formData.studentName} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">3. Mother's Name:</span>
                        <InputLine name="motherName" value={formData.motherName} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">4. Father's/Guardian's Name:</span>
                        <InputLine name="fatherName" value={formData.fatherName} onChange={handleChange} />
                    </div>

                    <div className="tc-row">
                        <span className="tc-label">5. Aadhaar No:</span>
                        <InputLine name="aadhaarNo" value={formData.aadhaarNo} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">6. Date of Admission in the School:</span>
                        <InputLine name="admissionDate" value={formData.admissionDate} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row" style={{ marginBottom: '8px' }}>
                        <span className="tc-label">7. Date of Birth</span>
                        <InputLine name="dobNumbers" value={formData.dobNumbers} onChange={handleChange} />
                    </div>
                    <div className="tc-row" style={{ paddingLeft: '20px', alignItems: 'flex-start' }}>
                        <span className="tc-label">(In Words):</span>
                        <InputLine name="dobWords" value={formData.dobWords} onSpanBlur={handleSpanBlur} multiline />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">8. Class in which the pupil last studied:</span>
                        <InputLine name="lastClass" value={formData.lastClass} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">9. School/Board Annual Examination last taken with result:</span>
                        <InputLine name="annualExam" value={formData.annualExam} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row" style={{ alignItems: 'flex-start' }}>
                        <span className="tc-label">10. Subjects Studied:</span>
                        <InputLine name="subjects" value={formData.subjects} onSpanBlur={handleSpanBlur} multiline />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">11. Whether qualified for promotion to the higher class:</span>
                        <InputLine name="qualifiedPromotion" value={formData.qualifiedPromotion} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">12. Result:</span>
                        <InputLine name="result" value={formData.result} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">13. General conduct:</span>
                        <InputLine name="conduct" value={formData.conduct} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">14. Date of issue of certificate:</span>
                        <InputLine name="issueDate" value={formData.issueDate} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">15. Reasons for leaving the school:</span>
                        <InputLine name="reasonLeaving" value={formData.reasonLeaving} onChange={handleChange} />
                    </div>
                    
                    <div className="tc-row">
                        <span className="tc-label">16. Any other remarks:</span>
                        <InputLine name="remarks" value={formData.remarks} onChange={handleChange} />
                    </div>
                </div>

                {/* FOOTER */}
                <div style={{ marginTop: '60px', padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontFamily: 'Arial, sans-serif', fontSize: '14.5px', color: '#333' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <span style={{ marginRight: '8px' }}>Prepared by:</span>
                        <input type="text" name="preparedBy" value={formData.preparedBy} onChange={handleChange} style={{ width: '150px', border: 'none', borderBottom: '1px solid #000', outline: 'none', background: 'transparent', textAlign: 'center', fontSize: '14.5px', fontFamily: 'inherit' }} />
                    </div>
                    
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <span style={{ marginRight: '8px' }}>Checked by:</span>
                        <input type="text" name="checkedBy" value={formData.checkedBy} onChange={handleChange} style={{ width: '150px', border: 'none', borderBottom: '1px solid #000', outline: 'none', background: 'transparent', textAlign: 'center', fontSize: '14.5px', fontFamily: 'inherit' }} />
                    </div>
                </div>

                <div style={{ marginTop: '40px', padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontFamily: 'Arial, sans-serif', fontSize: '14.5px', color: '#333' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <span style={{ marginRight: '8px' }}>Principal's Signature with Seal:</span>
                        <div style={{ width: '200px', borderBottom: '1px solid #000' }}></div>
                    </div>
                </div>
            </div>
         </div>
      </div>
    </div>
  );
};

export default TransferCertificatePrintView;
