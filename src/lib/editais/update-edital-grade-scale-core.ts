import "server-only";

import { parseGradeScaleMax, type EditalGradeScaleMax } from "@/lib/editais/grade-scale";
import {
  parseEditalEvaluationRubricCatalog,
  serializeRubricCatalog,
} from "@/lib/editais/evaluation-rubric-catalog";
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
    .select("evaluation_rubric, grade_scale_max")
    .eq("id", editalId)
    .maybeSingle();

  if (loadError || !edital) {
    return { ok: false, message: "Edital não encontrado." };
  }

  const catalog = parseEditalEvaluationRubricCatalog(
    edital.evaluation_rubric,
    parseGradeScaleMax(edital.grade_scale_max),
  );

  let evaluationRubricPayload: unknown = edital.evaluation_rubric;

  if (catalog) {
    const updated = serializeRubricCatalog({
      ...catalog,
      rubrics: catalog.rubrics.map((entry) => ({
        ...entry,
        rubric: { ...entry.rubric, finalGradeMax: max },
      })),
    });
    evaluationRubricPayload = updated;
  }

  const { error } = await admin
    .from("editais")
    .update({
      grade_scale_max: max,
      evaluation_rubric: evaluationRubricPayload,
      updated_at: new Date().toISOString(),
    })
    .eq("id", editalId);

  if (error) {
    return { ok: false, message: "Não foi possível salvar a escala de notas." };
  }

  return { ok: true, message: "Escala da nota atualizada." };
}