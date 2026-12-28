import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Image, Type, Printer, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, Trash2, Upload, Palette, Circle, Square, Move } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { bumpSyncVersion, cachedFetch, setCacheEntry } from '../lib/erpCache';
import { sanitizeHtml, escapeHtmlText } from '../utils/htmlSanitizer';
import toast from 'react-hot-toast';

interface DocElement {
  id: string;
  type: 'text' | 'image';
  x: number;
  y: number;
  content?: string;
  src?: string;
  width?: number | string;
  height?: number | string;
  shape?: 'square' | 'circle';
}

const FONTS = [
  "Arial", "Times New Roman", "Courier New", "Georgia", 
  "Verdana", "Tahoma", "Trebuchet MS", "Impact", 
  "Comic Sans MS", "Arial Black", "Palatino Linotype", "Lucida Sans Unicode"
];


const CANVAS_WIDTH = 793;
const CANVAS_HEIGHT = 1120;

const MemoizedEditor = React.memo<{
  el: DocElement;
  modePrefix: 'screen' | 'print';
  printing: boolean;
  onSaveSelection: () => void;
}>(({ el, modePrefix, printing, onSaveSelection }) => {
    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (printing) return;
      e.preventDefault();
      const htmlClip = e.clipboardData.getData('text/html');
      const plainClip = e.clipboardData.getData('text/plain');
      const safeHtml = htmlClip
        ? sanitizeHtml(htmlClip)
        : escapeHtmlText(plainClip).replace(/\r?\n/g, '<br>');
      document.execCommand('insertHTML', false, safeHtml);
      onSaveSelection();
    };
    return (
        <div 
            id={`${modePrefix}-editor-${el.id}`}
            contentEditable={!printing}
            suppressContentEditableWarning
            onPaste={handlePaste}
            onMouseUp={onSaveSelection}
            onKeyUp={onSaveSelection}
            style={{ 
                outline: 'none', 
                userSelect: 'text',
                WebkitUserSelect: 'text',
                cursor: printing ? 'default' : 'text', 
                pointerEvents: 'auto', 
                minWidth: '60px', 
                minHeight: '24px', 
                fontSize: '18px', 
                fontFamily: 'Arial, sans-serif'
            }}
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(el.content || 'Click to edit text') }}
        />
    );
}, (prev, next) => prev.el.id === next.el.id && prev.modePrefix === next.modePrefix && prev.printing === next.printing);

