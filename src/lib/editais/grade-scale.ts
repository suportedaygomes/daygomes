export const GRADE_SCALE_OPTIONS = [10, 100, 1000] as const;

export type EditalGradeScaleMax = (typeof GRADE_SCALE_OPTIONS)[number];

export type GradeScaleDisplayHints = {
  finalGradeMax?: EditalGradeScaleMax;
  minApprovalScore?: number | null;
};

export function parseGradeScaleMax(value: unknown): EditalGradeScaleMax {
  const n = typeof value === "number" ? value : Number(value);
  if (n === 10 || n === 100 || n === 1000) return n;
  return 1000;
}

/** Evita "1.000" no pt-BR para o teto da escala (confunde com decimal). */
export function formatGradeScaleMax(max: EditalGradeScaleMax): string {
  return max.toLocaleString("pt-BR", { useGrouping: false });
}

export function gradeScaleRangeLabel(max: EditalGradeScaleMax): string {
  return `0 a ${formatGradeScaleMax(max)}`;
}

export function gradeScaleFinalLabel(max: EditalGradeScaleMax): string {
  return `Nota final (${gradeScaleRangeLabel(max)})`;
}

export function gradeScaleHintsFromEvaluationRubric(
  evaluationRubric: unknown,
): GradeScaleDisplayHints {
  if (!evaluationRubric || typeof evaluationRubric !== "object") {
    return {};
  }
  const row = evaluationRubric as Record<string, unknown>;
  const hints: GradeScaleDisplayHints = {};

  if (row.finalGradeMax !== undefined && row.finalGradeMax !== null) {
    const parsed = parseGradeScaleMax(row.finalGradeMax);
    if (parsed !== 1000) {
      hints.finalGradeMax = parsed;
    }
  }

  if (row.minApprovalScore !== undefined && row.minApprovalScore !== null) {
    const min = Number(row.minApprovalScore);
    if (Number.isFinite(min)) {
      hints.minApprovalScore = min;
    }
  }

  return hints;
}

/** Infere escala legada quando o edital ainda está com default 1000 no banco. */
export function inferLegacyGradeScaleMaxFromGrade(
  grade: number | null | undefined,
): EditalGradeScaleMax {
  if (grade == null || !Number.isFinite(grade)) return 1000;
  if (grade > 100) return 1000;
  if (grade > 10) return 100;
  return 10;
}

export function resolveDisplayGradeScaleMax(
  grade: number | null | undefined,
  configuredMax: EditalGradeScaleMax,
  hints?: GradeScaleDisplayHints,
): EditalGradeScaleMax {
  if (hints?.finalGradeMax != null) {
    return parseGradeScaleMax(hints.finalGradeMax);
  }

  const configured = parseGradeScaleMax(configuredMax);
  if (configured !== 1000) {
    return configured;
  }

  if (hints?.minApprovalScore != null && Number.isFinite(hints.minApprovalScore)) {
    const min = hints.minApprovalScore;
    if (min <= 10) return 10;
    if (min <= 100) return 100;
  }

  return inferLegacyGradeScaleMaxFromGrade(grade);
}

export function formatDisplayGrade(
  grade: number | null | undefined,
  configuredMax: EditalGradeScaleMax,
  hints?: GradeScaleDisplayHints,
): string {
  if (grade == null || !Number.isFinite(grade)) return "—";

  const displayMax = resolveDisplayGradeScaleMax(grade, configuredMax, hints);
  const maximumFractionDigits = displayMax >= 100 ? 1 : 2;
  const formatted = grade.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  });
  return `${formatted} de ${formatGradeScaleMax(displayMax)}`;
}

export function isGradeWithinScale(
  grade: number,
  max: EditalGradeScaleMax,
): boolean {
  return Number.isFinite(grade) && grade >= 0 && grade <= max;
}