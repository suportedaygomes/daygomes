import {
  gradeScaleHintsFromEvaluationRubric,
  parseGradeScaleMax,
  type EditalGradeScaleMax,
  type GradeScaleDisplayHints,
} from "@/lib/editais/grade-scale";
import {
  parseEvaluationRubric,
  resolveRubricFinalGradeMax,
  type EditalEvaluationRubric,
} from "@/lib/editais/evaluation-rubric";
import { createAdminClient } from "@/lib/supabase/admin";

function attachGradeScale(
  rubric: EditalEvaluationRubric | null,
  columnMax: unknown,
): EditalEvaluationRubric | null {
  if (!rubric) return null;
  return {
    ...rubric,
    finalGradeMax: resolveRubricFinalGradeMax(rubric, columnMax),
  };
}

async function loadEditalRubricRow(editalId: string) {
  const admin = createAdminClient();
  const { data: edital } = await admin
    .from("editais")
    .select("evaluation_rubric, grade_scale_max")
    .eq("id", editalId)
    .maybeSingle();

  if (!edital) return null;

  return {
    columnMax: edital.grade_scale_max,
    rubric: attachGradeScale(parseEvaluationRubric(edital.evaluation_rubric), edital.grade_scale_max),
  };
}

async function resolveEditalIdForSubmission(submissionId: string) {
  const admin = createAdminClient();
  const { data: submission } = await admin
    .from("phase_submissions")
    .select("phase_id")
    .eq("id", submissionId)
    .maybeSingle();

  if (!submission?.phase_id) return null;

  const { data: phase } = await admin
    .from("edital_phases")
    .select("cargo_id")
    .eq("id", submission.phase_id)
    .maybeSingle();

  if (!phase?.cargo_id) return null;

  const { data: cargo } = await admin
    .from("edital_cargos")
    .select("edital_id")
    .eq("id", phase.cargo_id)
    .maybeSingle();

  return cargo?.edital_id ?? null;
}

export async function loadEvaluationRubricForSubmission(
  submissionId: string,
): Promise<EditalEvaluationRubric | null> {
  const editalId = await resolveEditalIdForSubmission(submissionId);
  if (!editalId) return null;
  const row = await loadEditalRubricRow(editalId);
  return row?.rubric ?? null;
}

export async function loadGradeScaleForSubmission(
  submissionId: string,
): Promise<EditalGradeScaleMax> {
  const editalId = await resolveEditalIdForSubmission(submissionId);
  if (!editalId) return 1000;
  const row = await loadEditalRubricRow(editalId);
  if (!row) return 1000;
  return resolveRubricFinalGradeMax(row.rubric, row.columnMax);
}

export async function loadGradeScaleDisplayHintsForSubmission(
  submissionId: string,
): Promise<GradeScaleDisplayHints> {
  const editalId = await resolveEditalIdForSubmission(submissionId);
  if (!editalId) return {};
  const admin = createAdminClient();
  const { data: edital } = await admin
    .from("editais")
    .select("evaluation_rubric")
    .eq("id", editalId)
    .maybeSingle();

  return gradeScaleHintsFromEvaluationRubric(edital?.evaluation_rubric);
}

export async function loadGradeScaleForEdital(
  editalId: string,
): Promise<EditalGradeScaleMax> {
  const row = await loadEditalRubricRow(editalId);
  if (!row) return 1000;
  return resolveRubricFinalGradeMax(row.rubric, row.columnMax);
}

export async function loadEvaluationRubricForEdital(
  editalId: string,
): Promise<EditalEvaluationRubric | null> {
  const row = await loadEditalRubricRow(editalId);
  return row?.rubric ?? null;
}
