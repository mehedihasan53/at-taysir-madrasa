import { GRADING_SCALE } from '../data/madrasahData.js';

export function toBengaliDigits(value) {
  return String(value).replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]);
}

export function toEnglishDigits(value) {
  return String(value).replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));
}

export function parseMark(value = '') {
  const normalized = toEnglishDigits(String(value).trim());
  if (normalized === '') return null;

  const parsed = Number.parseFloat(normalized);
  return Number.isNaN(parsed) ? null : parsed;
}

export function formatBengaliNumber(value, decimals) {
  const formatted = decimals === undefined
    ? String(Number(value.toFixed(2)))
    : value.toFixed(decimals);
  return toBengaliDigits(formatted);
}

export function calculateGrade(mark) {
  return GRADING_SCALE.find(({ minimum }) => mark >= minimum) ?? GRADING_SCALE.at(-1);
}

export function calculateResult(subjects, marksBySubject) {
  const rows = subjects.map((subject) => {
    const entered = marksBySubject[subject] ?? {};
    const obtained = parseMark(entered.obtained) ?? 0;
    const enteredMaximum = parseMark(entered.maximum);
    const maximum = enteredMaximum ?? obtained;
    const grade = calculateGrade(obtained);

    return {
      subject,
      fullMarks: 100,
      maximum,
      obtained,
      grade: grade.grade,
      points: grade.points,
      passed: grade.grade !== 'F',
    };
  });

  const totalMarks = rows.reduce((total, row) => total + row.obtained, 0);
  const totalPoints = rows.reduce((total, row) => total + row.points, 0);
  const hasFailed = rows.some((row) => !row.passed);

  return {
    rows,
    totalMarks: Number(totalMarks.toFixed(2)),
    possibleMarks: rows.length * 100,
    averageMarks: totalMarks / rows.length,
    gpa: hasFailed ? 0 : totalPoints / rows.length,
    passed: !hasFailed,
  };
}
