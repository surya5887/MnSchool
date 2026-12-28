import React from 'react';
import type { PaperBlock, KidsActivityBlock } from '../../services/examService';
import TextBlockEditor from './TextBlockEditor';
import MCQBlockEditor from './MCQBlockEditor';
import TableBlockEditor from './TableBlockEditor';
import ImageGroupBlockEditor from './ImageGroupBlockEditor';
import WordBankBlockEditor from './WordBankBlockEditor';
import HeaderBlockEditor from './HeaderBlockEditor';
import MatchBlockEditor from './MatchBlockEditor';
import SplitColumnBlockEditor from './SplitColumnBlockEditor';
import KidsActivityRenderer from './KidsActivityRenderer';
import { Trash2, GripVertical, Sparkles } from 'lucide-react';

interface BlockCanvasProps {
  blocks: PaperBlock[];
  onChange: (blocks: PaperBlock[]) => void;
  hideToolbar?: boolean;
  onEditKidsBlock?: (block: KidsActivityBlock) => void;
}

const BlockCanvas: React.FC<BlockCanvasProps> = ({ blocks, onChange, hideToolbar = false, onEditKidsBlock }) => {
  const addBlock = (type: PaperBlock['type']) => {
    const uniqueId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `blk_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const newBlock: any = {
      id: uniqueId,
      type,
    };

    switch (type) {
      case 'header':
        newBlock.title = 'MN PUBLIC SCHOOL';
        newBlock.subtitle = 'Half Yearly Examination';
        newBlock.fields = [{ label: 'Name', value: '' }, { label: 'Roll No', value: '' }];
        break;
      case 'text':
        newBlock.content = '';
        break;
      case 'mcq':
        newBlock.question = '';
        newBlock.layout = '1-col';
        newBlock.options = [{ text: '' }, { text: '' }];
        break;
      case 'table':
        newBlock.rows = 3;
        newBlock.cols = 3;
        newBlock.cells = [];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            newBlock.cells.push({ rowIndex: r, colIndex: c, content: '' });
          }
        }
        break;
      case 'image_group':
        newBlock.layout = 'grid';
        newBlock.images = [];
        break;
      case 'match':
        newBlock.leftColumn = [{ text: '' }];
        newBlock.rightColumn = [{ text: '' }];
        break;
      case 'word_bank':
        newBlock.words = [''];
        break;
      case 'marks_box':
        newBlock.text = '[1x5=5]';
        break;
      case 'split_column':
        newBlock.leftBlocks = [];
        newBlock.rightBlocks = [];
        break;
    }

    onChange([...blocks, newBlock]);
  };

  const updateBlock = (id: string, updatedBlock: PaperBlock) => {
    onChange(blocks.map(b => b.id === id ? updatedBlock : b));
  };

  const removeBlock = (id: string) => {
    onChange(blocks.filter(b => b.id !== id));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {blocks.map((block) => (
        <div key={block.id} style={{ 
          background: 'var(--bg-color)', 
          border: '1px solid var(--glass-border)', 
          borderRadius: '12px', 
          overflow: 'hidden',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
        }}>
          {/* Block Header Toolbar */}
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            padding: '8px 16px', 
            background: 'rgba(0,0,0,0.03)',
            borderBottom: '1px solid var(--glass-border)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--text-muted)' }}>
              <GripVertical size={16} />
              <span style={{ textTransform: 'capitalize' }}>{block.type.replace('_', ' ')} Block</span>
            </div>
            
            <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: '16px', fontSize: '0.85rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={block.showMarks || false} onChange={(e) => updateBlock(block.id, { ...block, showMarks: e.target.checked })} /> Show Marks
                </label>
                {block.showMarks && (
                  <input type="number" step="0.5" min="0" className="glass-input" style={{ width: '58px', padding: '4px' }} placeholder="E.g. 5" value={block.marks ?? ''} onChange={(e) => updateBlock(block.id, { ...block, marks: e.target.value === '' ? undefined : Number(e.target.value) })} />
                )}
              </div>

              <button className="btn-secondary" style={{ padding: '6px', color: 'var(--danger)', marginLeft: '8px' }} onClick={() => removeBlock(block.id)}><Trash2 size={16} /></button>
            </div>
          </div>

          {/* Block Body */}
          <div style={{ padding: '16px' }}>
            {block.type === 'text' && <TextBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'mcq' && <MCQBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'table' && <TableBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'image_group' && <ImageGroupBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'match' && <MatchBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'split_column' && <SplitColumnBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'header' && <HeaderBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'word_bank' && <WordBankBlockEditor block={block as any} onChange={(b) => updateBlock(block.id, b)} />}
            {block.type === 'kids_activity' && (() => {
              const kBlock = block as KidsActivityBlock;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', background: '#f5f3ff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #ddd6fe' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '14px', color: '#4c1d95' }}>{kBlock.subType || 'App Store Activity'}</div>
                      <div style={{ fontSize: '12px', color: '#6d28d9' }}>
                        {kBlock.items?.length || 0} item(s) • Marks: {kBlock.marks ?? 4}
                      </div>
                    </div>
                    {onEditKidsBlock && (
                      <button
                        type="button"
                        onClick={() => onEditKidsBlock(kBlock)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '8px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #6366f1 0%, #7c3aed 100%)',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <Sparkles size={15} /> Customize Question &amp; Presets
                      </button>
                    )}
                  </div>
                  <div style={{ background: '#fff', border: '1px dashed #cbd5e1', borderRadius: '8px', padding: '12px' }}>
                    <KidsActivityRenderer block={kBlock} />
                  </div>
                </div>
              );
            })()}
            {block.type === 'marks_box' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <label style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                  Marks Distribution Label:
                </label>
                <input
                  type="text"
                  className="glass-input"
                  style={{ maxWidth: '220px' }}
                  placeholder="e.g. [1x5=5] or (5 x 1 = 5)"
                  value={(block as any).text || ''}
                  onChange={(e) => updateBlock(block.id, { ...block, text: e.target.value } as any)}
                />
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Printed right-aligned as a compact marks badge.
                </span>
              </div>
            )}
          </div>
        </div>
      ))}

      {!hideToolbar && (
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '16px', padding: '16px', border: '2px dashed var(--glass-border)', borderRadius: '12px', justifyContent: 'center' }}>
        <button type="button" className="btn-secondary" onClick={() => addBlock('header')}>+ Header</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('text')}>+ Text/Math</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('mcq')}>+ MCQ</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('match')}>+ Match</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('table')}>+ Table/Grid</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('image_group')}>+ Images</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('word_bank')}>+ Word Bank</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('marks_box')}>+ Marks Box</button>
        <button type="button" className="btn-secondary" onClick={() => addBlock('split_column')}>+ Split Columns</button>
      </div>
      )}
    </div>
  );
};

export default BlockCanvas;
