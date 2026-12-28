import { collection, addDoc, getDocs, query, where, updateDoc, deleteDoc, doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { bumpSyncVersion, cachedFetch, invalidateCachePrefix } from '../lib/erpCache';
import { resolveActiveSession } from './settingsService';

const EXAM_MARKS_COLLECTION = 'exam_marks';

const filterSessionPreferTagged = <T extends { session?: string }>(
  items: T[],
  activeSession: string | null,
  keyFn: (item: T) => string
): T[] => {
  if (!activeSession) return items;
  const relevant = items.filter((item) => !item.session || item.session === activeSession);
  const byKey = new Map<string, T>();
  for (const item of relevant) {
    const key = keyFn(item);
    const existing = byKey.get(key);
    if (!existing || (!existing.session && item.session === activeSession)) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values());
};

export interface ExamMarkData {
  id?: string;
  studentId: string;
  examTerm: string;
  subject: string;
  theoryMarks: number;
  practicalMarks: number;
  session?: string;
}

export const saveExamMark = async (data: ExamMarkData) => {
  try {
    const activeSession = data.session || (await resolveActiveSession()) || '';
    const q = query(
      collection(db, EXAM_MARKS_COLLECTION),
      where("studentId", "==", data.studentId)
    );
    const querySnapshot = await getDocs(q as any);
    const docs = (querySnapshot.docs as any[]).filter(
      (d) => d.data()?.examTerm === data.examTerm && d.data()?.subject === data.subject
    );
    const existingDoc = activeSession
      ? docs.find((d) => d.data()?.session === activeSession) || docs.find((d) => !d.data()?.session)
      : docs[0];

    let savedId: string;
    if (existingDoc) {
      const docRef = doc(db, EXAM_MARKS_COLLECTION, existingDoc.id);
      await updateDoc(docRef, {
        theoryMarks: data.theoryMarks,
        practicalMarks: data.practicalMarks,
        ...(activeSession ? { session: activeSession } : {}),
      });
      savedId = existingDoc.id;
    } else {
      const insertPayload: Record<string, any> = {
        studentId: data.studentId,
        examTerm: data.examTerm,
        subject: data.subject,
        theoryMarks: data.theoryMarks,
        practicalMarks: data.practicalMarks,
      };
      if (activeSession) insertPayload.session = activeSession;
      const docRef = await addDoc(collection(db, EXAM_MARKS_COLLECTION), insertPayload);
      savedId = docRef.id;
    }
    await invalidateCachePrefix('exam_marks:');
    await bumpSyncVersion('examMarks');
    return savedId;
  } catch (error) {
    console.error("Error saving exam mark: ", error);
    throw error;
  }
};

export const batchSaveExamMarks = async (
  marksList: ExamMarkData[],
  existingMarks?: ExamMarkData[],
  sessionOverride?: string
): Promise<ExamMarkData[]> => {
  if (marksList.length === 0) return existingMarks || [];
  const activeSession = sessionOverride || marksList[0]?.session || (await resolveActiveSession()) || '';
  const known = existingMarks || (await getExamMarksByStudentIds(Array.from(new Set(marksList.map((m) => m.studentId)))));
  const existingByComposite = new Map<string, string>();
  known.forEach((m) => {
    if (!m.id) return;
    if (activeSession) {
      if (m.session === activeSession) {
        existingByComposite.set(`${m.studentId}__${m.examTerm}__${m.subject}`, m.id);
      } else if (!m.session && !existingByComposite.has(`${m.studentId}__${m.examTerm}__${m.subject}`)) {
        existingByComposite.set(`${m.studentId}__${m.examTerm}__${m.subject}`, m.id);
      }
    } else {
      existingByComposite.set(`${m.studentId}__${m.examTerm}__${m.subject}`, m.id);
    }
  });

  const savedById = new Map<string, ExamMarkData>();
  known.forEach((m) => {
    if (m.id) savedById.set(m.id, m);
  });

  const CHUNK = 400;
  for (let i = 0; i < marksList.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const item of marksList.slice(i, i + CHUNK)) {
      const targetSess = item.session || activeSession;
      const compositeKey = `${item.studentId}__${item.examTerm}__${item.subject}`;
      const existingId = existingByComposite.get(compositeKey);
      if (existingId) {
        batch.update(doc(db, EXAM_MARKS_COLLECTION, existingId), {
          theoryMarks: item.theoryMarks,
          practicalMarks: item.practicalMarks,
          ...(targetSess ? { session: targetSess } : {}),
        });
        savedById.set(existingId, {
          ...item,
          id: existingId,
          ...(targetSess ? { session: targetSess } : {}),
        });
      } else {
        const ref = doc(collection(db, EXAM_MARKS_COLLECTION));
        const record: ExamMarkData = {
          studentId: item.studentId,
          examTerm: item.examTerm,
          subject: item.subject,
          theoryMarks: item.theoryMarks,
          practicalMarks: item.practicalMarks,
          ...(targetSess ? { session: targetSess } : {}),
        };
        batch.set(ref, record);
        existingByComposite.set(compositeKey, ref.id);
        savedById.set(ref.id, { ...record, id: ref.id });
      }
    }
    await batch.commit();
  }

  await invalidateCachePrefix('exam_marks:');
  await bumpSyncVersion('examMarks');
  return Array.from(savedById.values());
};

