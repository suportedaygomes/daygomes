"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/profile";
import {
  collectCreatePhaseClientKeys,
  normalizeCreateCargos,
} from "@/lib/editais/create-edital-phase-keys";
import {
  buildPhaseRubricIdMap,
  catalogHasConfiguredQuesitos,
  catalogPrimaryGradeScaleMax,
  remapCatalogDraftPhaseLinks,
  serializeRubricCatalog,
  validateRubricCatalogForPublish,
  type EditalEvaluationRubricCatalog,
} from "@/lib/editais/evaluation-rubric-catalog";
import { phasesForCreateCargo, validateCreateCargo } from "@/lib/editais/cargo-phases";
import { normalizeKiwifyMappingQuota } from "@/lib/editais/enrollment-quota";
import { parseSubmissionValidUntilInput } from "@/lib/editais/edital-submission-validity";
import { DEFAULT_SUBMISSION_PERIOD_DAYS } from "@/lib/editais/member-phase-deadline";
import type { ActivityKind } from "@/lib/editais/activity-kind";
import { sanitizePhaseDescriptionHtmlServer } from "@/lib/rich-text/sanitize-phase-description-server";
import type { CreateEditalInput, PhaseInput } from "@/lib/editais/types";
import { createClient } from "@/lib/supabase/server";

function prepareEvaluationRubricCatalog(
  catalog: EditalEvaluationRubricCatalog | null | undefined,
  phaseClientKeys: string[],
): { ok: true; value: EditalEvaluationRubricCatalog | null } | { ok: false; message: string } {
  if (!catalog || !catalogHasConfiguredQuesitos(catalog)) {
    return { ok: true, value: null };
  }
  const normalized = serializeRubricCatalog(catalog);
  const check = validateRubricCatalogForPublish(normalized, phaseClientKeys);
  if (!check.ok) return check;
  return { ok: true, value: normalized };
}

function requireAdmin(profile: Awaited<ReturnType<typeof getCurrentProfile>>["profile"]) {
  return profile && profile.role === "admin" && !profile.banned;
}

function validateCreateCargos(cargos: CreateEditalInput["cargos"]) {
  if (!cargos.length) {
    return { ok: false as const, message: "Adicione pelo menos um cargo." };
  }
  for (const cargo of cargos) {
    const check = validateCreateCargo(cargo);
    if (!check.ok) return check;
  }
  return { ok: true as const };
}

