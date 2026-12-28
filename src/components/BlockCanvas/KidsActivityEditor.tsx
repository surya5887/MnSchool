import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { createPortal } from 'react-dom';
import type { KidsActivityBlock, KidsActivityItem, KidsActivitySubItem } from '../../services/examService';
import { ARTWORK_LIBRARY, ArtworkIcon, DOT_PUZZLES } from '../../services/KidsArtwork';
import { KIDS_TEMPLATES, createBlockFromTemplate } from '../../services/KidsTemplates';
import type { KidsEditorMode, KidsTemplateConfig } from '../../services/KidsTemplates';
import KidsActivityRenderer, { buildWordSearchGrid } from './KidsActivityRenderer';
import {
  X,
  Plus,
  Trash2,
  Upload,
  Shuffle,
  Sparkles,
  RefreshCw,
  Image as ImageIcon,
  Eye,
} from 'lucide-react';
import imageCompression from 'browser-image-compression';

interface KidsActivityEditorProps {
  block: KidsActivityBlock;
  onSave: (updatedBlock: KidsActivityBlock) => void;
  onClose: () => void;
}

type PickerTarget = {
  itemIndex: number;
  subIndex?: number;
  field: 'left' | 'right' | 'end';
};

const PATTERN_OPTIONS: Array<{ value: NonNullable<KidsActivityItem['patternType']>; label: string }> = [
  { value: 'wave', label: 'Waves (〰️)' },
  { value: 'zigzag', label: 'Zig-Zag (⚡)' },
  { value: 'loops', label: 'Loops (➰)' },
  { value: 'bumps', label: 'Bumps (◠◠)' },
  { value: 'steps', label: 'Steps (🪜)' },
  { value: 'curve', label: 'Curved Arcs (⌒)' },
  { value: 'straight', label: 'Straight Lines (—)' },
];

const PREPOSITION_OPTIONS: Array<NonNullable<KidsActivityItem['preposition']>> = [
  'on',
  'under',
  'in',
  'outside',
  'over',
  'beside',
];

const COLOR_SWATCHES = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#111827'];

