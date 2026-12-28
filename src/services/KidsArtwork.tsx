import React from 'react';

export interface ArtworkMeta {
  key: string;
  label: string;
  category: 'Shapes' | 'Fruits & Food' | 'Animals' | 'Nature' | 'Objects & Vehicles' | 'People & Helpers';
}

export const ARTWORK_LIBRARY: ArtworkMeta[] = [
  // Shapes
  { key: 'circle', label: 'Circle', category: 'Shapes' },
  { key: 'square', label: 'Square', category: 'Shapes' },
  { key: 'triangle', label: 'Triangle', category: 'Shapes' },
  { key: 'rectangle', label: 'Rectangle', category: 'Shapes' },
  { key: 'star', label: 'Star', category: 'Shapes' },
  { key: 'diamond', label: 'Diamond', category: 'Shapes' },
  { key: 'oval', label: 'Oval', category: 'Shapes' },
  { key: 'heart', label: 'Heart', category: 'Shapes' },
  { key: 'arrow', label: 'Arrow', category: 'Shapes' },

  // Fruits & Food
  { key: 'apple', label: 'Apple', category: 'Fruits & Food' },
  { key: 'banana', label: 'Banana', category: 'Fruits & Food' },
  { key: 'mango', label: 'Mango', category: 'Fruits & Food' },
  { key: 'carrot', label: 'Carrot', category: 'Fruits & Food' },
  { key: 'egg', label: 'Egg', category: 'Fruits & Food' },
  { key: 'milk', label: 'Milk', category: 'Fruits & Food' },
  { key: 'bone', label: 'Bone', category: 'Fruits & Food' },

  // Animals
  { key: 'cat', label: 'Cat', category: 'Animals' },
  { key: 'dog', label: 'Dog', category: 'Animals' },
  { key: 'cow', label: 'Cow', category: 'Animals' },
  { key: 'lion', label: 'Lion', category: 'Animals' },
  { key: 'rabbit', label: 'Rabbit', category: 'Animals' },
  { key: 'monkey', label: 'Monkey', category: 'Animals' },
  { key: 'elephant', label: 'Elephant', category: 'Animals' },
  { key: 'giraffe', label: 'Giraffe', category: 'Animals' },
  { key: 'bird', label: 'Bird', category: 'Animals' },
  { key: 'hen', label: 'Hen', category: 'Animals' },
  { key: 'chick', label: 'Chick', category: 'Animals' },
  { key: 'fish', label: 'Fish', category: 'Animals' },
  { key: 'butterfly', label: 'Butterfly', category: 'Animals' },
  { key: 'bee', label: 'Bee', category: 'Animals' },
  { key: 'ant', label: 'Ant', category: 'Animals' },
  { key: 'mouse', label: 'Mouse', category: 'Animals' },

  // Nature
  { key: 'sun', label: 'Sun', category: 'Nature' },
  { key: 'moon', label: 'Moon', category: 'Nature' },
  { key: 'cloud', label: 'Cloud', category: 'Nature' },
  { key: 'flower', label: 'Flower', category: 'Nature' },
  { key: 'tree', label: 'Tree', category: 'Nature' },
  { key: 'leaf', label: 'Leaf', category: 'Nature' },
  { key: 'sprout', label: 'Sprout', category: 'Nature' },
  { key: 'plant', label: 'Plant', category: 'Nature' },
  { key: 'rock', label: 'Rock', category: 'Nature' },
  { key: 'pond', label: 'Pond', category: 'Nature' },
  { key: 'grass', label: 'Grass', category: 'Nature' },
  { key: 'feather', label: 'Feather', category: 'Nature' },

  // Objects & Vehicles
  { key: 'ball', label: 'Ball', category: 'Objects & Vehicles' },
  { key: 'balloon', label: 'Balloon', category: 'Objects & Vehicles' },
  { key: 'car', label: 'Car', category: 'Objects & Vehicles' },
  { key: 'bus', label: 'Bus', category: 'Objects & Vehicles' },
  { key: 'boat', label: 'Boat', category: 'Objects & Vehicles' },
  { key: 'rocket', label: 'Rocket', category: 'Objects & Vehicles' },
  { key: 'house', label: 'House', category: 'Objects & Vehicles' },
  { key: 'nest', label: 'Nest', category: 'Objects & Vehicles' },
  { key: 'hive', label: 'Beehive', category: 'Objects & Vehicles' },
  { key: 'den', label: 'Den / Cave', category: 'Objects & Vehicles' },
  { key: 'umbrella', label: 'Umbrella', category: 'Objects & Vehicles' },
  { key: 'hat', label: 'Hat', category: 'Objects & Vehicles' },
  { key: 'book', label: 'Book', category: 'Objects & Vehicles' },
  { key: 'pencil', label: 'Pencil', category: 'Objects & Vehicles' },
  { key: 'bag', label: 'Bag', category: 'Objects & Vehicles' },
  { key: 'cup', label: 'Cup', category: 'Objects & Vehicles' },
  { key: 'bucket', label: 'Bucket', category: 'Objects & Vehicles' },
  { key: 'clock', label: 'Clock', category: 'Objects & Vehicles' },
  { key: 'gift', label: 'Gift Box', category: 'Objects & Vehicles' },
  { key: 'chair', label: 'Chair', category: 'Objects & Vehicles' },
  { key: 'scissors', label: 'Scissors', category: 'Objects & Vehicles' },
  { key: 'crown', label: 'Crown', category: 'Objects & Vehicles' },
  { key: 'ring', label: 'Ring', category: 'Objects & Vehicles' },
  { key: 'pan', label: 'Pan', category: 'Objects & Vehicles' },
  { key: 'stethoscope', label: 'Stethoscope', category: 'Objects & Vehicles' },
  { key: 'blackboard', label: 'Blackboard', category: 'Objects & Vehicles' },
  { key: 'whistle', label: 'Whistle', category: 'Objects & Vehicles' },
  { key: 'tractor', label: 'Tractor', category: 'Objects & Vehicles' },

  // People & Helpers
  { key: 'doctor', label: 'Doctor', category: 'People & Helpers' },
  { key: 'teacher', label: 'Teacher', category: 'People & Helpers' },
  { key: 'policeman', label: 'Policeman', category: 'People & Helpers' },
  { key: 'farmer', label: 'Farmer', category: 'People & Helpers' },
  { key: 'chef', label: 'Chef', category: 'People & Helpers' },
  { key: 'child', label: 'Child', category: 'People & Helpers' },
  { key: 'run', label: 'Running', category: 'People & Helpers' },
  { key: 'sleep', label: 'Sleeping', category: 'People & Helpers' },
  { key: 'read', label: 'Reading', category: 'People & Helpers' },
  { key: 'write', label: 'Writing', category: 'People & Helpers' },
];

interface ArtworkIconProps {
  svgKey?: string;
  size?: number;
  color?: string;
  rotation?: number;
  silhouette?: boolean;
  inkSaver?: boolean;
  dashed?: boolean;
  crossed?: boolean;
}