export const getExamMarksByStudent = async (studentId: string, forceRefresh = false): Promise<ExamMarkData[]> => {
  try {
    return await cachedFetch<ExamMarkData[]>(
      `exam_marks:student:${studentId}`,
      'examMarks',
      async () => {
        const q = query(collection(db, EXAM_MARKS_COLLECTION), where("studentId", "==", studentId));
        const querySnapshot = await getDocs(q as any);
        return querySnapshot.docs.map(d => ({ id: d.id, ...(d.data() as object) } as unknown as ExamMarkData));
      },
      { forceRefresh }
    );
  } catch (error) {
    console.error("Error fetching student exam marks: ", error);
    throw error;
  }
};

export const getExamMarksByStudentIds = async (studentIds: string[], forceRefresh = false): Promise<ExamMarkData[]> => {
  const uniqueIds = Array.from(new Set(studentIds.filter(Boolean))).sort();
  if (uniqueIds.length === 0) return [];
  if (uniqueIds.length === 1) return getExamMarksByStudent(uniqueIds[0], forceRefresh);

  const cacheKey = `exam_marks:group:${uniqueIds.join(',')}`;
  return await cachedFetch<ExamMarkData[]>(
    cacheKey,
    'examMarks',
    async () => {
      const all: ExamMarkData[] = [];
      const CHUNK = 30; // Firestore 'in' query max 30 values (single-field, no composite index needed)
      for (let i = 0; i < uniqueIds.length; i += CHUNK) {
        const slice = uniqueIds.slice(i, i + CHUNK);
        const q = query(collection(db, EXAM_MARKS_COLLECTION), where("studentId", "in", slice));
        const snap = await getDocs(q as any);
        snap.docs.forEach(d => all.push({ id: d.id, ...(d.data() as object) } as unknown as ExamMarkData));
      }
      return all;
    },
    { forceRefresh }
  );
};

export const getExamMarks = async (examTerm: string, subject: string, forceRefresh = false) => {
  try {
    const activeSession = await resolveActiveSession();
    const list = await cachedFetch<ExamMarkData[]>(
      `exam_marks:term_subj:${examTerm}:${subject}`,
      'examMarks',
      async () => {
        const q = query(
          collection(db, EXAM_MARKS_COLLECTION),
          where("examTerm", "==", examTerm)
        );
        const querySnapshot = await getDocs(q as any);
        return querySnapshot.docs
          .map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ExamMarkData))
          .filter(m => m.subject === subject);
      },
      { forceRefresh }
    );
    return filterSessionPreferTagged(
      list,
      activeSession,
      (m) => `${m.studentId}__${m.examTerm}__${m.subject}`
    );
  } catch (error) {
    console.error("Error fetching exam marks: ", error);
    throw error;
  }
};