let editorIdSeq = 0;
const makeId = (prefix = 'it') =>
  `${prefix}_${Date.now().toString(36)}_${(++editorIdSeq).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

const CommaDraftInput: React.FC<{
  value: string;
  onCommit: (raw: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ value, onCommit, placeholder, className = 'input-field', style }) => {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(value);
    }
  }, [value, focused]);

  return (
    <input
      type="text"
      className={className}
      style={style}
      placeholder={placeholder}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        if (draft !== value) onCommit(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
};

const findTemplateForBlock = (block: KidsActivityBlock): KidsTemplateConfig | undefined => {
  if (block.templateId) {
    const byId = KIDS_TEMPLATES.find((t) => t.id === block.templateId);
    if (byId) return byId;
  }
  return KIDS_TEMPLATES.find((t) => t.title.toLowerCase() === (block.subType || '').toLowerCase());
};

const normalizeInitialBlock = (block: KidsActivityBlock): KidsActivityBlock => {
  const matchedTemplate = findTemplateForBlock(block);
  const safeItems = Array.isArray(block.items) ? block.items : [];

  // Normalize legacy match_columns blocks (older version stored lefts in first half, rights in second half)
  if (
    block.layoutType === 'match_columns' &&
    !block.templateId &&
    safeItems.length >= 2 &&
    safeItems.every((i) => !i.rightText && !i.rightSvgKey && !i.rightImageUrl && i.tallyValue === undefined)
  ) {
    const half = Math.ceil(safeItems.length / 2);
    const lefts = safeItems.slice(0, half);
    const rights = safeItems.slice(half);
    const paired: KidsActivityItem[] = lefts.map((l, idx) => ({
      ...l,
      rightText: rights[idx]?.text || '',
      rightImageUrl: rights[idx]?.imageUrl,
      rightSvgKey: rights[idx]?.svgKey,
    }));
    return {
      ...block,
      config: block.config || { columns: 2 },
      items: paired,
    };
  }

  // If block opened blank and a matching template exists, hydrate Set 1 automatically
  if (safeItems.length === 0 && matchedTemplate) {
    const hydrated = createBlockFromTemplate(matchedTemplate, 0);
    return {
      ...hydrated,
      id: block.id,
      instruction: block.instruction || hydrated.instruction,
      marks: block.marks ?? hydrated.marks,
    };
  }

  return {
    ...block,
    templateId: block.templateId || matchedTemplate?.id,
    marks: block.marks ?? matchedTemplate?.defaultMarks ?? 4,
    config: block.config || { columns: 3 },
    items: safeItems.map((it) => ({
      ...it,
      choices: it.choices ? [...it.choices] : undefined,
      subItems: it.subItems ? it.subItems.map((s) => ({ ...s })) : undefined,
    })),
  };
};

const inferEditorMode = (block: KidsActivityBlock, template?: KidsTemplateConfig): KidsEditorMode => {
  if (template?.editorMode) return template.editorMode;
  switch (block.layoutType) {
    case 'tracing_paths':
      return 'tracing_paths';
    case 'letter_tracing':
    case 'tracing':
      return 'letter_tracing';
    case 'shape_tracing':
      return 'shape_tracing';
    case 'maze':
      return 'maze';
    case 'connect_dots':
      return 'connect_dots';
    case 'symmetry_grid':
      return 'symmetry_grid';
    case 'spot_diff':
      return 'spot_diff';
    case 'i_spy':
      return 'i_spy';
    case 'row_choices':
    case 'ordinal_rows':
      return 'row_choices';
    case 'pair_compare':
      return 'pair_compare';
    case 'match_columns':
      return 'match_columns';
    case 'word_search':
      return 'word_search';
    case 'cvc_words':
    case 'sight_words':
    case 'unscramble':
    case 'draw_quantity':
    case 'ten_frame':
      return 'word_cards';
    case 'sequence':
      return 'sequence';
    case 'count_write':
    case 'count_mcq':
    case 'before_after':
    case 'quantity_compare':
    case 'visual_addition':
    case 'cross_subtraction':
      return 'math_visuals';
    case 'sorting_bins':
      return 'sorting_bins';
    case 'prepositions':
      return 'prepositions';
    default:
      return 'math_visuals';
  }
};

const ART_CATEGORIES = ['All', 'Shapes', 'Fruits & Food', 'Animals', 'Nature', 'Objects & Vehicles', 'People & Helpers'] as const;

export const KidsActivityEditor: React.FC<KidsActivityEditorProps> = ({ block, onSave, onClose }) => {
  const matchedTemplate = useMemo(() => findTemplateForBlock(block), [block]);
  const [data, setData] = useState<KidsActivityBlock>(() => normalizeInitialBlock(block));
  const initialSnapshotRef = useRef<string>(JSON.stringify(normalizeInitialBlock(block)));
  const isDirty = useMemo(() => JSON.stringify(data) !== initialSnapshotRef.current, [data]);
  const [activePresetIdx, setActivePresetIdx] = useState<number | null>(block.items?.length ? null : 0);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [artCategory, setArtCategory] = useState<string>('All');
  const [artSearch, setArtSearch] = useState<string>('');
  const [isCompressing, setIsCompressing] = useState(false);

  const editorMode = inferEditorMode(data, matchedTemplate);
  const cfg = data.config || {};

  const handleAttemptClose = () => {
    if (isDirty && !window.confirm('Discard unsaved customizations to this question?')) {
      return;
    }
    onClose();
  };

  const updateConfig = (patch: Partial<KidsActivityBlock['config']>) => {
    setData((prev) => ({
      ...prev,
      config: { ...prev.config, ...patch },
    }));
  };

  const updateItem = (idx: number, patch: Partial<KidsActivityItem>) => {
    setData((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  };

  const updateSubItem = (itemIdx: number, subIdx: number, patch: Partial<KidsActivitySubItem>) => {
    setData((prev) => {
      const next = [...prev.items];
      const subs = [...(next[itemIdx].subItems || [])];
      subs[subIdx] = { ...subs[subIdx], ...patch };
      next[itemIdx] = { ...next[itemIdx], subItems: subs };
      return { ...prev, items: next };
    });
  };

  const removeItem = (idx: number) => {
    setData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const addItem = (seed: Partial<KidsActivityItem> = {}) => {
    const baseItem: KidsActivityItem = {
      id: makeId('it'),
      svgKey: 'star',
      text: '',
      ...seed,
    };
    setData((prev) => ({
      ...prev,
      items: [...prev.items, baseItem],
    }));
  };

  const applyPreset = (presetIdx: number) => {
    if (!matchedTemplate) return;
    const generated = createBlockFromTemplate(matchedTemplate, presetIdx);
    setData((prev) => ({
      ...generated,
      id: prev.id,
      marks: prev.marks ?? generated.marks,
    }));
    setActivePresetIdx(presetIdx);
  };

  const handleUploadImage = async (
    itemIndex: number,
    field: 'left' | 'right' | 'end' | 'customMaze',
    file?: File,
    subIndex?: number,
    inputEl?: HTMLInputElement | null
  ) => {
    if (inputEl) inputEl.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setIsCompressing(true);
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.14,
        maxWidthOrHeight: 440,
        useWebWorker: true,
      });
      const reader = new FileReader();
      reader.onerror = () => {
        toast.error('Failed to read compressed image.');
        setIsCompressing(false);
      };
      reader.onloadend = () => {
        const base64 = reader.result as string;
        if (field === 'customMaze') {
          updateConfig({ customMazeUrl: base64 });
        } else if (subIndex !== undefined) {
          updateSubItem(itemIndex, subIndex, { imageUrl: base64, svgKey: undefined });
        } else if (field === 'right') {
          updateItem(itemIndex, { rightImageUrl: base64, rightSvgKey: undefined });
        } else if (field === 'end') {
          updateItem(itemIndex, { endImageUrl: base64, endSvgKey: undefined });
        } else {
          updateItem(itemIndex, { imageUrl: base64, svgKey: undefined });
        }
        setIsCompressing(false);
      };
      reader.readAsDataURL(compressed);
    } catch {
      toast.error('Failed to compress/upload image.');
      setIsCompressing(false);
    }
  };

  const handleSelectClipart = (svgKey: string) => {
    if (!pickerTarget) return;
    const { itemIndex, subIndex, field } = pickerTarget;
    if (subIndex !== undefined) {
      updateSubItem(itemIndex, subIndex, { svgKey, imageUrl: undefined });
    } else if (field === 'right') {
      updateItem(itemIndex, { rightSvgKey: svgKey, rightImageUrl: undefined });
    } else if (field === 'end') {
      updateItem(itemIndex, { endSvgKey: svgKey, endImageUrl: undefined });
    } else {
      updateItem(itemIndex, { svgKey, imageUrl: undefined });
    }
    setPickerTarget(null);
  };

  const shuffleMatchRightColumn = () => {
    if (data.items.length < 2) return;
    const rightPool = data.items.map((it) => ({
      rightText: it.rightText,
      rightSvgKey: it.rightSvgKey,
      rightImageUrl: it.rightImageUrl,
    }));
    // Fisher-Yates shuffle + avoid keeping every item in original spot when possible
    for (let i = rightPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = rightPool[i];
      rightPool[i] = rightPool[j];
      rightPool[j] = tmp;
    }
    if (rightPool.length > 1 && rightPool.every((p, idx) => p.rightText === data.items[idx].rightText && p.rightSvgKey === data.items[idx].rightSvgKey)) {
      const first = rightPool.shift()!;
      rightPool.push(first);
    }
    setData((prev) => ({
      ...prev,
      items: prev.items.map((it, idx) => ({
        ...it,
        rightText: rightPool[idx].rightText,
        rightSvgKey: rightPool[idx].rightSvgKey,
        rightImageUrl: rightPool[idx].rightImageUrl,
      })),
    }));
  };

  const renderGraphicControls = (
    itemIndex: number,
    field: 'left' | 'right' | 'end',
    svgKey?: string,
    imageUrl?: string,
    subIndex?: number,
    compact = false
  ) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
      <div
        onClick={() => setPickerTarget({ itemIndex, field, subIndex })}
        title="Click to choose clip-art icon"
        style={{
          width: compact ? '38px' : '46px',
          height: compact ? '38px' : '46px',
          border: '1.5px solid #cbd5e1',
          borderRadius: '8px',
          background: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        ) : svgKey ? (
          <ArtworkIcon svgKey={svgKey} size={compact ? 26 : 32} />
        ) : (
          <ImageIcon size={16} color="#94a3b8" />
        )}
      </div>

      <button
        type="button"
        onClick={() => setPickerTarget({ itemIndex, field, subIndex })}
        style={{
          padding: compact ? '4px 8px' : '6px 10px',
          fontSize: '12px',
          fontWeight: 600,
          borderRadius: '6px',
          border: '1px solid #cbd5e1',
          background: '#f8fafc',
          color: '#1e293b',
          cursor: 'pointer',
        }}
      >
        Pick Art
      </button>

      <label
        style={{
          padding: compact ? '4px 8px' : '6px 10px',
          fontSize: '12px',
          fontWeight: 600,
          borderRadius: '6px',
          border: '1px solid #dbeafe',
          background: '#eff6ff',
          color: '#1d4ed8',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
        }}
      >
        <Upload size={12} /> Upload
        <input
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => handleUploadImage(itemIndex, field, e.target.files?.[0], subIndex, e.target)}
        />
      </label>
    </div>
  );

  const renderModeSpecificControls = () => {
    switch (editorMode) {
      case 'tracing_paths':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.items.map((item, idx) => (
              <div key={item.id} style={rowBoxStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '13px', color: '#334155' }}>Path Row #{idx + 1}</strong>
                  <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
                <div className="kids-editor-row-3">
                  <div>
                    <div style={miniLabelStyle}>Start Object</div>
                    {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                  </div>
                  <div>
                    <div style={miniLabelStyle}>Trace Pattern</div>
                    <select
                      className="input-field"
                      value={item.patternType || 'wave'}
                      onChange={(e) => updateItem(idx, { patternType: e.target.value as KidsActivityItem['patternType'] })}
                    >
                      {PATTERN_OPTIONS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div style={miniLabelStyle}>Destination Object</div>
                    {renderGraphicControls(idx, 'end', item.endSvgKey, item.endImageUrl, undefined, true)}
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addItem({ patternType: 'wave', svgKey: 'bee', endSvgKey: 'flower' })}
              style={addBtnStyle}
            >
              <Plus size={15} /> Add Tracing Path Row
            </button>
          </div>
        );

      case 'letter_tracing':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={rowBoxStyle}>
              <div style={miniLabelStyle}>Characters / Words to Trace (Separate tokens with spaces for large dotted boxes)</div>
              <input
                type="text"
                className="input-field"
                value={data.items[0]?.text || ''}
                placeholder="e.g. A B C D E F  or  1 2 3 4 5  or  cat dog"
                onChange={(e) => {
                  const val = e.target.value;
                  if (data.items.length === 0) {
                    setData((prev) => ({ ...prev, items: [{ id: makeId('lt'), text: val }] }));
                  } else {
                    updateItem(0, { text: val });
                  }
                }}
              />
              <div style={{ display: 'flex', gap: '16px', marginTop: '10px', flexWrap: 'wrap' }}>
                <label style={checkLabelStyle}>
                  <input
                    type="checkbox"
                    checked={cfg.showRuledLines !== false}
                    onChange={(e) => updateConfig({ showRuledLines: e.target.checked })}
                  />
                  4-Line Handwriting Guides (English)
                </label>
                <label style={checkLabelStyle}>
                  <input
                    type="checkbox"
                    checked={!!cfg.showArrows}
                    onChange={(e) => updateConfig({ showArrows: e.target.checked })}
                  />
                  Show Stroke Direction Arrow
                </label>
              </div>
            </div>
          </div>
        );

      case 'shape_tracing':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.items.map((item, idx) => (
              <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: 1, minWidth: '140px' }}
                  placeholder="Shape Name (e.g. Circle)"
                  value={item.text || ''}
                  onChange={(e) => updateItem(idx, { text: e.target.value })}
                />
                <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => addItem({ svgKey: 'star', text: 'Star' })} style={addBtnStyle}>
              <Plus size={15} /> Add Dashed Shape
            </button>
          </div>
        );

      case 'maze': {
        const first = data.items[0] || { id: makeId('mz'), svgKey: 'rabbit', endSvgKey: 'carrot' };
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={rowBoxStyle}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <div style={miniLabelStyle}>Difficulty Level</div>
                  <select
                    className="input-field"
                    value={cfg.difficulty || 'easy'}
                    onChange={(e) => updateConfig({ difficulty: e.target.value as 'easy' | 'medium' | 'hard' })}
                  >
                    <option value="easy">Easy (Pre-Nursery / LKG)</option>
                    <option value="medium">Medium (UKG)</option>
                    <option value="hard">Hard (Class 1–2)</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => updateConfig({ mazeSeed: Math.floor(Math.random() * 9000) + 100 })}
                    style={{
                      width: '100%',
                      padding: '10px',
                      borderRadius: '8px',
                      border: '1px solid #6366f1',
                      background: '#eef2ff',
                      color: '#4338ca',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <RefreshCw size={15} /> Generate New Maze Path
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <div style={miniLabelStyle}>Start Character</div>
                  {renderGraphicControls(0, 'left', first.svgKey || 'rabbit', first.imageUrl, undefined, true)}
                </div>
                <div>
                  <div style={miniLabelStyle}>Finish Goal</div>
                  {renderGraphicControls(0, 'end', first.endSvgKey || 'carrot', first.endImageUrl, undefined, true)}
                </div>
              </div>

              <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '10px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Optional: Upload your own full Maze picture instead of generated maze:</span>
                <label style={{ ...addBtnStyle, width: 'auto', padding: '5px 10px', fontSize: '12px' }}>
                  <Upload size={13} /> Upload Custom Maze
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleUploadImage(0, 'customMaze', e.target.files?.[0], undefined, e.target)}
                  />
                </label>
                {cfg.customMazeUrl && (
                  <button type="button" onClick={() => updateConfig({ customMazeUrl: undefined })} style={delBtnStyle}>
                    Reset to Auto Maze
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      }

      case 'connect_dots': {
        const customImg = data.items[0]?.imageUrl;
        return (
          <div style={rowBoxStyle}>
            <div style={miniLabelStyle}>Built-in Connect-the-Dots Picture</div>
            <select
              className="input-field"
              value={cfg.puzzleId || 'star_num'}
              onChange={(e) => updateConfig({ puzzleId: e.target.value })}
            >
              {Object.entries(DOT_PUZZLES).map(([key, val]) => (
                <option key={key} value={key}>
                  {val.title}
                </option>
              ))}
            </select>
            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' }}>
              <label style={checkLabelStyle}>
                <input
                  type="checkbox"
                  checked={!!cfg.showArrows}
                  onChange={(e) => updateConfig({ showArrows: e.target.checked })}
                />
                Show Faint Dashed Hint Outline
              </label>
              <label style={{ ...addBtnStyle, width: 'auto', padding: '6px 12px', fontSize: '12px' }}>
                <Upload size={13} /> Upload Custom Dot Picture
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleUploadImage(0, 'left', e.target.files?.[0], undefined, e.target)}
                />
              </label>
              {customImg && (
                <button type="button" onClick={() => updateItem(0, { imageUrl: undefined })} style={delBtnStyle}>
                  Use Built-in SVG
                </button>
              )}
            </div>
          </div>
        );
      }

      case 'symmetry_grid': {
        const customImg = data.items[0]?.imageUrl;
        return (
          <div style={rowBoxStyle}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <div style={miniLabelStyle}>Mirror Pattern</div>
                <select
                  className="input-field"
                  value={cfg.puzzleId || 'butterfly'}
                  onChange={(e) => updateConfig({ puzzleId: e.target.value })}
                >
                  <option value="butterfly">Butterfly Half-Grid</option>
                  <option value="heart">Heart Half-Grid</option>
                  <option value="tree">Tree Half-Grid</option>
                  <option value="house">House Half-Grid</option>
                </select>
              </div>
              <div>
                <div style={miniLabelStyle}>Grid Resolution</div>
                <select
                  className="input-field"
                  value={cfg.gridSize || 8}
                  onChange={(e) => updateConfig({ gridSize: Number(e.target.value) })}
                >
                  <option value={6}>6 x 6 Squares (Easier)</option>
                  <option value={8}>8 x 8 Squares (Standard)</option>
                </select>
              </div>
            </div>
            <div style={{ marginTop: '12px', display: 'flex', gap: '10px', alignItems: 'center' }}>
              <label style={{ ...addBtnStyle, width: 'auto', padding: '6px 12px', fontSize: '12px' }}>
                <Upload size={13} /> Upload Custom Symmetry Sheet
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleUploadImage(0, 'left', e.target.files?.[0], undefined, e.target)}
                />
              </label>
              {customImg && (
                <button type="button" onClick={() => updateItem(0, { imageUrl: undefined })} style={delBtnStyle}>
                  Use Built-in Grid
                </button>
              )}
            </div>
          </div>
        );
      }

      case 'spot_diff': {
        const first = data.items[0];
        return (
          <div style={rowBoxStyle}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
              <div>
                <div style={miniLabelStyle}>Built-in Twin Scene</div>
                <select
                  className="input-field"
                  value={cfg.sceneId || 'garden'}
                  onChange={(e) => updateConfig({ sceneId: e.target.value })}
                >
                  <option value="garden">Garden House Scene (5 Differences)</option>
                  <option value="space">Space Rocket Scene (5 Differences)</option>
                </select>
              </div>
              <div>
                <div style={miniLabelStyle}>Number of Answer Blanks</div>
                <input
                  type="number"
                  min={1}
                  max={10}
                  className="input-field"
                  value={cfg.diffCount || 5}
                  onChange={(e) => updateConfig({ diffCount: Number(e.target.value) || 5 })}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ ...addBtnStyle, width: 'auto', padding: '6px 12px', fontSize: '12px' }}>
                <Upload size={13} /> Upload Picture A
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleUploadImage(0, 'left', e.target.files?.[0], undefined, e.target)}
                />
              </label>
              <label style={{ ...addBtnStyle, width: 'auto', padding: '6px 12px', fontSize: '12px' }}>
                <Upload size={13} /> Upload Picture B
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleUploadImage(0, 'right', e.target.files?.[0], undefined, e.target)}
                />
              </label>
              {(first?.imageUrl || first?.rightImageUrl) && (
                <button
                  type="button"
                  onClick={() => updateItem(0, { imageUrl: undefined, rightImageUrl: undefined })}
                  style={delBtnStyle}
                >
                  Reset to Built-in Twin Scene
                </button>
              )}
            </div>
          </div>
        );
      }

      case 'i_spy':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', color: '#475569' }}>
                Configure which objects appear inside the I-Spy box and how many times each repeats:
              </span>
              <button
                type="button"
                onClick={() => updateConfig({ mazeSeed: Math.floor(Math.random() * 9000) + 100 })}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: '1px solid #6366f1',
                  background: '#eef2ff',
                  color: '#4338ca',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Shuffle size={13} /> Shuffle Box Objects
              </button>
            </div>
            {data.items.map((item, idx) => (
              <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: 1, minWidth: '110px' }}
                  placeholder="Object Label"
                  value={item.text || ''}
                  onChange={(e) => updateItem(idx, { text: e.target.value })}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600 }}>Count:</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    className="input-field"
                    style={{ width: '68px' }}
                    value={item.count || 3}
                    onChange={(e) => updateItem(idx, { count: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
                <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => addItem({ svgKey: 'star', text: 'Stars', count: 3 })} style={addBtnStyle}>
              <Plus size={15} /> Add Hidden Object Type
            </button>
          </div>
        );

      case 'row_choices':
        if (data.layoutType === 'ordinal_rows') {
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {data.items.map((item, idx) => (
                <div key={item.id} style={rowBoxStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <strong style={{ fontSize: '13px' }}>Ordinal Question ({String.fromCharCode(97 + idx)})</strong>
                    <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: '10px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Prompt e.g. Circle the 3rd car from left"
                      value={item.target || ''}
                      onChange={(e) => updateItem(idx, { target: e.target.value })}
                    />
                    <input
                      type="number"
                      min={2}
                      max={10}
                      className="input-field"
                      title="Total items in row"
                      value={item.count || 5}
                      onChange={(e) => updateItem(idx, { count: Math.max(2, Number(e.target.value) || 5) })}
                    />
                    {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => addItem({ target: 'Circle the 3rd item from left', svgKey: 'star', count: 5, ordinalIndex: 3 })}
                style={addBtnStyle}
              >
                <Plus size={15} /> Add Ordinal Row
              </button>
            </div>
          );
        }
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {data.items.map((row, rIdx) => (
              <div key={row.id} style={rowBoxStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '13px' }}>Row ({String.fromCharCode(97 + rIdx)})</strong>
                  <input
                    type="text"
                    className="input-field"
                    style={{ flex: 1, minWidth: '150px' }}
                    placeholder="Row Badge/Target (e.g. B, or leave Row 1)"
                    value={row.target || ''}
                    onChange={(e) => updateItem(rIdx, { target: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const subs = [...(row.subItems || [])];
                      subs.push({ id: makeId('sub'), svgKey: 'apple', text: '' });
                      updateItem(rIdx, { subItems: subs });
                    }}
                    style={{ padding: '6px 10px', fontSize: '12px', fontWeight: 600, borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                  >
                    + Add Option
                  </button>
                  <button type="button" onClick={() => removeItem(rIdx)} style={delBtnStyle}>
                    <Trash2 size={14} />
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '8px' }}>
                  {(row.subItems || []).map((sub, sIdx) => (
                    <div
                      key={sub.id || sIdx}
                      style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        {renderGraphicControls(rIdx, 'left', sub.svgKey, sub.imageUrl, sIdx, true)}
                        <button
                          type="button"
                          onClick={() => {
                            const subs = (row.subItems || []).filter((_, i) => i !== sIdx);
                            updateItem(rIdx, { subItems: subs });
                          }}
                          style={{ border: 'none', background: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px' }}
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <input
                        type="text"
                        className="input-field"
                        style={{ padding: '4px 8px', fontSize: '12px' }}
                        placeholder="Optional Word/Label"
                        value={sub.text || ''}
                        onChange={(e) => updateSubItem(rIdx, sIdx, { text: e.target.value })}
                      />
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <select
                          className="input-field"
                          style={{ padding: '3px 6px', fontSize: '11px' }}
                          title="Rotation"
                          value={sub.rotation || 0}
                          onChange={(e) => updateSubItem(rIdx, sIdx, { rotation: Number(e.target.value) })}
                        >
                          <option value={0}>0°</option>
                          <option value={90}>90°</option>
                          <option value={180}>180°</option>
                          <option value={270}>270°</option>
                        </select>
                        <select
                          className="input-field"
                          style={{ padding: '3px 6px', fontSize: '11px' }}
                          title="Size Scale"
                          value={sub.scale || 1}
                          onChange={(e) => updateSubItem(rIdx, sIdx, { scale: Number(e.target.value) })}
                        >
                          <option value={0.65}>Small</option>
                          <option value={1}>Normal</option>
                          <option value={1.3}>Big</option>
                        </select>
                        <input
                          type="color"
                          title="Color Tint"
                          value={sub.color || '#111827'}
                          onChange={(e) => updateSubItem(rIdx, sIdx, { color: e.target.value })}
                          style={{ width: '28px', height: '24px', border: 'none', background: 'none', cursor: 'pointer' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                addItem({
                  target: `Row ${data.items.length + 1}`,
                  subItems: [
                    { id: makeId('s'), svgKey: 'apple', text: 'Apple' },
                    { id: makeId('s'), svgKey: 'banana', text: 'Banana' },
                    { id: makeId('s'), svgKey: 'car', text: 'Car' },
                  ],
                })
              }
              style={addBtnStyle}
            >
              <Plus size={15} /> Add Choice Row
            </button>
          </div>
        );

      case 'pair_compare':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.items.map((item, idx) => (
              <div key={item.id} style={rowBoxStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', gap: '8px' }}>
                  <input
                    type="text"
                    className="input-field"
                    style={{ flex: 1 }}
                    placeholder="Comparison prompt e.g. Circle the BIGGER animal"
                    value={item.target || ''}
                    onChange={(e) => updateItem(idx, { target: e.target.value })}
                  />
                  <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                    <Trash2 size={14} />
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={miniLabelStyle}>Option A (Left)</div>
                    {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Label (optional)"
                      value={item.text || ''}
                      onChange={(e) => updateItem(idx, { text: e.target.value })}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={miniLabelStyle}>Option B (Right)</div>
                    {renderGraphicControls(idx, 'right', item.rightSvgKey, item.rightImageUrl, undefined, true)}
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Label (optional)"
                      value={item.rightText || ''}
                      onChange={(e) => updateItem(idx, { rightText: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addItem({ target: 'Tick (✓) the bigger one', svgKey: 'elephant', text: 'Elephant', rightSvgKey: 'mouse', rightText: 'Mouse' })}
              style={addBtnStyle}
            >
              <Plus size={15} /> Add Comparison Pair
            </button>
          </div>
        );

      case 'match_columns': {
        const isTally = data.items.some((it) => it.tallyValue !== undefined) || (data.subType || '').toLowerCase().includes('tally');
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={checkLabelStyle}>
                <input
                  type="checkbox"
                  checked={!!cfg.showShadow}
                  onChange={(e) => updateConfig({ showShadow: e.target.checked })}
                />
                Black Silhouette Mode (Right Column)
              </label>
              <button
                type="button"
                onClick={shuffleMatchRightColumn}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: '1px solid #6366f1',
                  background: '#eef2ff',
                  color: '#4338ca',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Shuffle size={13} /> Shuffle Right Column
              </button>
            </div>

            {data.items.map((item, idx) => (
              <div key={item.id} style={rowBoxStyle}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr auto', gap: '10px', alignItems: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={miniLabelStyle}>Column A #{idx + 1}</div>
                    {isTally ? (
                      <input
                        type="number"
                        min={1}
                        max={20}
                        className="input-field"
                        placeholder="Tally Count"
                        value={item.tallyValue ?? 3}
                        onChange={(e) => updateItem(idx, { tallyValue: Math.max(1, Number(e.target.value) || 1) })}
                      />
                    ) : (
                      <>
                        {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                        <input
                          type="text"
                          className="input-field"
                          placeholder="Left Text (optional)"
                          value={item.text || ''}
                          onChange={(e) => updateItem(idx, { text: e.target.value })}
                        />
                      </>
                    )}
                  </div>

                  <span style={{ fontWeight: 'bold', color: '#64748b' }}>↔</span>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={miniLabelStyle}>Column B #{idx + 1}</div>
                    {renderGraphicControls(idx, 'right', item.rightSvgKey, item.rightImageUrl, undefined, true)}
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Right Text (optional)"
                      value={item.rightText || ''}
                      onChange={(e) => updateItem(idx, { rightText: e.target.value })}
                    />
                  </div>

                  <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                addItem(
                  isTally
                    ? { tallyValue: 4, rightText: '4' }
                    : { svgKey: 'apple', text: 'Apple', rightSvgKey: 'apple', rightText: '' }
                )
              }
              style={addBtnStyle}
            >
              <Plus size={15} /> Add Match Pair
            </button>
          </div>
        );
      }

      case 'sequence':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={rowBoxStyle}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', marginBottom: '8px' }}>
                <div>
                  <div style={miniLabelStyle}>Quick Comma Sequence (Use _ for blank box)</div>
                  <CommaDraftInput
                    placeholder="e.g. 1, 2, _, 4, _, 6  or  A, B, _, D"
                    value={data.items.map((it) => (it.isBlank ? '_' : it.text || it.svgKey || '?')).join(', ')}
                    onCommit={(raw) => {
                      const parts = raw.trim() === '' ? [] : raw.split(',').map((s) => s.trim());
                      setData((prev) => ({
                        ...prev,
                        items: parts.map((p, idx) => {
                          const existing = prev.items[idx];
                          const isBlk = p === '_' || p === '?' || p === '';
                          return {
                            id: existing?.id || makeId('seq'),
                            svgKey: isBlk ? undefined : existing?.svgKey,
                            imageUrl: isBlk ? undefined : existing?.imageUrl,
                            scale: existing?.scale,
                            rotation: existing?.rotation,
                            color: existing?.color,
                            text: isBlk ? '' : p,
                            isBlank: isBlk,
                          };
                        }),
                      }));
                    }}
                  />
                </div>
                <div>
                  <div style={miniLabelStyle}>Step Box Style</div>
                  <select
                    className="input-field"
                    value={cfg.patternStyle || 'boxes'}
                    onChange={(e) => updateConfig({ patternStyle: e.target.value as 'boxes' | 'circles' | 'ladder' })}
                  >
                    <option value="boxes">Connected Squares (→)</option>
                    <option value="circles">Caterpillar Circles</option>
                    <option value="ladder">Pattern / Ladder</option>
                  </select>
                </div>
              </div>
            </div>

            {data.items.map((item, idx) => (
              <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <strong style={{ minWidth: '28px', fontSize: '13px' }}>#{idx + 1}</strong>
                <div style={{ opacity: item.isBlank ? 0.45 : 1, pointerEvents: item.isBlank ? 'none' : 'auto' }}>
                  {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                </div>
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: 1, minWidth: '90px' }}
                  placeholder="Text/Number"
                  disabled={!!item.isBlank}
                  value={item.text || ''}
                  onChange={(e) => updateItem(idx, { text: e.target.value })}
                />
                {!item.isBlank && (item.svgKey || item.imageUrl) && (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <select
                      className="input-field"
                      style={{ padding: '3px 6px', fontSize: '11px', width: '64px' }}
                      title="Rotation"
                      value={item.rotation || 0}
                      onChange={(e) => updateItem(idx, { rotation: Number(e.target.value) })}
                    >
                      <option value={0}>0°</option>
                      <option value={90}>90°</option>
                      <option value={180}>180°</option>
                      <option value={270}>270°</option>
                    </select>
                    <select
                      className="input-field"
                      style={{ padding: '3px 6px', fontSize: '11px', width: '74px' }}
                      title="Size Scale"
                      value={item.scale || 1}
                      onChange={(e) => updateItem(idx, { scale: Number(e.target.value) })}
                    >
                      <option value={0.65}>Small</option>
                      <option value={1}>Normal</option>
                      <option value={1.3}>Big</option>
                    </select>
                    <input
                      type="color"
                      title="Color Tint"
                      value={item.color || '#111827'}
                      onChange={(e) => updateItem(idx, { color: e.target.value })}
                      style={{ width: '26px', height: '24px', border: 'none', background: 'none', cursor: 'pointer' }}
                    />
                  </div>
                )}
                <label style={checkLabelStyle}>
                  <input
                    type="checkbox"
                    checked={!!item.isBlank}
                    onChange={(e) => updateItem(idx, { isBlank: e.target.checked })}
                  />
                  Blank (?)
                </label>
                <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => addItem({ text: '', isBlank: true, svgKey: undefined })} style={addBtnStyle}>
              <Plus size={15} /> Add Sequence Step
            </button>
          </div>
        );

      case 'word_search': {
        const wsWords = cfg.words || [];
        const wsGridSize = cfg.gridSize || 8;
        const { unplacedWords } = buildWordSearchGrid(wsWords, wsGridSize, cfg.mazeSeed || 12);
        return (
          <div style={rowBoxStyle}>
            <div style={miniLabelStyle}>Hidden Words (Comma-separated — grid builds automatically!)</div>
            <CommaDraftInput
              placeholder="e.g. CAT, DOG, SUN, HAT, BAT"
              value={wsWords.join(', ')}
              onCommit={(raw) => {
                const words = raw
                  .split(',')
                  .map((w) => w.trim().toUpperCase())
                  .filter(Boolean);
                updateConfig({ words });
              }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '12px' }}>
              <div>
                <div style={miniLabelStyle}>Grid Size</div>
                <select
                  className="input-field"
                  value={wsGridSize}
                  onChange={(e) => updateConfig({ gridSize: Number(e.target.value) })}
                >
                  <option value={6}>6 x 6 Grid</option>
                  <option value={8}>8 x 8 Grid</option>
                  <option value={10}>10 x 10 Grid</option>
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => updateConfig({ mazeSeed: Math.floor(Math.random() * 9000) + 100 })}
                  style={{ ...addBtnStyle, background: '#eef2ff', color: '#4338ca', borderColor: '#6366f1' }}
                >
                  <RefreshCw size={14} /> Reshuffle Letter Grid
                </button>
              </div>
            </div>
            {unplacedWords.length > 0 && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: '#fef3c7',
                  border: '1px solid #f59e0b',
                  color: '#92400e',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                Some words could not fit in the {wsGridSize}×{wsGridSize} grid: <strong>{unplacedWords.join(', ')}</strong>. Increase Grid Size or use fewer/shorter words.
              </div>
            )}
          </div>
        );
      }

      case 'word_cards': {
        if (data.layoutType === 'sight_words') {
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={rowBoxStyle}>
                <div style={miniLabelStyle}>Target Words Header (Comma-separated)</div>
                <CommaDraftInput
                  value={(cfg.words || []).join(', ')}
                  onCommit={(raw) => updateConfig({ words: raw.split(',').map((w) => w.trim()).filter(Boolean) })}
                />
                <div style={{ ...miniLabelStyle, marginTop: '10px' }}>All Bubbles / Word Chips (Comma-separated)</div>
                <CommaDraftInput
                  value={data.items.map((it) => it.text || '').join(', ')}
                  onCommit={(raw) => {
                    const list = raw.split(',').map((s) => s.trim()).filter(Boolean);
                    setData((prev) => ({
                      ...prev,
                      items: list.map((w, i) => ({ id: prev.items[i]?.id || makeId('sw'), text: w })),
                    }));
                  }}
                />
              </div>
            </div>
          );
        }

        if (data.layoutType === 'ten_frame') {
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {data.items.map((item, idx) => (
                <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1 }}>
                    <div style={miniLabelStyle}>Target Number</div>
                    <input
                      type="text"
                      className="input-field"
                      value={item.text || ''}
                      onChange={(e) => updateItem(idx, { text: e.target.value })}
                    />
                  </div>
                  <div style={{ width: '130px' }}>
                    <div style={miniLabelStyle}>Pre-filled Dots (0-10)</div>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      className="input-field"
                      value={item.secondCount || 0}
                      onChange={(e) => updateItem(idx, { secondCount: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
                    />
                  </div>
                  <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => addItem({ text: '7', secondCount: 3 })} style={addBtnStyle}>
                <Plus size={15} /> Add Ten-Frame Card
              </button>
            </div>
          );
        }

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.layoutType === 'cvc_words' && (
              <div style={rowBoxStyle}>
                <div style={miniLabelStyle}>Vowel Clue Bank (Comma-separated)</div>
                <CommaDraftInput
                  value={(cfg.words || []).join(', ')}
                  onCommit={(raw) => updateConfig({ words: raw.split(',').map((w) => w.trim()).filter(Boolean) })}
                />
              </div>
            )}
            {data.items.map((item, idx) => (
              <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: 1, minWidth: '140px' }}
                  placeholder={data.layoutType === 'unscramble' ? 'Jumbled letters e.g. C T A' : 'Word / Prompt e.g. c _ t'}
                  value={item.text || ''}
                  onChange={(e) => updateItem(idx, { text: e.target.value })}
                />
                {data.layoutType === 'draw_quantity' && (
                  <input
                    type="number"
                    min={1}
                    max={20}
                    className="input-field"
                    style={{ width: '80px' }}
                    title="Target count"
                    value={item.count || 4}
                    onChange={(e) => updateItem(idx, { count: Number(e.target.value) || 4 })}
                  />
                )}
                <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addItem({ svgKey: 'cat', text: data.layoutType === 'unscramble' ? 'C T A' : 'c _ t' })}
              style={addBtnStyle}
            >
              <Plus size={15} /> Add Card Item
            </button>
          </div>
        );
      }

      case 'math_visuals':
        if (data.layoutType === 'before_after') {
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {data.items.map((item, idx) => (
                <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <select
                    className="input-field"
                    style={{ width: '120px' }}
                    value={item.mode || 'between'}
                    onChange={(e) => updateItem(idx, { mode: e.target.value as 'before' | 'after' | 'between' })}
                  >
                    <option value="before">Before (_ N)</option>
                    <option value="after">After (N _)</option>
                    <option value="between">Between (A _ B)</option>
                  </select>
                  <input
                    type="text"
                    className="input-field"
                    style={{ width: '80px' }}
                    placeholder="Num 1"
                    value={item.text || ''}
                    onChange={(e) => updateItem(idx, { text: e.target.value })}
                  />
                  {(!item.mode || item.mode === 'between') && (
                    <input
                      type="text"
                      className="input-field"
                      style={{ width: '80px' }}
                      placeholder="Num 2"
                      value={item.rightText || ''}
                      onChange={(e) => updateItem(idx, { rightText: e.target.value })}
                    />
                  )}
                  <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => addItem({ mode: 'between', text: '14', rightText: '16' })} style={addBtnStyle}>
                <Plus size={15} /> Add Number Box
              </button>
            </div>
          );
        }

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.items.map((item, idx) => (
              <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600 }}>Count 1:</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    className="input-field"
                    style={{ width: '66px' }}
                    value={item.count || 3}
                    onChange={(e) => updateItem(idx, { count: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
                {(data.layoutType === 'quantity_compare' || data.layoutType === 'visual_addition') && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600 }}>Count 2:</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="input-field"
                      style={{ width: '66px' }}
                      value={item.secondCount || 2}
                      onChange={(e) => updateItem(idx, { secondCount: Math.max(1, Number(e.target.value) || 1) })}
                    />
                  </div>
                )}
                {data.layoutType === 'cross_subtraction' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600 }}>Crossed:</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      className="input-field"
                      style={{ width: '66px' }}
                      value={item.crossCount ?? 2}
                      onChange={(e) => updateItem(idx, { crossCount: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                )}
                {data.layoutType === 'count_mcq' && (
                  <CommaDraftInput
                    style={{ flex: 1, minWidth: '120px' }}
                    placeholder="Choices e.g. 3, 4, 5"
                    value={(item.choices || []).join(', ')}
                    onCommit={(raw) => updateItem(idx, { choices: raw.split(',').map((c) => c.trim()).filter(Boolean) })}
                  />
                )}
                <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addItem({ svgKey: 'apple', count: 4, secondCount: 2, crossCount: 1, choices: ['3', '4', '5'] })}
              style={addBtnStyle}
            >
              <Plus size={15} /> Add Visual Math Row
            </button>
          </div>
        );

      case 'sorting_bins':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={rowBoxStyle}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                <div>
                  <div style={miniLabelStyle}>Category Bins (Comma-separated)</div>
                  <CommaDraftInput
                    value={(cfg.bins || []).join(', ')}
                    onCommit={(raw) => updateConfig({ bins: raw.split(',').map((b) => b.trim()).filter(Boolean) })}
                  />
                </div>
                <div>
                  <div style={miniLabelStyle}>Print Layout</div>
                  <select
                    className="input-field"
                    value={cfg.sortMode || 'bins'}
                    onChange={(e) => updateConfig({ sortMode: e.target.value as 'bins' | 'boxes' })}
                  >
                    <option value="bins">Word/Picture Pool + Sorting Bins</option>
                    <option value="boxes">Cards with Initials Circles</option>
                  </select>
                </div>
              </div>
            </div>
            {data.items.map((item, idx) => (
              <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: 1, minWidth: '120px' }}
                  placeholder="Word/Item Label"
                  value={item.text || ''}
                  onChange={(e) => updateItem(idx, { text: e.target.value })}
                />
                <div style={{ display: 'flex', gap: '4px' }}>
                  {COLOR_SWATCHES.slice(0, 5).map((sw) => (
                    <button
                      key={sw}
                      type="button"
                      onClick={() => updateItem(idx, { color: sw })}
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        background: sw,
                        border: item.color === sw ? '2px solid #000' : '1px solid #cbd5e1',
                        cursor: 'pointer',
                      }}
                    />
                  ))}
                </div>
                <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => addItem({ svgKey: 'apple', text: 'Apple' })} style={addBtnStyle}>
              <Plus size={15} /> Add Sorting Item
            </button>
          </div>
        );

      case 'prepositions':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.items.map((item, idx) => (
              <div key={item.id} style={rowBoxStyle}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: '10px', alignItems: 'center', marginBottom: '8px' }}>
                  <select
                    className="input-field"
                    value={item.preposition || 'on'}
                    onChange={(e) => updateItem(idx, { preposition: e.target.value as KidsActivityItem['preposition'] })}
                  >
                    {PREPOSITION_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        Scene: {p.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Sentence e.g. The ball is ___ the table."
                    value={item.text || ''}
                    onChange={(e) => updateItem(idx, { text: e.target.value })}
                  />
                  <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                    <Trash2 size={14} />
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <CommaDraftInput
                    style={{ flex: 1, minWidth: '150px' }}
                    placeholder="Choices e.g. in, on, under"
                    value={(item.choices || []).join(', ')}
                    onCommit={(raw) => updateItem(idx, { choices: raw.split(',').map((c) => c.trim()).filter(Boolean) })}
                  />
                  <label style={{ ...addBtnStyle, width: 'auto', padding: '6px 10px', fontSize: '12px' }}>
                    <Upload size={12} /> Custom Picture
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => handleUploadImage(idx, 'left', e.target.files?.[0], undefined, e.target)}
                    />
                  </label>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => addItem({ preposition: 'under', text: 'The ball is ___ the table.', choices: ['on', 'under', 'in'] })}
              style={addBtnStyle}
            >
              <Plus size={15} /> Add Preposition Card
            </button>
          </div>
        );

      default:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {data.items.map((item, idx) => (
              <div key={item.id} style={{ ...rowBoxStyle, display: 'flex', alignItems: 'center', gap: '10px' }}>
                {renderGraphicControls(idx, 'left', item.svgKey, item.imageUrl, undefined, true)}
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: 1 }}
                  value={item.text || ''}
                  onChange={(e) => updateItem(idx, { text: e.target.value })}
                />
                <button type="button" onClick={() => removeItem(idx)} style={delBtnStyle}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => addItem({ svgKey: 'star', text: 'Item' })} style={addBtnStyle}>
              <Plus size={15} /> Add Item
            </button>
          </div>
        );
    }
  };

  const filteredArt = ARTWORK_LIBRARY.filter((a) => {
    const catOk = artCategory === 'All' || a.category === artCategory;
    const searchOk = !artSearch.trim() || a.label.toLowerCase().includes(artSearch.trim().toLowerCase());
    return catOk && searchOk;
  });

  const showColumnsToggle = [
    'shape_tracing',
    'cvc_words',
    'sight_words',
    'unscramble',
    'draw_quantity',
    'ten_frame',
    'before_after',
    'prepositions',
    'grid',
  ].includes(data.layoutType) || (data.layoutType === 'sorting_bins' && cfg.sortMode === 'boxes');

  const showImageSizeToggle = [
    'tracing_paths',
    'shape_tracing',
    'row_choices',
    'pair_compare',
    'match_columns',
    'cvc_words',
    'unscramble',
    'sequence',
    'count_write',
    'count_mcq',
    'quantity_compare',
    'visual_addition',
    'cross_subtraction',
    'ordinal_rows',
    'sorting_bins',
  ].includes(data.layoutType);

  const showInkSaverToggle = showImageSizeToggle || data.layoutType === 'i_spy' || data.layoutType === 'draw_quantity';
  const showLabelsToggle = ['shape_tracing', 'row_choices'].includes(data.layoutType);
  const showCheckboxesToggle = ['row_choices', 'grid'].includes(data.layoutType);

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.68)', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <style>{`
        .kids-editor-split {
          display: grid;
          grid-template-columns: 1.1fr 0.9fr;
          overflow: hidden;
        }
        .kids-editor-left {
          border-right: 1px solid #e2e8f0;
        }
        .kids-editor-row-3 {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 10px;
          align-items: center;
        }
        @media (max-width: 900px) {
          .kids-editor-split {
            grid-template-columns: 1fr;
            overflow-y: auto;
          }
          .kids-editor-left {
            border-right: none;
            border-bottom: 1px solid #e2e8f0;
            overflow-y: visible !important;
          }
          .kids-editor-preview {
            overflow-y: visible !important;
          }
          .kids-editor-row-3 {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '96vw',
          maxWidth: '1320px',
          height: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 24px',
            background: 'linear-gradient(135deg, #6366f1 0%, #7c3aed 100%)',
            color: '#fff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '28px' }}>{matchedTemplate?.icon || '🧩'}</span>
            <div>
              <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 700 }}>{data.subType || 'Activity Customizer'}</h2>
              <div style={{ fontSize: '12px', opacity: 0.9 }}>
                {matchedTemplate?.category || 'Activity Builder'} • Readymade Question + Full Teacher Customization
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAttemptClose}
            style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: '8px', padding: '6px 10px', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            <X size={18} /> Close
          </button>
        </div>

        {/* Readymade Presets Bar */}
        {matchedTemplate && matchedTemplate.presets.length > 0 && (
          <div
            style={{
              padding: '10px 24px',
              background: '#f5f3ff',
              borderBottom: '1px solid #ddd6fe',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#5b21b6', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sparkles size={14} /> Readymade Question Sets:
            </span>
            {matchedTemplate.presets.map((preset, pIdx) => {
              const active = activePresetIdx === pIdx;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => applyPreset(pIdx)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '20px',
                    border: active ? '2px solid #6d28d9' : '1px solid #c4b5fd',
                    background: active ? '#6d28d9' : '#fff',
                    color: active ? '#fff' : '#4c1d95',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Split Editor + Live Paper Preview */}
        <div className="kids-editor-split" style={{ flex: 1 }}>
          {/* Left Pane: Customization Form */}
          <div className="kids-editor-left" style={{ padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Common Instruction, Marks & Print Styling */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '12px', marginBottom: '10px' }}>
                <div>
                  <div style={miniLabelStyle}>Question Instruction (Printed Heading)</div>
                  <input
                    type="text"
                    className="input-field"
                    value={data.instruction}
                    onChange={(e) => setData((prev) => ({ ...prev, instruction: e.target.value }))}
                  />
                </div>
                <div>
                  <div style={miniLabelStyle}>Marks {Number(data.marks ?? 4) === 0 ? '(Practice)' : ''}</div>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    className="input-field"
                    value={data.marks ?? 4}
                    onChange={(e) => {
                      const val = e.target.value;
                      setData((prev) => ({
                        ...prev,
                        marks: val === '' ? 0 : Math.max(0, Math.min(50, Number(val) || 0)),
                      }));
                    }}
                  />
                </div>
              </div>

              {(showColumnsToggle || showImageSizeToggle || showInkSaverToggle || showLabelsToggle || showCheckboxesToggle) && (
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {showColumnsToggle && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>Columns:</span>
                      <select
                        className="input-field"
                        style={{ width: '68px', padding: '4px 8px' }}
                        value={cfg.columns || 3}
                        onChange={(e) => updateConfig({ columns: Number(e.target.value) })}
                      >
                        <option value={1}>1</option>
                        <option value={2}>2</option>
                        <option value={3}>3</option>
                        <option value={4}>4</option>
                        <option value={5}>5</option>
                      </select>
                    </div>
                  )}

                  {showImageSizeToggle && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>Picture Size:</span>
                      <select
                        className="input-field"
                        style={{ width: '92px', padding: '4px 8px' }}
                        value={cfg.imageSize || 'medium'}
                        onChange={(e) => updateConfig({ imageSize: e.target.value as 'small' | 'medium' | 'large' })}
                      >
                        <option value="small">Small</option>
                        <option value="medium">Medium</option>
                        <option value="large">Large</option>
                      </select>
                    </div>
                  )}

                  {showInkSaverToggle && (
                    <label style={checkLabelStyle} title="Prints black-and-white line outlines instead of solid colors">
                      <input
                        type="checkbox"
                        checked={!!cfg.inkSaver}
                        onChange={(e) => updateConfig({ inkSaver: e.target.checked })}
                      />
                      B&amp;W Outline Print (Ink-Saver)
                    </label>
                  )}

                  {showLabelsToggle && (
                    <label style={checkLabelStyle}>
                      <input
                        type="checkbox"
                        checked={cfg.showLabels !== false}
                        onChange={(e) => updateConfig({ showLabels: e.target.checked })}
                      />
                      Show Labels
                    </label>
                  )}

                  {showCheckboxesToggle && (
                    <label style={checkLabelStyle}>
                      <input
                        type="checkbox"
                        checked={!!cfg.showCheckboxes}
                        onChange={(e) => updateConfig({ showCheckboxes: e.target.checked })}
                      />
                      Answer Circles
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Mode-Specific Customization */}
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                Customize Question Content
              </div>
              {renderModeSpecificControls()}
            </div>
          </div>

          {/* Right Pane: Live A4 Printable Paper Preview */}
          <div className="kids-editor-preview" style={{ background: '#f1f5f9', padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: '6px', textTransform: 'uppercase' }}>
                <Eye size={15} color="#4f46e5" /> Live Print Paper Preview
              </span>
              <span style={{ fontSize: '11px', color: '#64748b' }}>
                Exactly how it appears on the question paper
              </span>
            </div>

            <div
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '22px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                color: '#000',
                fontFamily: "'Times New Roman', serif",
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', borderBottom: '1px dashed #cbd5e1', paddingBottom: '6px', marginBottom: '12px' }}>
                <span>Printable Question Layout</span>
                <span>A4 Paper Preview</span>
              </div>
              <KidsActivityRenderer block={data} />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: '12px', color: '#64748b' }}>
            {isCompressing ? 'Compressing uploaded picture...' : 'Changes update the paper live after saving.'}
          </span>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" className="btn-secondary" onClick={handleAttemptClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isCompressing}
              onClick={() => onSave(data)}
              style={{ padding: '10px 22px', fontWeight: 700 }}
            >
              Save &amp; Add to Question Paper
            </button>
          </div>
        </div>
      </div>

      {/* SVG Clip-Art Picker Popover Modal */}
      {pickerTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            zIndex: 100001,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: '14px',
              width: '760px',
              maxWidth: '94vw',
              maxHeight: '82vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 20px 45px rgba(0,0,0,0.35)',
            }}
          >
            <div style={{ padding: '14px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '17px' }}>Choose Built-in Printable Clip-Art</h3>
              <button type="button" onClick={() => setPickerTarget(null)} style={{ border: 'none', background: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '12px 20px', borderBottom: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input
                type="text"
                className="input-field"
                placeholder="Search icon (apple, cat, star, bus, tree, doctor...)"
                value={artSearch}
                onChange={(e) => setArtSearch(e.target.value)}
              />
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {ART_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setArtCategory(c)}
                    style={{
                      padding: '4px 10px',
                      fontSize: '12px',
                      borderRadius: '16px',
                      border: artCategory === c ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                      background: artCategory === c ? '#eef2ff' : '#fff',
                      color: artCategory === c ? '#4338ca' : '#475569',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '10px' }}>
              {filteredArt.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '28px 16px', color: '#64748b' }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                    No clip-art icons matched "{artSearch}"
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setArtSearch('');
                      setArtCategory('All');
                    }}
                    style={{ fontSize: '12px', padding: '6px 12px' }}
                  >
                    Reset Search &amp; Category
                  </button>
                </div>
              ) : (
                filteredArt.map((art) => (
                  <button
                    key={art.key}
                    type="button"
                    onClick={() => handleSelectClipart(art.key)}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '10px 6px',
                      background: '#fff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    <ArtworkIcon svgKey={art.key} size={38} />
                    <span style={{ fontSize: '11px', fontWeight: 600, color: '#334155', textAlign: 'center' }}>{art.label}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};

const rowBoxStyle: React.CSSProperties = {
  background: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  padding: '12px',
};

const miniLabelStyle: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  color: '#475569',
  marginBottom: '4px',
};

const checkLabelStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  fontSize: '12px',
  fontWeight: 600,
  color: '#334155',
  cursor: 'pointer',
};

const delBtnStyle: React.CSSProperties = {
  padding: '5px 8px',
  borderRadius: '6px',
  border: '1px solid #fecaca',
  background: '#fef2f2',
  color: '#dc2626',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
};

const addBtnStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px',
  borderRadius: '8px',
  border: '1.5px dashed #94a3b8',
  background: '#fff',
  color: '#334155',
  fontSize: '13px',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
};

export default KidsActivityEditor;
