import "server-only";

import { parseGradeScaleMax, type EditalGradeScaleMax } from "@/lib/editais/grade-scale";
import {
  parseEvaluationRubric,
  type EditalEvaluationRubric,
} from "@/lib/editais/evaluation-rubric";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export async function updateEditalGradeScaleCore(
  admin: AdminClient,
  editalId: string,
  gradeScaleMax: EditalGradeScaleMax,
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const max = parseGradeScaleMax(gradeScaleMax);

  const { data: edital, error: loadError } = await admin
    .from("editais")
    .select("evaluation_rubric")
    .eq("id", editalId)
    .maybeSingle();

  if (loadError || !edital) {
    return { ok: false, message: "Edital não encontrado." };
  }

  let evaluationRubric: EditalEvaluationRubric | null = parseEvaluationRubric(
    edital.evaluation_rubric,
  );

  if (evaluationRubric) {
    evaluationRubric = { ...evaluationRubric, finalGradeMax: max };
  }

  const { error } = await admin
    .from("editais")
    .update({
      grade_scale_max: max,
      evaluation_rubric: evaluationRubric,
      updated_at: new Date().toISOString(),
    })
    .eq("id", editalId);

  if (error) {
    return { ok: false, message: "Não foi possível salvar a escala de notas." };
  }

  return { ok: true, message: "Escala da nota atualizada." };
}