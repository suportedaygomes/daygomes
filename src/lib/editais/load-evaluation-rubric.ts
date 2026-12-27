import {
  gradeScaleHintsFromEvaluationRubric,
  parseGradeScaleMax,
  type EditalGradeScaleMax,
  type GradeScaleDisplayHints,
} from "@/lib/editais/grade-scale";
import {
  parseEditalEvaluationRubricCatalog,
  resolveRubricForPhase,
} from "@/lib/editais/evaluation-rubric-catalog";
import {
  resolveRubricFinalGradeMax,
  type EditalEvaluationRubric,
} from "@/lib/editais/evaluation-rubric";
import { createAdminClient } from "@/lib/supabase/admin";

async function loadEditalRubricContext(editalId: string, phaseId?: string) {
  const admin = createAdminClient();
  const { data: edital } = await admin
    .from("editais")
    .select("evaluation_rubric, grade_scale_max")
    .eq("id", editalId)
    .maybeSingle();

  if (!edital) return null;

  const catalog = parseEditalEvaluationRubricCatalog(
    edital.evaluation_rubric,
    parseGradeScaleMax(edital.grade_scale_max),
  );

  let phaseRubricId: string | null = null;
  if (phaseId) {
    const { data: phase } = await admin
      .from("edital_phases")
      .select("evaluation_rubric_id")
      .eq("id", phaseId)
      .maybeSingle();
    phaseRubricId = phase?.evaluation_rubric_id ?? null;
  }

  const rubric =
    phaseId && catalog
      ? resolveRubricForPhase(
          catalog,
          phaseId,
          phaseRubricId,
          edital.grade_scale_max,
        )
      : catalog?.rubrics.length === 1 && catalog.rubrics[0]!.linkedPhaseIds.length === 0
        ? {
            ...catalog.rubrics[0]!.rubric,
            finalGradeMax: resolveRubricFinalGradeMax(
              catalog.rubrics[0]!.rubric,
              edital.grade_scale_max,
            ),
          }
        : null;

  return {
    columnMax: edital.grade_scale_max,
    catalog,
    rubric,
    rawRubric: edital.evaluation_rubric,
  };
}

async function resolveEditalIdAndPhaseIdForSubmission(submissionId: string) {
  const admin = createAdminClient();
  const { data: submission } = await admin
    .from("phase_submissions")
    .select("phase_id")
    .eq("id", submissionId)
    .maybeSingle();

  if (!submission?.phase_id) return null;

  const phaseId = submission.phase_id;

  const { data: phase } = await admin
    .from("edital_phases")
    .select("cargo_id")
    .eq("id", phaseId)
    .maybeSingle();

  if (!phase?.cargo_id) return null;

  const { data: cargo } = await admin
    .from("edital_cargos")
    .select("edital_id")
    .eq("id", phase.cargo_id)
    .maybeSingle();

  const editalId = cargo?.edital_id;
  if (!editalId) return null;

  return { editalId, phaseId };
}

export async function loadEvaluationRubricForSubmission(
  submissionId: string,
): Promise<EditalEvaluationRubric | null> {
  const resolved = await resolveEditalIdAndPhaseIdForSubmission(submissionId);
  if (!resolved) return null;
  const ctx = await loadEditalRubricContext(resolved.editalId, resolved.phaseId);
  return ctx?.rubric ?? null;
}

export async function loadGradeScaleForSubmission(
  submissionId: string,
): Promise<EditalGradeScaleMax> {
  const rubric = await loadEvaluationRubricForSubmission(submissionId);
  if (rubric) return resolveRubricFinalGradeMax(rubric, rubric.finalGradeMax);
  const resolved = await resolveEditalIdAndPhaseIdForSubmission(submissionId);
  if (!resolved) return 1000;
  const ctx = await loadEditalRubricContext(resolved.editalId);
  if (!ctx) return 1000;
  return parseGradeScaleMax(ctx.columnMax);
}

export async function loadGradeScaleDisplayHintsForSubmission(
  submissionId: string,
): Promise<GradeScaleDisplayHints> {
  const rubric = await loadEvaluationRubricForSubmission(submissionId);
  if (rubric) {
    return gradeScaleHintsFromEvaluationRubric(rubric);
  }
  const resolved = await resolveEditalIdAndPhaseIdForSubmission(submissionId);
  if (!resolved) return {};
  const ctx = await loadEditalRubricContext(resolved.editalId);
  return gradeScaleHintsFromEvaluationRubric(ctx?.rawRubric);
}

export async function loadGradeScaleForEdital(
  editalId: string,
): Promise<EditalGradeScaleMax> {
  const ctx = await loadEditalRubricContext(editalId);
  if (!ctx) return 1000;
  return parseGradeScaleMax(ctx.columnMax);
}

export async function loadEvaluationRubricForEdital(
  editalId: string,
): Promise<EditalEvaluationRubric | null> {
  const ctx = await loadEditalRubricContext(editalId);
  return ctx?.rubric ?? null;
}