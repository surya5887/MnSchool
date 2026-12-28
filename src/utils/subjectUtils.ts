import type { ClassData } from '../services/classService';
import type { StudentData } from '../services/studentService';

export const DEFAULT_EXAM_SUBJECTS = [
  'English',
  'Hindi',
  'Mathematics',
  'Science',
  'Social Science',
  'Computer',
];

/**
 * Safely splits comma-separated string or array subject lists into a deduplicated array.
 */
export const resolveClassSubjects = (
  rawSubjects: unknown,
  fallback: string[] = DEFAULT_EXAM_SUBJECTS
): string[] => {
  const list = Array.isArray(rawSubjects)
    ? rawSubjects
    : typeof rawSubjects === 'string'
      ? [rawSubjects]
      : [];
  const expanded = list
    .flatMap((entry) => String(entry || '').split(','))
    .map((s) => s.trim())
    .filter(Boolean);
  const unique = Array.from(new Set(expanded));
  return unique.length > 0 ? unique : fallback;
};

/**
 * Matches a student's class document by ID or normalized className.
 */
export const findStudentClass = (
  student: Pick<StudentData, 'classId'>,
  classes: ClassData[],
  fallbackClassName?: string
): ClassData | undefined =>
  classes.find((c) => c.id === student.classId) ||
  classes.find(
    (c) =>
      c.className &&
      student.classId &&
      c.className.trim().toLowerCase() === student.classId.trim().toLowerCase()
  ) ||
  classes.find(
    (c) =>
      fallbackClassName &&
      c.className &&
      c.className.trim().toLowerCase() === fallbackClassName.trim().toLowerCase()
  );