export const getAllExamMarksForTerm = async (examTerm: string, forceRefresh = false) => {
  try {
    const activeSession = await resolveActiveSession();
    const list = await cachedFetch<ExamMarkData[]>(
      `exam_marks:term:${examTerm}`,
      'examMarks',
      async () => {
        const q = query(
          collection(db, EXAM_MARKS_COLLECTION),
          where("examTerm", "==", examTerm)
        );
        const querySnapshot = await getDocs(q as any);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ExamMarkData));
      },
      { forceRefresh }
    );
    return filterSessionPreferTagged(
      list,
      activeSession,
      (m) => `${m.studentId}__${m.examTerm}__${m.subject}`
    );
  } catch (error) {
    console.error("Error fetching all exam marks for term: ", error);
    throw error;
  }
};

export const getAllExamMarks = async (forceRefresh = false) => {
  try {
    const activeSession = await resolveActiveSession();
    const list = await cachedFetch<ExamMarkData[]>(
      'exam_marks:all',
      'examMarks',
      async () => {
        const querySnapshot = await getDocs(collection(db, EXAM_MARKS_COLLECTION));
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ExamMarkData));
      },
      { forceRefresh }
    );
    return filterSessionPreferTagged(
      list,
      activeSession,
      (m) => `${m.studentId}__${m.examTerm}__${m.subject}`
    );
  } catch (error) {
    console.error("Error fetching all exam marks: ", error);
    throw error;
  }
};


const EXAM_SCHEDULE_COLLECTION = 'exam_schedules';
const QUESTION_PAPER_COLLECTION = 'question_papers';

export interface ExamScheduleData {
  id?: string;
  classId: string;
  examTerm: string;
  session?: string;
  schedule: {
    subject: string;
    date: string;
    startTime: string;
    endTime: string;
  }[];
  customHeading?: string;
  examTiming?: string;
  feeDueText?: string;
  engRules?: string[];
  hinRules?: string[];
}

export type BlockType = 
  | 'text'
  | 'mcq'
  | 'match'
  | 'table'
  | 'image_group'
  | 'split_column'
  | 'word_bank'
  | 'header'
  | 'marks_box'
  | 'kids_activity';

export interface BaseBlock {
  id: string;
  type: BlockType;
  marks?: number;
  showMarks?: boolean;
}

export interface HeaderBlock extends BaseBlock {
  type: 'header';
  title: string;
  subtitle?: string;
  leftLogo?: string;
  rightLogo?: string;
  fields: { label: string; value: string; width?: string }[];
}

export interface TextBlock extends BaseBlock {
  type: 'text';
  content: string;
}

export interface MCQBlock extends BaseBlock {
  type: 'mcq';
  question: string;
  layout: '1-col' | '2-col' | '4-col' | 'inline';
  options: { text: string; image?: string; imageUrl?: string }[];
  showBracket?: boolean;
}

export interface MatchBlock extends BaseBlock {
  type: 'match';
  leftColumn: { text: string; image?: string }[];
  rightColumn: { text: string; image?: string }[];
}

export interface TableBlock extends BaseBlock {
  type: 'table';
  rows: number;
  cols: number;
  cells: { rowIndex: number; colIndex: number; content: string; hideBorder?: boolean; isHeader?: boolean; colSpan?: number; rowSpan?: number; bgColor?: string; textColor?: string }[];
}

export interface ImageGroupBlock extends BaseBlock {
  type: 'image_group';
  images: { url: string; width: number; caption?: string; showTickBox?: boolean }[];
  layout: 'grid' | 'row';
}

// Forward declare PaperBlock for recursive use

export type KidsCategory = 'TRACING' | 'VISUAL_DISCRIMINATION' | 'PHONICS' | 'NUMERACY' | 'PATTERNS' | 'EVS';
export type KidsLayoutType =
  | 'grid'
  | 'match_columns'
  | 'tracing'
  | 'sequence'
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
  | 'cvc_words'
  | 'word_search'
  | 'sight_words'
  | 'unscramble'
  | 'count_write'
  | 'count_mcq'
  | 'draw_quantity'
  | 'ten_frame'
  | 'before_after'
  | 'quantity_compare'
  | 'visual_addition'
  | 'cross_subtraction'
  | 'ordinal_rows'
  | 'sorting_bins'
  | 'direction_rows'
  | 'prepositions'
  | 'living_nonliving';

export interface KidsActivitySubItem {
  id?: string;
  svgKey?: string;
  imageUrl?: string;
  text?: string;
  color?: string;
  rotation?: number;
  scale?: number;
  isBlank?: boolean;
}

