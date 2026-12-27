import "server-only";

import {
  buildPhaseRubricIdMap,
  catalogPrimaryGradeScaleMax,
  serializeRubricCatalog,
  validateRubricCatalogForPublish,
  type EditalEvaluationRubricCatalog,
} from "@/lib/editais/evaluation-rubric-catalog";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

async function listEditalPhaseIds(admin: AdminClient, editalId: string): Promise<string[]> {
  const { data: cargos } = await admin
    .from("edital_cargos")
    .select("id")
    .eq("edital_id", editalId);

  const cargoIds = (cargos ?? []).map((c) => c.id);
  if (!cargoIds.length) return [];

  const { data: phases } = await admin
    .from("edital_phases")
    .select("id")
    .in("cargo_id", cargoIds);

  return (phases ?? []).map((p) => p.id);
}

export async function updateEditalEvaluationRubricCatalogCore(
  admin: AdminClient,
  editalId: string,
  catalog: EditalEvaluationRubricCatalog,
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const normalized = serializeRubricCatalog(catalog);
  const phaseIds = await listEditalPhaseIds(admin, editalId);

  const check = validateRubricCatalogForPublish(normalized, phaseIds);
  if (!check.ok) {
    return { ok: false, message: check.message };
  }

  const gradeScaleMax = catalogPrimaryGradeScaleMax(normalized);
  const linkMap = buildPhaseRubricIdMap(normalized);

  const { error } = await admin
    .from("editais")
    .update({
      evaluation_rubric: normalized,
      grade_scale_max: gradeScaleMax,
      updated_at: new Date().toISOString(),
    })
    .eq("id", editalId);

  if (error) {
    return { ok: false, message: "Não foi possível salvar os quesitos." };
  }

  for (const phaseId of phaseIds) {
    const rubricId = linkMap.get(phaseId) ?? null;
    const { error: phaseError } = await admin
      .from("edital_phases")
      .update({ evaluation_rubric_id: rubricId })
      .eq("id", phaseId);

    if (phaseError) {
      console.error("[updateEditalEvaluationRubricCatalog] phase", phaseId, phaseError);
      return { ok: false, message: "Não foi possível vincular os critérios aos temas." };
    }
  }

  return { ok: true, message: "Critérios avaliativos publicados." };
}