export const GRADE_SCALE_OPTIONS = [10, 100, 1000] as const;

export type EditalGradeScaleMax = (typeof GRADE_SCALE_OPTIONS)[number];

export function parseGradeScaleMax(value: unknown): EditalGradeScaleMax {
  const n = typeof value === "number" ? value : Number(value);
  if (n === 10 || n === 100 || n === 1000) return n;
  return 1000;
}

export function gradeScaleRangeLabel(max: EditalGradeScaleMax): string {
  return `0 a ${max.toLocaleString("pt-BR")}`;
}

export function gradeScaleFinalLabel(max: EditalGradeScaleMax): string {
  return `Nota final (${gradeScaleRangeLabel(max)})`;
}

export function formatDisplayGrade(
  grade: number | null | undefined,
  max: EditalGradeScaleMax,
): string {
  if (grade == null || !Number.isFinite(grade)) return "—";
  const maximumFractionDigits = max >= 100 ? 1 : 2;
  const formatted = grade.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  });
  return `${formatted} de ${max.toLocaleString("pt-BR")}`;
}

export function isGradeWithinScale(
  grade: number,
  max: EditalGradeScaleMax,
): boolean {
  return Number.isFinite(grade) && grade >= 0 && grade <= max;
}