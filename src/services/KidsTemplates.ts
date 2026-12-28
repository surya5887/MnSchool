import type { KidsActivityBlock, KidsActivityItem, KidsCategory, KidsLayoutType } from './examService';

export type KidsEditorMode =
  | 'tracing_paths'
  | 'letter_tracing'
  | 'shape_tracing'
  | 'maze'
  | 'connect_dots'
  | 'symmetry_grid'
  | 'row_choices'
  | 'spot_diff'
  | 'i_spy'
  | 'pair_compare'
  | 'match_columns'
  | 'sequence'
  | 'word_search'
  | 'word_cards'
  | 'math_visuals'
  | 'sorting_bins'
  | 'prepositions';

export interface KidsTemplatePreset {
  name: string;
  instruction?: string;
  config?: Partial<KidsActivityBlock['config']>;
  items: KidsActivityItem[];
}

export interface KidsTemplateConfig {
  id: string;
  category: string;
  categoryEnum: KidsCategory;
  title: string;
  description: string;
  icon: string;
  layoutEngine: KidsLayoutType;
  editorMode: KidsEditorMode;
  defaultMarks: number;
  presets: KidsTemplatePreset[];
}

let uidCounter = 0;
const uid = (prefix = 'it') =>
  `${prefix}_${Date.now().toString(36)}_${(++uidCounter).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

const cloneItems = (items: KidsActivityItem[]): KidsActivityItem[] =>
  items.map((item, idx) => ({
    ...item,
    id: uid(`it${idx}`),
    subItems: item.subItems ? item.subItems.map((s, sIdx) => ({ ...s, id: uid(`sub${sIdx}`) })) : undefined,
    choices: item.choices ? [...item.choices] : undefined,
  }));

export const KIDS_TEMPLATES: KidsTemplateConfig[] = [
  // ================= Category 1: Tracing & Fine Motor Skills =================
  {
    id: 'pre_writing_tracing',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Pre-Writing Pattern Tracing',
    description: 'Trace the dotted patterns from start to finish.',
    icon: '〰️',
    layoutEngine: 'tracing_paths',
    editorMode: 'tracing_paths',
    defaultMarks: 5,
    presets: [
      {
        name: 'Waves, Zig-Zag & Loops',
        instruction: 'Trace along the dotted lines carefully.',
        items: [
          { id: 'pw1', patternType: 'wave', svgKey: 'bee', endSvgKey: 'flower' },
          { id: 'pw2', patternType: 'zigzag', svgKey: 'car', endSvgKey: 'house' },
          { id: 'pw3', patternType: 'loops', svgKey: 'butterfly', endSvgKey: 'leaf' },
          { id: 'pw4', patternType: 'bumps', svgKey: 'rabbit', endSvgKey: 'carrot' },
        ],
      },
      {
        name: 'Steps, Curves & Straight Lines',
        instruction: 'Help each character follow the path by tracing the dots.',
        items: [
          { id: 'pw5', patternType: 'straight', svgKey: 'rocket', endSvgKey: 'moon' },
          { id: 'pw6', patternType: 'steps', svgKey: 'mouse', endSvgKey: 'house' },
          { id: 'pw7', patternType: 'curve', svgKey: 'boat', endSvgKey: 'pond' },
          { id: 'pw8', patternType: 'wave', svgKey: 'fish', endSvgKey: 'pond' },
        ],
      },
    ],
  },
  {
    id: 'alphabet_arrow_tracing',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Alphabet Arrow Tracing',
    description: 'Trace the letters cleanly on the ruled lines.',
    icon: 'Aa',
    layoutEngine: 'letter_tracing',
    editorMode: 'letter_tracing',
    defaultMarks: 5,
    presets: [
      {
        name: 'Capital Letters (A - F)',
        instruction: 'Trace the capital letters along the dotted guides.',
        config: { showRuledLines: true, showArrows: true },
        items: [{ id: 'al1', text: 'A B C D E F' }],
      },
      {
        name: 'Small Letters (a - f)',
        instruction: 'Trace the lowercase letters carefully.',
        config: { showRuledLines: true, showArrows: true },
        items: [{ id: 'al2', text: 'a b c d e f' }],
      },
    ],
  },
  {
    id: 'number_stroke_tracing',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Number Stroke Tracing',
    description: 'Trace the numbers inside the practice boxes.',
    icon: '123',
    layoutEngine: 'letter_tracing',
    editorMode: 'letter_tracing',
    defaultMarks: 5,
    presets: [
      {
        name: 'Numbers 1 to 5',
        instruction: 'Trace the dotted numbers from 1 to 5.',
        config: { showRuledLines: false, showArrows: true },
        items: [{ id: 'ns1', text: '1 2 3 4 5' }],
      },
      {
        name: 'Numbers 6 to 10',
        instruction: 'Trace the dotted numbers from 6 to 10.',
        config: { showRuledLines: false, showArrows: true },
        items: [{ id: 'ns2', text: '6 7 8 9 10' }],
      },
    ],
  },
  {
    id: 'geometric_shape_tracing',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Geometric Shape Tracing',
    description: 'Trace the dashed shapes and color them.',
    icon: '⭕',
    layoutEngine: 'shape_tracing',
    editorMode: 'shape_tracing',
    defaultMarks: 4,
    presets: [
      {
        name: 'Basic 4 Shapes',
        instruction: 'Trace the dotted shapes neatly and color inside them.',
        config: { columns: 4, showLabels: true },
        items: [
          { id: 'gs1', svgKey: 'circle', text: 'Circle' },
          { id: 'gs2', svgKey: 'square', text: 'Square' },
          { id: 'gs3', svgKey: 'triangle', text: 'Triangle' },
          { id: 'gs4', svgKey: 'star', text: 'Star' },
        ],
      },
      {
        name: '6 Shapes (Extended)',
        instruction: 'Trace all 6 geometric shapes along the dashed lines.',
        config: { columns: 3, showLabels: true },
        items: [
          { id: 'gs5', svgKey: 'rectangle', text: 'Rectangle' },
          { id: 'gs6', svgKey: 'oval', text: 'Oval' },
          { id: 'gs7', svgKey: 'diamond', text: 'Diamond' },
          { id: 'gs8', svgKey: 'heart', text: 'Heart' },
          { id: 'gs9', svgKey: 'circle', text: 'Circle' },
          { id: 'gs10', svgKey: 'triangle', text: 'Triangle' },
        ],
      },
      {
        name: 'Fun & Fancy Shapes (Oval, Diamond, Heart, Arrow)',
        instruction: 'Trace the dotted shapes carefully and write each shape name.',
        config: { columns: 4, showLabels: true },
        items: [
          { id: 'gs11', svgKey: 'oval', text: 'Oval' },
          { id: 'gs12', svgKey: 'diamond', text: 'Diamond' },
          { id: 'gs13', svgKey: 'heart', text: 'Heart' },
          { id: 'gs14', svgKey: 'arrow', text: 'Arrow' },
        ],
      },
    ],
  },
  {
    id: 'character_maze',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Character Maze Traversal',
    description: 'Help the character find the path through the maze.',
    icon: '🐾',
    layoutEngine: 'maze',
    editorMode: 'maze',
    defaultMarks: 3,
    presets: [
      {
        name: 'Rabbit to Carrot (Easy)',
        instruction: 'Help the Rabbit reach the Carrot through the maze.',
        config: { difficulty: 'easy', mazeSeed: 101 },
        items: [{ id: 'mz1', svgKey: 'rabbit', endSvgKey: 'carrot' }],
      },
      {
        name: 'Rocket to Moon (Medium)',
        instruction: 'Find the path for the Rocket to reach the Moon.',
        config: { difficulty: 'medium', mazeSeed: 205 },
        items: [{ id: 'mz2', svgKey: 'rocket', endSvgKey: 'moon' }],
      },
    ],
  },
  {
    id: 'numeric_connect_dots',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Numeric Connect-the-Dots',
    description: 'Join the dots in number order to complete the picture.',
    icon: '🔢',
    layoutEngine: 'connect_dots',
    editorMode: 'connect_dots',
    defaultMarks: 4,
    presets: [
      {
        name: 'Star (1 to 10)',
        instruction: 'Join the dots from 1 to 10 to draw a Star.',
        config: { puzzleId: 'star_num' },
        items: [{ id: 'nd1', text: 'Star (1-10)' }],
      },
      {
        name: 'House (1 to 10)',
        instruction: 'Join the dots from 1 to 10 to complete the House.',
        config: { puzzleId: 'house_num' },
        items: [{ id: 'nd2', text: 'House (1-10)' }],
      },
    ],
  },
  {
    id: 'alphabet_connect_dots',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Alphabetical Connect-the-Dots',
    description: 'Join the dots in A-Z order to reveal the picture.',
    icon: '🔤',
    layoutEngine: 'connect_dots',
    editorMode: 'connect_dots',
    defaultMarks: 4,
    presets: [
      {
        name: 'Crown (A to I)',
        instruction: 'Connect the dots from A to I to reveal the Crown.',
        config: { puzzleId: 'crown_alpha' },
        items: [{ id: 'ad1', text: 'Crown (A-I)' }],
      },
      {
        name: 'Fish (A to J)',
        instruction: 'Connect the dots from A to J to reveal the Fish.',
        config: { puzzleId: 'fish_alpha' },
        items: [{ id: 'ad2', text: 'Fish (A-J)' }],
      },
    ],
  },
  {
    id: 'grid_symmetry',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Grid Symmetry Completion',
    description: 'Complete the other half of the picture across the mirror line.',
    icon: '🦋',
    layoutEngine: 'symmetry_grid',
    editorMode: 'symmetry_grid',
    defaultMarks: 4,
    presets: [
      {
        name: 'Butterfly Symmetry (8x8)',
        instruction: 'Draw and color the other half to complete the symmetrical Butterfly.',
        config: { puzzleId: 'butterfly', gridSize: 8 },
        items: [{ id: 'sy1', text: 'Butterfly' }],
      },
      {
        name: 'Heart Symmetry (8x8)',
        instruction: 'Complete the missing half across the red dotted line.',
        config: { puzzleId: 'heart', gridSize: 8 },
        items: [{ id: 'sy2', text: 'Heart' }],
      },
    ],
  },
  {
    id: 'scissor_cutting',
    category: 'Tracing & Fine Motor Skills',
    categoryEnum: 'TRACING',
    title: 'Scissor Cutting Guide Lines',
    description: 'Trace or cut carefully along the dashed guide lines.',
    icon: '✂️',
    layoutEngine: 'tracing_paths',
    editorMode: 'tracing_paths',
    defaultMarks: 4,
    presets: [
      {
        name: 'Cutting Paths (Straight, Wave, Zig-Zag)',
        instruction: 'Follow the scissor cutting guide lines from left to right.',
        items: [
          { id: 'sc1', patternType: 'straight', svgKey: 'scissors', endSvgKey: 'star' },
          { id: 'sc2', patternType: 'wave', svgKey: 'scissors', endSvgKey: 'heart' },
          { id: 'sc3', patternType: 'zigzag', svgKey: 'scissors', endSvgKey: 'flower' },
        ],
      },
      {
        name: 'Curved & Step Cutting Guides',
        instruction: 'Carefully cut or trace along each dotted guide path.',
        items: [
          { id: 'sc4', patternType: 'bumps', svgKey: 'scissors', endSvgKey: 'sun' },
          { id: 'sc5', patternType: 'steps', svgKey: 'scissors', endSvgKey: 'house' },
          { id: 'sc6', patternType: 'curve', svgKey: 'scissors', endSvgKey: 'butterfly' },
        ],
      },
    ],
  },

  // ================= Category 2: Visual Discrimination & Observation =================
  {
    id: 'attribute_odd_out',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Visual Attribute Odd-One-Out',
    description: 'Circle the object that looks different in color, size, or shape.',
    icon: '🍎',
    layoutEngine: 'row_choices',
    editorMode: 'row_choices',
    defaultMarks: 4,
    presets: [
      {
        name: 'Color, Size & Direction Differences',
        instruction: 'Circle the odd one out in each row.',
        config: { showCheckboxes: true },
        items: [
          {
            id: 'ao1',
            target: 'Row 1',
            subItems: [
              { svgKey: 'apple', color: '#ef4444' },
              { svgKey: 'apple', color: '#ef4444' },
              { svgKey: 'apple', color: '#22c55e' },
              { svgKey: 'apple', color: '#ef4444' },
            ],
          },
          {
            id: 'ao2',
            target: 'Row 2',
            subItems: [
              { svgKey: 'umbrella', rotation: 0 },
              { svgKey: 'umbrella', rotation: 180 },
              { svgKey: 'umbrella', rotation: 0 },
              { svgKey: 'umbrella', rotation: 0 },
            ],
          },
          {
            id: 'ao3',
            target: 'Row 3',
            subItems: [
              { svgKey: 'star', scale: 1 },
              { svgKey: 'star', scale: 1 },
              { svgKey: 'star', scale: 1 },
              { svgKey: 'circle', scale: 1 },
            ],
          },
        ],
      },
      {
        name: 'Size & Shape Odd-One-Out',
        instruction: 'Spot and circle the picture that looks different.',
        config: { showCheckboxes: true },
        items: [
          {
            id: 'ao4',
            target: 'Row 1',
            subItems: [
              { svgKey: 'ball', scale: 1 },
              { svgKey: 'ball', scale: 0.55 },
              { svgKey: 'ball', scale: 1 },
              { svgKey: 'ball', scale: 1 },
            ],
          },
          {
            id: 'ao5',
            target: 'Row 2',
            subItems: [
              { svgKey: 'heart', color: '#ef4444' },
              { svgKey: 'heart', color: '#ef4444' },
              { svgKey: 'heart', color: '#3b82f6' },
              { svgKey: 'heart', color: '#ef4444' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'concept_odd_out',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Conceptual Odd-One-Out',
    description: 'Circle the item that does not belong to the group.',
    icon: '🚗',
    layoutEngine: 'row_choices',
    editorMode: 'row_choices',
    defaultMarks: 4,
    presets: [
      {
        name: 'Fruits, Animals & Stationery',
        instruction: 'Circle the odd one out that does not belong in each group.',
        config: { showLabels: true, showCheckboxes: true },
        items: [
          {
            id: 'co1',
            target: 'Group 1',
            subItems: [
              { svgKey: 'apple', text: 'Apple' },
              { svgKey: 'banana', text: 'Banana' },
              { svgKey: 'car', text: 'Car' },
              { svgKey: 'mango', text: 'Mango' },
            ],
          },
          {
            id: 'co2',
            target: 'Group 2',
            subItems: [
              { svgKey: 'dog', text: 'Dog' },
              { svgKey: 'cat', text: 'Cat' },
              { svgKey: 'book', text: 'Book' },
              { svgKey: 'cow', text: 'Cow' },
            ],
          },
          {
            id: 'co3',
            target: 'Group 3',
            subItems: [
              { svgKey: 'pencil', text: 'Pencil' },
              { svgKey: 'book', text: 'Book' },
              { svgKey: 'bag', text: 'Bag' },
              { svgKey: 'fish', text: 'Fish' },
            ],
          },
        ],
      },
      {
        name: 'Transport, Sky & Sea',
        instruction: 'Circle the item that does not belong to the group.',
        config: { showLabels: true, showCheckboxes: true },
        items: [
          {
            id: 'co4',
            target: 'Group 1',
            subItems: [
              { svgKey: 'car', text: 'Car' },
              { svgKey: 'bus', text: 'Bus' },
              { svgKey: 'boat', text: 'Boat' },
              { svgKey: 'tree', text: 'Tree' },
            ],
          },
          {
            id: 'co5',
            target: 'Group 2',
            subItems: [
              { svgKey: 'sun', text: 'Sun' },
              { svgKey: 'moon', text: 'Moon' },
              { svgKey: 'cloud', text: 'Cloud' },
              { svgKey: 'chair', text: 'Chair' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'spot_difference',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Classic Spot-the-Difference',
    description: 'Find 5 differences between Picture A and Picture B.',
    icon: '🔍',
    layoutEngine: 'spot_diff',
    editorMode: 'spot_diff',
    defaultMarks: 5,
    presets: [
      {
        name: 'House & Garden Scene (5 Differences)',
        instruction: 'Look carefully at Picture A and Picture B. Circle or list 5 differences.',
        config: { sceneId: 'garden', diffCount: 5 },
        items: [{ id: 'sd1', text: 'House & Garden' }],
      },
      {
        name: 'Space Rocket Scene (5 Differences)',
        instruction: 'Find and circle 5 differences between Picture A and Picture B.',
        config: { sceneId: 'space', diffCount: 5 },
        items: [{ id: 'sd2', text: 'Space Rocket' }],
      },
    ],
  },
  {
    id: 'shadow_matching',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Shadow / Silhouette Matching',
    description: 'Match each picture to its correct black shadow.',
    icon: '👥',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 4,
    presets: [
      {
        name: 'Animals & Objects Shadows',
        instruction: 'Draw lines to match each object with its correct shadow.',
        config: { showShadow: true, showLabels: true },
        items: [
          { id: 'sm1', svgKey: 'elephant', text: 'Elephant', rightSvgKey: 'umbrella', rightText: '' },
          { id: 'sm2', svgKey: 'rocket', text: 'Rocket', rightSvgKey: 'butterfly', rightText: '' },
          { id: 'sm3', svgKey: 'umbrella', text: 'Umbrella', rightSvgKey: 'elephant', rightText: '' },
          { id: 'sm4', svgKey: 'butterfly', text: 'Butterfly', rightSvgKey: 'rocket', rightText: '' },
        ],
      },
      {
        name: 'Nature & Transport Shadows',
        instruction: 'Match each picture on the left to its shadow on the right.',
        config: { showShadow: true, showLabels: true },
        items: [
          { id: 'sm5', svgKey: 'tree', text: 'Tree', rightSvgKey: 'fish', rightText: '' },
          { id: 'sm6', svgKey: 'car', text: 'Car', rightSvgKey: 'house', rightText: '' },
          { id: 'sm7', svgKey: 'house', text: 'House', rightSvgKey: 'tree', rightText: '' },
          { id: 'sm8', svgKey: 'fish', text: 'Fish', rightSvgKey: 'car', rightText: '' },
        ],
      },
    ],
  },
  {
    id: 'i_spy_hunt',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'I-Spy Object Hunt',
    description: 'Find, count, and write how many of each object appear.',
    icon: '👁️',
    layoutEngine: 'i_spy',
    editorMode: 'i_spy',
    defaultMarks: 4,
    presets: [
      {
        name: 'Mixed Object Hunt (Stars, Apples, Balls, Fish)',
        instruction: 'I-Spy! Count each hidden object in the box and write the number.',
        config: { mazeSeed: 77 },
        items: [
          { id: 'is1', svgKey: 'star', text: 'Star', count: 4 },
          { id: 'is2', svgKey: 'apple', text: 'Apple', count: 3 },
          { id: 'is3', svgKey: 'ball', text: 'Ball', count: 5 },
          { id: 'is4', svgKey: 'fish', text: 'Fish', count: 2 },
        ],
      },
      {
        name: 'Nature Hunt (Sun, Cloud, Flower, Butterfly)',
        instruction: 'Count how many of each picture you see and write in the boxes.',
        config: { mazeSeed: 42 },
        items: [
          { id: 'is5', svgKey: 'sun', text: 'Sun', count: 2 },
          { id: 'is6', svgKey: 'flower', text: 'Flower', count: 5 },
          { id: 'is7', svgKey: 'butterfly', text: 'Butterfly', count: 3 },
          { id: 'is8', svgKey: 'tree', text: 'Tree', count: 4 },
        ],
      },
      {
        name: 'Fruit & Toy Hunt (Apple, Banana, Ball, Car)',
        instruction: 'Find each fruit or toy hidden in the picture and write its count.',
        config: { mazeSeed: 105 },
        items: [
          { id: 'is9', svgKey: 'apple', text: 'Apple', count: 4 },
          { id: 'is10', svgKey: 'banana', text: 'Banana', count: 3 },
          { id: 'is11', svgKey: 'ball', text: 'Ball', count: 3 },
          { id: 'is12', svgKey: 'car', text: 'Car', count: 2 },
        ],
      },
    ],
  },
  {
    id: 'relative_size',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Relative Size Discrimination',
    description: 'Circle the biggest or smallest object in each row.',
    icon: '📏',
    layoutEngine: 'row_choices',
    editorMode: 'row_choices',
    defaultMarks: 4,
    presets: [
      {
        name: 'Circle the BIGGEST',
        instruction: 'Circle the BIGGEST object in each row.',
        config: { showCheckboxes: true },
        items: [
          {
            id: 'rs1',
            target: 'Row 1',
            subItems: [
              { svgKey: 'ball', scale: 0.55 },
              { svgKey: 'ball', scale: 0.8 },
              { svgKey: 'ball', scale: 1.15 },
              { svgKey: 'ball', scale: 0.65 },
            ],
          },
          {
            id: 'rs2',
            target: 'Row 2',
            subItems: [
              { svgKey: 'elephant', scale: 1.15 },
              { svgKey: 'elephant', scale: 0.6 },
              { svgKey: 'elephant', scale: 0.85 },
              { svgKey: 'elephant', scale: 0.5 },
            ],
          },
          {
            id: 'rs3',
            target: 'Row 3',
            subItems: [
              { svgKey: 'tree', scale: 0.65 },
              { svgKey: 'tree', scale: 1.15 },
              { svgKey: 'tree', scale: 0.5 },
              { svgKey: 'tree', scale: 0.85 },
            ],
          },
        ],
      },
      {
        name: 'Circle the SMALLEST',
        instruction: 'Circle the SMALLEST object in each row.',
        config: { showCheckboxes: true },
        items: [
          {
            id: 'rs4',
            target: 'Row 1',
            subItems: [
              { svgKey: 'apple', scale: 1.1 },
              { svgKey: 'apple', scale: 0.5 },
              { svgKey: 'apple', scale: 0.85 },
              { svgKey: 'apple', scale: 1.0 },
            ],
          },
          {
            id: 'rs5',
            target: 'Row 2',
            subItems: [
              { svgKey: 'star', scale: 0.9 },
              { svgKey: 'star', scale: 1.15 },
              { svgKey: 'star', scale: 0.5 },
              { svgKey: 'star', scale: 0.75 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'dimension_compare',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Dimension Comparison',
    description: 'Tick the taller/shorter or longer/shorter object.',
    icon: '🦒',
    layoutEngine: 'pair_compare',
    editorMode: 'pair_compare',
    defaultMarks: 4,
    presets: [
      {
        name: 'Tall vs Short & Big vs Small',
        instruction: 'Tick (✓) the correct box for each comparison.',
        config: { showCheckboxes: true },
        items: [
          { id: 'dc1', target: 'Tick the TALLER one', svgKey: 'giraffe', text: 'Giraffe', scale: 1.1, rightSvgKey: 'cat', rightText: 'Cat', rotation: 0 },
          { id: 'dc2', target: 'Tick the TALLER tree', svgKey: 'tree', text: 'Tall Tree', scale: 1.15, rightSvgKey: 'sprout', rightText: 'Small Sprout' },
          { id: 'dc3', target: 'Tick the LONGER vehicle', svgKey: 'bus', text: 'Bus', scale: 1.1, rightSvgKey: 'car', rightText: 'Car' },
        ],
      },
      {
        name: 'Tick the SHORTER one',
        instruction: 'Tick (✓) the SHORTER object in each pair.',
        config: { showCheckboxes: true },
        items: [
          { id: 'dc4', target: 'Tick the SHORTER animal', svgKey: 'giraffe', text: 'Giraffe', rightSvgKey: 'mouse', rightText: 'Mouse' },
          { id: 'dc5', target: 'Tick the SHORTER object', svgKey: 'rocket', text: 'Rocket', rightSvgKey: 'ball', rightText: 'Ball' },
        ],
      },
    ],
  },
  {
    id: 'weight_capacity',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Weight & Capacity Intuition',
    description: 'Identify heavier/lighter or full/empty objects.',
    icon: '⚖️',
    layoutEngine: 'pair_compare',
    editorMode: 'pair_compare',
    defaultMarks: 4,
    presets: [
      {
        name: 'Heavy vs Light',
        instruction: 'Tick (✓) the HEAVIER object in each box.',
        config: { showCheckboxes: true },
        items: [
          { id: 'wc1', target: 'Which is HEAVIER?', svgKey: 'rock', text: 'Rock', rightSvgKey: 'feather', rightText: 'Feather' },
          { id: 'wc2', target: 'Which is HEAVIER?', svgKey: 'elephant', text: 'Elephant', rightSvgKey: 'ant', rightText: 'Ant' },
          { id: 'wc3', target: 'Which holds MORE?', svgKey: 'bucket', text: 'Bucket', rightSvgKey: 'cup', rightText: 'Cup' },
        ],
      },
      {
        name: 'Lighter Object Practice',
        instruction: 'Circle or tick (✓) the LIGHTER object in each pair.',
        config: { showCheckboxes: true },
        items: [
          { id: 'wc4', target: 'Which is LIGHTER?', svgKey: 'balloon', text: 'Balloon', rightSvgKey: 'car', rightText: 'Car' },
          { id: 'wc5', target: 'Which is LIGHTER?', svgKey: 'leaf', text: 'Leaf', rightSvgKey: 'book', rightText: 'Heavy Book' },
        ],
      },
    ],
  },
  {
    id: 'identical_pair',
    category: 'Visual Discrimination & Observation',
    categoryEnum: 'VISUAL_DISCRIMINATION',
    title: 'Identical Pair Matching',
    description: 'Draw lines to match identical objects.',
    icon: '👯',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 4,
    presets: [
      {
        name: 'Same-to-Same Pictures',
        instruction: 'Draw lines to match identical pictures.',
        config: { showLabels: true },
        items: [
          { id: 'ip1', svgKey: 'star', text: 'Star', rightSvgKey: 'house', rightText: 'House' },
          { id: 'ip2', svgKey: 'apple', text: 'Apple', rightSvgKey: 'star', rightText: 'Star' },
          { id: 'ip3', svgKey: 'house', text: 'House', rightSvgKey: 'car', rightText: 'Car' },
          { id: 'ip4', svgKey: 'car', text: 'Car', rightSvgKey: 'apple', rightText: 'Apple' },
        ],
      },
      {
        name: 'Same-to-Same Animals',
        instruction: 'Match each animal with its identical twin.',
        config: { showLabels: true },
        items: [
          { id: 'ip5', svgKey: 'cat', text: 'Cat', rightSvgKey: 'lion', rightText: 'Lion' },
          { id: 'ip6', svgKey: 'dog', text: 'Dog', rightSvgKey: 'cat', rightText: 'Cat' },
          { id: 'ip7', svgKey: 'lion', text: 'Lion', rightSvgKey: 'rabbit', rightText: 'Rabbit' },
          { id: 'ip8', svgKey: 'rabbit', text: 'Rabbit', rightSvgKey: 'dog', rightText: 'Dog' },
        ],
      },
    ],
  },

  // ================= Category 3: Early Literacy & Phonics =================
  {
    id: 'case_matching',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Case Matching',
    description: 'Match Capital letters to their Small letters.',
    icon: 'Aa',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 5,
    presets: [
      {
        name: 'Capital to Small (A, B, D, E, G)',
        instruction: 'Match the Capital letters with their matching Small letters.',
        items: [
          { id: 'cm1', text: 'A', rightText: 'd' },
          { id: 'cm2', text: 'B', rightText: 'a' },
          { id: 'cm3', text: 'D', rightText: 'g' },
          { id: 'cm4', text: 'E', rightText: 'b' },
          { id: 'cm5', text: 'G', rightText: 'e' },
        ],
      },
      {
        name: 'Capital to Small (H, M, N, Q, R)',
        instruction: 'Draw lines to match uppercase letters to lowercase letters.',
        items: [
          { id: 'cm6', text: 'H', rightText: 'q' },
          { id: 'cm7', text: 'M', rightText: 'h' },
          { id: 'cm8', text: 'N', rightText: 'r' },
          { id: 'cm9', text: 'Q', rightText: 'm' },
          { id: 'cm10', text: 'R', rightText: 'n' },
        ],
      },
    ],
  },
  {
    id: 'beginning_sound',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Beginning Phonics Sound',
    description: 'Circle the picture starting with the given letter.',
    icon: 'A',
    layoutEngine: 'row_choices',
    editorMode: 'row_choices',
    defaultMarks: 4,
    presets: [
      {
        name: 'Beginning Letters (A, B, S, C)',
        instruction: 'Circle the pictures that begin with the given letter sound.',
        config: { showLabels: true, showCheckboxes: true },
        items: [
          {
            id: 'bs1',
            target: 'A',
            subItems: [
              { svgKey: 'apple', text: 'Apple' },
              { svgKey: 'ball', text: 'Ball' },
              { svgKey: 'ant', text: 'Ant' },
              { svgKey: 'dog', text: 'Dog' },
            ],
          },
          {
            id: 'bs2',
            target: 'B',
            subItems: [
              { svgKey: 'sun', text: 'Sun' },
              { svgKey: 'ball', text: 'Ball' },
              { svgKey: 'bus', text: 'Bus' },
              { svgKey: 'cat', text: 'Cat' },
            ],
          },
          {
            id: 'bs3',
            target: 'S',
            subItems: [
              { svgKey: 'sun', text: 'Sun' },
              { svgKey: 'fish', text: 'Fish' },
              { svgKey: 'star', text: 'Star' },
              { svgKey: 'hat', text: 'Hat' },
            ],
          },
        ],
      },
      {
        name: 'Beginning Letters (C, F, H)',
        instruction: 'Look at the letter and circle matching starting-sound pictures.',
        config: { showLabels: true, showCheckboxes: true },
        items: [
          {
            id: 'bs4',
            target: 'C',
            subItems: [
              { svgKey: 'cat', text: 'Cat' },
              { svgKey: 'car', text: 'Car' },
              { svgKey: 'dog', text: 'Dog' },
              { svgKey: 'tree', text: 'Tree' },
            ],
          },
          {
            id: 'bs5',
            target: 'F',
            subItems: [
              { svgKey: 'fish', text: 'Fish' },
              { svgKey: 'apple', text: 'Apple' },
              { svgKey: 'flower', text: 'Flower' },
              { svgKey: 'moon', text: 'Moon' },
            ],
          },
        ],
      },
      {
        name: 'Beginning Letters (D, M, T)',
        instruction: 'Say each picture name aloud and circle the ones with the same starting sound.',
        config: { showLabels: true, showCheckboxes: true },
        items: [
          {
            id: 'bs6',
            target: 'D',
            subItems: [
              { svgKey: 'dog', text: 'Dog' },
              { svgKey: 'cat', text: 'Cat' },
              { svgKey: 'diamond', text: 'Diamond' },
              { svgKey: 'sun', text: 'Sun' },
            ],
          },
          {
            id: 'bs7',
            target: 'M',
            subItems: [
              { svgKey: 'mango', text: 'Mango' },
              { svgKey: 'moon', text: 'Moon' },
              { svgKey: 'apple', text: 'Apple' },
              { svgKey: 'ball', text: 'Ball' },
            ],
          },
          {
            id: 'bs8',
            target: 'T',
            subItems: [
              { svgKey: 'tree', text: 'Tree' },
              { svgKey: 'teacher', text: 'Teacher' },
              { svgKey: 'fish', text: 'Fish' },
              { svgKey: 'star', text: 'Star' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'ending_sound',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Ending Consonant Sound',
    description: 'Circle the pictures ending with the given letter sound.',
    icon: 'Z',
    layoutEngine: 'row_choices',
    editorMode: 'row_choices',
    defaultMarks: 4,
    presets: [
      {
        name: 'Ending Sounds (T, G, N)',
        instruction: 'Circle the pictures whose names end with the given letter.',
        config: { showLabels: true, showCheckboxes: true },
        items: [
          {
            id: 'es1',
            target: '...T',
            subItems: [
              { svgKey: 'cat', text: 'Cat' },
              { svgKey: 'hat', text: 'Hat' },
              { svgKey: 'dog', text: 'Dog' },
              { svgKey: 'sun', text: 'Sun' },
            ],
          },
          {
            id: 'es2',
            target: '...G',
            subItems: [
              { svgKey: 'dog', text: 'Dog' },
              { svgKey: 'bag', text: 'Bag' },
              { svgKey: 'car', text: 'Car' },
              { svgKey: 'cup', text: 'Cup' },
            ],
          },
          {
            id: 'es3',
            target: '...N',
            subItems: [
              { svgKey: 'sun', text: 'Sun' },
              { svgKey: 'hen', text: 'Hen' },
              { svgKey: 'bus', text: 'Bus' },
              { svgKey: 'star', text: 'Star' },
            ],
          },
        ],
      },
      {
        name: 'Ending Sounds (R, P)',
        instruction: 'Circle the pictures ending with the letter shown on the left.',
        config: { showLabels: true, showCheckboxes: true },
        items: [
          {
            id: 'es4',
            target: '...R',
            subItems: [
              { svgKey: 'car', text: 'Car' },
              { svgKey: 'star', text: 'Star' },
              { svgKey: 'book', text: 'Book' },
              { svgKey: 'fish', text: 'Fish' },
            ],
          },
          {
            id: 'es5',
            target: '...P',
            subItems: [
              { svgKey: 'cup', text: 'Cup' },
              { svgKey: 'hat', text: 'Hat' },
              { svgKey: 'cow', text: 'Cow' },
              { svgKey: 'ball', text: 'Ball' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'cvc_vowel',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'CVC Middle Vowel Hunt',
    description: 'Fill in the missing middle vowel (a, e, i, o, u).',
    icon: '_a_',
    layoutEngine: 'cvc_words',
    editorMode: 'word_cards',
    defaultMarks: 6,
    presets: [
      {
        name: '6 Picture CVC Words',
        instruction: 'Look at each picture and write the missing middle vowel (a, e, i, o, u).',
        config: { columns: 3, words: ['a', 'e', 'i', 'o', 'u'] },
        items: [
          { id: 'cv1', svgKey: 'cat', text: 'c _ t' },
          { id: 'cv2', svgKey: 'dog', text: 'd _ g' },
          { id: 'cv3', svgKey: 'sun', text: 's _ n' },
          { id: 'cv4', svgKey: 'hen', text: 'h _ n' },
          { id: 'cv5', svgKey: 'bus', text: 'b _ s' },
          { id: 'cv6', svgKey: 'hat', text: 'h _ t' },
        ],
      },
      {
        name: 'More CVC Words (Cup, Bag, Fish, Pan)',
        instruction: 'Fill in the missing middle vowel to complete each word.',
        config: { columns: 3, words: ['a', 'e', 'i', 'o', 'u'] },
        items: [
          { id: 'cv7', svgKey: 'cup', text: 'c _ p' },
          { id: 'cv8', svgKey: 'bag', text: 'b _ g' },
          { id: 'cv9', svgKey: 'pan', text: 'p _ n' },
          { id: 'cv10', svgKey: 'car', text: 'c _ r' },
          { id: 'cv11', svgKey: 'den', text: 'd _ n' },
          { id: 'cv12', svgKey: 'ant', text: '_ n t' },
        ],
      },
    ],
  },
  {
    id: 'visual_word_search',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Visual Word Search',
    description: 'Find and circle the hidden words in the letter grid.',
    icon: '🔎',
    layoutEngine: 'word_search',
    editorMode: 'word_search',
    defaultMarks: 5,
    presets: [
      {
        name: 'Animals & Nature (8x8 Grid)',
        instruction: 'Find and circle the given words in the puzzle grid below.',
        config: { gridSize: 8, mazeSeed: 12, words: ['CAT', 'DOG', 'SUN', 'COW', 'BEE'] },
        items: [{ id: 'ws1', text: 'CAT, DOG, SUN, COW, BEE' }],
      },
      {
        name: 'School & Objects (8x8 Grid)',
        instruction: 'Search and circle these hidden words across or down.',
        config: { gridSize: 8, mazeSeed: 29, words: ['BOOK', 'BAG', 'CAR', 'HAT', 'STAR'] },
        items: [{ id: 'ws2', text: 'BOOK, BAG, CAR, HAT, STAR' }],
      },
    ],
  },
  {
    id: 'rhyming_pair',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Rhyming Pair Connection',
    description: 'Match words that rhyme with each other (e.g. Cat - Hat).',
    icon: '🎵',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 4,
    presets: [
      {
        name: 'Classic CVC Rhymes',
        instruction: 'Draw lines to match the rhyming words.',
        config: { showLabels: true },
        items: [
          { id: 'rp1', svgKey: 'cat', text: 'Cat', rightSvgKey: 'sun', rightText: 'Fun' },
          { id: 'rp2', svgKey: 'sun', text: 'Sun', rightSvgKey: 'crown', rightText: 'Ring' },
          { id: 'rp3', svgKey: 'ring', text: 'King', rightSvgKey: 'hat', rightText: 'Hat' },
          { id: 'rp4', svgKey: 'car', text: 'Car', rightSvgKey: 'star', rightText: 'Star' },
        ],
      },
      {
        name: 'Text Rhyming Pairs',
        instruction: 'Match each word on the left with its rhyming word on the right.',
        items: [
          { id: 'rp5', text: 'Ball', rightText: 'Hen' },
          { id: 'rp6', text: 'Pen', rightText: 'Dog' },
          { id: 'rp7', text: 'Log', rightText: 'Tall' },
          { id: 'rp8', text: 'Boat', rightText: 'Goat' },
        ],
      },
    ],
  },
  {
    id: 'missing_alphabet',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Missing Alphabet Ladder',
    description: 'Fill in the missing letters in the A-Z sequence.',
    icon: 'A_C',
    layoutEngine: 'sequence',
    editorMode: 'sequence',
    defaultMarks: 5,
    presets: [
      {
        name: 'Capital Letters (A to J)',
        instruction: 'Fill in the missing letters in the alphabet chain.',
        config: { patternStyle: 'circles' },
        items: [
          { id: 'ma1', text: 'A' },
          { id: 'ma2', text: '', isBlank: true },
          { id: 'ma3', text: 'C' },
          { id: 'ma4', text: '', isBlank: true },
          { id: 'ma5', text: 'E' },
          { id: 'ma6', text: 'F' },
          { id: 'ma7', text: '', isBlank: true },
          { id: 'ma8', text: 'H' },
          { id: 'ma9', text: '', isBlank: true },
          { id: 'ma10', text: 'J' },
        ],
      },
      {
        name: 'Small Letters (k to t)',
        instruction: 'Write the missing lowercase letters in the ladder.',
        config: { patternStyle: 'boxes' },
        items: [
          { id: 'ma11', text: 'k' },
          { id: 'ma12', text: '', isBlank: true },
          { id: 'ma13', text: 'm' },
          { id: 'ma14', text: '', isBlank: true },
          { id: 'ma15', text: 'o' },
          { id: 'ma16', text: '', isBlank: true },
          { id: 'ma17', text: 'q' },
          { id: 'ma18', text: 'r' },
          { id: 'ma19', text: '', isBlank: true },
          { id: 'ma20', text: 't' },
        ],
      },
    ],
  },
  {
    id: 'sight_word',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Sight Word Highlighter',
    description: 'Find and circle the target sight words in the grid.',
    icon: '🖍️',
    layoutEngine: 'sight_words',
    editorMode: 'word_cards',
    defaultMarks: 4,
    presets: [
      {
        name: 'Circle: THE, AND, IS',
        instruction: 'Find and circle the sight words: THE, AND, IS',
        config: { columns: 4, words: ['THE', 'AND', 'IS'] },
        items: [
          { id: 'sw1', text: 'the' },
          { id: 'sw2', text: 'cat' },
          { id: 'sw3', text: 'and' },
          { id: 'sw4', text: 'sun' },
          { id: 'sw5', text: 'is' },
          { id: 'sw6', text: 'dog' },
          { id: 'sw7', text: 'the' },
          { id: 'sw8', text: 'ball' },
          { id: 'sw9', text: 'and' },
          { id: 'sw10', text: 'hat' },
          { id: 'sw11', text: 'is' },
          { id: 'sw12', text: 'the' },
        ],
      },
      {
        name: 'Circle: THIS, YOU, FOR',
        instruction: 'Color or circle the sight words: THIS, YOU, FOR',
        config: { columns: 4, words: ['THIS', 'YOU', 'FOR'] },
        items: [
          { id: 'sw13', text: 'this' },
          { id: 'sw14', text: 'book' },
          { id: 'sw15', text: 'you' },
          { id: 'sw16', text: 'for' },
          { id: 'sw17', text: 'tree' },
          { id: 'sw18', text: 'this' },
          { id: 'sw19', text: 'fish' },
          { id: 'sw20', text: 'you' },
        ],
      },
    ],
  },
  {
    id: 'letter_unscramble',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Letter Unscramble Builder',
    description: 'Rearrange the jumbled letters to make the correct word.',
    icon: '🧩',
    layoutEngine: 'unscramble',
    editorMode: 'word_cards',
    defaultMarks: 4,
    presets: [
      {
        name: '4 Simple Picture Words',
        instruction: 'Unscramble the letters to write the correct word for each picture.',
        config: { columns: 2 },
        items: [
          { id: 'lu1', svgKey: 'cat', text: 'T A C', target: 'CAT' },
          { id: 'lu2', svgKey: 'sun', text: 'N U S', target: 'SUN' },
          { id: 'lu3', svgKey: 'bus', text: 'S U B', target: 'BUS' },
          { id: 'lu4', svgKey: 'dog', text: 'G O D', target: 'DOG' },
        ],
      },
      {
        name: '4 More Words (Star, Ball, Fish, Book)',
        instruction: 'Rearrange the jumbled letters to spell each word.',
        config: { columns: 2 },
        items: [
          { id: 'lu5', svgKey: 'star', text: 'R A T S', target: 'STAR' },
          { id: 'lu6', svgKey: 'ball', text: 'L A B L', target: 'BALL' },
          { id: 'lu7', svgKey: 'fish', text: 'H S F I', target: 'FISH' },
          { id: 'lu8', svgKey: 'book', text: 'K O O B', target: 'BOOK' },
        ],
      },
    ],
  },
  {
    id: 'action_verb',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Action Verb Association',
    description: 'Match each picture with the correct action word.',
    icon: '🏃',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 4,
    presets: [
      {
        name: 'Daily Action Verbs',
        instruction: 'Match each action picture with the right action word.',
        items: [
          { id: 'av1', svgKey: 'run', text: '', rightText: 'Read' },
          { id: 'av2', svgKey: 'sleep', text: '', rightText: 'Run' },
          { id: 'av3', svgKey: 'read', text: '', rightText: 'Write' },
          { id: 'av4', svgKey: 'write', text: '', rightText: 'Sleep' },
        ],
      },
      {
        name: 'Word to Action Sentence',
        instruction: 'Match the action word on the left to what it means on the right.',
        items: [
          { id: 'av5', text: 'Eat', rightText: 'Drink water' },
          { id: 'av6', text: 'Drink', rightText: 'Play football' },
          { id: 'av7', text: 'Play', rightText: 'Eat an apple' },
          { id: 'av8', text: 'Jump', rightText: 'Jump high' },
        ],
      },
    ],
  },
  {
    id: 'singular_plural',
    category: 'Early Literacy & Phonics',
    categoryEnum: 'PHONICS',
    title: 'Singular / Plural Visuals',
    description: 'Match one object (singular) to many objects (plural).',
    icon: '🍎',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 4,
    presets: [
      {
        name: 'One & Many (Picture + Word)',
        instruction: 'Match each singular word with its plural form.',
        config: { showLabels: true },
        items: [
          { id: 'sp1', svgKey: 'apple', text: 'Apple (1)', rightSvgKey: 'star', rightText: 'Stars' },
          { id: 'sp2', svgKey: 'star', text: 'Star (1)', rightSvgKey: 'book', rightText: 'Books' },
          { id: 'sp3', svgKey: 'book', text: 'Book (1)', rightSvgKey: 'apple', rightText: 'Apples' },
          { id: 'sp4', svgKey: 'tree', text: 'Tree (1)', rightSvgKey: 'tree', rightText: 'Trees' },
        ],
      },
      {
        name: 'Singular to Plural Words',
        instruction: 'Draw lines to match Singular words to Plural words.',
        items: [
          { id: 'sp5', text: 'Boy', rightText: 'Cats' },
          { id: 'sp6', text: 'Cat', rightText: 'Bags' },
          { id: 'sp7', text: 'Bag', rightText: 'Boys' },
          { id: 'sp8', text: 'Pen', rightText: 'Pens' },
        ],
      },
    ],
  },

  // ================= Category 4: Early Math & Numeracy =================
  {
    id: 'freehand_count_write',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Freehand Count and Write',
    description: 'Count the objects and write the total number in the box.',
    icon: '1,2..',
    layoutEngine: 'count_write',
    editorMode: 'math_visuals',
    defaultMarks: 4,
    presets: [
      {
        name: 'Count Objects (3 to 7)',
        instruction: 'Count the pictures in each row and write the number in the box.',
        items: [
          { id: 'cw1', svgKey: 'apple', count: 4 },
          { id: 'cw2', svgKey: 'star', count: 7 },
          { id: 'cw3', svgKey: 'ball', count: 3 },
          { id: 'cw4', svgKey: 'flower', count: 5 },
        ],
      },
      {
        name: 'Count Animals & Vehicles',
        instruction: 'Count carefully and write the correct number in the box.',
        items: [
          { id: 'cw5', svgKey: 'car', count: 6 },
          { id: 'cw6', svgKey: 'butterfly', count: 4 },
          { id: 'cw7', svgKey: 'fish', count: 8 },
          { id: 'cw8', svgKey: 'balloon', count: 5 },
        ],
      },
    ],
  },
  {
    id: 'multiple_choice_count',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Multiple-Choice Count',
    description: 'Count the objects and circle the matching number.',
    icon: '🔢',
    layoutEngine: 'count_mcq',
    editorMode: 'math_visuals',
    defaultMarks: 4,
    presets: [
      {
        name: 'Count & Circle Correct Number',
        instruction: 'Count the objects and circle the correct number.',
        items: [
          { id: 'mc1', svgKey: 'star', count: 5, choices: ['3', '5', '7'] },
          { id: 'mc2', svgKey: 'apple', count: 4, choices: ['4', '6', '2'] },
          { id: 'mc3', svgKey: 'ball', count: 6, choices: ['5', '8', '6'] },
          { id: 'mc4', svgKey: 'heart', count: 3, choices: ['2', '3', '5'] },
        ],
      },
      {
        name: 'Higher Counting (6 to 9)',
        instruction: 'Count the pictures and circle the right number.',
        items: [
          { id: 'mc5', svgKey: 'balloon', count: 7, choices: ['6', '7', '9'] },
          { id: 'mc6', svgKey: 'flower', count: 8, choices: ['7', '8', '5'] },
          { id: 'mc7', svgKey: 'car', count: 9, choices: ['9', '6', '8'] },
        ],
      },
    ],
  },
  {
    id: 'number_to_quantity',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Number-to-Quantity Drawing',
    description: 'Read the number and draw that many shapes or objects.',
    icon: '🎨',
    layoutEngine: 'draw_quantity',
    editorMode: 'word_cards',
    defaultMarks: 4,
    presets: [
      {
        name: 'Draw Objects (3, 4, 5, 6)',
        instruction: 'Read each number and draw that many pictures inside the box.',
        config: { columns: 2 },
        items: [
          { id: 'nq1', svgKey: 'star', count: 4, text: 'Draw 4 Stars' },
          { id: 'nq2', svgKey: 'apple', count: 6, text: 'Draw 6 Apples' },
          { id: 'nq3', svgKey: 'ball', count: 3, text: 'Draw 3 Balls' },
          { id: 'nq4', svgKey: 'flower', count: 5, text: 'Draw 5 Flowers' },
        ],
      },
      {
        name: 'Draw Basic Shapes',
        instruction: 'Draw the exact number of shapes in each empty box.',
        config: { columns: 2 },
        items: [
          { id: 'nq5', svgKey: 'circle', count: 5, text: 'Draw 5 Circles' },
          { id: 'nq6', svgKey: 'triangle', count: 3, text: 'Draw 3 Triangles' },
          { id: 'nq7', svgKey: 'square', count: 4, text: 'Draw 4 Squares' },
          { id: 'nq8', svgKey: 'heart', count: 7, text: 'Draw 7 Hearts' },
        ],
      },
    ],
  },
  {
    id: 'ten_frame_counter',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Ten-Frame Counter Filling',
    description: 'Color or draw dots in the ten-frame to show the number.',
    icon: '🧮',
    layoutEngine: 'ten_frame',
    editorMode: 'word_cards',
    defaultMarks: 4,
    presets: [
      {
        name: 'Empty Ten-Frames (Show 4, 7, 9, 3)',
        instruction: 'Draw or color the circles in each Ten-Frame to match the number.',
        config: { columns: 2 },
        items: [
          { id: 'tf1', count: 4, secondCount: 0, text: '4' },
          { id: 'tf2', count: 7, secondCount: 0, text: '7' },
          { id: 'tf3', count: 9, secondCount: 0, text: '9' },
          { id: 'tf4', count: 3, secondCount: 0, text: '3' },
        ],
      },
      {
        name: 'Count Pre-Filled Ten-Frames',
        instruction: 'Count the dots in each Ten-Frame and write the number.',
        config: { columns: 2 },
        items: [
          { id: 'tf5', count: 5, secondCount: 5, text: 'Count: ___' },
          { id: 'tf6', count: 8, secondCount: 8, text: 'Count: ___' },
          { id: 'tf7', count: 6, secondCount: 6, text: 'Count: ___' },
          { id: 'tf8', count: 10, secondCount: 10, text: 'Count: ___' },
        ],
      },
    ],
  },
  {
    id: 'forward_number_chain',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Forward Number Chain',
    description: 'Fill in the missing numbers counting forward.',
    icon: '1_3',
    layoutEngine: 'sequence',
    editorMode: 'sequence',
    defaultMarks: 5,
    presets: [
      {
        name: 'Forward Chain (1 to 10)',
        instruction: 'Write the missing numbers counting forward from 1 to 10.',
        config: { patternStyle: 'circles' },
        items: [
          { id: 'fn1', text: '1' },
          { id: 'fn2', text: '2' },
          { id: 'fn3', text: '', isBlank: true },
          { id: 'fn4', text: '4' },
          { id: 'fn5', text: '', isBlank: true },
          { id: 'fn6', text: '6' },
          { id: 'fn7', text: '7' },
          { id: 'fn8', text: '', isBlank: true },
          { id: 'fn9', text: '9' },
          { id: 'fn10', text: '', isBlank: true },
        ],
      },
      {
        name: 'Forward Chain (11 to 20)',
        instruction: 'Fill in the missing numbers from 11 to 20.',
        config: { patternStyle: 'boxes' },
        items: [
          { id: 'fn11', text: '11' },
          { id: 'fn12', text: '', isBlank: true },
          { id: 'fn13', text: '13' },
          { id: 'fn14', text: '', isBlank: true },
          { id: 'fn15', text: '15' },
          { id: 'fn16', text: '16' },
          { id: 'fn17', text: '', isBlank: true },
          { id: 'fn18', text: '18' },
          { id: 'fn19', text: '', isBlank: true },
          { id: 'fn20', text: '20' },
        ],
      },
    ],
  },
  {
    id: 'backward_countdown',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Backward Countdown Strip',
    description: 'Fill in the missing numbers counting backward.',
    icon: '3_1',
    layoutEngine: 'sequence',
    editorMode: 'sequence',
    defaultMarks: 5,
    presets: [
      {
        name: 'Countdown 10 to 1',
        instruction: 'Count backward and fill in the missing numbers (10 to 1).',
        config: { patternStyle: 'boxes' },
        items: [
          { id: 'bc1', text: '10' },
          { id: 'bc2', text: '', isBlank: true },
          { id: 'bc3', text: '8' },
          { id: 'bc4', text: '', isBlank: true },
          { id: 'bc5', text: '6' },
          { id: 'bc6', text: '5' },
          { id: 'bc7', text: '', isBlank: true },
          { id: 'bc8', text: '3' },
          { id: 'bc9', text: '', isBlank: true },
          { id: 'bc10', text: '1' },
        ],
      },
      {
        name: 'Countdown 20 to 11',
        instruction: 'Write the missing numbers in backward counting.',
        config: { patternStyle: 'circles' },
        items: [
          { id: 'bc11', text: '20' },
          { id: 'bc12', text: '19' },
          { id: 'bc13', text: '', isBlank: true },
          { id: 'bc14', text: '17' },
          { id: 'bc15', text: '', isBlank: true },
          { id: 'bc16', text: '15' },
          { id: 'bc17', text: '', isBlank: true },
          { id: 'bc18', text: '13' },
          { id: 'bc19', text: '', isBlank: true },
          { id: 'bc20', text: '11' },
        ],
      },
    ],
  },
  {
    id: 'sequence_boundaries',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Sequence Boundaries',
    description: 'Write What Comes Before, After, and Between.',
    icon: '< >',
    layoutEngine: 'before_after',
    editorMode: 'math_visuals',
    defaultMarks: 6,
    presets: [
      {
        name: 'Before, After & Between Mix',
        instruction: 'Write what comes Before, After, or Between the given numbers.',
        config: { columns: 3 },
        items: [
          { id: 'sb1', mode: 'before', text: '5' },
          { id: 'sb2', mode: 'after', text: '8' },
          { id: 'sb3', mode: 'between', text: '12', rightText: '14' },
          { id: 'sb4', mode: 'before', text: '19' },
          { id: 'sb5', mode: 'after', text: '15' },
          { id: 'sb6', mode: 'between', text: '6', rightText: '8' },
        ],
      },
      {
        name: 'Two-Digit Numbers (20 - 50)',
        instruction: 'Fill in the missing Before, After, or Between number.',
        config: { columns: 3 },
        items: [
          { id: 'sb7', mode: 'before', text: '30' },
          { id: 'sb8', mode: 'after', text: '29' },
          { id: 'sb9', mode: 'between', text: '41', rightText: '43' },
          { id: 'sb10', mode: 'before', text: '50' },
          { id: 'sb11', mode: 'after', text: '34' },
          { id: 'sb12', mode: 'between', text: '25', rightText: '27' },
        ],
      },
    ],
  },
  {
    id: 'set_quantity_compare',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Set Quantity Comparison',
    description: 'Count both sets and write <, >, or = sign.',
    icon: '⚖️',
    layoutEngine: 'quantity_compare',
    editorMode: 'math_visuals',
    defaultMarks: 3,
    presets: [
      {
        name: 'Compare 3 Sets (<, >, =)',
        instruction: 'Count both sides and put >, <, or = inside the circle.',
        items: [
          { id: 'sq1', svgKey: 'star', count: 5, secondCount: 3 },
          { id: 'sq2', svgKey: 'apple', count: 2, secondCount: 6 },
          { id: 'sq3', svgKey: 'ball', count: 4, secondCount: 4 },
        ],
      },
      {
        name: 'More Comparing Sets',
        instruction: 'Count the objects and fill in >, <, or =.',
        items: [
          { id: 'sq4', svgKey: 'flower', count: 7, secondCount: 5 },
          { id: 'sq5', svgKey: 'car', count: 3, secondCount: 3 },
          { id: 'sq6', svgKey: 'heart', count: 4, secondCount: 8 },
        ],
      },
    ],
  },
  {
    id: 'visual_addition',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Visual Concrete Addition',
    description: 'Count both groups of objects and write the sum.',
    icon: '➕',
    layoutEngine: 'visual_addition',
    editorMode: 'math_visuals',
    defaultMarks: 4,
    presets: [
      {
        name: 'Single-Digit Picture Addition',
        instruction: 'Count the pictures, add them together, and write the total.',
        items: [
          { id: 'va1', svgKey: 'apple', count: 3, secondCount: 2 },
          { id: 'va2', svgKey: 'star', count: 4, secondCount: 3 },
          { id: 'va3', svgKey: 'ball', count: 2, secondCount: 4 },
          { id: 'va4', svgKey: 'flower', count: 5, secondCount: 1 },
        ],
      },
      {
        name: 'Sums up to 10',
        instruction: 'Count and add the objects in each row.',
        items: [
          { id: 'va5', svgKey: 'balloon', count: 5, secondCount: 4 },
          { id: 'va6', svgKey: 'fish', count: 4, secondCount: 4 },
          { id: 'va7', svgKey: 'heart', count: 6, secondCount: 3 },
        ],
      },
    ],
  },
  {
    id: 'cross_out_subtraction',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Cross-Out Subtraction',
    description: 'Count how many are left after crossing out.',
    icon: '➖',
    layoutEngine: 'cross_subtraction',
    editorMode: 'math_visuals',
    defaultMarks: 4,
    presets: [
      {
        name: 'Picture Cross-Out Subtraction',
        instruction: 'Look at the crossed-out pictures and write how many are left.',
        items: [
          { id: 'cs1', svgKey: 'apple', count: 5, crossCount: 2 },
          { id: 'cs2', svgKey: 'star', count: 6, crossCount: 3 },
          { id: 'cs3', svgKey: 'ball', count: 4, crossCount: 1 },
          { id: 'cs4', svgKey: 'flower', count: 7, crossCount: 4 },
        ],
      },
      {
        name: 'More Take-Away Practice',
        instruction: 'Subtract by counting the remaining pictures.',
        items: [
          { id: 'cs5', svgKey: 'balloon', count: 8, crossCount: 3 },
          { id: 'cs6', svgKey: 'car', count: 5, crossCount: 4 },
          { id: 'cs7', svgKey: 'heart', count: 6, crossCount: 2 },
        ],
      },
    ],
  },
  {
    id: 'tally_mark',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Tally Mark Correlation',
    description: 'Match the tally marks to the correct number.',
    icon: '卌',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 4,
    presets: [
      {
        name: 'Tally Marks (2 to 9)',
        instruction: 'Match each set of Tally Marks to the correct number.',
        items: [
          { id: 'tm1', tallyValue: 5, rightText: '3' },
          { id: 'tm2', tallyValue: 3, rightText: '7' },
          { id: 'tm3', tallyValue: 7, rightText: '5' },
          { id: 'tm4', tallyValue: 9, rightText: '9' },
        ],
      },
      {
        name: 'Tally Marks (4 to 12)',
        instruction: 'Count the tally marks and match with the right number.',
        items: [
          { id: 'tm5', tallyValue: 4, rightText: '10' },
          { id: 'tm6', tallyValue: 6, rightText: '4' },
          { id: 'tm7', tallyValue: 10, rightText: '12' },
          { id: 'tm8', tallyValue: 12, rightText: '6' },
        ],
      },
    ],
  },
  {
    id: 'ordinal_position',
    category: 'Early Math & Numeracy',
    categoryEnum: 'NUMERACY',
    title: 'Ordinal Position Marker',
    description: 'Circle or color the 1st, 2nd, 3rd... object in line.',
    icon: '1st',
    layoutEngine: 'ordinal_rows',
    editorMode: 'row_choices',
    defaultMarks: 3,
    presets: [
      {
        name: '1st, 3rd & 5th Positions',
        instruction: 'Start from the left and mark the given ordinal position in each row.',
        items: [
          { id: 'op1', target: 'Circle the 3rd Car', svgKey: 'car', count: 5, ordinalIndex: 3 },
          { id: 'op2', target: 'Tick the 1st Star', svgKey: 'star', count: 5, ordinalIndex: 1 },
          { id: 'op3', target: 'Circle the 5th Apple', svgKey: 'apple', count: 6, ordinalIndex: 5 },
        ],
      },
      {
        name: '2nd & 4th Positions',
        instruction: 'Count from left to right and circle the asked position.',
        items: [
          { id: 'op4', target: 'Circle the 2nd Duck/Bird', svgKey: 'bird', count: 5, ordinalIndex: 2 },
          { id: 'op5', target: 'Circle the 4th Flower', svgKey: 'flower', count: 5, ordinalIndex: 4 },
        ],
      },
    ],
  },

  // ================= Category 5: Patterns, Sorting & Spatial Reasoning =================
  {
    id: 'ab_abc_pattern',
    category: 'Patterns, Sorting & Spatial Reasoning',
    categoryEnum: 'PATTERNS',
    title: 'AB / ABC Shape Repeating',
    description: 'Draw or write what comes next in the repeating pattern.',
    icon: '🔄',
    layoutEngine: 'sequence',
    editorMode: 'sequence',
    defaultMarks: 3,
    presets: [
      {
        name: 'AB & ABC Visual Patterns',
        instruction: 'Look at the pattern and draw what comes next in the empty box.',
        items: [
          // Row 1 (AB): Star, Circle, Star, Circle, Star, [?]
          { id: 'ab1', svgKey: 'star' },
          { id: 'ab2', svgKey: 'circle' },
          { id: 'ab3', svgKey: 'star' },
          { id: 'ab4', svgKey: 'circle' },
          { id: 'ab5', svgKey: 'star' },
          { id: 'ab6', isBlank: true },
        ],
      },
      {
        name: 'ABC Pattern (Triangle, Square, Heart)',
        instruction: 'Complete the ABC pattern by drawing the missing shape.',
        items: [
          { id: 'ab7', svgKey: 'triangle' },
          { id: 'ab8', svgKey: 'square' },
          { id: 'ab9', svgKey: 'heart' },
          { id: 'ab10', svgKey: 'triangle' },
          { id: 'ab11', svgKey: 'square' },
          { id: 'ab12', isBlank: true },
        ],
      },
      {
        name: 'AAB Fruit Pattern (Apple, Apple, Banana)',
        instruction: 'Follow the AAB fruit pattern and draw what comes next in the empty box.',
        items: [
          { id: 'ab13', svgKey: 'apple' },
          { id: 'ab14', svgKey: 'apple' },
          { id: 'ab15', svgKey: 'banana' },
          { id: 'ab16', svgKey: 'apple' },
          { id: 'ab17', svgKey: 'apple' },
          { id: 'ab18', isBlank: true },
        ],
      },
    ],
  },
  {
    id: 'logical_evolution',
    category: 'Patterns, Sorting & Spatial Reasoning',
    categoryEnum: 'PATTERNS',
    title: 'Next-Step Logical Evolution',
    description: 'Identify or draw the next step in the growth/size sequence.',
    icon: '📈',
    layoutEngine: 'sequence',
    editorMode: 'sequence',
    defaultMarks: 3,
    presets: [
      {
        name: 'Plant Growth Sequence',
        instruction: 'Observe the growth sequence and draw/write the final step.',
        items: [
          { id: 'le1', svgKey: 'sprout', text: 'Sprout' },
          { id: 'le2', svgKey: 'plant', text: 'Plant' },
          { id: 'le3', svgKey: 'tree', text: 'Tree' },
          { id: 'le4', isBlank: true, text: '___' },
        ],
      },
      {
        name: 'Size Growth Sequence',
        instruction: 'Look at the size growing and draw the next biggest shape.',
        items: [
          { id: 'le5', svgKey: 'circle', scale: 0.45 },
          { id: 'le6', svgKey: 'circle', scale: 0.7 },
          { id: 'le7', svgKey: 'circle', scale: 0.95 },
          { id: 'le8', isBlank: true },
        ],
      },
    ],
  },
  {
    id: 'color_bin_sorting',
    category: 'Patterns, Sorting & Spatial Reasoning',
    categoryEnum: 'PATTERNS',
    title: 'Color-Bin Sorting',
    description: 'Sort the objects into their matching color boxes.',
    icon: '🎨',
    layoutEngine: 'sorting_bins',
    editorMode: 'sorting_bins',
    defaultMarks: 4,
    presets: [
      {
        name: 'Red, Yellow & Green Bins',
        instruction: 'Write or draw the name of each object inside its matching color bin.',
        config: { bins: ['RED', 'YELLOW', 'GREEN'], sortMode: 'bins' },
        items: [
          { id: 'cb1', svgKey: 'apple', color: '#ef4444', text: 'Apple' },
          { id: 'cb2', svgKey: 'sun', color: '#facc15', text: 'Sun' },
          { id: 'cb3', svgKey: 'leaf', color: '#22c55e', text: 'Leaf' },
          { id: 'cb4', svgKey: 'heart', color: '#ef4444', text: 'Heart' },
          { id: 'cb5', svgKey: 'banana', color: '#fde047', text: 'Banana' },
          { id: 'cb6', svgKey: 'tree', color: '#22c55e', text: 'Tree' },
        ],
      },
      {
        name: 'Red & Blue Sorting',
        instruction: 'Sort all objects into the RED or BLUE bin below.',
        config: { bins: ['RED', 'BLUE'], sortMode: 'bins' },
        items: [
          { id: 'cb7', svgKey: 'apple', color: '#ef4444', text: 'Apple' },
          { id: 'cb8', svgKey: 'car', color: '#3b82f6', text: 'Car' },
          { id: 'cb9', svgKey: 'pond', color: '#38bdf8', text: 'Pond' },
          { id: 'cb10', svgKey: 'heart', color: '#ef4444', text: 'Heart' },
        ],
      },
    ],
  },
  {
    id: 'shape_sorting',
    category: 'Patterns, Sorting & Spatial Reasoning',
    categoryEnum: 'PATTERNS',
    title: 'Shape-Geometry Sorting',
    description: 'Sort everyday objects by their geometric shape.',
    icon: '🔺',
    layoutEngine: 'sorting_bins',
    editorMode: 'sorting_bins',
    defaultMarks: 4,
    presets: [
      {
        name: 'Circle, Square & Triangle Bins',
        instruction: 'Match or write each object under its matching shape box.',
        config: { bins: ['CIRCLE', 'SQUARE', 'TRIANGLE'], sortMode: 'bins' },
        items: [
          { id: 'ss1', svgKey: 'clock', text: 'Clock' },
          { id: 'ss2', svgKey: 'gift', text: 'Gift Box' },
          { id: 'ss3', svgKey: 'carrot', text: 'Carrot' },
          { id: 'ss4', svgKey: 'ball', text: 'Ball' },
          { id: 'ss5', svgKey: 'blackboard', text: 'Board' },
          { id: 'ss6', svgKey: 'crown', text: 'Crown Point' },
        ],
      },
      {
        name: 'Circle vs Square',
        instruction: 'Group the pictures into Round (Circle) or Box (Square) shapes.',
        config: { bins: ['ROUND (CIRCLE)', 'BOX (SQUARE)'], sortMode: 'bins' },
        items: [
          { id: 'ss7', svgKey: 'sun', text: 'Sun' },
          { id: 'ss8', svgKey: 'book', text: 'Book' },
          { id: 'ss9', svgKey: 'ball', text: 'Ball' },
          { id: 'ss10', svgKey: 'gift', text: 'Gift' },
        ],
      },
    ],
  },
  {
    id: 'vector_direction',
    category: 'Patterns, Sorting & Spatial Reasoning',
    categoryEnum: 'PATTERNS',
    title: 'Vector Direction Isolation',
    description: 'Find the arrow or object facing a different direction.',
    icon: '🧭',
    layoutEngine: 'row_choices',
    editorMode: 'row_choices',
    defaultMarks: 3,
    presets: [
      {
        name: 'Find the Different Direction',
        instruction: 'Circle the arrow or picture pointing in a DIFFERENT direction.',
        config: { showCheckboxes: true },
        items: [
          {
            id: 'vd1',
            target: 'Row 1',
            subItems: [
              { svgKey: 'arrow', rotation: 0 },
              { svgKey: 'arrow', rotation: 0 },
              { svgKey: 'arrow', rotation: 180 },
              { svgKey: 'arrow', rotation: 0 },
            ],
          },
          {
            id: 'vd2',
            target: 'Row 2',
            subItems: [
              { svgKey: 'arrow', rotation: 270 },
              { svgKey: 'arrow', rotation: 90 },
              { svgKey: 'arrow', rotation: 270 },
              { svgKey: 'arrow', rotation: 270 },
            ],
          },
          {
            id: 'vd3',
            target: 'Row 3',
            subItems: [
              { svgKey: 'fish', rotation: 0 },
              { svgKey: 'fish', rotation: 0 },
              { svgKey: 'fish', rotation: 0 },
              { svgKey: 'fish', rotation: 180 },
            ],
          },
        ],
      },
      {
        name: 'Find UP & DOWN Arrows',
        instruction: 'Circle the arrow pointing in the opposite direction.',
        config: { showCheckboxes: true },
        items: [
          {
            id: 'vd4',
            target: 'Find DOWN',
            subItems: [
              { svgKey: 'arrow', rotation: 270 },
              { svgKey: 'arrow', rotation: 270 },
              { svgKey: 'arrow', rotation: 90 },
              { svgKey: 'arrow', rotation: 270 },
            ],
          },
          {
            id: 'vd5',
            target: 'Find LEFT',
            subItems: [
              { svgKey: 'arrow', rotation: 180 },
              { svgKey: 'arrow', rotation: 0 },
              { svgKey: 'arrow', rotation: 0 },
              { svgKey: 'arrow', rotation: 0 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'positional_prepositions',
    category: 'Patterns, Sorting & Spatial Reasoning',
    categoryEnum: 'PATTERNS',
    title: 'Positional Prepositions',
    description: 'Identify whether the object is ON, UNDER, IN, or OUTSIDE.',
    icon: '📦',
    layoutEngine: 'prepositions',
    editorMode: 'prepositions',
    defaultMarks: 4,
    presets: [
      {
        name: 'ON, UNDER, IN & OUTSIDE',
        instruction: 'Look at each picture and circle the correct position word.',
        config: { columns: 2 },
        items: [
          { id: 'pp1', preposition: 'on', text: 'The ball is ___ the table.', choices: ['ON', 'UNDER'] },
          { id: 'pp2', preposition: 'under', text: 'The ball is ___ the table.', choices: ['ON', 'UNDER'] },
          { id: 'pp3', preposition: 'in', text: 'The ball is ___ the basket.', choices: ['IN', 'OUTSIDE'] },
          { id: 'pp4', preposition: 'outside', text: 'The ball is ___ the basket.', choices: ['IN', 'OUTSIDE'] },
        ],
      },
      {
        name: 'OVER & BESIDE Practice',
        instruction: 'Circle the right preposition word for each picture.',
        config: { columns: 2 },
        items: [
          { id: 'pp5', preposition: 'over', text: 'The ball is ___ the table.', choices: ['OVER', 'UNDER'] },
          { id: 'pp6', preposition: 'beside', text: 'The ball is ___ the box.', choices: ['IN', 'BESIDE'] },
        ],
      },
    ],
  },

  // ================= Category 6: EVS, GK & Real-World Associations =================
  {
    id: 'animal_parent_offspring',
    category: 'EVS, GK & Real-World Associations',
    categoryEnum: 'EVS',
    title: 'Animal Parent-Offspring Match',
    description: 'Match each adult animal to its baby.',
    icon: '🐄',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 5,
    presets: [
      {
        name: 'Animals & Babies (5 Pairs)',
        instruction: 'Draw lines to match each animal with its baby.',
        config: { showLabels: true },
        items: [
          { id: 'ap1', svgKey: 'cow', text: 'Cow', rightText: 'Puppy' },
          { id: 'ap2', svgKey: 'dog', text: 'Dog', rightText: 'Chick' },
          { id: 'ap3', svgKey: 'hen', text: 'Hen', rightText: 'Calf' },
          { id: 'ap4', svgKey: 'lion', text: 'Lion', rightText: 'Kitten' },
          { id: 'ap5', svgKey: 'cat', text: 'Cat', rightText: 'Cub' },
        ],
      },
      {
        name: 'Visual Parent-Baby Match',
        instruction: 'Match the big animals to their young ones.',
        config: { showLabels: true },
        items: [
          { id: 'ap6', svgKey: 'hen', text: 'Hen', rightSvgKey: 'chick', rightText: 'Chick' },
          { id: 'ap7', svgKey: 'cow', text: 'Cow', rightText: 'Calf' },
          { id: 'ap8', svgKey: 'cat', text: 'Cat', rightText: 'Kitten' },
          { id: 'ap9', svgKey: 'dog', text: 'Dog', rightText: 'Puppy' },
        ],
      },
    ],
  },
  {
    id: 'animal_habitat',
    category: 'EVS, GK & Real-World Associations',
    categoryEnum: 'EVS',
    title: 'Animal Habitat Correlation',
    description: 'Match each animal to where it lives (e.g. Bird -> Nest).',
    icon: '🏡',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 4,
    presets: [
      {
        name: 'Animals & Homes',
        instruction: 'Match each animal with its home.',
        config: { showLabels: true },
        items: [
          { id: 'ah1', svgKey: 'bird', text: 'Bird', rightSvgKey: 'pond', rightText: 'Pond' },
          { id: 'ah2', svgKey: 'bee', text: 'Bee', rightSvgKey: 'nest', rightText: 'Nest' },
          { id: 'ah3', svgKey: 'fish', text: 'Fish', rightSvgKey: 'den', rightText: 'Den' },
          { id: 'ah4', svgKey: 'lion', text: 'Lion', rightSvgKey: 'hive', rightText: 'Hive' },
        ],
      },
      {
        name: 'More Animal Homes',
        instruction: 'Draw lines to connect the animals to their shelters.',
        config: { showLabels: true },
        items: [
          { id: 'ah5', svgKey: 'dog', text: 'Dog', rightText: 'Stable' },
          { id: 'ah6', svgKey: 'cow', text: 'Cow', rightText: 'Kennel' },
          { id: 'ah7', svgKey: 'bird', text: 'Bird', rightSvgKey: 'hive', rightText: 'Hive' },
          { id: 'ah8', svgKey: 'bee', text: 'Bee', rightSvgKey: 'nest', rightText: 'Nest' },
        ],
      },
    ],
  },
  {
    id: 'dietary_habit',
    category: 'EVS, GK & Real-World Associations',
    categoryEnum: 'EVS',
    title: 'Dietary Habit Association',
    description: 'Match each animal to its favorite food (e.g. Rabbit -> Carrot).',
    icon: '🥕',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 5,
    presets: [
      {
        name: 'Animals & Favorite Foods',
        instruction: 'Match each animal with the food it eats.',
        config: { showLabels: true },
        items: [
          { id: 'dh1', svgKey: 'rabbit', text: 'Rabbit', rightSvgKey: 'banana', rightText: 'Banana' },
          { id: 'dh2', svgKey: 'monkey', text: 'Monkey', rightSvgKey: 'bone', rightText: 'Bone' },
          { id: 'dh3', svgKey: 'dog', text: 'Dog', rightSvgKey: 'carrot', rightText: 'Carrot' },
          { id: 'dh4', svgKey: 'cow', text: 'Cow', rightSvgKey: 'milk', rightText: 'Milk' },
          { id: 'dh5', svgKey: 'cat', text: 'Cat', rightSvgKey: 'grass', rightText: 'Grass' },
        ],
      },
      {
        name: 'Herbivores vs Carnivores Match',
        instruction: 'Connect each animal to its food.',
        config: { showLabels: true },
        items: [
          { id: 'dh6', svgKey: 'cow', text: 'Cow', rightSvgKey: 'carrot', rightText: 'Carrot' },
          { id: 'dh7', svgKey: 'rabbit', text: 'Rabbit', rightSvgKey: 'grass', rightText: 'Grass' },
          { id: 'dh8', svgKey: 'cat', text: 'Cat', rightSvgKey: 'fish', rightText: 'Fish' },
        ],
      },
    ],
  },
  {
    id: 'community_helper',
    category: 'EVS, GK & Real-World Associations',
    categoryEnum: 'EVS',
    title: 'Community Helper & Tool Pairing',
    description: 'Match helpers to the tools they use (e.g. Doctor -> Stethoscope).',
    icon: '👮',
    layoutEngine: 'match_columns',
    editorMode: 'match_columns',
    defaultMarks: 5,
    presets: [
      {
        name: '5 Community Helpers & Tools',
        instruction: 'Draw lines to match each community helper with their tool.',
        config: { showLabels: true },
        items: [
          { id: 'ch1', svgKey: 'doctor', text: 'Doctor', rightSvgKey: 'blackboard', rightText: 'Blackboard' },
          { id: 'ch2', svgKey: 'teacher', text: 'Teacher', rightSvgKey: 'pan', rightText: 'Cooking Pan' },
          { id: 'ch3', svgKey: 'policeman', text: 'Policeman', rightSvgKey: 'stethoscope', rightText: 'Stethoscope' },
          { id: 'ch4', svgKey: 'chef', text: 'Chef', rightSvgKey: 'tractor', rightText: 'Tractor' },
          { id: 'ch5', svgKey: 'farmer', text: 'Farmer', rightSvgKey: 'whistle', rightText: 'Whistle' },
        ],
      },
      {
        name: 'Helper & Workplace Match',
        instruction: 'Match each helper to where they work.',
        config: { showLabels: true },
        items: [
          { id: 'ch6', svgKey: 'doctor', text: 'Doctor', rightText: 'School' },
          { id: 'ch7', svgKey: 'teacher', text: 'Teacher', rightText: 'Farm' },
          { id: 'ch8', svgKey: 'farmer', text: 'Farmer', rightText: 'Hospital' },
          { id: 'ch9', svgKey: 'policeman', text: 'Policeman', rightText: 'Police Station' },
        ],
      },
    ],
  },
  {
    id: 'living_nonliving',
    category: 'EVS, GK & Real-World Associations',
    categoryEnum: 'EVS',
    title: 'Living / Non-Living Sorting',
    description: 'Sort objects into Living and Non-Living categories.',
    icon: '🌱',
    layoutEngine: 'sorting_bins',
    editorMode: 'sorting_bins',
    defaultMarks: 4,
    presets: [
      {
        name: 'Living vs Non-Living Bins',
        instruction: 'Write the names of Living and Non-Living things in the correct box.',
        config: { bins: ['LIVING THINGS', 'NON-LIVING THINGS'], sortMode: 'bins' },
        items: [
          { id: 'ln1', svgKey: 'plant', text: 'Plant' },
          { id: 'ln2', svgKey: 'rock', text: 'Rock' },
          { id: 'ln3', svgKey: 'dog', text: 'Dog' },
          { id: 'ln4', svgKey: 'car', text: 'Car' },
          { id: 'ln5', svgKey: 'bird', text: 'Bird' },
          { id: 'ln6', svgKey: 'chair', text: 'Chair' },
          { id: 'ln7', svgKey: 'child', text: 'Child' },
          { id: 'ln8', svgKey: 'book', text: 'Book' },
        ],
      },
      {
        name: 'Tick (L) Living or (NL) Non-Living',
        instruction: 'Look at each picture and circle L (Living) or NL (Non-Living).',
        config: { bins: ['LIVING', 'NON-LIVING'], sortMode: 'boxes', columns: 4 },
        items: [
          { id: 'ln9', svgKey: 'tree', text: 'Tree' },
          { id: 'ln10', svgKey: 'ball', text: 'Ball' },
          { id: 'ln11', svgKey: 'fish', text: 'Fish' },
          { id: 'ln12', svgKey: 'cup', text: 'Cup' },
        ],
      },
    ],
  },
];

export const createBlockFromTemplate = (
  template: KidsTemplateConfig,
  presetIndex: number = 0
): KidsActivityBlock => {
  const preset = template.presets[presetIndex] || template.presets[0];
  return {
    id: uid('kb'),
    type: 'kids_activity',
    templateId: template.id,
    category: template.categoryEnum,
    subType: template.title,
    instruction: preset?.instruction || template.description,
    layoutType: template.layoutEngine,
    items: cloneItems(preset?.items || []),
    marks: template.defaultMarks,
    config: {
      columns: 4,
      ...(preset?.config || {}),
    },
  };
};
