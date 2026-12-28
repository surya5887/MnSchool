import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Printer, Circle, Square, Triangle, Hexagon, Octagon, Star, Diamond, Minus } from 'lucide-react';
import { getSchoolSettings, type SchoolSettingsData } from '../services/settingsService';

const formatSize = (val?: string, defaultVal: string = 'inherit') => {
  if (!val) return defaultVal;
  return !isNaN(Number(val)) ? val + 'px' : val;
};

const renderShape = (shape: any) => {
  let Icon = Circle;
  switch (shape.type) {
    case 'circle': Icon = Circle; break;
    case 'square': Icon = Square; break;
    case 'triangle': Icon = Triangle; break;
    case 'hexagon': Icon = Hexagon; break;
    case 'octagon': Icon = Octagon; break;
    case 'star': Icon = Star; break;
    case 'diamond': Icon = Diamond; break;
    case 'line': Icon = Minus; break;
    default: Icon = Circle; break;
  }
  
  return (
    <Icon 
      style={{ 
        width: '100%', 
        height: '100%', 
        color: shape.color, 
        fill: shape.type !== 'line' ? shape.color : 'none', 
        transform: `rotate(${shape.rotation}deg) scaleX(${shape.flipX ? -1 : 1}) scaleY(${shape.flipY ? -1 : 1})`,
        display: 'block'
      }} 
      strokeWidth={1}
    />
  );
};
import type { QuestionPaperData } from '../services/examService';
import BlockPrintRenderer from './BlockPrintRenderer';
import { sanitizeHtml, htmlToPlainText } from '../utils/htmlSanitizer';

interface QuestionPaperProps {
  paperData: QuestionPaperData;
  onClose?: () => void;
  mode?: 'print' | 'inline';
  isEditor?: boolean;
  selectedItem?: { type: 'section' | 'question' | 'endText' | 'instructions' | 'instructions', sIdx?: number, qIdx?: number } | null;
  onItemClick?: (item: { type: 'section' | 'question' | 'endText', sIdx?: number, qIdx?: number } | null) => void;
}