export interface KidsActivityItem {
  id: string;
  imageUrl?: string;
  text?: string;
  isTarget?: boolean;
  matchId?: string;
  traceStrokes?: string;
  svgKey?: string;
  rightSvgKey?: string;
  rightText?: string;
  rightImageUrl?: string;
  color?: string;
  rotation?: number;
  scale?: number;
  patternType?: 'wave' | 'zigzag' | 'loops' | 'bumps' | 'steps' | 'curve' | 'straight';
  endSvgKey?: string;
  endImageUrl?: string;
  endText?: string;
  count?: number;
  secondCount?: number;
  crossCount?: number;
  target?: string;
  choices?: string[];
  subItems?: KidsActivitySubItem[];
  preposition?: 'on' | 'under' | 'in' | 'outside' | 'over' | 'beside';
  tallyValue?: number;
  isBlank?: boolean;
  hint?: string;
  mode?: 'before' | 'after' | 'between';
  ordinalIndex?: number;
}

export interface KidsActivityBlock {
  id: string;
  type: 'kids_activity';
  templateId?: string;
  category: KidsCategory;
  subType: string;
  instruction: string;
  layoutType: KidsLayoutType;
  items: KidsActivityItem[];
  marks?: number;
  showMarks?: boolean;
  config: {
    columns?: number;
    showCheckboxes?: boolean;
    imageSize?: 'small' | 'medium' | 'large';
    inkSaver?: boolean;
    showLabels?: boolean;
    showRuledLines?: boolean;
    showArrows?: boolean;
    showShadow?: boolean;
    difficulty?: 'easy' | 'medium' | 'hard';
    mazeSeed?: number;
    puzzleId?: string;
    gridSize?: number;
    words?: string[];
    bins?: string[];
    diffCount?: number;
    sceneId?: string;
    patternStyle?: 'boxes' | 'circles' | 'ladder';
    sortMode?: 'bins' | 'boxes';
    sequenceRowCount?: number;
    customMazeUrl?: string;
  };
}

export type PaperBlock =
  | TextBlock
  | MCQBlock
  | MatchBlock
  | TableBlock
  | ImageGroupBlock
  | SplitColumnBlock
  | WordBankBlock
  | MarksBoxBlock
  | HeaderBlock
  | KidsActivityBlock;

export interface SplitColumnBlock extends BaseBlock {
  type: 'split_column';
  leftBlocks: PaperBlock[];
  rightBlocks: PaperBlock[];
}

export interface WordBankBlock extends BaseBlock {
  type: 'word_bank';
  words: string[];
}

export interface MarksBoxBlock extends BaseBlock {
  type: 'marks_box';
  text: string;
}

export interface CanvasElement {
  id: string;
  type: 'text' | 'image' | 'shape' | 'line';
  x: number;
  y: number;
  width: number;
  height: number;
  content?: string;
  imageUrl?: string;
  border?: boolean;
}

export interface QuestionPaperData {
  id?: string;
  classId: string;
  sectionId?: string;
  subject: string;
  examTerm: string;
  session?: string;
  timeAllowed: string;
  maxMarks: number | string;
  minMarks?: number | string;
  generalInstructions: string[];
  hideStandardHeader?: boolean;
  includeOMR?: boolean;
  globalFontSize?: string;
  endText?: string;
  endTextFontSize?: string;
  endTextFontFamily?: string;
  wordContent?: string;
  worksheetElements?: CanvasElement[];
  blocks?: PaperBlock[];
  sections?: {
    sectionTitle: string;
    sectionFontSize?: string;
    sectionFontFamily?: string;
    questions: {
      text: string;
      image?: string;
      marks: number;
      blocks?: PaperBlock[];
      type?: 'subjective' | 'objective' | 'instruction' | 'match' | 'fill_in_the_blanks' | 'true_false' | 'tracing' | 'passage';
      options?: string[];
        optionsAfterBlocks?: boolean;
        optionShapes?: any[];
      optionImages?: string[];
      wordBank?: string[];
      trueLabel?: string;
      falseLabel?: string;
      tfStyle?: 'checkbox' | 'circle' | 'none' | 'checkbox_only' | 'circle_only';
      tfStatements?: string[];
      fibStatements?: string[];
      matchPairs?: { left: string; right: string }[];
      blankSpace?: number;
      hint?: string;
      label?: string;
      fontFamily?: string;
      fontSize?: string;
        objectsGap?: number;
      images?: { url: string; width: number; align: 'left' | 'center' | 'right'; borderWidth?: number; borderColor?: string; newline?: boolean }[];
      shapes?: { type: string; width: number; color: string; rotation: number; align: 'left' | 'center' | 'right'; newline?: boolean }[];
    }[];
  }[];
  createdAt: string;
}

