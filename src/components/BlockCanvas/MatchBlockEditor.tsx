import React from 'react';
import type { MatchBlock } from '../../services/examService';
import { Plus, Trash2, Upload, Shuffle, X } from 'lucide-react';
import { toast } from 'react-hot-toast';

interface Props {
  block: MatchBlock;
  onChange: (block: MatchBlock) => void;
}

const compressImageToDataUrl = (file: File, maxDim = 480): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(mime, 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

const MatchBlockEditor: React.FC<Props> = ({ block, onChange }) => {
  const leftColumn = block.leftColumn || [];
  const rightColumn = block.rightColumn || [];
  const pairCount = Math.max(leftColumn.length, rightColumn.length, 1);

  const normalizedLeft = Array.from({ length: pairCount }, (_, i) => leftColumn[i] || { text: '' });
  const normalizedRight = Array.from({ length: pairCount }, (_, i) => rightColumn[i] || { text: '' });

  const updateCell = (
    side: 'left' | 'right',
    index: number,
    patch: Partial<{ text: string; image?: string }>
  ) => {
    const nextLeft = normalizedLeft.map((item) => ({ ...item }));
    const nextRight = normalizedRight.map((item) => ({ ...item }));
    if (side === 'left') {
      nextLeft[index] = { ...nextLeft[index], ...patch };
    } else {
      nextRight[index] = { ...nextRight[index], ...patch };
    }
    onChange({ ...block, leftColumn: nextLeft, rightColumn: nextRight });
  };

  const handleImageUpload = async (
    side: 'left' | 'right',
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      updateCell(side, index, { image: dataUrl });
    } catch {
      toast.error('Failed to process image.');
    }
  };

  const addPair = () => {
    onChange({
      ...block,
      leftColumn: [...normalizedLeft, { text: '' }],
      rightColumn: [...normalizedRight, { text: '' }],
    });
  };

  const removePair = (index: number) => {
    if (pairCount <= 1) return;
    onChange({
      ...block,
      leftColumn: normalizedLeft.filter((_, i) => i !== index),
      rightColumn: normalizedRight.filter((_, i) => i !== index),
    });
  };

  const shuffleRightColumn = () => {
    if (normalizedRight.length < 2) return;
    const shuffled = normalizedRight.map((item) => ({ ...item }));
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    onChange({
      ...block,
      leftColumn: normalizedLeft,
      rightColumn: shuffled,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          Column A (Numbers) &harr; Column B (Letters)
        </span>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={shuffleRightColumn}
            disabled={pairCount < 2}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', padding: '6px 10px' }}
          >
            <Shuffle size={14} /> Shuffle Column B
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={addPair}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', padding: '6px 10px' }}
          >
            <Plus size={14} /> Add Pair
          </button>
        </div>
      </div>

      {Array.from({ length: pairCount }).map((_, idx) => {
        const lItem = normalizedLeft[idx];
        const rItem = normalizedRight[idx];
        return (
          <div
            key={idx}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '10px',
              padding: '10px',
              background: 'var(--glass-bg, rgba(255,255,255,0.6))',
              border: '1px solid var(--glass-border)',
              borderRadius: '10px',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.85rem', minWidth: '28px' }}>({idx + 1})</span>
                <input
                  type="text"
                  className="glass-input"
                  placeholder={`Column A item ${idx + 1}`}
                  value={lItem.text || ''}
                  onChange={(e) => updateCell('left', idx, { text: e.target.value })}
                />
                <label
                  title="Upload Left Image"
                  style={{
                    cursor: 'pointer',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--glass-border)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Upload size={14} />
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageUpload('left', idx, e)}
                  />
                </label>
              </div>
              {lItem.image && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '34px' }}>
                  <img src={lItem.image} alt="" style={{ width: '48px', height: '48px', objectFit: 'contain', borderRadius: '6px', border: '1px solid var(--glass-border)' }} />
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '4px 6px', fontSize: '0.75rem' }}
                    onClick={() => updateCell('left', idx, { image: undefined })}
                  >
                    <X size={12} /> Remove Img
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.85rem', minWidth: '28px' }}>({String.fromCharCode(97 + idx)})</span>
                <input
                  type="text"
                  className="glass-input"
                  placeholder={`Column B item ${idx + 1}`}
                  value={rItem.text || ''}
                  onChange={(e) => updateCell('right', idx, { text: e.target.value })}
                />
                <label
                  title="Upload Right Image"
                  style={{
                    cursor: 'pointer',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--glass-border)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Upload size={14} />
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageUpload('right', idx, e)}
                  />
                </label>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pairCount <= 1}
                  onClick={() => removePair(idx)}
                  title="Delete Pair"
                  style={{ padding: '6px', color: 'var(--danger)', flexShrink: 0 }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {rItem.image && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '34px' }}>
                  <img src={rItem.image} alt="" style={{ width: '48px', height: '48px', objectFit: 'contain', borderRadius: '6px', border: '1px solid var(--glass-border)' }} />
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '4px 6px', fontSize: '0.75rem' }}
                    onClick={() => updateCell('right', idx, { image: undefined })}
                  >
                    <X size={12} /> Remove Img
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default MatchBlockEditor;
