import "server-only";

import { parseGradeScaleMax } from "@/lib/editais/grade-scale";
import {
  validateEvaluationRubric,
  type EditalEvaluationRubric,
} from "@/lib/editais/evaluation-rubric";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

function normalizeRubricCodes(rubric: EditalEvaluationRubric): EditalEvaluationRubric {
  return {
    ...rubric,
    finalGradeMax: parseGradeScaleMax(rubric.finalGradeMax),
    quesitos: rubric.quesitos.map((q) => ({
      ...q,
      code: q.code.trim().toUpperCase(),
    })),
  };
}

export async function updateEditalEvaluationRubricCore(
  admin: AdminClient,
  editalId: string,
  rubric: EditalEvaluationRubric,
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const normalized = normalizeRubricCodes(rubric);
  const check = validateEvaluationRubric(normalized);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  const gradeScaleMax = parseGradeScaleMax(normalized.finalGradeMax);

  const { error } = await admin
    .from("editais")
    .update({
      evaluation_rubric: { ...normalized, finalGradeMax: gradeScaleMax },
      grade_scale_max: gradeScaleMax,
      updated_at: new Date().toISOString(),
    })
    .eq("id", editalId);

  if (error) {
    return { ok: false, message: "Não foi possível salvar os quesitos." };
  }

  return { ok: true, message: "Quesitos avaliativos salvos." };
}
