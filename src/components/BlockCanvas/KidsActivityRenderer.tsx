import React from 'react';
import type { KidsActivityBlock, KidsActivityItem } from '../../services/examService';
import {
  ArtworkIcon,
  ConnectDotsSvg,
  MazeSvg,
  PrepositionSvg,
  SpotDifferenceSvg,
  SymmetryGridSvg,
  TallySvg,
  TenFrameSvg,
  TracingLineSvg,
} from '../../services/KidsArtwork';
import KidsGridRenderer from './KidsGridRenderer';
import KidsMatchRenderer from './KidsMatchRenderer';
import KidsTracingRenderer from './KidsTracingRenderer';
import KidsSequenceRenderer from './KidsSequenceRenderer';

const getSizePx = (imageSize?: 'small' | 'medium' | 'large', fallback = 48) => {
  if (imageSize === 'small') return Math.round(fallback * 0.78);
  if (imageSize === 'large') return Math.round(fallback * 1.3);
  return fallback;
};

const renderGraphic = (
  opts: {
    imageUrl?: string;
    svgKey?: string;
    size?: number;
    color?: string;
    rotation?: number;
    scale?: number;
    silhouette?: boolean;
    inkSaver?: boolean;
    dashed?: boolean;
    crossed?: boolean;
  }
) => {
  const baseSize = opts.size || 48;
  const finalSize = Math.max(20, Math.round(baseSize * (opts.scale || 1)));
  if (opts.imageUrl) {
    return (
      <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <img
          src={opts.imageUrl}
          alt=""
          style={{
            width: `${finalSize}px`,
            height: `${finalSize}px`,
            objectFit: 'contain',
            transform: opts.rotation ? `rotate(${opts.rotation}deg)` : undefined,
            filter: opts.silhouette ? 'brightness(0)' : (opts.inkSaver ? 'grayscale(100%) contrast(140%)' : undefined),
          }}
        />
        {opts.crossed && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#dc2626',
              fontSize: `${Math.round(finalSize * 0.9)}px`,
              fontWeight: 'bold',
              lineHeight: 1,
              pointerEvents: 'none',
            }}
          >
            ✕
          </div>
        )}
      </div>
    );
  }
  if (opts.svgKey) {
    return (
      <ArtworkIcon
        svgKey={opts.svgKey}
        size={finalSize}
        color={opts.color}
        rotation={opts.rotation}
        silhouette={opts.silhouette}
        inkSaver={opts.inkSaver}
        dashed={opts.dashed}
        crossed={opts.crossed}
      />
    );
  }
  return null;
};

export const buildWordSearchGrid = (
  words: string[],
  size: number,
  seed: number
): { grid: string[][]; unplacedWords: string[] } => {
  const grid = Array.from({ length: size }, () => Array(size).fill(''));
  let s = seed + 4242;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  const cleanWords = words
    .map((w) => w.trim().toUpperCase().replace(/[^A-Z]/g, ''))
    .filter((w) => w.length > 0);

  const unplacedWords: string[] = [];
  const fittable: string[] = [];
  cleanWords.forEach((w) => {
    if (w.length > size) {
      unplacedWords.push(w);
    } else {
      fittable.push(w);
    }
  });

  // Place longest words first to reduce grid collisions
  const sortedWords = [...fittable].sort((a, b) => b.length - a.length);
  const readableDirs: Array<[number, number]> = [
    [0, 1],  // right
    [1, 0],  // down
    [1, 1],  // diagonal down-right
    [1, -1], // diagonal down-left
  ];
  const allDirs: Array<[number, number]> = [
    ...readableDirs,
    [0, -1],  // left
    [-1, 0],  // up
    [-1, -1], // diagonal up-left
    [-1, 1],  // diagonal up-right
  ];

  sortedWords.forEach((word) => {
    let placed = false;
    for (let attempt = 0; attempt < 120 && !placed; attempt++) {
      const dirPool = attempt < 75 ? readableDirs : allDirs;
      const [dr, dc] = dirPool[Math.floor(rand() * dirPool.length)];
      const rStart = Math.floor(rand() * size);
      const cStart = Math.floor(rand() * size);
      const rEnd = rStart + dr * (word.length - 1);
      const cEnd = cStart + dc * (word.length - 1);

      if (rEnd < 0 || rEnd >= size || cEnd < 0 || cEnd >= size) {
        continue;
      }

      let canPlace = true;
      for (let i = 0; i < word.length; i++) {
        const rr = rStart + dr * i;
        const cc = cStart + dc * i;
        if (grid[rr][cc] !== '' && grid[rr][cc] !== word[i]) {
          canPlace = false;
          break;
        }
      }

      if (canPlace) {
        for (let i = 0; i < word.length; i++) {
          const rr = rStart + dr * i;
          const cc = cStart + dc * i;
          grid[rr][cc] = word[i];
        }
        placed = true;
      }
    }
    if (!placed) {
      unplacedWords.push(word);
    }
  });

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!grid[r][c]) {
        grid[r][c] = letters[Math.floor(rand() * letters.length)];
      }
    }
  }
  return { grid, unplacedWords };
};