export const ArtworkIcon: React.FC<ArtworkIconProps> = ({
  svgKey = 'star',
  size = 64,
  color,
  rotation = 0,
  silhouette = false,
  inkSaver = false,
  dashed = false,
  crossed = false,
}) => {
  const stroke = silhouette ? '#111827' : '#111827';
  const fill = (defaultHex: string, lightFallback = '#ffffff') => {
    if (silhouette) return '#111827';
    if (dashed) return 'none';
    if (inkSaver) return lightFallback;
    return color || defaultHex;
  };
  const dashAttr = dashed ? '6,5' : undefined;
  const sw = dashed ? 3 : inkSaver ? 2.5 : 2.2;

  const renderShapeBody = () => {
    switch (svgKey) {
      case 'circle':
        return <circle cx="50" cy="50" r="36" fill={fill('#60a5fa')} stroke={stroke} strokeWidth={sw} strokeDasharray={dashAttr} />;
      case 'square':
        return <rect x="16" y="16" width="68" height="68" rx="4" fill={fill('#f87171')} stroke={stroke} strokeWidth={sw} strokeDasharray={dashAttr} />;
      case 'rectangle':
        return <rect x="10" y="25" width="80" height="50" rx="4" fill={fill('#34d399')} stroke={stroke} strokeWidth={sw} strokeDasharray={dashAttr} />;
      case 'triangle':
        return <polygon points="50,14 86,82 14,82" fill={fill('#fbbf24')} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeDasharray={dashAttr} />;
      case 'oval':
        return <ellipse cx="50" cy="50" rx="40" ry="26" fill={fill('#a78bfa')} stroke={stroke} strokeWidth={sw} strokeDasharray={dashAttr} />;
      case 'diamond':
        return <polygon points="50,10 86,50 50,90 14,50" fill={fill('#38bdf8')} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeDasharray={dashAttr} />;
      case 'star':
        return (
          <polygon
            points="50,10 61,37 90,38 67,56 75,85 50,68 25,85 33,56 10,38 39,37"
            fill={fill('#facc15')}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
            strokeDasharray={dashAttr}
          />
        );
      case 'heart':
        return (
          <path
            d="M50 84 C20 64 10 44 14 29 C18 16 33 13 44 22 C47 25 49 28 50 30 C51 28 53 25 56 22 C67 13 82 16 86 29 C90 44 80 64 50 84 Z"
            fill={fill('#ef4444')}
            stroke={stroke}
            strokeWidth={sw}
            strokeDasharray={dashAttr}
          />
        );
      case 'arrow':
        return (
          <path
            d="M12 42 H58 V24 L90 50 L58 76 V58 H12 Z"
            fill={fill('#6366f1')}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinejoin="round"
            strokeDasharray={dashAttr}
          />
        );
      case 'apple':
        return (
          <g>
            <path d="M50 28 C34 22 18 32 18 54 C18 76 34 88 45 86 C48 85 52 85 55 86 C66 88 82 76 82 54 C82 32 66 22 50 28 Z" fill={fill('#ef4444')} stroke={stroke} strokeWidth="2.4" />
            <path d="M50 28 Q50 14 58 10" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
            <path d="M51 20 Q66 12 68 24 Q58 28 51 20 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2" />
            {!silhouette && !inkSaver && !dashed && <path d="M30 42 Q26 52 29 62" fill="none" stroke="#fecaca" strokeWidth="3" strokeLinecap="round" />}
          </g>
        );
      case 'banana':
        return (
          <g>
            <path d="M22 72 C46 84 78 62 82 22 C74 28 66 54 32 62 C25 63 18 66 22 72 Z" fill={fill('#fde047')} stroke={stroke} strokeWidth="2.4" />
            <path d="M79 20 L84 15" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        );
      case 'mango':
        return (
          <g>
            <path d="M54 18 C74 20 82 40 74 62 C66 82 44 90 32 82 C20 74 30 58 28 42 C26 26 38 16 54 18 Z" fill={fill('#fb923c')} stroke={stroke} strokeWidth="2.4" />
            <path d="M54 18 Q58 10 66 14 Q60 22 54 18 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'carrot':
        return (
          <g>
            <path d="M50 18 L40 8 M50 18 L50 6 M50 18 L60 8" stroke={fill('#16a34a', '#111827')} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M34 24 Q50 16 66 24 L53 88 Q50 92 47 88 Z" fill={fill('#f97316')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <line x1="41" y1="40" x2="52" y2="40" stroke={stroke} strokeWidth="1.8" />
                <line x1="48" y1="56" x2="58" y2="56" stroke={stroke} strokeWidth="1.8" />
              </>
            )}
          </g>
        );
      case 'egg':
        return <path d="M50 12 C68 12 78 44 76 64 C74 80 62 88 50 88 C38 88 26 80 24 64 C22 44 32 12 50 12 Z" fill={fill('#fef3c7')} stroke={stroke} strokeWidth="2.4" />;
      case 'milk':
        return (
          <g>
            <polygon points="34,14 66,14 70,30 30,30" fill={fill('#93c5fd')} stroke={stroke} strokeWidth="2.2" />
            <rect x="30" y="30" width="40" height="56" rx="3" fill={fill('#ffffff')} stroke={stroke} strokeWidth="2.2" />
            {!silhouette && <text x="50" y="64" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#1e3a8a">MILK</text>}
          </g>
        );
      case 'bone':
        return (
          <path
            d="M24 34 C16 26 6 35 12 45 C6 55 16 64 24 56 H76 C84 64 94 55 88 45 C94 35 84 26 76 34 Z"
            fill={fill('#f8fafc')}
            stroke={stroke}
            strokeWidth="2.4"
          />
        );
      case 'ball':
        return (
          <g>
            <circle cx="50" cy="50" r="36" fill={fill('#ffffff')} stroke={stroke} strokeWidth="2.5" />
            {!silhouette && (
              <>
                <polygon points="50,34 64,44 59,60 41,60 36,44" fill={fill('#1f2937', '#111827')} />
                <line x1="50" y1="34" x2="50" y2="14" stroke={stroke} strokeWidth="2" />
                <line x1="64" y1="44" x2="84" y2="38" stroke={stroke} strokeWidth="2" />
                <line x1="36" y1="44" x2="16" y2="38" stroke={stroke} strokeWidth="2" />
                <line x1="59" y1="60" x2="72" y2="80" stroke={stroke} strokeWidth="2" />
                <line x1="41" y1="60" x2="28" y2="80" stroke={stroke} strokeWidth="2" />
              </>
            )}
          </g>
        );
      case 'balloon':
        return (
          <g>
            <ellipse cx="50" cy="40" rx="26" ry="30" fill={fill('#ec4899')} stroke={stroke} strokeWidth="2.4" />
            <polygon points="50,70 44,77 56,77" fill={fill('#ec4899')} stroke={stroke} strokeWidth="2" />
            <path d="M50 77 Q44 85 52 94" fill="none" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'sun':
        return (
          <g>
            <circle cx="50" cy="50" r="22" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.4" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
              <line
                key={deg}
                x1="50"
                y1="18"
                x2="50"
                y2="8"
                stroke={stroke}
                strokeWidth="3"
                strokeLinecap="round"
                transform={`rotate(${deg} 50 50)`}
              />
            ))}
          </g>
        );
      case 'moon':
        return (
          <path
            d="M62 16 C38 18 22 38 26 62 C30 82 52 92 72 82 C52 80 42 64 46 46 C49 32 56 22 62 16 Z"
            fill={fill('#fde047')}
            stroke={stroke}
            strokeWidth="2.4"
          />
        );
      case 'cloud':
        return (
          <path
            d="M26 70 H74 C84 70 90 62 88 53 C86 44 78 40 71 41 C68 28 54 22 42 28 C34 32 31 39 30 43 C20 43 14 51 14 58 C14 66 20 70 26 70 Z"
            fill={fill('#e0f2fe')}
            stroke={stroke}
            strokeWidth="2.4"
          />
        );
      case 'flower':
        return (
          <g>
            <line x1="50" y1="54" x2="50" y2="90" stroke={stroke} strokeWidth="3" />
            <path d="M50 76 Q66 68 68 78 Q56 84 50 76 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="1.8" />
            {[0, 60, 120, 180, 240, 300].map(deg => (
              <ellipse
                key={deg}
                cx="50"
                cy="24"
                rx="10"
                ry="14"
                fill={fill('#f472b6')}
                stroke={stroke}
                strokeWidth="2"
                transform={`rotate(${deg} 50 40)`}
              />
            ))}
            <circle cx="50" cy="40" r="10" fill={fill('#facc15')} stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'tree':
        return (
          <g>
            <rect x="43" y="58" width="14" height="32" fill={fill('#92400e')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="50" cy="40" r="24" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="33" cy="48" r="16" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="67" cy="48" r="16" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2.2" />
          </g>
        );
      case 'leaf':
        return (
          <g>
            <path d="M22 76 C22 40 50 18 82 18 C82 52 60 76 22 76 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && <path d="M16 82 L68 32" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />}
          </g>
        );
      case 'sprout':
        return (
          <g>
            <line x1="50" y1="84" x2="50" y2="44" stroke={stroke} strokeWidth="3" />
            <path d="M50 56 Q26 42 26 58 Q36 68 50 56 Z" fill={fill('#4ade80')} stroke={stroke} strokeWidth="2" />
            <path d="M50 46 Q74 32 74 48 Q64 58 50 46 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2" />
            <path d="M24 84 H76" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'plant':
        return (
          <g>
            <polygon points="34,64 66,64 60,90 40,90" fill={fill('#d97706')} stroke={stroke} strokeWidth="2.2" />
            <line x1="50" y1="64" x2="50" y2="28" stroke={stroke} strokeWidth="2.8" />
            <path d="M50 50 Q24 38 28 54 Q38 60 50 50 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2" />
            <path d="M50 42 Q76 30 72 46 Q62 52 50 42 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2" />
            <circle cx="50" cy="24" r="9" fill={fill('#f43f5e')} stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'rock':
        return <polygon points="18,76 24,42 46,28 74,38 84,74 56,82" fill={fill('#9ca3af')} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />;
      case 'pond':
        return (
          <g>
            <ellipse cx="50" cy="60" rx="38" ry="20" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <path d="M30 58 Q40 54 50 58" fill="none" stroke={inkSaver || dashed ? '#475569' : '#ffffff'} strokeWidth="2" />
                <path d="M54 64 Q64 60 74 64" fill="none" stroke={inkSaver || dashed ? '#475569' : '#ffffff'} strokeWidth="2" />
              </>
            )}
          </g>
        );
      case 'grass':
        return <path d="M18 82 L26 44 L36 74 L48 30 L58 74 L70 38 L82 82 Z" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />;
      case 'feather':
        return (
          <g>
            <path d="M22 82 C26 42 52 20 82 16 C76 48 56 72 22 82 Z" fill={fill('#bae6fd')} stroke={stroke} strokeWidth="2.2" />
            {!silhouette && <path d="M16 86 L74 22" stroke={stroke} strokeWidth="2" />}
          </g>
        );
      case 'house':
        return (
          <g>
            <polygon points="50,14 14,46 86,46" fill={fill('#ef4444')} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
            <rect x="22" y="46" width="56" height="40" fill={fill('#fef3c7')} stroke={stroke} strokeWidth="2.4" />
            <rect x="42" y="60" width="16" height="26" fill={fill('#92400e')} stroke={stroke} strokeWidth="2" />
            {!silhouette && (
              <>
                <rect x="27" y="54" width="10" height="10" fill={fill('#bae6fd')} stroke={stroke} strokeWidth="1.6" />
                <rect x="63" y="54" width="10" height="10" fill={fill('#bae6fd')} stroke={stroke} strokeWidth="1.6" />
              </>
            )}
          </g>
        );
      case 'nest':
        return (
          <g>
            <ellipse cx="42" cy="48" rx="8" ry="10" fill={fill('#fef3c7')} stroke={stroke} strokeWidth="2" />
            <ellipse cx="58" cy="48" rx="8" ry="10" fill={fill('#fef3c7')} stroke={stroke} strokeWidth="2" />
            <path d="M14 54 C14 78 86 78 86 54 Z" fill={fill('#b45309')} stroke={stroke} strokeWidth="2.4" />
          </g>
        );
      case 'hive':
        return (
          <g>
            <ellipse cx="50" cy="30" rx="20" ry="10" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="50" cy="45" rx="26" ry="12" fill={fill('#eab308')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="50" cy="60" rx="24" ry="11" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="50" cy="74" rx="16" ry="9" fill={fill('#eab308')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="50" cy="56" r="6" fill="#111827" />
          </g>
        );
      case 'den':
        return (
          <g>
            <path d="M12 82 C14 34 32 22 50 22 C68 22 86 34 88 82 Z" fill={fill('#78716c')} stroke={stroke} strokeWidth="2.4" />
            <path d="M34 82 C36 52 64 52 66 82 Z" fill="#1f2937" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'car':
        return (
          <g>
            <path d="M22 48 L34 28 H66 L78 48 H88 V68 H12 V48 Z" fill={fill('#3b82f6')} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
            {!silhouette && <polygon points="36,32 64,32 72,46 28,46" fill={fill('#e0f2fe')} stroke={stroke} strokeWidth="1.8" />}
            <circle cx="30" cy="70" r="10" fill="#1f2937" stroke={stroke} strokeWidth="2" />
            <circle cx="70" cy="70" r="10" fill="#1f2937" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'bus':
        return (
          <g>
            <rect x="12" y="26" width="76" height="42" rx="6" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <rect x="18" y="32" width="16" height="14" fill="#e0f2fe" stroke={stroke} strokeWidth="1.6" />
                <rect x="40" y="32" width="16" height="14" fill="#e0f2fe" stroke={stroke} strokeWidth="1.6" />
                <rect x="62" y="32" width="18" height="14" fill="#e0f2fe" stroke={stroke} strokeWidth="1.6" />
              </>
            )}
            <circle cx="28" cy="70" r="9" fill="#1f2937" stroke={stroke} strokeWidth="2" />
            <circle cx="72" cy="70" r="9" fill="#1f2937" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'boat':
        return (
          <g>
            <line x1="50" y1="16" x2="50" y2="62" stroke={stroke} strokeWidth="3" />
            <polygon points="50,18 78,52 50,52" fill={fill('#f87171')} stroke={stroke} strokeWidth="2.2" />
            <polygon points="16,62 84,62 72,82 28,82" fill={fill('#b45309')} stroke={stroke} strokeWidth="2.4" />
          </g>
        );
      case 'rocket':
        return (
          <g>
            <path d="M50 10 C68 28 70 54 64 72 H36 C30 54 32 28 50 10 Z" fill={fill('#e2e8f0')} stroke={stroke} strokeWidth="2.4" />
            <polygon points="36,56 20,76 36,72" fill={fill('#ef4444')} stroke={stroke} strokeWidth="2" />
            <polygon points="64,56 80,76 64,72" fill={fill('#ef4444')} stroke={stroke} strokeWidth="2" />
            {!silhouette && <circle cx="50" cy="40" r="8" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2" />}
            <polygon points="42,72 58,72 50,90" fill={fill('#f97316')} stroke={stroke} strokeWidth="1.8" />
          </g>
        );
      case 'umbrella':
        return (
          <g>
            <path d="M14 52 C14 22 86 22 86 52 Z" fill={fill('#8b5cf6')} stroke={stroke} strokeWidth="2.4" />
            <path d="M50 52 V78 C50 86 60 86 60 78" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'hat':
        return (
          <g>
            <path d="M28 60 L34 26 H66 L72 60 Z" fill={fill('#78350f')} stroke={stroke} strokeWidth="2.4" />
            <ellipse cx="50" cy="64" rx="38" ry="8" fill={fill('#92400e')} stroke={stroke} strokeWidth="2.4" />
          </g>
        );
      case 'book':
        return (
          <g>
            <path d="M14 26 Q32 20 50 28 Q68 20 86 26 V76 Q68 70 50 78 Q32 70 14 76 Z" fill={fill('#60a5fa')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && <line x1="50" y1="28" x2="50" y2="78" stroke={stroke} strokeWidth="2" />}
          </g>
        );
      case 'pencil':
        return (
          <g>
            <rect x="38" y="14" width="24" height="54" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.2" />
            <rect x="38" y="14" width="24" height="10" fill={fill('#f472b6')} stroke={stroke} strokeWidth="2" />
            <polygon points="38,68 62,68 50,88" fill={fill('#fde68a')} stroke={stroke} strokeWidth="2.2" />
            <polygon points="46,81 54,81 50,88" fill="#111827" />
          </g>
        );
      case 'bag':
        return (
          <g>
            <path d="M36 28 C36 14 64 14 64 28" fill="none" stroke={stroke} strokeWidth="3" />
            <rect x="22" y="28" width="56" height="56" rx="10" fill={fill('#ef4444')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && <rect x="32" y="52" width="36" height="22" rx="4" fill={fill('#fca5a5')} stroke={stroke} strokeWidth="1.8" />}
          </g>
        );
      case 'cup':
        return (
          <g>
            <path d="M26 30 H68 V66 C68 78 58 84 47 84 C36 84 26 78 26 66 Z" fill={fill('#fbbf24')} stroke={stroke} strokeWidth="2.4" />
            <path d="M68 38 C82 38 82 60 68 60" fill="none" stroke={stroke} strokeWidth="3.5" />
          </g>
        );
      case 'bucket':
        return (
          <g>
            <path d="M28 32 C28 12 72 12 72 32" fill="none" stroke={stroke} strokeWidth="2.6" />
            <polygon points="24,32 76,32 68,84 32,84" fill={fill('#3b82f6')} stroke={stroke} strokeWidth="2.4" />
          </g>
        );
      case 'clock':
        return (
          <g>
            <circle cx="50" cy="50" r="34" fill={fill('#ffffff')} stroke={stroke} strokeWidth="3" />
            {!silhouette && (
              <>
                <line x1="50" y1="50" x2="50" y2="28" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
                <line x1="50" y1="50" x2="66" y2="54" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="50" cy="50" r="3" fill={stroke} />
              </>
            )}
          </g>
        );
      case 'gift':
        return (
          <g>
            <rect x="20" y="34" width="60" height="50" fill={fill('#f472b6')} stroke={stroke} strokeWidth="2.4" />
            <rect x="16" y="26" width="68" height="12" fill={fill('#ec4899')} stroke={stroke} strokeWidth="2.2" />
            {!silhouette && <line x1="50" y1="26" x2="50" y2="84" stroke={inkSaver || dashed ? '#475569' : '#fef08a'} strokeWidth={inkSaver || dashed ? '2.4' : '6'} />}
            <path d="M50 26 Q34 10 34 22 Q42 26 50 26 Q58 26 66 22 Q66 10 50 26" fill={fill('#facc15')} stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'chair':
        return (
          <g>
            <rect x="28" y="18" width="44" height="32" fill={fill('#b45309')} stroke={stroke} strokeWidth="2.2" />
            <rect x="24" y="50" width="52" height="10" fill={fill('#d97706')} stroke={stroke} strokeWidth="2.2" />
            <line x1="28" y1="60" x2="28" y2="88" stroke={stroke} strokeWidth="4" />
            <line x1="72" y1="60" x2="72" y2="88" stroke={stroke} strokeWidth="4" />
          </g>
        );
      case 'scissors':
        return (
          <g>
            <circle cx="26" cy="34" r="10" fill="none" stroke={stroke} strokeWidth="3" />
            <circle cx="26" cy="66" r="10" fill="none" stroke={stroke} strokeWidth="3" />
            <line x1="34" y1="40" x2="82" y2="62" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
            <line x1="34" y1="60" x2="82" y2="38" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'crown':
        return <polygon points="14,76 18,28 36,50 50,20 64,50 82,28 86,76" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />;
      case 'ring':
        return (
          <g>
            <circle cx="50" cy="56" r="24" fill="none" stroke={fill('#facc15', '#111827')} strokeWidth="7" />
            <polygon points="50,14 62,28 50,38 38,28" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'pan':
        return (
          <g>
            <circle cx="38" cy="52" r="24" fill={fill('#475569')} stroke={stroke} strokeWidth="2.4" />
            <line x1="60" y1="52" x2="90" y2="52" stroke={stroke} strokeWidth="6" strokeLinecap="round" />
          </g>
        );
      case 'stethoscope':
        return (
          <g>
            <path d="M28 20 V42 C28 58 62 58 62 42 V20" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
            <path d="M45 54 V72 C45 84 74 84 74 68" fill="none" stroke={stroke} strokeWidth="3.2" />
            <circle cx="74" cy="62" r="9" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2.4" />
          </g>
        );
      case 'blackboard':
        return (
          <g>
            <rect x="12" y="20" width="76" height="52" rx="4" fill={fill('#166534')} stroke={fill('#92400e', '#111827')} strokeWidth="5" />
            {!silhouette && <text x="50" y="52" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#ffffff">ABC</text>}
          </g>
        );
      case 'whistle':
        return (
          <g>
            <path d="M18 42 H76 V56 H54 C54 72 34 78 22 68 C12 60 12 46 18 42 Z" fill={fill('#94a3b8')} stroke={stroke} strokeWidth="2.4" />
          </g>
        );
      case 'tractor':
        return (
          <g>
            <rect x="26" y="26" width="28" height="28" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2.2" />
            <rect x="54" y="38" width="26" height="18" fill={fill('#22c55e')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="34" cy="68" r="16" fill="#1f2937" stroke={stroke} strokeWidth="2" />
            <circle cx="72" cy="72" r="10" fill="#1f2937" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'cat':
        return (
          <g>
            <polygon points="24,36 28,14 44,28" fill={fill('#fb923c')} stroke={stroke} strokeWidth="2.2" />
            <polygon points="76,36 72,14 56,28" fill={fill('#fb923c')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="50" cy="54" r="28" fill={fill('#fdba74')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <circle cx="40" cy="48" r="3.5" fill="#111827" />
                <circle cx="60" cy="48" r="3.5" fill="#111827" />
                <polygon points="50,55 46,60 54,60" fill="#ef4444" />
                <line x1="16" y1="54" x2="32" y2="56" stroke={stroke} strokeWidth="1.8" />
                <line x1="68" y1="56" x2="84" y2="54" stroke={stroke} strokeWidth="1.8" />
              </>
            )}
          </g>
        );
      case 'dog':
        return (
          <g>
            <ellipse cx="22" cy="48" rx="9" ry="18" fill={fill('#92400e')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="78" cy="48" rx="9" ry="18" fill={fill('#92400e')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="50" cy="50" r="26" fill={fill('#d97706')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <circle cx="40" cy="44" r="3.5" fill="#111827" />
                <circle cx="60" cy="44" r="3.5" fill="#111827" />
                <ellipse cx="50" cy="56" rx="7" ry="5" fill="#111827" />
              </>
            )}
          </g>
        );
      case 'cow':
        return (
          <g>
            <path d="M28 24 Q20 14 26 30" fill="none" stroke={stroke} strokeWidth="3.5" />
            <path d="M72 24 Q80 14 74 30" fill="none" stroke={stroke} strokeWidth="3.5" />
            <circle cx="50" cy="48" r="26" fill={fill('#ffffff')} stroke={stroke} strokeWidth="2.4" />
            <ellipse cx="50" cy="64" rx="18" ry="11" fill={fill('#fbcfe8')} stroke={stroke} strokeWidth="2" />
            {!silhouette && (
              <>
                <circle cx="40" cy="42" r="3.5" fill="#111827" />
                <circle cx="60" cy="42" r="3.5" fill="#111827" />
              </>
            )}
          </g>
        );
      case 'lion':
        return (
          <g>
            <circle cx="50" cy="50" r="36" fill={fill('#b45309')} stroke={stroke} strokeWidth="2.4" />
            <circle cx="50" cy="50" r="23" fill={fill('#fbbf24')} stroke={stroke} strokeWidth="2.2" />
            {!silhouette && (
              <>
                <circle cx="42" cy="46" r="3" fill="#111827" />
                <circle cx="58" cy="46" r="3" fill="#111827" />
                <polygon points="50,52 46,57 54,57" fill="#111827" />
              </>
            )}
          </g>
        );
      case 'rabbit':
        return (
          <g>
            <ellipse cx="38" cy="26" rx="8" ry="20" fill={fill('#f8fafc')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="62" cy="26" rx="8" ry="20" fill={fill('#f8fafc')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="50" cy="62" r="24" fill={fill('#f8fafc')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <circle cx="41" cy="57" r="3" fill="#111827" />
                <circle cx="59" cy="57" r="3" fill="#111827" />
                <circle cx="50" cy="64" r="3.5" fill="#f43f5e" />
              </>
            )}
          </g>
        );
      case 'monkey':
        return (
          <g>
            <circle cx="22" cy="48" r="10" fill={fill('#92400e')} stroke={stroke} strokeWidth="2" />
            <circle cx="78" cy="48" r="10" fill={fill('#92400e')} stroke={stroke} strokeWidth="2" />
            <circle cx="50" cy="50" r="26" fill={fill('#92400e')} stroke={stroke} strokeWidth="2.4" />
            <ellipse cx="50" cy="58" rx="18" ry="13" fill={fill('#fde68a')} stroke={stroke} strokeWidth="1.8" />
            {!silhouette && (
              <>
                <circle cx="41" cy="43" r="3" fill="#111827" />
                <circle cx="59" cy="43" r="3" fill="#111827" />
              </>
            )}
          </g>
        );
      case 'elephant':
        return (
          <g>
            <ellipse cx="22" cy="48" rx="14" ry="22" fill={fill('#94a3b8')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="78" cy="48" rx="14" ry="22" fill={fill('#94a3b8')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="50" cy="46" r="22" fill={fill('#94a3b8')} stroke={stroke} strokeWidth="2.4" />
            <path d="M46 56 V78 C46 86 58 86 58 78" fill="none" stroke={fill('#94a3b8', '#111827')} strokeWidth="9" strokeLinecap="round" />
            {!silhouette && (
              <>
                <circle cx="42" cy="42" r="3" fill="#111827" />
                <circle cx="58" cy="42" r="3" fill="#111827" />
              </>
            )}
          </g>
        );
      case 'giraffe':
        return (
          <g>
            <rect x="40" y="34" width="16" height="54" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="52" cy="28" rx="16" ry="12" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.2" />
            <line x1="44" y1="16" x2="42" y2="8" stroke={stroke} strokeWidth="2.5" />
            <line x1="54" y1="16" x2="56" y2="8" stroke={stroke} strokeWidth="2.5" />
            {!silhouette && <circle cx="48" cy="52" r="4" fill="#92400e" />}
          </g>
        );
      case 'bird':
        return (
          <g>
            <ellipse cx="48" cy="54" rx="24" ry="18" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2.4" />
            <circle cx="66" cy="36" r="12" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2.4" />
            <polygon points="77,34 89,39 77,43" fill={fill('#f97316')} stroke={stroke} strokeWidth="1.8" />
            <polygon points="24,52 10,42 14,62" fill={fill('#0284c7')} stroke={stroke} strokeWidth="2" />
            {!silhouette && <circle cx="69" cy="33" r="2.5" fill="#111827" />}
          </g>
        );
      case 'hen':
      case 'chick':
        return (
          <g>
            <circle cx="50" cy="58" r="24" fill={fill(svgKey === 'chick' ? '#fde047' : '#ffffff')} stroke={stroke} strokeWidth="2.4" />
            <circle cx="60" cy="34" r="13" fill={fill(svgKey === 'chick' ? '#fde047' : '#ffffff')} stroke={stroke} strokeWidth="2.4" />
            <polygon points="72,32 84,37 72,41" fill={fill('#f97316')} stroke={stroke} strokeWidth="1.8" />
            {svgKey === 'hen' && <path d="M52 21 C54 12 64 12 66 21" fill={fill('#ef4444')} stroke={stroke} strokeWidth="1.8" />}
            {!silhouette && <circle cx="63" cy="31" r="2.4" fill="#111827" />}
          </g>
        );
      case 'fish':
        return (
          <g>
            <polygon points="26,50 10,32 10,68" fill={fill('#0ea5e9')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="54" cy="50" rx="30" ry="20" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && <circle cx="70" cy="44" r="3" fill="#111827" />}
          </g>
        );
      case 'butterfly':
        return (
          <g>
            <ellipse cx="32" cy="38" rx="18" ry="16" fill={fill('#f472b6')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="68" cy="38" rx="18" ry="16" fill={fill('#f472b6')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="34" cy="64" rx="14" ry="14" fill={fill('#a78bfa')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="66" cy="64" rx="14" ry="14" fill={fill('#a78bfa')} stroke={stroke} strokeWidth="2.2" />
            <rect x="46" y="24" width="8" height="52" rx="4" fill="#111827" />
          </g>
        );
      case 'bee':
        return (
          <g>
            <ellipse cx="42" cy="30" rx="10" ry="14" fill={fill('#e0f2fe')} stroke={stroke} strokeWidth="2" />
            <ellipse cx="58" cy="30" rx="10" ry="14" fill={fill('#e0f2fe')} stroke={stroke} strokeWidth="2" />
            <ellipse cx="50" cy="56" rx="24" ry="16" fill={fill('#facc15')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <line x1="42" y1="41" x2="42" y2="71" stroke="#111827" strokeWidth="5" />
                <line x1="56" y1="41" x2="56" y2="71" stroke="#111827" strokeWidth="5" />
              </>
            )}
          </g>
        );
      case 'ant':
        return (
          <g>
            <circle cx="32" cy="56" r="10" fill={fill('#991b1b')} stroke={stroke} strokeWidth="2" />
            <circle cx="50" cy="52" r="8" fill={fill('#991b1b')} stroke={stroke} strokeWidth="2" />
            <circle cx="68" cy="46" r="9" fill={fill('#991b1b')} stroke={stroke} strokeWidth="2" />
            <line x1="46" y1="58" x2="36" y2="76" stroke={stroke} strokeWidth="2" />
            <line x1="50" y1="58" x2="50" y2="76" stroke={stroke} strokeWidth="2" />
            <line x1="54" y1="58" x2="64" y2="76" stroke={stroke} strokeWidth="2" />
          </g>
        );
      case 'mouse':
        return (
          <g>
            <circle cx="34" cy="32" r="12" fill={fill('#9ca3af')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="66" cy="32" r="12" fill={fill('#9ca3af')} stroke={stroke} strokeWidth="2.2" />
            <ellipse cx="50" cy="56" rx="24" ry="20" fill={fill('#cbd5e1')} stroke={stroke} strokeWidth="2.4" />
            {!silhouette && (
              <>
                <circle cx="42" cy="52" r="2.5" fill="#111827" />
                <circle cx="58" cy="52" r="2.5" fill="#111827" />
                <circle cx="50" cy="62" r="3.5" fill="#f472b6" />
              </>
            )}
          </g>
        );
      case 'run':
        if (svgKey === 'run') {
          return (
            <g>
              <circle cx="54" cy="24" r="11" fill={fill('#fed7aa')} stroke={stroke} strokeWidth="2.2" />
              <path d="M48 36 L40 58 L54 62 L58 40 Z" fill={fill('#3b82f6')} stroke={stroke} strokeWidth="2" />
              {/* Running arms */}
              <path d="M48 42 L30 48 L24 38" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M56 44 L72 38 L78 28" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              {/* Running legs */}
              <path d="M42 58 L26 76 L18 74" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M52 60 L66 78 L78 76" fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              {/* Speed lines */}
              <line x1="12" y1="30" x2="26" y2="30" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
              <line x1="10" y1="40" x2="22" y2="40" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
            </g>
          );
        }
        return null;
      case 'write':
        if (svgKey === 'write') {
          return (
            <g>
              <circle cx="42" cy="26" r="11" fill={fill('#fed7aa')} stroke={stroke} strokeWidth="2.2" />
              <path d="M24 68 C26 46 58 46 58 68 Z" fill={fill('#6366f1')} stroke={stroke} strokeWidth="2.2" />
              {/* Desk & Notebook */}
              <rect x="34" y="66" width="52" height="8" rx="2" fill={fill('#d97706')} stroke={stroke} strokeWidth="2" />
              <rect x="44" y="58" width="28" height="8" rx="1" fill={fill('#ffffff')} stroke={stroke} strokeWidth="1.8" />
              {/* Arm & Pencil */}
              <path d="M52 48 L64 56 L70 50" fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="64" y1="58" x2="76" y2="42" stroke="#f59e0b" strokeWidth="3.2" strokeLinecap="round" />
              <polygon points="62,60 66,57 64,55" fill="#111827" />
            </g>
          );
        }
        return null;
      case 'teacher':
        return (
          <g>
            {/* Chalkboard badge behind shoulder */}
            <rect x="64" y="14" width="26" height="20" rx="2" fill={fill('#15803d', '#ffffff')} stroke={stroke} strokeWidth="2" />
            <line x1="68" y1="21" x2="84" y2="21" stroke={inkSaver ? '#475569' : '#bbf7d0'} strokeWidth="1.8" />
            <line x1="68" y1="27" x2="80" y2="27" stroke={inkSaver ? '#475569' : '#bbf7d0'} strokeWidth="1.8" />
            {/* Head & Hair bun */}
            <circle cx="44" cy="30" r="13" fill={fill('#fed7aa')} stroke={stroke} strokeWidth="2.2" />
            <circle cx="31" cy="24" r="5" fill={fill('#334155')} stroke={stroke} strokeWidth="1.8" />
            {/* Glasses */}
            {!silhouette && (
              <g stroke={stroke} strokeWidth="1.6" fill="none">
                <circle cx="40" cy="30" r="3.6" />
                <circle cx="49" cy="30" r="3.6" />
                <line x1="43.6" y1="30" x2="45.4" y2="30" />
              </g>
            )}
            {/* Blazer & Collar */}
            <path d="M20 84 C20 55 68 55 68 84 Z" fill={fill('#4f46e5')} stroke={stroke} strokeWidth="2.2" />
            {!silhouette && <polygon points="38,56 44,70 50,56" fill={fill('#ffffff')} stroke={stroke} strokeWidth="1.6" />}
            {/* Pointer stick */}
            <line x1="60" y1="68" x2="82" y2="42" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
          </g>
        );
      case 'child':
        return (
          <g>
            {/* Cap */}
            <path d="M35 23 C36 12 64 12 65 23 Z" fill={fill('#f59e0b')} stroke={stroke} strokeWidth="2" />
            <path d="M62 23 L74 25 L63 26 Z" fill={fill('#ef4444')} stroke={stroke} strokeWidth="1.6" />
            {/* Head */}
            <circle cx="50" cy="33" r="12" fill={fill('#fed7aa')} stroke={stroke} strokeWidth="2.2" />
            {!silhouette && (
              <path d="M45 37 Q50 41 55 37" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
            )}
            {/* Shirt & Backpack Straps */}
            <path d="M29 84 C29 58 71 58 71 84 Z" fill={fill('#38bdf8')} stroke={stroke} strokeWidth="2.2" />
            {!silhouette && (
              <g stroke={stroke} strokeWidth="2.2">
                <line x1="38" y1="60" x2="36" y2="84" />
                <line x1="62" y1="60" x2="64" y2="84" />
              </g>
            )}
          </g>
        );
      case 'doctor':
      case 'policeman':
      case 'farmer':
      case 'chef':
      case 'sleep':
      case 'read':
        return (
          <g>
            <circle cx="50" cy="30" r="14" fill={fill('#fed7aa')} stroke={stroke} strokeWidth="2.2" />
            <path d="M26 84 C26 56 74 56 74 84 Z" fill={fill(
              svgKey === 'doctor' ? '#ffffff' :
              svgKey === 'policeman' ? '#1d4ed8' :
              svgKey === 'farmer' ? '#16a34a' :
              svgKey === 'chef' ? '#f8fafc' : '#6366f1'
            )} stroke={stroke} strokeWidth="2.2" />
            {svgKey === 'chef' && <path d="M34 22 C30 10 70 10 66 22 Z" fill={fill('#ffffff')} stroke={stroke} strokeWidth="2" />}
            {svgKey === 'policeman' && <rect x="34" y="14" width="32" height="8" rx="2" fill={fill('#1e3a8a')} stroke={stroke} strokeWidth="2" />}
            {svgKey === 'farmer' && <ellipse cx="50" cy="20" rx="24" ry="6" fill={fill('#ca8a04')} stroke={stroke} strokeWidth="2" />}
            {svgKey === 'doctor' && !silhouette && <text x="50" y="72" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#ef4444">+</text>}
            {svgKey === 'sleep' && !silhouette && <text x="72" y="24" fontSize="14" fontWeight="bold" fill="#1e3a8a">Zzz</text>}
            {svgKey === 'read' && <rect x="34" y="54" width="32" height="20" fill={fill('#bae6fd')} stroke={stroke} strokeWidth="2" />}
          </g>
        );
      default:
        return <circle cx="50" cy="50" r="32" fill={fill('#93c5fd')} stroke={stroke} strokeWidth="2.4" />;
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{
        display: 'inline-block',
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        flexShrink: 0,
      }}
    >
      <g
        strokeDasharray={dashed ? '5,4' : undefined}
        strokeLinecap={dashed ? 'round' : undefined}
        opacity={dashed ? 0.85 : undefined}
      >
        {renderShapeBody()}
      </g>
      {crossed && (
        <g>
          <line x1="12" y1="12" x2="88" y2="88" stroke="#dc2626" strokeWidth="6" strokeLinecap="round" />
          <line x1="88" y1="12" x2="12" y2="88" stroke="#dc2626" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

// Pre-Writing & Scissor Tracing Path SVG
export const TracingLineSvg: React.FC<{
  pattern?: 'wave' | 'zigzag' | 'loops' | 'bumps' | 'steps' | 'curve' | 'straight';
  width?: number;
}> = ({ pattern = 'wave', width = 380 }) => {
  const getPath = () => {
    switch (pattern) {
      case 'straight':
        return 'M 10 30 L 390 30';
      case 'zigzag':
        return 'M 10 45 L 55 15 L 100 45 L 145 15 L 190 45 L 235 15 L 280 45 L 325 15 L 390 45';
      case 'bumps':
        return 'M 10 45 Q 40 5 70 45 Q 100 5 130 45 Q 160 5 190 45 Q 220 5 250 45 Q 280 5 310 45 Q 350 5 390 45';
      case 'steps':
        return 'M 10 45 H 55 V 15 H 105 V 45 H 155 V 15 H 205 V 45 H 255 V 15 H 305 V 45 H 390';
      case 'loops':
        return 'M 10 44 C 42 12 62 12 46 40 C 36 52 82 12 102 40 C 92 52 138 12 158 40 C 148 52 194 12 214 40 C 204 52 250 12 270 40 C 260 52 306 12 326 40 C 318 52 354 20 390 44';
      case 'curve':
        return 'M 10 45 Q 100 5 200 30 T 390 25';
      case 'wave':
      default:
        return 'M 10 30 Q 40 8 70 30 T 130 30 T 190 30 T 250 30 T 310 30 T 370 30 L 390 30';
    }
  };

  return (
    <svg width={width} height="60" viewBox="0 0 400 60" style={{ width: '100%', maxWidth: `${width}px`, height: '48px' }}>
      <path d={getPath()} fill="none" stroke="#334155" strokeWidth="3.5" strokeDasharray="7,7" strokeLinecap="round" />
    </svg>
  );
};

// Seeded Playable Maze SVG Generator
export const MazeSvg: React.FC<{
  difficulty?: 'easy' | 'medium' | 'hard';
  seed?: number;
  startSvgKey?: string;
  startImageUrl?: string;
  endSvgKey?: string;
  endImageUrl?: string;
}> = ({ difficulty = 'easy', seed = 1, startSvgKey = 'rabbit', startImageUrl, endSvgKey = 'carrot', endImageUrl }) => {
  const n = difficulty === 'hard' ? 9 : difficulty === 'medium' ? 7 : 5;
  const cellSize = Math.floor(240 / n);
  const size = cellSize * n;

  // Deterministic PRNG
  let s = seed + 1337;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  // Maze walls: [top, right, bottom, left]
  const walls = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => [true, true, true, true])
  );
  const visited = Array.from({ length: n }, () => Array(n).fill(false));

  const stack: [number, number][] = [[0, 0]];
  visited[0][0] = true;

  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1];
    const dirs: [number, number, number, number][] = [];
    if (r > 0 && !visited[r - 1][c]) dirs.push([-1, 0, 0, 2]);
    if (c < n - 1 && !visited[r][c + 1]) dirs.push([0, 1, 1, 3]);
    if (r < n - 1 && !visited[r + 1][c]) dirs.push([1, 0, 2, 0]);
    if (c > 0 && !visited[r][c - 1]) dirs.push([0, -1, 3, 1]);

    if (dirs.length === 0) {
      stack.pop();
    } else {
      const [dr, dc, w1, w2] = dirs[Math.floor(rand() * dirs.length)];
      walls[r][c][w1] = false;
      walls[r + dr][c + dc][w2] = false;
      visited[r + dr][c + dc] = true;
      stack.push([r + dr, c + dc]);
    }
  }

  // Open entrance top-left and exit bottom-right
  walls[0][0][3] = false;
  walls[n - 1][n - 1][1] = false;

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', alignSelf: 'flex-start', paddingTop: '6px' }}>
        {startImageUrl ? (
          <img src={startImageUrl} alt="Start" style={{ width: '46px', height: '46px', objectFit: 'contain' }} />
        ) : (
          <ArtworkIcon svgKey={startSvgKey} size={46} />
        )}
        <span style={{ fontSize: '11px', fontWeight: 'bold' }}>START</span>
      </div>
      <svg width={size + 4} height={size + 4} viewBox={`-2 -2 ${size + 4} ${size + 4}`} style={{ background: '#fff' }}>
        {walls.map((row, r) =>
          row.map((w, c) => {
            const x = c * cellSize;
            const y = r * cellSize;
            return (
              <g key={`${r}-${c}`}>
                {w[0] && <line x1={x} y1={y} x2={x + cellSize} y2={y} stroke="#111827" strokeWidth="2.5" strokeLinecap="round" />}
                {w[1] && <line x1={x + cellSize} y1={y} x2={x + cellSize} y2={y + cellSize} stroke="#111827" strokeWidth="2.5" strokeLinecap="round" />}
                {w[2] && <line x1={x} y1={y + cellSize} x2={x + cellSize} y2={y + cellSize} stroke="#111827" strokeWidth="2.5" strokeLinecap="round" />}
                {w[3] && <line x1={x} y1={y} x2={x} y2={y + cellSize} stroke="#111827" strokeWidth="2.5" strokeLinecap="round" />}
              </g>
            );
          })
        )}
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', alignSelf: 'flex-end', paddingBottom: '6px' }}>
        {endImageUrl ? (
          <img src={endImageUrl} alt="Finish" style={{ width: '46px', height: '46px', objectFit: 'contain' }} />
        ) : (
          <ArtworkIcon svgKey={endSvgKey} size={46} />
        )}
        <span style={{ fontSize: '11px', fontWeight: 'bold' }}>FINISH</span>
      </div>
    </div>
  );
};

// Built-in Connect-the-Dots Puzzles
export const DOT_PUZZLES: Record<string, { title: string; mode: 'numeric' | 'alpha'; points: [number, number][] }> = {
  star_num: {
    title: 'Star (1 to 10)',
    mode: 'numeric',
    points: [[130,20],[158,84],[228,88],[172,130],[190,198],[130,158],[70,198],[88,130],[32,88],[102,84]]
  },
  house_num: {
    title: 'House (1 to 10)',
    mode: 'numeric',
    points: [[130,22],[210,88],[192,88],[192,196],[150,196],[150,136],[110,136],[110,196],[68,196],[68,88]]
  },
  boat_num: {
    title: 'Sailboat (1 to 10)',
    mode: 'numeric',
    points: [[130,24],[198,128],[130,128],[130,140],[215,140],[190,192],[70,192],[45,140],[124,140],[124,24]]
  },
  crown_alpha: {
    title: 'Crown (A to I)',
    mode: 'alpha',
    points: [[40,175],[32,65],[84,115],[130,45],[176,115],[228,65],[220,175],[160,175],[100,175]]
  },
  house_alpha: {
    title: 'House (A to J)',
    mode: 'alpha',
    points: [[130,22],[210,88],[192,88],[192,196],[150,196],[150,136],[110,136],[110,196],[68,196],[68,88]]
  },
  fish_alpha: {
    title: 'Fish (A to J)',
    mode: 'alpha',
    points: [[205,110],[170,64],[115,52],[70,84],[30,52],[30,168],[70,136],[115,168],[170,156],[190,132]]
  }
};

export const ConnectDotsSvg: React.FC<{ puzzleId?: string; showHint?: boolean }> = ({
  puzzleId = 'star_num',
  showHint = false,
}) => {
  const puzzle = DOT_PUZZLES[puzzleId] || DOT_PUZZLES.star_num;
  const pathD = puzzle.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ') + ' Z';

  return (
    <svg width="260" height="220" viewBox="0 0 260 220" style={{ border: '1px dashed #cbd5e1', borderRadius: '8px', background: '#fff' }}>
      {showHint && <path d={pathD} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="4,4" />}
      {puzzle.points.map(([x, y], i) => {
        const label = puzzle.mode === 'alpha' ? String.fromCharCode(65 + i) : String(i + 1);
        const lx = Math.max(8, Math.min(242, x >= 130 ? x + 10 : x - 16));
        const ly = Math.max(14, Math.min(212, y <= 55 ? y - 6 : y + 14));
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="4.5" fill="#111827" />
            <text x={lx} y={ly} fontSize="13" fontWeight="bold" fill="#111827" fontFamily="Arial, sans-serif">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

// Symmetry Half-Grid SVG
const SYMMETRY_PATTERNS: Record<string, number[][]> = {
  butterfly: [
    [0,0,1,0],[0,1,1,0],[1,1,1,1],[1,1,1,1],[0,1,1,1],[0,0,1,0],[0,1,1,0],[0,0,0,0]
  ],
  heart: [
    [0,0,0,0],[0,1,1,0],[1,1,1,1],[1,1,1,1],[0,1,1,1],[0,0,1,1],[0,0,0,1],[0,0,0,0]
  ],
  tree: [
    [0,0,0,1],[0,0,1,1],[0,1,1,1],[1,1,1,1],[0,1,1,1],[1,1,1,1],[0,0,0,1],[0,0,0,1]
  ],
  house: [
    [0,0,0,1],[0,0,1,1],[0,1,1,1],[1,1,1,1],[0,1,1,1],[0,1,0,1],[0,1,0,1],[0,1,1,1]
  ],
};

export const SymmetryGridSvg: React.FC<{ puzzleId?: string; gridSize?: number }> = ({
  puzzleId = 'butterfly',
  gridSize = 8,
}) => {
  const half = Math.floor(gridSize / 2);
  const pattern = SYMMETRY_PATTERNS[puzzleId] || SYMMETRY_PATTERNS.butterfly;
  const cell = 24;
  const width = gridSize * cell;
  const height = gridSize * cell;

  return (
    <svg width={width + 4} height={height + 4} viewBox={`-2 -2 ${width + 4} ${height + 4}`} style={{ background: '#fff' }}>
      {Array.from({ length: gridSize }).map((_, r) =>
        Array.from({ length: gridSize }).map((__, c) => {
          const isLeft = c < half;
          const pr = Math.min(pattern.length - 1, Math.round((r * (pattern.length - 1)) / Math.max(1, gridSize - 1)));
          const halfPatternCols = pattern[0]?.length || 4;
          const pc = half > 1
            ? Math.min(halfPatternCols - 1, Math.round((c / (half - 1)) * (halfPatternCols - 1)))
            : 0;
          const filled = isLeft && pattern[pr]?.[pc] === 1;
          return (
            <rect
              key={`${r}-${c}`}
              x={c * cell}
              y={r * cell}
              width={cell}
              height={cell}
              fill={filled ? '#93c5fd' : '#ffffff'}
              stroke="#94a3b8"
              strokeWidth="1"
            />
          );
        })
      )}
      <line x1={half * cell} y1="0" x2={half * cell} y2={height} stroke="#dc2626" strokeWidth="3" strokeDasharray="6,4" />
    </svg>
  );
};

// Spot the Difference Twin SVG Scenes (5 clear differences!)
export const SpotDifferenceSvg: React.FC<{ sceneId?: string }> = ({ sceneId = 'garden' }) => {
  const renderGarden = (isRight: boolean) => (
    <svg width="260" height="180" viewBox="0 0 260 180" style={{ border: '1.5px solid #111827', borderRadius: '8px', background: '#f0f9ff' }}>
      {/* Ground */}
      <rect x="0" y="135" width="260" height="45" fill="#bbf7d0" stroke="#111827" strokeWidth="1" />
      {/* Sun (Diff 1: missing rays on right) */}
      <circle cx="38" cy="34" r="16" fill="#fde047" stroke="#111827" strokeWidth="2" />
      {!isRight && [0, 45, 90, 135, 180, 225, 270, 315].map(d => (
        <line key={d} x1="38" y1="14" x2="38" y2="8" stroke="#111827" strokeWidth="2" transform={`rotate(${d} 38 34)`} />
      ))}
      {/* Cloud (Diff 2: missing second cloud on right) */}
      <path d="M165 36 H200 C206 36 208 26 200 25 C198 16 184 14 178 21 C170 21 164 29 165 36 Z" fill="#fff" stroke="#111827" strokeWidth="1.8" />
      {isRight && (
        <path d="M90 40 H118 C122 40 124 32 118 31 C116 24 104 23 100 28 C93 28 89 34 90 40 Z" fill="#fff" stroke="#111827" strokeWidth="1.8" />
      )}
      {/* House */}
      <polygon points="130,54 85,92 175,92" fill="#f87171" stroke="#111827" strokeWidth="2" />
      <rect x="95" y="92" width="70" height="45" fill="#fef3c7" stroke="#111827" strokeWidth="2" />
      <rect x="122" y="108" width="16" height="29" fill="#92400e" stroke="#111827" strokeWidth="1.6" />
      {/* Diff 3: Round vs square window */}
      {isRight ? (
        <circle cx="109" cy="112" r="7" fill="#bae6fd" stroke="#111827" strokeWidth="1.6" />
      ) : (
        <rect x="102" y="105" width="14" height="14" fill="#bae6fd" stroke="#111827" strokeWidth="1.6" />
      )}
      {/* Tree + Apple (Diff 4: apple on tree left, missing on right) */}
      <rect x="215" y="102" width="12" height="34" fill="#92400e" stroke="#111827" strokeWidth="1.8" />
      <circle cx="221" cy="84" r="24" fill="#4ade80" stroke="#111827" strokeWidth="2" />
      {!isRight && <circle cx="215" cy="80" r="5" fill="#ef4444" stroke="#111827" strokeWidth="1.2" />}
      {/* Flowers (Diff 5: 3 flowers left vs 2 flowers right) */}
      <circle cx="42" cy="150" r="7" fill="#f472b6" stroke="#111827" strokeWidth="1.5" />
      <circle cx="66" cy="154" r="7" fill="#f472b6" stroke="#111827" strokeWidth="1.5" />
      {!isRight && <circle cx="22" cy="156" r="7" fill="#f472b6" stroke="#111827" strokeWidth="1.5" />}
    </svg>
  );

  const renderSpace = (isRight: boolean) => (
    <svg width="260" height="180" viewBox="0 0 260 180" style={{ border: '1.5px solid #111827', borderRadius: '8px', background: '#eef2ff' }}>
      {/* Planet (Diff 1: ring or no ring) */}
      <circle cx="52" cy="48" r="20" fill="#fb923c" stroke="#111827" strokeWidth="2" />
      {!isRight && <ellipse cx="52" cy="48" rx="34" ry="8" fill="none" stroke="#111827" strokeWidth="2" />}
      {/* Rocket (Diff 2: round window vs square) */}
      <path d="M140 35 C158 55 158 95 152 120 H128 C122 95 122 55 140 35 Z" fill="#fff" stroke="#111827" strokeWidth="2" />
      <polygon points="128,100 112,124 128,118" fill="#ef4444" stroke="#111827" strokeWidth="1.8" />
      <polygon points="152,100 168,124 152,118" fill="#ef4444" stroke="#111827" strokeWidth="1.8" />
      {isRight ? <rect x="133" y="65" width="14" height="14" fill="#38bdf8" stroke="#111827" strokeWidth="1.6" /> : <circle cx="140" cy="72" r="8" fill="#38bdf8" stroke="#111827" strokeWidth="1.6" />}
      {/* Moon (Diff 3: full vs crescent) */}
      <circle cx="215" cy="44" r="16" fill="#fde047" stroke="#111827" strokeWidth="2" />
      {isRight && <circle cx="222" cy="40" r="13" fill="#eef2ff" />}
      {/* Stars (Diff 4 & 5: extra stars & crater) */}
      <polygon points="90,30 94,40 104,40 96,46 99,56 90,50 81,56 84,46 76,40 86,40" fill="#facc15" stroke="#111827" strokeWidth="1.4" />
      {!isRight && <polygon points="215,120 219,130 229,130 221,136 224,146 215,140 206,146 209,136 201,130 211,130" fill="#facc15" stroke="#111827" strokeWidth="1.4" />}
      {isRight && <circle cx="52" cy="140" r="14" fill="#cbd5e1" stroke="#111827" strokeWidth="1.8" />}
    </svg>
  );

  const renderScene = sceneId === 'space' ? renderSpace : renderGarden;

  return (
    <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
      <div style={{ textAlign: 'center' }}>
        {renderScene(false)}
        <div style={{ fontSize: '12px', fontWeight: 'bold', marginTop: '4px' }}>Picture A</div>
      </div>
      <div style={{ textAlign: 'center' }}>
        {renderScene(true)}
        <div style={{ fontSize: '12px', fontWeight: 'bold', marginTop: '4px' }}>Picture B</div>
      </div>
    </div>
  );
};

// Ten-Frame 2x5 SVG
export const TenFrameSvg: React.FC<{ filled?: number; size?: number }> = ({ filled = 0, size = 180 }) => {
  const cell = size / 5;
  const height = cell * 2;
  return (
    <svg width={size + 4} height={height + 4} viewBox={`-2 -2 ${size + 4} ${height + 4}`}>
      {Array.from({ length: 10 }).map((_, i) => {
        const r = Math.floor(i / 5);
        const c = i % 5;
        const cx = c * cell + cell / 2;
        const cy = r * cell + cell / 2;
        return (
          <g key={i}>
            <rect x={c * cell} y={r * cell} width={cell} height={cell} fill="#ffffff" stroke="#111827" strokeWidth="2" />
            {i < filled && <circle cx={cx} cy={cy} r={cell * 0.34} fill="#111827" />}
          </g>
        );
      })}
    </svg>
  );
};

// Tally Marks SVG (1..20)
export const TallySvg: React.FC<{ count: number }> = ({ count }) => {
  const safe = Math.max(1, Math.min(20, count));
  const groups: number[] = [];
  let rem = safe;
  while (rem > 0) {
    groups.push(Math.min(5, rem));
    rem -= Math.min(5, rem);
  }
  const width = groups.length * 42;
  return (
    <svg width={width} height="34" viewBox={`0 0 ${width} 34`}>
      {groups.map((gCount, gIdx) => {
        const x0 = gIdx * 42 + 4;
        const verticalCount = gCount === 5 ? 4 : gCount;
        return (
          <g key={gIdx}>
            {Array.from({ length: verticalCount }).map((_, idx) => (
              <line
                key={idx}
                x1={x0 + idx * 7}
                y1="5"
                x2={x0 + idx * 7}
                y2="29"
                stroke="#111827"
                strokeWidth="3"
                strokeLinecap="round"
              />
            ))}
            {gCount === 5 && (
              <line x1={x0 - 3} y1="26" x2={x0 + 24} y2="8" stroke="#111827" strokeWidth="3" strokeLinecap="round" />
            )}
          </g>
        );
      })}
    </svg>
  );
};

// Spatial Preposition Diagram SVG
export const PrepositionSvg: React.FC<{ preposition?: 'on' | 'under' | 'in' | 'outside' | 'over' | 'beside' }> = ({
  preposition = 'on',
}) => {
  return (
    <svg width="140" height="110" viewBox="0 0 140 110" style={{ border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff' }}>
      {(preposition === 'on' || preposition === 'under' || preposition === 'over') && (
        <g>
          {/* Table */}
          <rect x="25" y="54" width="90" height="8" fill="#d97706" stroke="#111827" strokeWidth="2" />
          <line x1="34" y1="62" x2="34" y2="96" stroke="#111827" strokeWidth="3.5" />
          <line x1="106" y1="62" x2="106" y2="96" stroke="#111827" strokeWidth="3.5" />
          {preposition === 'on' && <circle cx="70" cy="40" r="13" fill="#ef4444" stroke="#111827" strokeWidth="2" />}
          {preposition === 'under' && <circle cx="70" cy="83" r="13" fill="#ef4444" stroke="#111827" strokeWidth="2" />}
          {preposition === 'over' && (
            <g>
              <circle cx="70" cy="24" r="12" fill="#38bdf8" stroke="#111827" strokeWidth="2" />
              <path d="M52 24 L42 20 M88 24 L98 20" stroke="#111827" strokeWidth="2" />
            </g>
          )}
        </g>
      )}
      {preposition === 'in' && (
        <g>
          {/* Open Basket */}
          <polygon points="35,50 85,50 78,94 42,94" fill="#fde68a" stroke="#111827" strokeWidth="2.2" />
          <circle cx="60" cy="48" r="14" fill="#ef4444" stroke="#111827" strokeWidth="2" />
        </g>
      )}
      {preposition === 'outside' && (
        <g>
          {/* Dashed Perimeter Ring / Hoop */}
          <ellipse cx="52" cy="64" rx="28" ry="24" fill="#fef3c7" stroke="#111827" strokeWidth="2.2" strokeDasharray="5,4" />
          <circle cx="110" cy="68" r="13" fill="#ef4444" stroke="#111827" strokeWidth="2" />
        </g>
      )}
      {preposition === 'beside' && (
        <g>
          {/* Closed Crate / Block */}
          <rect x="28" y="44" width="46" height="48" rx="4" fill="#fde68a" stroke="#111827" strokeWidth="2.2" />
          <line x1="28" y1="58" x2="74" y2="58" stroke="#111827" strokeWidth="1.8" />
          {/* Ball right next to it */}
          <circle cx="96" cy="78" r="13" fill="#3b82f6" stroke="#111827" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
};