export const saveExamSchedule = async (data: ExamScheduleData) => {
  try {
    const activeSession = data.session || (await resolveActiveSession()) || '';
    const q = query(
      collection(db, EXAM_SCHEDULE_COLLECTION),
      where("classId", "==", data.classId)
    );
    const querySnapshot = await getDocs(q);
    const matchingDocs = querySnapshot.docs.filter((d) => d.data().examTerm === data.examTerm);

    const payload: Record<string, any> = {
      classId: data.classId,
      examTerm: data.examTerm,
      schedule: data.schedule,
      ...(activeSession ? { session: activeSession } : {}),
    };
    if (data.customHeading !== undefined) payload.customHeading = data.customHeading;
    if (data.examTiming !== undefined) payload.examTiming = data.examTiming;
    if (data.feeDueText !== undefined) payload.feeDueText = data.feeDueText;
    if (data.engRules !== undefined) payload.engRules = data.engRules;
    if (data.hinRules !== undefined) payload.hinRules = data.hinRules;

    const existingDoc = activeSession
      ? matchingDocs.find((d) => d.data().session === activeSession) || matchingDocs.find((d) => !d.data().session)
      : matchingDocs[0];

    let savedId: string;
    if (existingDoc) {
      const docRef = doc(db, EXAM_SCHEDULE_COLLECTION, existingDoc.id);
      await updateDoc(docRef, payload);
      savedId = existingDoc.id;
    } else {
      const docRef = await addDoc(collection(db, EXAM_SCHEDULE_COLLECTION), payload);
      savedId = docRef.id;
    }
    await invalidateCachePrefix('exam_schedules:');
    await bumpSyncVersion('examSchedules');
    return savedId;
  } catch (error) {
    console.error("Error saving exam schedule: ", error);
    throw error;
  }
};

export const deleteExamSchedule = async (scheduleId: string) => {
  try {
    await deleteDoc(doc(db, EXAM_SCHEDULE_COLLECTION, scheduleId));
    await invalidateCachePrefix('exam_schedules:');
    await bumpSyncVersion('examSchedules');
  } catch (error) {
    console.error("Error deleting exam schedule: ", error);
    throw error;
  }
};

export const getExamSchedulesByClass = async (classId: string, forceRefresh = false) => {
  try {
    const activeSession = await resolveActiveSession();
    const list = await cachedFetch<ExamScheduleData[]>(
      `exam_schedules:class:${classId}`,
      'examSchedules',
      async () => {
        const q = query(collection(db, EXAM_SCHEDULE_COLLECTION), where("classId", "==", classId));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as ExamScheduleData));
      },
      { forceRefresh }
    );
    return filterSessionPreferTagged(
      list,
      activeSession,
      (s) => `${s.classId}__${s.examTerm}`
    );
  } catch (error) {
    console.error("Error fetching exam schedules: ", error);
    throw error;
  }
};

const sanitizeForFirestore = (val: any): any => {
  if (val === undefined) return undefined;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    // Preserve array indices (sparse arrays like optionImages[2]) by turning undefined entries into null
    return val.map((item) => {
      if (item === undefined) return null;
      const sanitized = sanitizeForFirestore(item);
      return sanitized === undefined ? null : sanitized;
    });
  }
  const clean: Record<string, any> = {};
  Object.keys(val).forEach(k => {
    const v = sanitizeForFirestore(val[k]);
    if (v !== undefined) clean[k] = v;
  });
  return clean;
};