const QuestionPaperPrintView: React.FC<QuestionPaperProps> = ({ paperData, onClose, mode = 'print', isEditor = false, selectedItem = null, onItemClick }) => {
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettingsData | null>(null);
  let qCounter = 1;

  useEffect(() => {
    getSchoolSettings().then(set => {
      if (set) setSchoolSettings(set);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (mode !== 'print') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        window.print();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode]);
  
  // Find all unique Google fonts used in the paper
  const SYSTEM_FONTS = new Set(['Arial', 'Helvetica', 'Times New Roman', 'Courier New', 'Verdana', 'Georgia', 'Palatino', 'Garamond', 'Bookman', 'Comic Sans MS', 'Trebuchet MS', 'Arial Black', 'Impact']);
  const usedFonts = new Set<string>();
  const registerFont = (fontName?: string) => {
    if (fontName && fontName !== 'inherit' && !SYSTEM_FONTS.has(fontName)) {
      usedFonts.add(fontName);
    }
  };
  registerFont((paperData as any).globalFontFamily);
  registerFont(paperData.endTextFontFamily);
  if (paperData.sections) {
    paperData.sections.forEach(s => {
      registerFont(s.sectionFontFamily);
      if (s.questions) {
        s.questions.forEach(q => registerFont(q.fontFamily));
      }
    });
  }
  const fontImports = Array.from(usedFonts).map(font => `@import url('https://fonts.googleapis.com/css2?family=${encodeURIComponent(font).replace(/%20/g, '+')}&display=swap');`).join(' ');

  const content = (
    <>
      <style>
        {`
          ${fontImports}
          ${mode === 'print' ? `
          @media print {
            #root { display: none !important; }
            .print-hide, .no-print { display: none !important; }
            body, html { margin: 0 !important; padding: 0 !important; height: auto !important; background: white !important; }
            body * { visibility: hidden; }
            .paper-print-root { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; background: white !important; display: block !important; }
            .paper-print-root * { visibility: visible; }
            @page { 
              margin: 10mm; 
              size: A4 portrait; 
              @bottom-center {
                content: "Page " counter(page) " of " counter(pages);
                font-family: Arial, sans-serif;
                font-size: 10pt;
              }
            }
            
            .paper-container {
              margin: 0 auto !important;
              padding: 4mm !important;
              width: 100% !important;
              max-width: 100% !important;
              box-sizing: border-box !important;
              page-break-after: auto !important;
              height: auto !important;
              min-height: auto !important;
              box-shadow: none !important;
              border: none !important;
            }
          }
          ` : ''}
          
          @media screen {
            .paper-container {
              width: 800px !important;
              max-width: 800px !important;
              min-height: 1130px !important;
              height: max-content !important;
              margin: 2rem auto;
              margin-bottom: 100px !important;
              background: white;
              padding: 40px;
              padding-bottom: 80px !important;
              box-shadow: 0 10px 25px rgba(0,0,0,0.1);
              position: relative;
              box-sizing: border-box;
              font-family: 'Times New Roman', serif;
              font-size: 14px;
              color: #000;
              display: flex !important;
              flex-direction: column !important;
            }
          }
          
          @media screen and (max-width: 768px) {
            .print-wrapper {
              overflow-x: auto !important;
              width: 100% !important;
              display: flex !important;
              flex-direction: column !important;
              align-items: center !important;
            }
            .paper-container {
              zoom: 0.6;
              margin: 1rem auto;
              padding: 40px !important;
            }
          }
          @media screen and (max-width: 480px) {
            .paper-container {
              zoom: 0.42;
            }
          }
          .header-table {
            width: 100%;
            margin-bottom: 20px;
            font-weight: bold;
          }
          .header-table td {
            padding: 4px 0;
          }
        `}
      </style>

      <div className="paper-container" style={{ fontSize: paperData.globalFontSize || '14px' }}>
        {/* School Header */}
        {!paperData.hideStandardHeader && (
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <h1 style={{ margin: '0 0 5px 0', fontSize: '24px', textTransform: 'uppercase' }}>
              {schoolSettings?.schoolName || 'MN PUBLIC SCHOOL'}
            </h1>
            <h2 style={{ margin: '0 0 10px 0', fontSize: '18px' }}>
              {paperData.examTerm ? `${paperData.examTerm} (${paperData.session || schoolSettings?.activeSession || '2026-27'})` : ''}
            </h2>
          </div>
        )}

        {/* Paper Details Table */}
        <table className="header-table" style={{ fontSize: '15px' }}>
          <tbody>
            <tr>
              <td style={{ textAlign: 'left', width: '33%' }}>Class: {paperData.classId} {paperData.sectionId || ''}</td>
              <td style={{ textAlign: 'center', width: '33%', fontSize: '18px', textDecoration: 'underline' }}>{paperData.subject}</td>
              <td style={{ textAlign: 'right', width: '33%' }}>
                {paperData.maxMarks !== undefined && paperData.maxMarks !== '' && `Max Marks: ${paperData.maxMarks}`}
                {paperData.minMarks !== undefined && paperData.minMarks !== '' && <><br />Min Marks: {paperData.minMarks}</>}
              </td>
            </tr>
            <tr>
              <td colSpan={3} style={{ textAlign: 'left', paddingTop: '10px' }}>Time Allowed: {paperData.timeAllowed}</td>
            </tr>
          </tbody>
        </table>

                            {/* Fillable Fields */}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", margin: "5px 0 15px 0", fontSize: "14px", fontWeight: "bold", textAlign: "left", color: "#000" }}>
            <div style={{ width: "31%", marginBottom: "15px", display: "flex", alignItems: "flex-end" }}>
              <span style={{ whiteSpace: "nowrap", marginRight: "5px" }}>Name:</span>
              <span style={{ borderBottom: "1px solid #000", flex: 1 }}></span>
            </div>
            <div style={{ width: "31%", marginBottom: "15px", display: "flex", alignItems: "flex-end" }}>
              <span style={{ whiteSpace: "nowrap", marginRight: "5px" }}>Roll No.:</span>
              <span style={{ borderBottom: "1px solid #000", flex: 1 }}></span>
            </div>
            <div style={{ width: "31%", marginBottom: "15px", display: "flex", alignItems: "flex-end" }}>
              <span style={{ whiteSpace: "nowrap", marginRight: "5px" }}>F. Name:</span>
              <span style={{ borderBottom: "1px solid #000", flex: 1 }}></span>
            </div>
            <div style={{ width: "31%", display: "flex", alignItems: "flex-end" }}>
              <span style={{ whiteSpace: "nowrap", marginRight: "5px" }}>Date of Exam:</span>
              <span style={{ borderBottom: "1px solid #000", flex: 1 }}></span>
            </div>
            <div style={{ width: "31%", display: "flex", alignItems: "flex-end" }}>
              <span style={{ whiteSpace: "nowrap", marginRight: "5px" }}>Examiner:</span>
              <span style={{ borderBottom: "1px solid #000", flex: 1 }}></span>
            </div>
            <div style={{ width: "31%", display: "flex", alignItems: "flex-end" }}>
              <span style={{ whiteSpace: "nowrap", marginRight: "5px" }}>Invigilator:</span>
              <span style={{ borderBottom: "1px solid #000", flex: 1 }}></span>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '2px solid #000', margin: '0 0 20px 0' }} />

                  {/* General Instructions */}
          {(() => {
            const validInstructions = (paperData.generalInstructions || []).filter(inst => inst && inst.trim() !== '');
            if (validInstructions.length === 0) return null;
            return (
              <div 
                style={{ 
                  marginBottom: '20px', 
                  cursor: isEditor ? 'pointer' : 'default',
                  outline: isEditor && selectedItem?.type === 'instructions' ? '2px solid #3b82f6' : 'none'
                }}
                onClick={(e) => {
                  if (isEditor) {
                    e.stopPropagation();
                    onItemClick?.({ type: 'instructions' } as any);
                  }
                }}
                onMouseEnter={(e: any) => { if (isEditor && selectedItem?.type !== 'instructions') e.currentTarget.style.outline = '2px dashed #cbd5e1'; }}
                onMouseLeave={(e: any) => { if (isEditor && selectedItem?.type !== 'instructions') e.currentTarget.style.outline = 'none'; }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>General Instructions:</div>
                <ul style={{ margin: 0, paddingLeft: '20px', lineHeight: '1.5' }}>
                  {validInstructions.map((inst, idx) => (
                    <li key={idx}>{inst}</li>
                  ))}
                </ul>
              </div>
            );
          })()}

        {/* Sections and Questions */}
        <div style={{ marginTop: '10px' }}>
          {paperData.blocks && paperData.blocks.length > 0 ? (
            <BlockPrintRenderer blocks={paperData.blocks} />
          ) : (
            paperData.sections && paperData.sections.map((section, sIdx) => {
            return (
              <div key={sIdx} style={{ marginBottom: '30px' }}>
                  {section.sectionTitle && (() => {
                    const isSecSelected = isEditor && selectedItem?.type === 'section' && selectedItem.sIdx === sIdx;
                    return (
                      <div 
                        onClick={(e) => {
                          if (isEditor) {
                            e.stopPropagation();
                            onItemClick?.({ type: 'section', sIdx });
                          }
                        }}
                        onMouseEnter={(e: any) => { if (isEditor && !isSecSelected) e.currentTarget.style.outline = '2px dashed #cbd5e1'; }}
                        onMouseLeave={(e: any) => { if (isEditor && !isSecSelected) e.currentTarget.style.outline = '2px solid transparent'; }}
                        style={{ 
                          textAlign: 'center', 
                          fontWeight: 'bold', 
                          fontSize: formatSize(section.sectionFontSize, '16px'), 
                          fontFamily: section.sectionFontFamily || 'inherit',
                          margin: '20px 0', 
                          textDecoration: 'underline', 
                          pageBreakAfter: 'avoid', 
                          breakAfter: 'avoid',
                          cursor: isEditor ? 'pointer' : 'default',
                          outline: isSecSelected ? '2px solid #3b82f6' : '2px solid transparent',
                          padding: isEditor ? '4px' : '0',
                          borderRadius: '4px',
                          transition: 'outline 0.2s'
                        }}>
                        {section.sectionTitle}
                      </div>
                    );
                  })()}
                
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody>
                    {section.questions.map((q, qIdx) => {
                        const renderObjects = () => (
                          <>
                            {((q.images && q.images.length > 0) || (q.shapes && q.shapes.length > 0)) && (
                              <div style={{ width: '100%', marginTop: '12px', overflow: 'hidden' }}>
                                {q.images?.map((img, iIdx) => {
                                    const isFull = img.width === 100;
                                    const explicitAlign = img.align || 'center';
                                    const isCenter = explicitAlign === 'center';
                                    const isRight = explicitAlign === 'right';
                                    
                                    return (
                                      <React.Fragment key={`img-${iIdx}`}>
                                        <div style={{ 
                                          float: (isFull || isCenter) ? 'none' : (isRight ? 'right' : 'left'),
                                          marginBottom: `${q.objectsGap !== undefined ? q.objectsGap : 12}px`,
                                          marginRight: (isCenter && !isFull) ? 'auto' : ((isFull || isRight) ? '0' : `${q.objectsGap !== undefined ? q.objectsGap : 12}px`),
                                          marginLeft: (isCenter && !isFull) ? 'auto' : ((isRight && !isFull) ? `${q.objectsGap !== undefined ? q.objectsGap : 12}px` : '0'),
                                          width: isFull ? '100%' : `${img.width || 100}%`,
                                          textAlign: explicitAlign,
                                          border: img.borderWidth ? `${img.borderWidth}px solid ${img.borderColor || '#000'}` : 'none',
                                          boxSizing: 'border-box'
                                        }}>
                                          <img src={img.url} alt="" style={{ width: isFull ? '100%' : 'auto', maxWidth: '100%', height: 'auto', display: 'inline-block', verticalAlign: 'middle' }} />
                                        </div>
                                        {(img.newline || (isCenter && !isFull)) && <div style={{ clear: 'both' }}></div>}
                                      </React.Fragment>
                                    );
                                  })}
                                {q.shapes?.map((shape, sIdx) => {
                                    const isFull = shape.width === 100;
                                    const explicitAlign = shape.align || 'center';
                                    const isCenter = explicitAlign === 'center';
                                    const isRight = explicitAlign === 'right';
                                    
                                    return (
                                      <React.Fragment key={`shape-${sIdx}`}>
                                        <div style={{ 
                                          float: (isFull || isCenter) ? 'none' : (isRight ? 'right' : 'left'),
                                          marginBottom: `${q.objectsGap !== undefined ? q.objectsGap : 12}px`,
                                          marginRight: (isCenter && !isFull) ? 'auto' : ((isFull || isRight) ? '0' : `${q.objectsGap !== undefined ? q.objectsGap : 12}px`),
                                          marginLeft: (isCenter && !isFull) ? 'auto' : ((isRight && !isFull) ? `${q.objectsGap !== undefined ? q.objectsGap : 12}px` : '0'),
                                          width: isFull ? '100%' : `${shape.width || 10}%`,
                                          textAlign: explicitAlign,
                                          boxSizing: 'border-box'
                                        }}>
                                          <div style={{ display: 'inline-block', width: '100%', aspectRatio: shape.type === 'line' ? 'auto' : '1 / 1' }}>
                                            {renderShape(shape)}
                                          </div>
                                        </div>
                                        {(shape.newline || (isCenter && !isFull)) && <div style={{ clear: 'both' }}></div>}
                                      </React.Fragment>
                                    );
                                  })}
                                <div style={{ clear: 'both' }} />
                              </div>
                            )}

                            {q.type === 'match' && q.matchPairs && (
                              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '16px' }}>
                                <table style={{ width: '80%', borderCollapse: 'collapse' }}>
                                  <tbody>
                                    {q.matchPairs.map((pair, pIdx) => (
                                      <tr key={pIdx}>
                                        <td style={{ padding: '8px', border: '1px solid transparent' }}>{pIdx + 1}. {pair.left}</td>
                                        <td style={{ padding: '8px', border: '1px solid transparent', textAlign: 'center', width: '20px' }}></td>
                                        <td style={{ padding: '8px', border: '1px solid transparent' }}>({String.fromCharCode(97 + pIdx)}) {pair.right}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {q.blocks && q.blocks.length > 0 && (
                              <BlockPrintRenderer blocks={q.blocks} hideMarks={true} />
                            )}
                          </>
                        );

                      const isQSelected = isEditor && selectedItem?.type === 'question' && selectedItem.sIdx === sIdx && selectedItem.qIdx === qIdx;
                      const qProps = isEditor ? {
                        onClick: (e: any) => { e.stopPropagation(); onItemClick?.({ type: 'question', sIdx, qIdx }); },
                        onMouseEnter: (e: any) => { if (!isQSelected) e.currentTarget.style.outline = '2px dashed #cbd5e1'; },
                        onMouseLeave: (e: any) => { if (!isQSelected) e.currentTarget.style.outline = '2px solid transparent'; }
                      } : {};
                      const qStyle = {
                        pageBreakInside: 'auto' as any, breakInside: 'auto' as any, 
                        fontFamily: q.fontFamily || 'inherit',
                        fontSize: formatSize(q.fontSize, 'inherit'),
                        cursor: isEditor ? 'pointer' : 'auto',
                        outline: isQSelected ? '2px solid #3b82f6' : '2px solid transparent',
                        background: isQSelected ? '#eff6ff' : 'transparent',
                        transition: 'all 0.2s'
                      };

                      if (q.type === 'instruction') {
                        return (
                          <tr key={qIdx} style={qStyle} {...qProps}>
                            <td colSpan={3} style={{ padding: '12px 0', fontWeight: 'bold' }}>
                              <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(q.text).replace(/\n/g, '<br/>') }} />
                            </td>
                          </tr>
                        );
                      }
                      
                      const label = q.label !== undefined ? q.label : `Q${qCounter++}.`;

                      return (
                        <tr key={qIdx} style={qStyle} {...qProps}>
                          <td style={{ verticalAlign: 'top', width: '60px', padding: '8px 0', fontWeight: 'bold' }}>{label}</td>
                          <td style={{ verticalAlign: 'top', padding: '8px 10px', textAlign: 'justify' }}>
                            {q.type === 'passage' ? (
                              <div style={{ border: '1px solid #000', padding: '12px', borderRadius: '4px', background: '#fdfdfd', marginBottom: '12px' }}>
                                <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(q.text).replace(/\n/g, '<br/>') }} />
                              </div>
                            ) : (
                              htmlToPlainText(q.text).trim() && !q.blocks?.some(b => b.type === 'kids_activity' && (b as any).instruction?.trim() === htmlToPlainText(q.text).trim()) ? (
                                <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(q.text).replace(/\n/g, '<br/>') }} />
                              ) : null
                            )}
                            
                            {q.image && (
                              <div style={{ marginTop: '12px', textAlign: 'center' }}>
                                <img src={q.image} alt="" style={{ maxWidth: '100%', height: 'auto' }} />
                              </div>
                            )}

                            {q.optionsAfterBlocks && renderObjects()}

                              {q.type === 'fill_in_the_blanks' && (
                              <div style={{ marginTop: '8px' }}>
                                {q.wordBank && q.wordBank.length > 0 && (
                                  <div style={{ textAlign: 'center', marginBottom: '16px', fontWeight: 'bold' }}>
                                    ( {q.wordBank.join(', ')} )
                                  </div>
                                )}
                                {q.fibStatements && q.fibStatements.length > 0 && (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingLeft: '24px' }}>
                                    {q.fibStatements.map((stmt, stmtIdx) => (
                                      <div key={stmtIdx} style={{ display: 'flex', gap: '12px' }}>
                                        <span>{['(a)', '(b)', '(c)', '(d)', '(e)', '(f)', '(g)', '(h)', '(i)', '(j)', '(k)', '(l)', '(m)', '(n)', '(o)', '(p)', '(q)', '(r)', '(s)', '(t)', '(u)', '(v)', '(w)', '(x)', '(y)', '(z)'][stmtIdx] || `(${stmtIdx + 1})`}</span>
                                        <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(stmt).replace(/\n/g, '<br/>') }} />
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            {q.type === 'objective' && q.options && (
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '12px' }}>
                                {q.options.map((opt, optIdx) => (
                                  <div key={optIdx} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                                    <span>({optIdx < 26 ? String.fromCharCode(97 + optIdx) : optIdx + 1})</span>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                      {q.optionShapes && q.optionShapes[optIdx] && (
                                        <div style={{ width: '40px', height: '40px' }}>
                                          {renderShape(q.optionShapes[optIdx])}
                                        </div>
                                      )}
                                      {q.optionImages && q.optionImages[optIdx] && (
                                        <img src={q.optionImages[optIdx]} alt="" style={{ maxWidth: '100px', maxHeight: '100px', objectFit: 'contain' }} />
                                      )}
                                      {opt && <span>{opt}</span>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {!q.optionsAfterBlocks && renderObjects()}

                              {q.type === 'true_false' && (
                              <div style={{ marginTop: '12px' }}>
                                {q.tfStatements && q.tfStatements.length > 0 ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {q.tfStatements.map((stmt, stmtIdx) => (
                                      <div key={stmtIdx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingLeft: '24px' }}>
                                        <div style={{ display: 'flex', gap: '8px', flex: 1 }}>
                                          <span>{['(a)', '(b)', '(c)', '(d)', '(e)', '(f)', '(g)', '(h)', '(i)', '(j)', '(k)', '(l)', '(m)', '(n)', '(o)', '(p)', '(q)', '(r)', '(s)', '(t)', '(u)', '(v)', '(w)', '(x)', '(y)', '(z)'][stmtIdx] || `(${stmtIdx + 1})`}</span>
                                          <span>{stmt}</span>
                                        </div>
                                        <div style={{ display: 'flex', gap: '24px', whiteSpace: 'nowrap', marginLeft: '16px' }}>
                                          {(q.tfStyle === 'checkbox_only' || q.tfStyle === 'circle_only') ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                              <div style={{ width: '16px', height: '16px', border: '1px solid #000', borderRadius: q.tfStyle === 'circle_only' ? '50%' : '0' }}></div>
                                            </div>
                                          ) : (
                                            <>
                                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                {(!q.tfStyle || q.tfStyle !== 'none') && (
                                                  <div style={{ width: '16px', height: '16px', border: '1px solid #000', borderRadius: q.tfStyle === 'circle' ? '50%' : '0' }}></div>
                                                )}
                                                <span>{q.trueLabel !== undefined ? q.trueLabel : 'True'}</span>
                                              </div>
                                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                {(!q.tfStyle || q.tfStyle !== 'none') && (
                                                  <div style={{ width: '16px', height: '16px', border: '1px solid #000', borderRadius: q.tfStyle === 'circle' ? '50%' : '0' }}></div>
                                                )}
                                                <span>{q.falseLabel !== undefined ? q.falseLabel : 'False'}</span>
                                              </div>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div style={{ display: 'flex', gap: '32px', paddingLeft: '12px' }}>
                                    {(q.tfStyle === 'checkbox_only' || q.tfStyle === 'circle_only') ? (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <div style={{ width: '16px', height: '16px', border: '1px solid #000', borderRadius: q.tfStyle === 'circle_only' ? '50%' : '0' }}></div>
                                      </div>
                                    ) : (
                                      <>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          {(!q.tfStyle || q.tfStyle !== 'none') && (
                                            <div style={{ width: '16px', height: '16px', border: '1px solid #000', borderRadius: q.tfStyle === 'circle' ? '50%' : '0' }}></div>
                                          )}
                                          <span>{q.trueLabel !== undefined ? q.trueLabel : 'True'}</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          {(!q.tfStyle || q.tfStyle !== 'none') && (
                                            <div style={{ width: '16px', height: '16px', border: '1px solid #000', borderRadius: q.tfStyle === 'circle' ? '50%' : '0' }}></div>
                                          )}
                                          <span>{q.falseLabel !== undefined ? q.falseLabel : 'False'}</span>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {q.type === 'tracing' && (
                              <div style={{ marginTop: '12px', display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0', borderTop: '1px solid #000', borderLeft: '1px solid #000' }}>
                                {htmlToPlainText(q.text).split('').filter(char => char.trim() !== '').map((char, cIdx) => (
                                  <div key={cIdx} style={{ 
                                    borderRight: '1px solid #000', 
                                    borderBottom: '1px solid #000', 
                                    padding: '24px 0', 
                                    textAlign: 'center', 
                                    fontSize: '3rem', 
                                    fontFamily: 'Comic Sans MS, sans-serif',
                                    color: '#d1d5db',
                                    fontWeight: 'bold'
                                  }}>
                                    {char.toUpperCase()}
                                  </div>
                                ))}
                              </div>
                            )}

                            {q.hint && (
                              <div style={{ marginTop: '8px', fontStyle: 'italic', fontSize: '0.9em', color: '#555' }}>
                                (Hint: {q.hint})
                              </div>
                            )}
                            {q.blankSpace !== undefined && q.blankSpace > 0 && (
                              <div style={{ height: `${q.blankSpace}px`, width: '100%' }} />
                            )}
                          </td>
                          <td style={{ verticalAlign: 'top', width: '50px', padding: '8px 0', textAlign: 'right', fontWeight: 'bold' }}>[{q.marks}]</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          }))}
        </div>
        
        {/* Footer line */}
        {(() => {
          const isEndSelected = isEditor && selectedItem?.type === 'endText';
          return (
            <div 
              onClick={(e) => {
                if (isEditor) {
                  e.stopPropagation();
                  onItemClick?.({ type: 'endText' });
                }
              }}
              onMouseEnter={(e: any) => { if (isEditor && !isEndSelected) e.currentTarget.style.outline = '2px dashed #cbd5e1'; }}
              onMouseLeave={(e: any) => { if (isEditor && !isEndSelected) e.currentTarget.style.outline = '2px solid transparent'; }}
              style={{ 
                textAlign: 'center', 
                marginTop: '50px', 
                fontStyle: 'italic', 
                fontSize: formatSize(paperData.endTextFontSize, '12px'),
                fontFamily: paperData.endTextFontFamily || 'inherit',
                cursor: isEditor ? 'pointer' : 'default',
                outline: isEndSelected ? '2px solid #3b82f6' : '2px solid transparent',
                padding: isEditor ? '4px' : '0',
                borderRadius: '4px',
                transition: 'outline 0.2s',
                display: 'inline-block',
                width: '100%'
              }}>
              {paperData.endText !== undefined ? paperData.endText : '--- End of Question Paper ---'}
            </div>
          );
        })()}
      </div>

      {paperData.includeOMR && (
        <div className="paper-container" style={{ marginTop: '20px', pageBreakBefore: 'always', padding: '40px', boxSizing: 'border-box' }}>
          <div style={{ textAlign: 'center', marginBottom: '20px', borderBottom: '2px solid #000', paddingBottom: '10px' }}>
            <h1 style={{ margin: '0 0 5px 0', fontSize: '24px', textTransform: 'uppercase' }}>{schoolSettings?.schoolName || 'MN PUBLIC SCHOOL'}</h1>
            <h2 style={{ margin: '0 0 10px 0', fontSize: '18px' }}>OMR ANSWER SHEET</h2>
          </div>

          <div style={{ display: 'flex', gap: '40px', marginBottom: '30px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ border: '1px solid #000', padding: '10px', height: '100%', boxSizing: 'border-box' }}>
                <div style={{ fontWeight: 'bold', marginBottom: '10px', textDecoration: 'underline' }}>INSTRUCTIONS FOR FILLING THE SHEET</div>
                <ol style={{ margin: 0, paddingLeft: '20px', fontSize: '12px', lineHeight: '1.6' }}>
                  <li>Use Blue/Black Ball Point Pen only.</li>
                  <li>Darken the circle completely and properly.</li>
                  <li>Cutting and erasing on this sheet is not allowed.</li>
                  <li>Do not make any stray marks on the sheet.</li>
                  <li>Rough work must not be done on the answer sheet.</li>
                </ol>
                <div style={{ marginTop: '20px', display: 'flex', gap: '20px' }}>
                  <div>
                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>Correct Method:</div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: '#000' }}></div>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1px solid #000' }}></div>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1px solid #000' }}></div>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1px solid #000' }}></div>
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>Wrong Method:</div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1px solid #000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px' }}>✓</div>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1px solid #000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>✗</div>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: '#666' }}></div>
                      <div style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1px solid #000' }}></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000' }}>
                <tbody>
                  <tr><td style={{ border: '1px solid #000', padding: '8px 10px', fontWeight: 'bold' }}>Student Name</td><td style={{ border: '1px solid #000', padding: '8px 10px' }}></td></tr>
                  <tr><td style={{ border: '1px solid #000', padding: '8px 10px', fontWeight: 'bold' }}>Roll Number</td><td style={{ border: '1px solid #000', padding: '8px 10px' }}></td></tr>
                  <tr><td style={{ border: '1px solid #000', padding: '8px 10px', fontWeight: 'bold' }}>Class & Section</td><td style={{ border: '1px solid #000', padding: '8px 10px' }}>{paperData.classId} {paperData.sectionId}</td></tr>
                  <tr><td style={{ border: '1px solid #000', padding: '8px 10px', fontWeight: 'bold' }}>Subject</td><td style={{ border: '1px solid #000', padding: '8px 10px' }}>{paperData.subject}</td></tr>
                  <tr><td style={{ border: '1px solid #000', padding: '8px 10px', fontWeight: 'bold' }}>Date of Exam</td><td style={{ border: '1px solid #000', padding: '8px 10px' }}></td></tr>
                </tbody>
              </table>
            </div>
          </div>

          {(() => {
            const allQuestions = (paperData.sections || []).flatMap(s => s.questions || []);
            const objectiveQuestions = allQuestions.filter(
              q => q.type === 'objective' || (q.blocks || []).some(b => b.type === 'mcq')
            );
            const totalNonInstruction = allQuestions.filter(q => q.type !== 'instruction').length;
            const omrTotalQuestions = Math.max(
              objectiveQuestions.length > 0 ? objectiveQuestions.length : totalNonInstruction,
              10
            );
            const maxOptionCount = objectiveQuestions.reduce((max, q) => {
              let qOpts = q.options?.length || 0;
              if (q.blocks) {
                q.blocks.forEach((b) => {
                  if (b.type === 'mcq' && Array.isArray(b.options)) {
                    qOpts = Math.max(qOpts, b.options.length);
                  }
                });
              }
              return Math.max(max, qOpts);
            }, 4);
            const clampedOptions = Math.min(8, Math.max(4, maxOptionCount));
            const omrOptions = Array.from({ length: clampedOptions }, (_, idx) => String.fromCharCode(65 + idx));
            const colCount = omrTotalQuestions <= 10 ? 1 : omrTotalQuestions <= 30 ? 2 : omrTotalQuestions <= 45 ? 3 : 4;
            const rowsPerCol = Math.ceil(omrTotalQuestions / colCount);

            return (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${colCount}, 1fr)`, gap: '24px' }}>
                {Array.from({ length: colCount }).map((_, colIdx) => (
                  <div key={colIdx}>
                    {Array.from({ length: rowsPerCol }).map((__, rIdx) => {
                      const qNum = colIdx * rowsPerCol + rIdx + 1;
                      if (qNum > omrTotalQuestions) return null;
                      return (
                        <div key={rIdx} style={{ display: 'flex', alignItems: 'center', marginBottom: '10px' }}>
                          <div style={{ width: '32px', fontWeight: 'bold', fontSize: '13px' }}>{qNum}.</div>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {omrOptions.map(opt => (
                              <div key={opt} style={{ width: '22px', height: '22px', borderRadius: '50%', border: '1px solid #000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: '#9ca3af' }}>{opt}</div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            );
          })()}

          <div style={{ marginTop: '60px', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #000', paddingTop: '10px' }}>
            <div style={{ width: '200px', textAlign: 'center', borderTop: '1px dashed #666', paddingTop: '5px' }}>Signature of Candidate</div>
            <div style={{ width: '200px', textAlign: 'center', borderTop: '1px dashed #666', paddingTop: '5px' }}>Signature of Invigilator</div>
            <div style={{ width: '200px', textAlign: 'center', borderTop: '1px dashed #666', paddingTop: '5px' }}>Signature of Examiner</div>
          </div>
        </div>
      )}
    </>
  );

    if (mode === 'inline') {
      return (
        <div style={{ width: '100%', height: 'max-content', display: 'flex', justifyContent: 'center' }}>
          {content}
        </div>
      );
    }

  return createPortal(
    <div className="print-wrapper paper-print-root" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: '#e5e7eb', zIndex: 100000, overflowY: 'auto' }}>
      <div className="print-hide" style={{ background: 'white', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', position: 'sticky', top: 0, zIndex: 10 }}>
        <button className="btn-secondary" onClick={onClose}>
          <ArrowLeft size={20} /> Back
        </button>
        <button className="btn-primary" onClick={() => window.print()}>
          <Printer size={20} /> Print Question Paper
        </button>
      </div>
      {content}
    </div>,
    document.body
  );
};




export default QuestionPaperPrintView;