async function insertPhasesForCargo(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cargoId: string,
  activityKind: ActivityKind,
  phases: PhaseInput[],
  draftKeyToPhaseId: Map<string, string>,
) {
  for (const [phaseIndex, phase] of phases.entries()) {
    const { data: phaseRow, error: phaseError } = await supabase
      .from("edital_phases")
      .insert({
        cargo_id: cargoId,
        activity_kind: activityKind,
        phase_number: phaseIndex + 1,
        title: phase.title.trim(),
        description: sanitizePhaseDescriptionHtmlServer(phase.description.trim()),
        deadline_at: null,
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (phaseError || !phaseRow) {
      return { ok: false as const, message: "Não foi possível salvar os temas." };
    }
    if (phase.clientKey) {
      draftKeyToPhaseId.set(phase.clientKey, phaseRow.id);
    }
  }
  return { ok: true as const };
}

export async function createEdital(input: CreateEditalInput) {
  try {
    const { profile } = await getCurrentProfile();
    if (!requireAdmin(profile)) {
      return { ok: false, message: "Acesso negado." };
    }

    const title = input.title.trim();
    if (title.length < 3) {
      return { ok: false, message: "Informe o título do edital." };
    }

    const cargos = normalizeCreateCargos(input.cargos);

    const cargoCheck = validateCreateCargos(cargos);
    if (!cargoCheck.ok) {
      return { ok: false, message: cargoCheck.message };
    }

    const phaseClientKeys = collectCreatePhaseClientKeys(cargos);

    const rubricResult = prepareEvaluationRubricCatalog(
      input.evaluationRubricCatalog ?? null,
      phaseClientKeys,
    );
    if (!rubricResult.ok) {
      return { ok: false, message: rubricResult.message };
    }

    const gradeScaleMax = rubricResult.value
      ? catalogPrimaryGradeScaleMax(rubricResult.value)
      : 1000;

    const validUntilCheck = parseSubmissionValidUntilInput(input.submissionValidUntil);
    if (!validUntilCheck.ok) {
      return { ok: false, message: validUntilCheck.message };
    }
    const defaultCorrectionQuota = normalizeKiwifyMappingQuota(input.defaultCorrectionQuota);

    const supabase = await createClient();

    const { data: edital, error: editalError } = await supabase
      .from("editais")
      .insert({
        title,
        submission_period_days: DEFAULT_SUBMISSION_PERIOD_DAYS,
        submission_valid_until: validUntilCheck.value,
        default_correction_quota: defaultCorrectionQuota,
        evaluation_rubric: null,
        grade_scale_max: gradeScaleMax,
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (editalError || !edital) {
      console.error("[createEdital] insert edital", editalError);
      return { ok: false, message: "Não foi possível criar o edital." };
    }

    const draftKeyToPhaseId = new Map<string, string>();

    for (const [cargoIndex, cargo] of cargos.entries()) {
      const cargoName = cargo.name.trim().toUpperCase();

      const { data: cargoRow, error: cargoError } = await supabase
        .from("edital_cargos")
        .insert({
          edital_id: edital.id,
          name: cargoName,
          offers_dissertativa: cargo.offersDissertativa,
          offers_estudo_caso: cargo.offersEstudoCaso,
          sort_order: cargoIndex,
        })
        .select("id")
        .single();

      if (cargoError || !cargoRow) {
        console.error("[createEdital] insert cargo", cargoError);
        return { ok: false, message: "Não foi possível salvar os cargos." };
      }

      for (const block of phasesForCreateCargo(cargo)) {
        const phaseResult = await insertPhasesForCargo(
          supabase,
          cargoRow.id,
          block.activityKind,
          block.phases,
          draftKeyToPhaseId,
        );
        if (!phaseResult.ok) {
          return { ok: false, message: phaseResult.message };
        }
      }
    }

    if (rubricResult.value) {
      const remapped = remapCatalogDraftPhaseLinks(rubricResult.value, draftKeyToPhaseId);
      const evaluationRubric = serializeRubricCatalog(remapped);
      const linkMap = buildPhaseRubricIdMap(evaluationRubric);

      const { error: rubricUpdateError } = await supabase
        .from("editais")
        .update({
          evaluation_rubric: evaluationRubric,
          grade_scale_max: catalogPrimaryGradeScaleMax(evaluationRubric),
          updated_at: new Date().toISOString(),
        })
        .eq("id", edital.id);

      if (rubricUpdateError) {
        console.error("[createEdital] evaluation_rubric", rubricUpdateError);
        return { ok: false, message: "Edital criado, mas não foi possível salvar os critérios." };
      }

      for (const [, phaseId] of draftKeyToPhaseId) {
        const rubricId = linkMap.get(phaseId) ?? null;
        const { error: linkError } = await supabase
          .from("edital_phases")
          .update({ evaluation_rubric_id: rubricId })
          .eq("id", phaseId);

        if (linkError) {
          console.error("[createEdital] phase rubric link", phaseId, linkError);
          return {
            ok: false,
            message: "Edital criado, mas não foi possível vincular critérios aos temas.",
          };
        }
      }
    }

    revalidatePath("/painel/admin/editais");
    return { ok: true, message: "Edital criado com sucesso.", editalId: edital.id };
  } catch (error) {
    console.error("[createEdital] unexpected", error);
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: detail || "Erro inesperado ao criar o edital.",
    };
  }
}