const DraggableElement: React.FC<{
    el: DocElement,
    modePrefix: 'screen' | 'print',
    scale: number,
    printing: boolean,
    selectedId: string | null,
    setSelectedId: (id: string | null) => void,
    setElements: React.Dispatch<React.SetStateAction<DocElement[]>>,
    onSaveSelection: () => void
}> = ({ el, modePrefix, scale, printing, selectedId, setSelectedId, setElements, onSaveSelection }) => {
    const isDragging = useRef(false);
    const isResizing = useRef(false);
    const startPos = useRef({x: 0, y: 0});
    const currentPos = useRef({x: el.x, y: el.y});
    const startSize = useRef({ w: 150, h: 150 });
    const currentSize = useRef({ w: typeof el.width === 'number' ? el.width : 150, h: typeof el.height === 'number' ? el.height : 150 });

    useEffect(() => {
      currentPos.current = { x: el.x, y: el.y };
    }, [el.x, el.y]);

    const clampCoord = (val: number, maxVal: number) => Math.max(0, Math.min(maxVal, val));

    const handlePointerDown = (e: React.PointerEvent) => {
        if (printing) return;
        e.stopPropagation();
        isDragging.current = true;
        startPos.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (!isDragging.current) return;
        const activeScale = scale > 0.05 ? scale : 1;
        const dx = (e.clientX - startPos.current.x) / activeScale;
        const dy = (e.clientY - startPos.current.y) / activeScale;
        currentPos.current = {
          x: clampCoord(Math.round(currentPos.current.x + dx), CANVAS_WIDTH - 32),
          y: clampCoord(Math.round(currentPos.current.y + dy), CANVAS_HEIGHT - 24),
        };
        startPos.current = { x: e.clientX, y: e.clientY };
        
        const node = document.getElementById(`${modePrefix}-wrapper-${el.id}`);
        if (node) {
            node.style.left = `${currentPos.current.x}px`;
            node.style.top = `${currentPos.current.y}px`;
        }
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        if (!isDragging.current) return;
        isDragging.current = false;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
        
        const finalPos = { ...currentPos.current };
        setElements(prev => prev.map(e_inner => e_inner.id === el.id ? { ...e_inner, x: finalPos.x, y: finalPos.y } : e_inner));
    };

    const handleResizePointerDown = (e: React.PointerEvent) => {
        if (printing) return;
        e.stopPropagation();
        isResizing.current = true;
        startPos.current = { x: e.clientX, y: e.clientY };
        const node = document.getElementById(`${modePrefix}-wrapper-${el.id}`);
        const rectW = node ? node.offsetWidth : (typeof el.width === 'number' ? el.width : 150);
        const rectH = node ? node.offsetHeight : (typeof el.height === 'number' ? el.height : 150);
        startSize.current = { w: Math.max(40, rectW), h: Math.max(24, rectH) };
        currentSize.current = { ...startSize.current };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handleResizePointerMove = (e: React.PointerEvent) => {
        if (!isResizing.current) return;
        const activeScale = scale > 0.05 ? scale : 1;
        const dx = (e.clientX - startPos.current.x) / activeScale;
        const dy = (e.clientY - startPos.current.y) / activeScale;
        let nextW = Math.max(40, Math.min(CANVAS_WIDTH - currentPos.current.x, Math.round(startSize.current.w + dx)));
        let nextH = Math.max(24, Math.min(CANVAS_HEIGHT - currentPos.current.y, Math.round(startSize.current.h + dy)));
        if (el.shape === 'circle') {
          const sq = Math.max(40, Math.max(nextW, nextH));
          const maxSq = Math.min(CANVAS_WIDTH - currentPos.current.x, CANVAS_HEIGHT - currentPos.current.y);
          const clampedSq = Math.max(40, Math.min(maxSq, sq));
          nextW = clampedSq;
          nextH = clampedSq;
        }
        currentSize.current = { w: nextW, h: nextH };
        const node = document.getElementById(`${modePrefix}-wrapper-${el.id}`);
        if (node) {
          node.style.width = `${nextW}px`;
          node.style.height = `${nextH}px`;
        }
    };

    const handleResizePointerUp = (e: React.PointerEvent) => {
        if (!isResizing.current) return;
        isResizing.current = false;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
        const finalSize = { ...currentSize.current };
        setElements(prev => prev.map(e_inner => e_inner.id === el.id ? { ...e_inner, width: finalSize.w, height: finalSize.h } : e_inner));
    };

    return (
        <div
            id={`${modePrefix}-wrapper-${el.id}`}
            onClick={(e) => { e.stopPropagation(); if (el.type !== 'text') setSelectedId(el.id); }}
            onFocus={() => {
                if (el.type === 'text') setSelectedId(el.id);
            }}
            onBlur={() => {
                onSaveSelection();
                if (el.type === 'text' && !printing) {
                    const editorNode = document.getElementById(`${modePrefix}-editor-${el.id}`);
                    if (editorNode) {
                        const html = sanitizeHtml(editorNode.innerHTML);
                        setElements(prev => prev.map(e_inner => e_inner.id === el.id ? { ...e_inner, content: html } : e_inner));
                    }
                }
            }}
            style={{
                position: 'absolute',
                top: el.y,
                left: el.x,
                border: (!printing && selectedId === el.id) ? '2px dashed #3b82f6' : '2px solid transparent',
                padding: el.type === 'image' ? '0' : '4px',
                minWidth: '50px',
                minHeight: '24px',
                zIndex: selectedId === el.id ? 10 : 2,
                overflow: el.type === 'image' ? 'hidden' : 'visible',
                width: el.width || 'auto',
                height: el.height || 'auto',
                boxSizing: 'border-box',
            }}
        >
            {/* Drag Handle */}
            {!printing && selectedId === el.id && (
                <div 
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    style={{ position: 'absolute', top: '-24px', left: '-2px', background: '#3b82f6', color: 'white', padding: '2px 8px', borderRadius: '4px 4px 0 0', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'grab', fontSize: '12px', userSelect: 'none', zIndex: 20, touchAction: 'none' }}
                >
                    <Move size={14} /> Drag
                </div>
            )}

            {el.type === 'text' ? (
                <MemoizedEditor el={el} modePrefix={modePrefix} printing={printing} onSaveSelection={onSaveSelection} />
            ) : (
                <div style={{ width: '100%', height: '100%', borderRadius: el.shape === 'circle' ? '50%' : '0', overflow: 'hidden' }}>
                    <img src={el.src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} draggable={false} />
                </div>
            )}
            
            {/* Interactive Pointer/Touch Resize Corner */}
            {!printing && selectedId === el.id && (
                <div
                  title="Drag to resize"
                  onPointerDown={handleResizePointerDown}
                  onPointerMove={handleResizePointerMove}
                  onPointerUp={handleResizePointerUp}
                  onPointerCancel={handleResizePointerUp}
                  style={{ position: 'absolute', bottom: '-4px', right: '-4px', width: '18px', height: '18px', background: '#3b82f6', borderRadius: '3px', border: '2px solid white', cursor: 'nwse-resize', touchAction: 'none', zIndex: 25, boxShadow: '0 1px 4px rgba(0,0,0,0.3)' }}
                />
            )}
        </div>
    );
};

const DOC_BUILDER_DRAFT_KEY = 'mnps_doc_builder_draft_v1';

const DocumentBuilder: React.FC = () => {
  const [bgImage, setBgImage] = useState<string | null>(null);
  const [elements, setElements] = useState<DocElement[]>(() => {
    try {
      const saved = localStorage.getItem(DOC_BUILDER_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { /* ignore */ }
    return [];
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printBackground, setPrintBackground] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(DOC_BUILDER_DRAFT_KEY, JSON.stringify(elements));
    } catch { /* ignore quota errors */ }
  }, [elements]);

  const saveCurrentSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (selectedId) {
        const editorEl = document.getElementById(`screen-editor-${selectedId}`);
        if (editorEl && editorEl.contains(range.commonAncestorContainer)) {
          savedRangeRef.current = range.cloneRange();
          return;
        }
      }
      savedRangeRef.current = range.cloneRange();
    }
  };
  
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const updateScale = () => {
      if (containerRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        const rawScale = (containerWidth - 40) / CANVAS_WIDTH;
        setScale(Math.max(0.25, Math.min(1, rawScale)));
      }
    };
    updateScale();
    const ro = typeof ResizeObserver !== 'undefined' && containerRef.current
      ? new ResizeObserver(updateScale)
      : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('resize', updateScale);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, []);

  useEffect(() => {
    const loadTemplate = async () => {
      try {
        const bgUrl = await cachedFetch<string | null>(
          'settings:document_template',
          'settings',
          async () => {
            const docRef = doc(db, 'schoolSettings', 'documentBuilderTemplate');
            const snap = await getDoc(docRef);
            return snap.exists() ? (snap.data().bgImage || null) : null;
          }
        );
        if (bgUrl) {
          setBgImage(bgUrl);
        }
      } catch(e) {
        console.error("Error loading template", e);
      }
    };
    loadTemplate();
  }, []);

  const compressAndSaveBg = (dataUrl: string) => {
    const img = new window.Image();
    img.onerror = () => toast.error("Invalid background template image.");
    img.src = dataUrl;
    img.onload = async () => {
      const canvas = document.createElement('canvas');
      let w = img.width || 1;
      let h = img.height || 1;
      if (w > 1000) {
        h = Math.max(1, Math.round((1000 / w) * h));
        w = 1000;
      }
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.65);
        setBgImage(compressed);
        try {
          await setDoc(doc(db, 'schoolSettings', 'documentBuilderTemplate'), { bgImage: compressed });
          const newVer = await bumpSyncVersion('settings');
          await setCacheEntry('settings:document_template', compressed, newVer);
          toast.success("Template saved to server!");
        } catch(e) {
          console.error(e);
          toast.error("Failed to save template to server.");
        }
      }
    };
  };

  const handleBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onerror = () => toast.error("Failed to read background image file.");
      reader.onload = (ev) => {
        if (ev.target?.result) compressAndSaveBg(ev.target.result as string);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const deleteTemplate = async () => {
    setBgImage(null);
    try {
      await setDoc(doc(db, 'schoolSettings', 'documentBuilderTemplate'), { bgImage: null });
      const newVer = await bumpSyncVersion('settings');
      await setCacheEntry('settings:document_template', null, newVer);
      toast.success("Template deleted!");
    } catch(e) {
        console.error(e);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedSrc = await compressImageToDataUrl(file, {
        maxWidth: 650,
        maxHeight: 650,
        quality: 0.75,
        maxChars: 130_000,
      });
      setElements(prev => [...prev, {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        x: 100, y: 100,
        src: compressedSrc,
        width: 150, height: 150,
        shape: 'square'
      }]);
    } catch {
      toast.error('Failed to process image');
    } finally {
      e.target.value = '';
    }
  };

  const addText = () => {
    setElements(prev => [...prev, {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'text',
      x: 100, y: 100,
      content: 'Click to edit text'
    }]);
  };

  const removeElement = (id: string) => {
    setElements(prev => prev.filter(el => el.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const execCmd = (cmd: string, value?: string) => {
    if (selectedId) {
      const el = document.getElementById(`screen-editor-${selectedId}`);
      if (el) {
        el.focus();
        const sel = window.getSelection();
        if (sel && savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
          sel.removeAllRanges();
          sel.addRange(savedRangeRef.current);
        }
      }
    }
    document.execCommand(cmd, false, value);
    saveCurrentSelection();
    if (selectedId) {
      const editorNode = document.getElementById(`screen-editor-${selectedId}`);
      if (editorNode) {
        const html = sanitizeHtml(editorNode.innerHTML);
        setElements(prev => prev.map(item => item.id === selectedId ? { ...item, content: html } : item));
      }
    }
  };

  const handlePrint = () => {
    setElements(prev => prev.map(el => {
      if (el.type !== 'text') return el;
      const editorNode = document.getElementById(`screen-editor-${el.id}`);
      return editorNode ? { ...el, content: sanitizeHtml(editorNode.innerHTML) } : el;
    }));
    setSelectedId(null);
    setIsPrinting(true);
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(cleanup, 30000);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const toggleShape = (id: string) => {
    setElements(prev => prev.map(el => {
      if (el.id !== id) return el;
      const nextShape = el.shape === 'circle' ? 'square' : 'circle';
      if (nextShape === 'circle') {
        const sq = Math.max(40, Math.min(Number(el.width) || 150, Number(el.height) || 150));
        return { ...el, shape: nextShape, width: sq, height: sq };
      }
      return { ...el, shape: nextShape };
    }));
  };

  const renderCanvasContent = (printing: boolean) => {
    const modePrefix: 'screen' | 'print' = printing ? 'print' : 'screen';
    const showBgImg = Boolean(bgImage) && (!printing || printBackground);
    return (
      <div 
          ref={printing ? undefined : canvasRef}
          className={printing ? "builder-canvas print-portal" : "builder-canvas"}
          onClick={() => setSelectedId(null)}
          style={{ 
              width: `${CANVAS_WIDTH}px`, 
              height: `${CANVAS_HEIGHT}px`, 
              overflow: 'hidden',
              flexShrink: 0,
              position: printing ? 'absolute' : 'relative',
              left: 0,
              top: 0,
              transform: printing ? 'scale(1)' : `scale(${scale})`,
              transformOrigin: 'top left',
              boxShadow: printing ? 'none' : '0 10px 25px rgba(0,0,0,0.1)',
              backgroundColor: printing ? 'transparent' : 'white',
              zIndex: printing ? 999999 : 1
          }}>

          {showBgImg && bgImage && (
            <img
              src={bgImage}
              alt="Template Background"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: 0, pointerEvents: 'none' }}
            />
          )}
          
          {!printing && !bgImage && elements.length === 0 && (
              <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', color: '#94a3b8', textAlign: 'center', zIndex: 1 }}>
                  <Upload size={48} style={{ opacity: 0.5, margin: '0 auto 16px auto' }} />
                  <p>Upload a background template<br/>or add text boxes to start.</p>
              </div>
          )}

          {elements.map((el) => (
              <DraggableElement 
                  key={`${modePrefix}-${el.id}`}
                  el={el}
                  modePrefix={modePrefix}
                  scale={scale}
                  printing={printing} 
                  selectedId={selectedId} 
                  setSelectedId={setSelectedId} 
                  setElements={setElements} 
                  onSaveSelection={saveCurrentSelection}
              />
          ))}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      <div className="glass-panel no-print" style={{ padding: '16px', display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', justifyContent: 'space-between', zIndex: 100, position: 'relative' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          
          {bgImage ? (
             <>
               <button className="btn-secondary" onClick={deleteTemplate} style={{ color: '#ef4444' }}><Trash2 size={18} /> Remove Template</button>
               <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', padding: '6px 10px', borderRadius: '8px', background: 'rgba(255,255,255,0.6)', border: '1px solid var(--glass-border)' }} title="Enable when printing onto blank paper; keep unchecked when printing over physical pre-printed forms">
                 <input type="checkbox" checked={printBackground} onChange={e => setPrintBackground(e.target.checked)} />
                 Print Template Image
               </label>
             </>
          ) : (
            <label className="btn-secondary" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Upload size={18} /> Upload Template
              <input type="file" hidden accept="image/*" onChange={handleBgUpload} />
            </label>
          )}
          
          <button className="btn-primary" onClick={addText}><Type size={18} /> Add Text Box</button>
          
          <label className="btn-secondary" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Image size={18} /> Add Image
            <input type="file" hidden accept="image/*" onChange={handleImageUpload} />
          </label>
          {elements.length > 0 && (
            <button type="button" className="btn-secondary" style={{ color: '#ef4444' }} onClick={() => { if (window.confirm('Clear all text boxes and images from canvas?')) { setElements([]); setSelectedId(null); } }}>
              <Trash2 size={16} /> Clear Canvas
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', opacity: selectedId ? 1 : 0.3, pointerEvents: selectedId ? 'auto' : 'none', background: '#f8fafc', padding: '8px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', flexWrap: 'wrap' }}>
            
            <select onChange={(e) => execCmd('fontName', e.target.value)} style={{ padding: '4px', borderRadius: '4px', border: '1px solid #cbd5e1' }}>
                <option value="">Font Style</option>
                {FONTS.map(f => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
            </select>
            
            <select onChange={(e) => execCmd('fontSize', e.target.value)} style={{ padding: '4px', borderRadius: '4px', border: '1px solid #cbd5e1' }}>
                <option value="">Size</option>
                {[1,2,3,4,5,6,7].map(s => <option key={s} value={s.toString()}>Size {s}</option>)}
            </select>

            <div style={{ width: '1px', height: '24px', background: '#cbd5e1', margin: '0 4px' }}></div>
            
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('bold')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }} title="Bold"><Bold size={18} /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('italic')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }} title="Italic"><Italic size={18} /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('underline')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }} title="Underline"><Underline size={18} /></button>
            
            <div style={{ width: '1px', height: '24px', background: '#cbd5e1', margin: '0 4px' }}></div>
            
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('justifyLeft')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }} title="Align Left"><AlignLeft size={18} /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('justifyCenter')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }} title="Align Center"><AlignCenter size={18} /></button>
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => execCmd('justifyRight')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px' }} title="Align Right"><AlignRight size={18} /></button>
            
            <div style={{ width: '1px', height: '24px', background: '#cbd5e1', margin: '0 4px' }}></div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title="Text Color">
                <Palette size={18} />
                <input type="color" onChange={(e) => execCmd('foreColor', e.target.value)} style={{ border: 'none', padding: 0, width: '24px', height: '24px', cursor: 'pointer', background: 'transparent' }} />
            </div>

            {selectedId && elements.find(e => e.id === selectedId)?.type === 'image' && (
               <button onClick={() => toggleShape(selectedId)} style={{ background: '#e2e8f0', border: 'none', cursor: 'pointer', padding: '4px 8px', borderRadius: '4px', marginLeft: '8px', display: 'flex', alignItems: 'center', gap: '4px' }} title="Toggle Circle/Square">
                  {elements.find(e => e.id === selectedId)?.shape === 'circle' ? <Square size={16} /> : <Circle size={16} />} Shape
               </button>
            )}

            {selectedId && (
                <button onClick={() => removeElement(selectedId)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', color: '#ef4444', marginLeft: '12px' }} title="Delete Element"><Trash2 size={18} /></button>
            )}
        </div>

        <button className="btn-primary" onClick={handlePrint} style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}><Printer size={18} /> Print Form</button>
      </div>

      <div ref={containerRef} className="builder-container no-print" style={{ width: "100%", overflow: "hidden", display: "flex", background: "#f1f5f9", padding: "20px", borderRadius: "12px", justifyContent: "center" }}>
            <div style={{ width: 793 * scale, height: 1120 * scale, position: "relative" }}>
              {renderCanvasContent(false)}
            </div>
        </div>

      {isPrinting && createPortal(renderCanvasContent(true), document.body)}

      <style dangerouslySetInnerHTML={{__html: `
          @media screen {
              .print-portal { display: none !important; }
          }
          @media print {
              body > :not(.print-portal) { display: none !important; }
              body { margin: 0; padding: 0; background: white; }
              .print-portal { 
                  position: absolute !important; 
                  left: 0 !important; 
                  top: 0 !important; 
                  -webkit-print-color-adjust: exact !important; 
                  print-color-adjust: exact !important; 
              }
              .print-portal, .print-portal * { visibility: visible !important; }
              @page { size: A4 portrait; margin: 0; }
          }
      `}} />
    </div>
  );
};

export default DocumentBuilder;