const KidsActivityRenderer: React.FC<{ block: KidsActivityBlock; hideMarks?: boolean }> = ({ block, hideMarks = false }) => {
  const cfg = block.config || {};
  const ink = !!cfg.inkSaver;
  const imgSize = cfg.imageSize || 'medium';
  const items = block.items || [];

  const Header = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '14px' }}>
      <div style={{ fontWeight: 'bold', fontSize: '15px', lineHeight: 1.4 }}>{block.instruction}</div>
      {!hideMarks && block.marks !== undefined && block.marks > 0 && <span style={{ fontWeight: 'bold', marginLeft: '12px' }}>[{block.marks}]</span>}
    </div>
  );

  // Backward compatibility for legacy blocks without templateId using old 4 types
  const hasNewMatchFormat = items.some(it => it.rightText !== undefined || it.rightSvgKey !== undefined || it.rightImageUrl !== undefined || it.tallyValue !== undefined);
  if (!block.templateId && block.layoutType === 'grid') return <KidsGridRenderer block={block} hideMarks={hideMarks} />;
  if (!block.templateId && block.layoutType === 'tracing') return <KidsTracingRenderer block={block} hideMarks={hideMarks} />;
  if (!block.templateId && block.layoutType === 'match_columns' && !hasNewMatchFormat) return <KidsMatchRenderer block={block} hideMarks={hideMarks} />;
  if (!block.templateId && block.layoutType === 'sequence' && !items.some(it => it.svgKey || it.isBlank)) return <KidsSequenceRenderer block={block} hideMarks={hideMarks} />;

  switch (block.layoutType) {
    case 'tracing_paths': {
      const iconPx = getSizePx(imgSize, 42);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {items.map((item) => (
              <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: '14px', pageBreakInside: 'avoid' }}>
                <div style={{ width: '50px', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                  {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'bee', size: iconPx, inkSaver: ink })}
                </div>
                <div style={{ flex: 1 }}>
                  <TracingLineSvg pattern={item.patternType || 'wave'} width={480} />
                </div>
                <div style={{ width: '50px', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                  {renderGraphic({ imageUrl: item.endImageUrl, svgKey: item.endSvgKey || 'flower', size: iconPx, inkSaver: ink })}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'letter_tracing': {
      const rawText = items[0]?.text || 'A B C D';
      const tokens = rawText.includes(' ') ? rawText.split(/\s+/).filter(Boolean) : rawText.split('').filter(c => c.trim());
      const showLines = cfg.showRuledLines !== false && /[a-zA-Z]/.test(rawText);

      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            {tokens.map((tok, i) => {
              const cellW = tok.length <= 1 ? 66 : Math.max(84, tok.length * 26 + 24);
              const traceFontPx = tok.length > 3 ? 28 : tok.length > 1 ? 34 : 38;
              return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'stretch',
                  border: '1.5px solid #334155',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  background: '#fff',
                  pageBreakInside: 'avoid',
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    width: `${cellW}px`,
                    height: '68px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRight: '1px dashed #94a3b8',
                  }}
                >
                  {showLines && (
                    <>
                      <div style={{ position: 'absolute', left: 0, right: 0, top: '12px', borderTop: '1px solid #ef4444' }} />
                      <div style={{ position: 'absolute', left: 0, right: 0, top: '28px', borderTop: '1px dashed #60a5fa' }} />
                      <div style={{ position: 'absolute', left: 0, right: 0, bottom: '18px', borderTop: '1px dashed #60a5fa' }} />
                      <div style={{ position: 'absolute', left: 0, right: 0, bottom: '8px', borderTop: '1px solid #ef4444' }} />
                    </>
                  )}
                  {cfg.showArrows && (
                    <span style={{ position: 'absolute', top: '2px', left: '5px', fontSize: '9px', color: '#64748b', fontWeight: 'bold' }}>
                      ↓
                    </span>
                  )}
                  <span
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      fontSize: `${traceFontPx}px`,
                      fontWeight: 'bold',
                      fontFamily: "'Comic Sans MS', Arial, sans-serif",
                      color: 'transparent',
                      WebkitTextStroke: '1.5px #64748b',
                      letterSpacing: '1px',
                    }}
                  >
                    {tok}
                  </span>
                </div>
                <div
                  style={{
                    position: 'relative',
                    width: `${cellW}px`,
                    height: '68px',
                  }}
                >
                  {showLines && (
                    <>
                      <div style={{ position: 'absolute', left: 0, right: 0, top: '12px', borderTop: '1px solid #ef4444' }} />
                      <div style={{ position: 'absolute', left: 0, right: 0, top: '28px', borderTop: '1px dashed #60a5fa' }} />
                      <div style={{ position: 'absolute', left: 0, right: 0, bottom: '18px', borderTop: '1px dashed #60a5fa' }} />
                      <div style={{ position: 'absolute', left: 0, right: 0, bottom: '8px', borderTop: '1px solid #ef4444' }} />
                    </>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'shape_tracing': {
      const cols = cfg.columns || 4;
      const shapeSize = getSizePx(imgSize, 82);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '16px', justifyItems: 'center' }}>
            {items.map((item) => (
              <div key={item.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', pageBreakInside: 'avoid' }}>
                {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'circle', size: shapeSize, dashed: true, inkSaver: ink })}
                {cfg.showLabels !== false && item.text && (
                  <div style={{ fontSize: '13px', fontWeight: 'bold' }}>{item.text}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'maze': {
      const first = items[0] || ({} as KidsActivityItem);
      const customMaze = cfg.customMazeUrl;
      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          {customMaze ? (
            <div style={{ textAlign: 'center' }}>
              <img src={customMaze} alt="Maze" style={{ maxWidth: '340px', maxHeight: '300px', objectFit: 'contain' }} />
            </div>
          ) : (
            <MazeSvg
              difficulty={cfg.difficulty || 'easy'}
              seed={cfg.mazeSeed || 101}
              startSvgKey={first.svgKey || 'rabbit'}
              startImageUrl={first.imageUrl}
              endSvgKey={first.endSvgKey || 'carrot'}
              endImageUrl={first.endImageUrl}
            />
          )}
        </div>
      );
    }

    case 'connect_dots': {
      const customImg = items[0]?.imageUrl;
      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            {customImg ? (
              <img src={customImg} alt="Connect the Dots" style={{ maxWidth: '320px', maxHeight: '260px', objectFit: 'contain' }} />
            ) : (
              <ConnectDotsSvg puzzleId={cfg.puzzleId || 'star_num'} showHint={!!cfg.showArrows} />
            )}
          </div>
        </div>
      );
    }

    case 'symmetry_grid': {
      const customImg = items[0]?.imageUrl;
      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            {customImg ? (
              <img src={customImg} alt="Symmetry Grid" style={{ maxWidth: '300px', maxHeight: '260px', objectFit: 'contain' }} />
            ) : (
              <SymmetryGridSvg puzzleId={cfg.puzzleId || 'butterfly'} gridSize={cfg.gridSize || 8} />
            )}
          </div>
        </div>
      );
    }

    case 'spot_diff': {
      const first = items[0];
      const count = cfg.diffCount || 5;
      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          {first?.imageUrl && first?.rightImageUrl ? (
            <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <div style={{ textAlign: 'center' }}>
                <img src={first.imageUrl} alt="Picture A" style={{ width: '250px', height: '170px', objectFit: 'contain', border: '1.5px solid #111' }} />
                <div style={{ fontSize: '12px', fontWeight: 'bold' }}>Picture A</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <img src={first.rightImageUrl} alt="Picture B" style={{ width: '250px', height: '170px', objectFit: 'contain', border: '1.5px solid #111' }} />
                <div style={{ fontSize: '12px', fontWeight: 'bold' }}>Picture B</div>
              </div>
            </div>
          ) : (
            <SpotDifferenceSvg sceneId={cfg.sceneId || 'garden'} />
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', justifyContent: 'center', marginTop: '12px', fontSize: '13px' }}>
            {Array.from({ length: count }).map((_, i) => (
              <span key={i}>
                <strong>{i + 1}.</strong> _______________
              </span>
            ))}
          </div>
        </div>
      );
    }

    case 'i_spy': {
      const firstCustomImg = items[0]?.imageUrl && items.length === 1;
      const pool: { svgKey?: string; imageUrl?: string }[] = [];
      items.forEach((it) => {
        const cnt = Math.max(1, it.count || 1);
        for (let k = 0; k < cnt; k++) {
          pool.push({ svgKey: it.svgKey, imageUrl: it.imageUrl });
        }
      });
      // Deterministic shuffle using mazeSeed
      let s = (cfg.mazeSeed || 77) + 999;
      for (let i = pool.length - 1; i > 0; i--) {
        s = (s * 1664525 + 1013904223) % 4294967296;
        const j = Math.floor((s / 4294967296) * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }

      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          {firstCustomImg ? (
            <div style={{ textAlign: 'center', marginBottom: '12px' }}>
              <img src={items[0].imageUrl} alt="I-Spy" style={{ maxWidth: '100%', maxHeight: '240px', objectFit: 'contain', border: '1.5px solid #111', borderRadius: '8px' }} />
            </div>
          ) : (
            <div
              style={{
                border: '1.5px solid #111827',
                borderRadius: '10px',
                padding: '14px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '16px',
                justifyContent: 'space-around',
                alignItems: 'center',
                background: '#fff',
                marginBottom: '12px',
              }}
            >
              {pool.map((p, idx) => (
                <div key={idx}>{renderGraphic({ svgKey: p.svgKey, imageUrl: p.imageUrl, size: 38, inkSaver: ink })}</div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'center' }}>
            {items.map((it) => (
              <div
                key={it.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  border: '1.5px solid #111827',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  background: '#fff',
                }}
              >
                {renderGraphic({ svgKey: it.svgKey, imageUrl: it.imageUrl, size: 30, inkSaver: ink })}
                {it.text && <span style={{ fontSize: '13px', fontWeight: 'bold' }}>{it.text}:</span>}
                <div style={{ width: '32px', height: '28px', border: '1.5px solid #111827', borderRadius: '4px' }} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'row_choices': {
      const iconPx = getSizePx(imgSize, 50);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {items.map((row, rIdx) => {
              const showBadge = row.target && !/^Row\s+\d+$/i.test(row.target) && !/^Group\s+\d+$/i.test(row.target);
              return (
                <div
                  key={row.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    pageBreakInside: 'avoid',
                    background: '#fff',
                  }}
                >
                  <div style={{ minWidth: '38px', fontWeight: 'bold', fontSize: '15px', textAlign: 'center' }}>
                    {showBadge ? (
                      <span style={{ display: 'inline-block', border: '1.5px solid #111827', borderRadius: '6px', padding: '4px 10px' }}>
                        {row.target}
                      </span>
                    ) : (
                      `(${String.fromCharCode(97 + rIdx)})`
                    )}
                  </div>
                  <div style={{ display: 'flex', flex: 1, justifyContent: 'space-around', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    {(row.subItems || []).map((sub, sIdx) => (
                      <div key={sub.id || sIdx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                        {renderGraphic({
                          imageUrl: sub.imageUrl,
                          svgKey: sub.svgKey,
                          size: iconPx,
                          color: sub.color,
                          rotation: sub.rotation,
                          scale: sub.scale,
                          inkSaver: ink,
                        })}
                        {cfg.showLabels && sub.text && (
                          <span style={{ fontSize: '12px', fontWeight: 'bold' }}>{sub.text}</span>
                        )}
                        {cfg.showCheckboxes && (
                          <div style={{ width: '16px', height: '16px', borderRadius: '50%', border: '1.5px solid #111827' }} />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'pair_compare': {
      const iconPx = getSizePx(imgSize, 54);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  pageBreakInside: 'avoid',
                  background: '#fff',
                }}
              >
                {item.target && (
                  <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '8px' }}>
                    ({String.fromCharCode(97 + idx)}) {item.target}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', gap: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey, size: iconPx, scale: item.scale, inkSaver: ink })}
                    <div>
                      {item.text && <div style={{ fontSize: '13px', fontWeight: 'bold', marginBottom: '4px' }}>{item.text}</div>}
                      <div style={{ width: '20px', height: '20px', border: '1.5px solid #111827' }} />
                    </div>
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#64748b' }}>vs</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {renderGraphic({ imageUrl: item.rightImageUrl, svgKey: item.rightSvgKey, size: iconPx, inkSaver: ink })}
                    <div>
                      {item.rightText && <div style={{ fontSize: '13px', fontWeight: 'bold', marginBottom: '4px' }}>{item.rightText}</div>}
                      <div style={{ width: '20px', height: '20px', border: '1.5px solid #111827' }} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'match_columns': {
      const iconPx = getSizePx(imgSize, 48);
      const isShadow = !!cfg.showShadow;
      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '4px 20px' }}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '24px',
                }}
              >
                {/* Left Item */}
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {item.tallyValue !== undefined ? (
                      <TallySvg count={item.tallyValue} />
                    ) : (
                      renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey, size: iconPx, inkSaver: ink })
                    )}
                    {item.text && (
                      <span style={{ fontSize: '16px', fontWeight: 'bold' }}>
                        {!item.svgKey && !item.imageUrl && item.tallyValue === undefined ? `${idx + 1}. ` : ''}
                        {item.text}
                      </span>
                    )}
                  </div>
                  <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#111827', flexShrink: 0 }} />
                </div>

                {/* Matching Gap */}
                <div style={{ width: '120px' }} />

                {/* Right Item */}
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '12px' }}>
                  <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#111827', flexShrink: 0 }} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {renderGraphic({
                      imageUrl: item.rightImageUrl,
                      svgKey: item.rightSvgKey,
                      size: iconPx,
                      silhouette: isShadow,
                      inkSaver: ink,
                    })}
                    {item.rightText && (
                      <span style={{ fontSize: '16px', fontWeight: 'bold' }}>
                        {item.rightText}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'cvc_words': {
      const cols = cfg.columns || 3;
      const iconPx = getSizePx(imgSize, 50);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          {cfg.words && cfg.words.length > 0 && (
            <div style={{ textAlign: 'center', marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
              Vowels: ( {cfg.words.join(' , ')} )
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '14px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                  pageBreakInside: 'avoid',
                }}
              >
                {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey, size: iconPx, inkSaver: ink })}
                <div style={{ fontSize: '20px', fontWeight: 'bold', letterSpacing: '3px', fontFamily: 'Arial, sans-serif' }}>
                  {item.text || 'c _ t'}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'word_search': {
      const gSize = cfg.gridSize || 8;
      const words = cfg.words && cfg.words.length > 0
        ? cfg.words
        : (items[0]?.text || 'CAT, DOG, SUN').split(',').map(w => w.trim()).filter(Boolean);
      const { grid, unplacedWords } = buildWordSearchGrid(words, gSize, cfg.mazeSeed || 12);
      const cellPx = gSize >= 10 ? 24 : 28;
      const cellFont = gSize >= 10 ? '13px' : '15px';

      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          <div style={{ display: 'flex', gap: '24px', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
            <table style={{ borderCollapse: 'collapse' }}>
              <tbody>
                {grid.map((row, r) => (
                  <tr key={r}>
                    {row.map((ch, c) => (
                      <td
                        key={c}
                        style={{
                          width: `${cellPx}px`,
                          height: `${cellPx}px`,
                          border: '1.5px solid #111827',
                          textAlign: 'center',
                          fontWeight: 'bold',
                          fontSize: cellFont,
                          fontFamily: 'Arial, sans-serif',
                        }}
                      >
                        {ch}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ border: '1px solid #111827', borderRadius: '6px', padding: '10px 14px', minWidth: '140px' }}>
              <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '8px', textDecoration: 'underline' }}>Find Words:</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {words.map((w, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 'bold' }}>
                    <div style={{ width: '14px', height: '14px', border: '1.5px solid #111827' }} />
                    <span>{w.toUpperCase()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {unplacedWords.length > 0 && (
            <div
              className="no-print"
              style={{
                marginTop: '10px',
                padding: '6px 10px',
                borderRadius: '6px',
                background: '#fef3c7',
                border: '1px solid #f59e0b',
                color: '#92400e',
                fontSize: '12px',
                fontWeight: 600,
                textAlign: 'center',
              }}
            >
              Warning (hidden on print): Could not fit in {gSize}×{gSize} grid: {unplacedWords.join(', ')}. Choose a larger grid or shorter words.
            </div>
          )}
        </div>
      );
    }

    case 'sight_words': {
      const cols = cfg.columns || 4;
      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          {cfg.words && cfg.words.length > 0 && (
            <div style={{ textAlign: 'center', marginBottom: '12px', fontSize: '14px', fontWeight: 'bold' }}>
              Target Words: [ {cfg.words.join('  •  ')} ]
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '10px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1.5px solid #111827',
                  borderRadius: '20px',
                  padding: '8px 12px',
                  textAlign: 'center',
                  fontSize: '18px',
                  fontWeight: 'bold',
                  fontFamily: "'Comic Sans MS', Arial, sans-serif",
                }}
              >
                {item.text}
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'unscramble': {
      const cols = cfg.columns || 2;
      const iconPx = getSizePx(imgSize, 46);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '12px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  pageBreakInside: 'avoid',
                }}
              >
                {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey, size: iconPx, inkSaver: ink })}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold', fontSize: '16px', letterSpacing: '3px', marginBottom: '6px' }}>
                    {item.text}
                  </div>
                  <div style={{ borderBottom: '1.5px solid #111827', height: '20px', width: '100%' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'sequence': {
      const styleMode = cfg.patternStyle || 'boxes';
      const iconPx = getSizePx(imgSize, 44);
      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            {items.map((item, idx) => {
              const isBlank = item.isBlank || (!item.svgKey && !item.imageUrl && (!item.text || item.text === '_' || item.text === '___'));
              const isCircle = styleMode === 'circles';
              return (
                <React.Fragment key={item.id}>
                  <div
                    style={{
                      minWidth: '52px',
                      minHeight: '52px',
                      padding: '6px 10px',
                      border: isBlank ? '2px dashed #111827' : '1.5px solid #111827',
                      borderRadius: isCircle ? '50%' : '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: isBlank ? '#f8fafc' : '#fff',
                    }}
                  >
                    {!isBlank && (item.svgKey || item.imageUrl) && renderGraphic({
                      imageUrl: item.imageUrl,
                      svgKey: item.svgKey,
                      size: iconPx,
                      scale: item.scale,
                      rotation: item.rotation,
                      color: item.color,
                      inkSaver: ink,
                    })}
                    {!isBlank && item.text && (
                      <span style={{ fontSize: item.svgKey ? '11px' : '20px', fontWeight: 'bold' }}>{item.text}</span>
                    )}
                    {isBlank && <span style={{ fontSize: '16px', color: '#94a3b8', fontWeight: 'bold' }}>?</span>}
                  </div>
                  {idx < items.length - 1 && styleMode !== 'circles' && (
                    <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#64748b' }}>→</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      );
    }

    case 'count_write': {
      const iconPx = getSizePx(imgSize, 36);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  pageBreakInside: 'avoid',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', flex: 1 }}>
                  <span style={{ fontWeight: 'bold', marginRight: '6px' }}>({String.fromCharCode(97 + idx)})</span>
                  {Array.from({ length: Math.max(1, item.count || 1) }).map((_, k) => (
                    <React.Fragment key={k}>
                      {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'apple', size: iconPx, inkSaver: ink })}
                    </React.Fragment>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '18px', fontWeight: 'bold' }}>=</span>
                  <div style={{ width: '44px', height: '38px', border: '2px solid #111827', borderRadius: '6px' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'count_mcq': {
      const iconPx = getSizePx(imgSize, 36);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  pageBreakInside: 'avoid',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', flex: 1 }}>
                  <span style={{ fontWeight: 'bold', marginRight: '6px' }}>({String.fromCharCode(97 + idx)})</span>
                  {Array.from({ length: Math.max(1, item.count || 1) }).map((_, k) => (
                    <React.Fragment key={k}>
                      {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'star', size: iconPx, inkSaver: ink })}
                    </React.Fragment>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {(item.choices || ['3', '5', '7']).map((ch, cIdx) => (
                    <div
                      key={cIdx}
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        border: '1.5px solid #111827',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 'bold',
                        fontSize: '16px',
                      }}
                    >
                      {ch}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'draw_quantity': {
      const cols = cfg.columns || 2;
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '12px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1.5px solid #111827',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  pageBreakInside: 'avoid',
                }}
              >
                <div
                  style={{
                    background: '#f8fafc',
                    borderBottom: '1px solid #cbd5e1',
                    padding: '6px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontWeight: 'bold',
                    fontSize: '14px',
                  }}
                >
                  <span>{item.text || `Draw ${item.count || 4}`}</span>
                  {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey, size: 22, inkSaver: ink })}
                </div>
                <div style={{ height: '90px', background: '#fff' }} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'ten_frame': {
      const cols = cfg.columns || 2;
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '14px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '14px',
                  pageBreakInside: 'avoid',
                }}
              >
                <div
                  style={{
                    minWidth: '46px',
                    padding: '6px 10px',
                    border: '2px solid #111827',
                    borderRadius: '8px',
                    textAlign: 'center',
                    fontSize: '20px',
                    fontWeight: 'bold',
                  }}
                >
                  {item.text || item.count || 5}
                </div>
                <TenFrameSvg filled={item.secondCount || 0} size={160} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'before_after': {
      const cols = cfg.columns || 3;
      const box = <div style={{ width: '40px', height: '34px', border: '1.5px solid #111827', borderRadius: '6px', background: '#f8fafc' }} />;
      const numBox = (val?: string) => (
        <div style={{ minWidth: '40px', height: '34px', border: '1.5px solid #111827', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '17px', padding: '0 6px' }}>
          {val}
        </div>
      );

      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '12px' }}>
            {items.map((item) => (
              <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                {item.mode === 'before' && (
                  <>
                    {box}
                    {numBox(item.text || '5')}
                  </>
                )}
                {item.mode === 'after' && (
                  <>
                    {numBox(item.text || '8')}
                    {box}
                  </>
                )}
                {(!item.mode || item.mode === 'between') && (
                  <>
                    {numBox(item.text || '12')}
                    {box}
                    {numBox(item.rightText || '14')}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'quantity_compare': {
      const iconPx = getSizePx(imgSize, 32);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  pageBreakInside: 'avoid',
                }}
              >
                <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center' }}>
                  {Array.from({ length: Math.max(1, item.count || 1) }).map((_, k) => (
                    <React.Fragment key={k}>
                      {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'star', size: iconPx, inkSaver: ink })}
                    </React.Fragment>
                  ))}
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', border: '2px solid #111827', flexShrink: 0 }} />
                <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center' }}>
                  {Array.from({ length: Math.max(1, item.secondCount || 1) }).map((_, k) => (
                    <React.Fragment key={k}>
                      {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'star', size: iconPx, inkSaver: ink })}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'visual_addition': {
      const iconPx = getSizePx(imgSize, 32);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  flexWrap: 'wrap',
                  pageBreakInside: 'avoid',
                }}
              >
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  {Array.from({ length: Math.max(1, item.count || 1) }).map((_, k) => (
                    <React.Fragment key={k}>
                      {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'apple', size: iconPx, inkSaver: ink })}
                    </React.Fragment>
                  ))}
                </div>
                <span style={{ fontSize: '22px', fontWeight: 'bold' }}>+</span>
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                  {Array.from({ length: Math.max(1, item.secondCount || 1) }).map((_, k) => (
                    <React.Fragment key={k}>
                      {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'apple', size: iconPx, inkSaver: ink })}
                    </React.Fragment>
                  ))}
                </div>
                <span style={{ fontSize: '22px', fontWeight: 'bold', marginLeft: 'auto' }}>=</span>
                <div style={{ width: '44px', height: '38px', border: '2px solid #111827', borderRadius: '6px' }} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'cross_subtraction': {
      const iconPx = getSizePx(imgSize, 34);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {items.map((item) => {
              const total = Math.max(1, item.count || 5);
              const cross = Math.max(0, Math.min(total, item.crossCount ?? 2));
              const remainingThreshold = total - cross;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '8px 14px',
                    flexWrap: 'wrap',
                    pageBreakInside: 'avoid',
                  }}
                >
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {Array.from({ length: total }).map((_, k) => (
                      <React.Fragment key={k}>
                        {renderGraphic({
                          imageUrl: item.imageUrl,
                          svgKey: item.svgKey || 'apple',
                          size: iconPx,
                          inkSaver: ink,
                          crossed: k >= remainingThreshold,
                        })}
                      </React.Fragment>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 'bold', fontSize: '18px' }}>
                    <span>{total} − {cross} =</span>
                    <div style={{ width: '44px', height: '38px', border: '2px solid #111827', borderRadius: '6px' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'ordinal_rows': {
      const iconPx = getSizePx(imgSize, 40);
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  pageBreakInside: 'avoid',
                }}
              >
                <div style={{ fontWeight: 'bold', fontSize: '14px', marginBottom: '8px' }}>
                  ({String.fromCharCode(97 + idx)}) {item.target || `Circle the ${item.ordinalIndex || 3}rd item`}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', gap: '10px', flexWrap: 'wrap' }}>
                  {Array.from({ length: Math.max(2, item.count || 5) }).map((_, k) => (
                    <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                      {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey || 'car', size: iconPx, inkSaver: ink })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'sorting_bins': {
      const bins = cfg.bins && cfg.bins.length > 0 ? cfg.bins : ['GROUP A', 'GROUP B'];
      const sortMode = cfg.sortMode || 'bins';
      const iconPx = getSizePx(imgSize, 38);

      if (sortMode === 'boxes') {
        const cols = cfg.columns || 4;
        return (
          <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
            {Header}
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '12px' }}>
              {items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    border: '1.5px solid #cbd5e1',
                    borderRadius: '8px',
                    padding: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey, size: iconPx, color: item.color, inkSaver: ink })}
                  {item.text && <div style={{ fontWeight: 'bold', fontSize: '13px' }}>{item.text}</div>}
                  <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>
                    {bins.map(b => `( ${b[0]} )`).join('  ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      return (
        <div style={{ width: '100%', marginBottom: '12px', pageBreakInside: 'avoid' }}>
          {Header}
          <div
            style={{
              border: '1.5px dashed #475569',
              borderRadius: '8px',
              padding: '10px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '16px',
              justifyContent: 'center',
              marginBottom: '14px',
            }}
          >
            {items.map((item) => (
              <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {renderGraphic({ imageUrl: item.imageUrl, svgKey: item.svgKey, size: 30, color: item.color, inkSaver: ink })}
                {item.text && <span style={{ fontWeight: 'bold', fontSize: '14px' }}>{item.text}</span>}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${bins.length}, 1fr)`, gap: '12px' }}>
            {bins.map((binName, bIdx) => (
              <div key={bIdx} style={{ border: '1.5px solid #111827', borderRadius: '8px', overflow: 'hidden' }}>
                <div style={{ background: '#f1f5f9', borderBottom: '1.5px solid #111827', padding: '6px', textAlign: 'center', fontWeight: 'bold', fontSize: '14px' }}>
                  {binName}
                </div>
                <div style={{ height: '90px' }} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'prepositions': {
      const cols = cfg.columns || 2;
      return (
        <div style={{ width: '100%', marginBottom: '12px' }}>
          {Header}
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '14px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                  pageBreakInside: 'avoid',
                }}
              >
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt="" style={{ width: '130px', height: '100px', objectFit: 'contain' }} />
                ) : (
                  <PrepositionSvg preposition={item.preposition || 'on'} />
                )}
                <div style={{ fontSize: '13px', fontWeight: 'bold', textAlign: 'center' }}>
                  {item.text || 'The ball is ___ the table.'}
                </div>
                {item.choices && item.choices.length > 0 && (
                  <div style={{ display: 'flex', gap: '8px', fontSize: '12px', fontWeight: 'bold' }}>
                    [ {item.choices.join('  /  ')} ]
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    default:
      return <KidsGridRenderer block={block} />;
  }
};

export default KidsActivityRenderer;