export const saveQuestionPaper = async (data: QuestionPaperData) => {
  try {
    const activeSession = data.session || (await resolveActiveSession()) || '';
    const existingDocId = data.id;
    const cleanData = sanitizeForFirestore({
      ...data,
      ...(activeSession ? { session: activeSession } : {}),
    });
    delete cleanData.id;

    let savedId: string = '';
    if (existingDocId) {
      try {
        await updateDoc(doc(db, QUESTION_PAPER_COLLECTION, existingDocId), cleanData as any);
        savedId = existingDocId;
      } catch (err: any) {
        if (err?.code !== 'not-found') throw err;
      }
    }

    if (!savedId) {
      const q = query(
        collection(db, QUESTION_PAPER_COLLECTION),
        where("classId", "==", cleanData.classId)
      );
      const querySnapshot = await getDocs(q);
      const matchingDocs = querySnapshot.docs.filter((d) => {
        const row = d.data();
        return (
          (row.sectionId || '') === (cleanData.sectionId || '') &&
          row.subject === cleanData.subject &&
          row.examTerm === cleanData.examTerm
        );
      });

      const existingDoc = activeSession
        ? matchingDocs.find((d) => d.data().session === activeSession) || matchingDocs.find((d) => !d.data().session)
        : matchingDocs[0];

      if (existingDoc) {
        const docRef = doc(db, QUESTION_PAPER_COLLECTION, existingDoc.id);
        await updateDoc(docRef, cleanData as any);
        savedId = existingDoc.id;
      } else {
        const docRef = await addDoc(collection(db, QUESTION_PAPER_COLLECTION), cleanData as any);
        savedId = docRef.id;
      }
    }
    await invalidateCachePrefix('question_papers:');
    await bumpSyncVersion('questionPapers');
    return savedId;
  } catch (error) {
    console.error("Error saving question paper: ", error);
    throw error;
  }
};

export const getQuestionPapersByClass = async (classId: string, forceRefresh = false) => {
  try {
    const activeSession = await resolveActiveSession();
    const list = await cachedFetch<QuestionPaperData[]>(
      `question_papers:class:${classId}`,
      'questionPapers',
      async () => {
        const q = query(collection(db, QUESTION_PAPER_COLLECTION), where("classId", "==", classId));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) } as unknown as QuestionPaperData));
      },
      { forceRefresh }
    );
    return filterSessionPreferTagged(
      list,
      activeSession,
      (item) => `${item.classId}__${item.sectionId || ''}__${item.examTerm}__${item.subject}`
    );
  } catch (error) {
    console.error("Error fetching question papers: ", error);
    throw error;
  }
};

export const getAllQuestionPapers = async (forceRefresh = false): Promise<QuestionPaperData[]> => {
  try {
    const activeSession = await resolveActiveSession();
    const list = await cachedFetch<QuestionPaperData[]>(
      'question_papers:all',
      'questionPapers',
      async () => {
        const querySnapshot = await getDocs(collection(db, QUESTION_PAPER_COLLECTION));
        return querySnapshot.docs.map(d => ({ id: d.id, ...(d.data() as object) } as unknown as QuestionPaperData));
      },
      { forceRefresh }
    );
    return filterSessionPreferTagged(
      list,
      activeSession,
      (p) => `${p.classId}__${p.sectionId || ''}__${p.examTerm}__${p.subject}`
    );
  } catch (error) {
    console.error("Error fetching all question papers: ", error);
    throw error;
  }
};

export const deleteQuestionPaper = async (paperId: string) => {
  try {
    await deleteDoc(doc(db, QUESTION_PAPER_COLLECTION, paperId));
    await invalidateCachePrefix('question_papers:');
    await bumpSyncVersion('questionPapers');
  } catch (error) {
    console.error("Error deleting question paper: ", error);
    throw error;
  }
};

export const getExamSchedulesByTerm = async (examTerm: string, forceRefresh = false) => {
  try {
    const activeSession = await resolveActiveSession();
    const list = await cachedFetch<ExamScheduleData[]>(
      `exam_schedules:term:${examTerm}`,
      'examSchedules',
      async () => {
        const q = query(collection(db, EXAM_SCHEDULE_COLLECTION), where("examTerm", "==", examTerm));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ExamScheduleData));
      },
      { forceRefresh }
    );
    return filterSessionPreferTagged(
      list,
      activeSession,
      (s) => `${s.classId}__${s.examTerm}`
    );
  } catch (error) {
    console.error("Error fetching schedules by term: ", error);
    throw error;
  }
};




