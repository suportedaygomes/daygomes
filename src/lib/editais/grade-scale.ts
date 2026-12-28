export const GRADE_SCALE_PRESETS = [10, 100, 1000] as const;

/** @deprecated Use GRADE_SCALE_PRESETS */
export const GRADE_SCALE_OPTIONS = GRADE_SCALE_PRESETS;

export const MIN_GRADE_SCALE_MAX = 1;
export const MAX_GRADE_SCALE_MAX = 1000;

/** Nota final máxima do edital (1–1000; atalhos comuns: 10, 100, 1000). */
export type EditalGradeScaleMax = number;

export type GradeScaleDisplayHints = {
  finalGradeMax?: EditalGradeScaleMax;
  minApprovalScore?: number | null;
};

export function isGradeScalePreset(value: number): value is (typeof GRADE_SCALE_PRESETS)[number] {
  return (GRADE_SCALE_PRESETS as readonly number[]).includes(value);
}

export function parseGradeScaleMax(value: unknown): EditalGradeScaleMax {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return MAX_GRADE_SCALE_MAX;
  return Math.min(MAX_GRADE_SCALE_MAX, Math.max(MIN_GRADE_SCALE_MAX, Math.round(n)));
}

/** Evita "1.000" no pt-BR para o teto da escala (confunde com decimal). */
export function formatGradeScaleMax(max: EditalGradeScaleMax): string {
  return parseGradeScaleMax(max).toLocaleString("pt-BR", { useGrouping: false });
}

export function gradeScaleRangeLabel(max: EditalGradeScaleMax): string {
  return `0 a ${formatGradeScaleMax(max)}`;
}

export function gradeScaleFinalLabel(max: EditalGradeScaleMax): string {
  return `Nota final (${gradeScaleRangeLabel(max)})`;
}

function isRubricCatalogShape(value: Record<string, unknown>): boolean {
  return value.version === 2 && Array.isArray(value.rubrics);
}

export function gradeScaleHintsFromEvaluationRubric(
  evaluationRubric: unknown,
  depth = 0,
): GradeScaleDisplayHints {
  if (!evaluationRubric || typeof evaluationRubric !== "object" || depth > 4) {
    return {};
  }
  const row = evaluationRubric as Record<string, unknown>;
  const rubrics = row.rubrics;
  if (isRubricCatalogShape(row) && Array.isArray(rubrics) && rubrics.length > 0) {
    for (const item of rubrics) {
      if (!item || typeof item !== "object") continue;
      const entry = item as { rubric?: unknown };
      if (!entry.rubric || typeof entry.rubric !== "object") continue;
      const inner = entry.rubric as Record<string, unknown>;
      if (isRubricCatalogShape(inner)) continue;
      return gradeScaleHintsFromEvaluationRubric(inner, depth + 1);
    }
    return {};
  }
  const hints: GradeScaleDisplayHints = {};

  if (row.finalGradeMax !== undefined && row.finalGradeMax !== null) {
    const parsed = parseGradeScaleMax(row.finalGradeMax);
    if (parsed !== MAX_GRADE_SCALE_MAX || !isGradeScalePreset(parsed)) {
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
  if (grade == null || !Number.isFinite(grade)) return MAX_GRADE_SCALE_MAX;
  if (grade > 100) return MAX_GRADE_SCALE_MAX;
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
  if (configured !== MAX_GRADE_SCALE_MAX || !isGradeScalePreset(configured)) {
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
  const ceiling = parseGradeScaleMax(max);
  return Number.isFinite(grade) && grade >= 0 && grade <= ceiling;
}