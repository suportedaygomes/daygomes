import "server-only";

import type { ActivityKind } from "@/lib/editais/activity-kind";
import { validateEditCargo } from "@/lib/editais/cargo-phases";
import { parseSubmissionValidUntilInput } from "@/lib/editais/edital-submission-validity";
import { normalizeKiwifyMappingQuota } from "@/lib/editais/enrollment-quota";
import type { CargoEditInput, UpdateEditalInput } from "@/lib/editais/types";
import { syncMemberPhaseAccessForEdital } from "@/lib/editais/sync-member-phase-access";
import { sanitizePhaseDescriptionHtmlServer } from "@/lib/rich-text/sanitize-phase-description-server";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export type UpdateEditalResult = { ok: true; message: string } | { ok: false; message: string };

function validateEditCargos(cargos: CargoEditInput[]) {
  if (!cargos.length) {
    return { ok: false as const, message: "Adicione pelo menos um cargo." };
  }
  const names = new Set<string>();
  for (const cargo of cargos) {
    const cargoName = cargo.name.trim().toUpperCase();
    if (names.has(cargoName)) {
      return {
        ok: false as const,
        message: `Há mais de um cargo com o nome “${cargoName}”. Cada cargo precisa de um nome único no edital.`,
      };
    }
    names.add(cargoName);
    const check = validateEditCargo(cargo);
    if (!check.ok) return check;
  }
  return { ok: true as const };
}

const PHASE_NUMBER_RENUMBER_OFFSET = 10_000;

function mapDbErrorMessage(context: string, error: { code?: string; message?: string }) {
  console.error(`[updateEdital] ${context}`, error.code, error.message);
  if (error.code === "23505") {
    return "Conflito ao salvar os temas (número duplicado). Aguarde o salvamento terminar e clique em Salvar apenas uma vez. Se persistir, atualize a página e tente de novo.";
  }
  if (error.code === "42703" || error.code === "PGRST204") {
    return "Banco desatualizado: falta uma coluna esperada. Rode as migrations do Supabase.";
  }
  if (error.message) {
    return `Não foi possível salvar (${context}): ${error.message}`;
  }
  return "Não foi possível salvar o edital.";
}

function safeSanitizeDescription(raw: string) {
  return sanitizePhaseDescriptionHtmlServer(raw);
}

async function phaseIdsWithSubmissions(
  admin: AdminClient,
  phaseIds: string[],
): Promise<Set<string>> {
  if (!phaseIds.length) return new Set();

  const blocked = new Set<string>();
  const chunkSize = 200;
  for (let offset = 0; offset < phaseIds.length; offset += chunkSize) {
    const chunk = phaseIds.slice(offset, offset + chunkSize);
    const { data, error } = await admin
      .from("phase_submissions")
      .select("phase_id")
      .in("phase_id", chunk);

    if (error) {
      console.error("[updateEdital] submissions check", error.message);
      continue;
    }

    for (const row of data ?? []) {
      if (row.phase_id) blocked.add(row.phase_id);
    }
  }

  return blocked;
}

export async function updateEditalCore(
  admin: AdminClient,
  input: UpdateEditalInput,
): Promise<UpdateEditalResult> {
  try {
  const title = input.title.trim();
  if (title.length < 3) {
    return { ok: false, message: "Informe o título do edital." };
  }

  const cargoCheck = validateEditCargos(input.cargos);
  if (!cargoCheck.ok) {
    return { ok: false, message: cargoCheck.message };
  }

  const { data: edital } = await admin
    .from("editais")
    .select("id")
    .eq("id", input.editalId)
    .maybeSingle();

  if (!edital) {
    return { ok: false, message: "Edital não encontrado." };
  }

  const validUntilCheck = parseSubmissionValidUntilInput(input.submissionValidUntil);
  if (!validUntilCheck.ok) {
    return { ok: false, message: validUntilCheck.message };
  }
  const defaultCorrectionQuota = normalizeKiwifyMappingQuota(input.defaultCorrectionQuota);

  const { error: titleError } = await admin
    .from("editais")
    .update({
      title,
      submission_valid_until: validUntilCheck.value,
      default_correction_quota: defaultCorrectionQuota,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.editalId);

  if (titleError) {
    return { ok: false, message: mapDbErrorMessage("edital", titleError) };
  }

  const { data: existingCargos } = await admin
    .from("edital_cargos")
    .select("id")
    .eq("edital_id", input.editalId);

  const keptCargoIds = new Set(
    input.cargos.map((cargo) => cargo.id).filter((id): id is string => Boolean(id)),
  );

  const cargoIdsToRemove = (existingCargos ?? [])
    .map((row) => row.id)
    .filter((id) => !keptCargoIds.has(id));

  if (cargoIdsToRemove.length) {
    const { data: phasesToRemove } = await admin
      .from("edital_phases")
      .select("id, cargo_id")
      .in("cargo_id", cargoIdsToRemove);

    const phaseIdsRemoving = (phasesToRemove ?? []).map((p) => p.id);
    const blockedPhaseIds = await phaseIdsWithSubmissions(admin, phaseIdsRemoving);

    if (blockedPhaseIds.size > 0) {
      return {
        ok: false,
        message: "Não é possível remover um cargo que já recebeu envios.",
      };
    }
  }

  for (const row of existingCargos ?? []) {
    if (keptCargoIds.has(row.id)) continue;

    const { error: deleteCargoError } = await admin.from("edital_cargos").delete().eq("id", row.id);

    if (deleteCargoError) {
      return { ok: false, message: mapDbErrorMessage("remover cargo", deleteCargoError) };
    }
  }

  for (const [cargoIndex, cargo] of input.cargos.entries()) {
    const cargoName = cargo.name.trim().toUpperCase();
    let cargoId = cargo.id?.trim() || undefined;

    if (cargoId) {
      const { data: updatedCargo, error: cargoUpdateError } = await admin
        .from("edital_cargos")
        .update({
          name: cargoName,
          offers_dissertativa: cargo.offersDissertativa,
          offers_estudo_caso: cargo.offersEstudoCaso,
          sort_order: cargoIndex,
        })
        .eq("id", cargoId)
        .eq("edital_id", input.editalId)
        .select("id")
        .maybeSingle();

      if (cargoUpdateError) {
        return { ok: false, message: mapDbErrorMessage("cargo", cargoUpdateError) };
      }
      if (!updatedCargo) {
        cargoId = undefined;
      }
    }

    if (!cargoId) {
      const { data: cargoRow, error: cargoInsertError } = await admin
        .from("edital_cargos")
        .insert({
          edital_id: input.editalId,
          name: cargoName,
          offers_dissertativa: cargo.offersDissertativa,
          offers_estudo_caso: cargo.offersEstudoCaso,
          sort_order: cargoIndex,
        })
        .select("id")
        .single();

      if (cargoInsertError || !cargoRow) {
        const message = cargoInsertError
          ? mapDbErrorMessage("novo cargo", cargoInsertError)
          : "Não foi possível adicionar o cargo (nenhum registro retornado).";
        return { ok: false, message };
      }
      cargoId = cargoRow.id;
    }

    const resolvedCargoId = cargoId;
    if (!resolvedCargoId) {
      return { ok: false, message: "Não foi possível identificar o cargo ao salvar os temas." };
    }

    const { data: existingPhases } = await admin
      .from("edital_phases")
      .select("id")
      .eq("cargo_id", resolvedCargoId);

    const keptPhaseIds = new Set(
      cargo.phases.map((phase) => phase.id).filter((id): id is string => Boolean(id)),
    );

    const phaseIdsToDelete = (existingPhases ?? [])
      .map((phaseRow) => phaseRow.id)
      .filter((id) => !keptPhaseIds.has(id));

    if (phaseIdsToDelete.length) {
      const blockedPhaseIds = await phaseIdsWithSubmissions(admin, phaseIdsToDelete);
      if (blockedPhaseIds.size > 0) {
        return {
          ok: false,
          message: "Não é possível remover um tema que já recebeu envios.",
        };
      }

      const { error: deletePhasesError } = await admin
        .from("edital_phases")
        .delete()
        .in("id", phaseIdsToDelete);

      if (deletePhasesError) {
        return { ok: false, message: mapDbErrorMessage("remover temas", deletePhasesError) };
      }
    }

    const phasesByKind = new Map<ActivityKind, CargoEditInput["phases"]>();
    for (const phase of cargo.phases) {
      const list = phasesByKind.get(phase.activityKind) ?? [];
      list.push(phase);
      phasesByKind.set(phase.activityKind, list);
    }

    for (const [activityKind, kindPhases] of phasesByKind) {
      const { data: dbKindPhases, error: listPhasesError } = await admin
        .from("edital_phases")
        .select("id")
        .eq("cargo_id", resolvedCargoId)
        .eq("activity_kind", activityKind)
        .order("phase_number", { ascending: true })
        .order("id", { ascending: true });

      if (listPhasesError) {
        return { ok: false, message: mapDbErrorMessage("tema (listagem)", listPhasesError) };
      }

      const tempRenumberResults = await Promise.all(
        (dbKindPhases ?? []).map((row, tempIndex) =>
          admin
            .from("edital_phases")
            .update({
              phase_number: PHASE_NUMBER_RENUMBER_OFFSET + tempIndex + 1,
              updated_at: new Date().toISOString(),
            })
            .eq("id", row.id)
            .eq("cargo_id", resolvedCargoId),
        ),
      );

      for (const { error: tempError } of tempRenumberResults) {
        if (tempError) {
          return { ok: false, message: mapDbErrorMessage("tema (preparo)", tempError) };
        }
      }

      const inserts: Array<{
        cargo_id: string;
        activity_kind: ActivityKind;
        phase_number: number;
        title: string;
        description: string;
        updated_at: string;
        deadline_at: null;
      }> = [];

      const updateTasks: Promise<{ error: { message?: string; code?: string } | null }>[] = [];

      for (const [phaseIndex, phase] of kindPhases.entries()) {
        const phaseTitle = phase.title.trim();
        const phasePayload = {
          cargo_id: resolvedCargoId,
          activity_kind: activityKind,
          phase_number: phaseIndex + 1,
          title: phaseTitle,
          description: safeSanitizeDescription(phase.description),
          updated_at: new Date().toISOString(),
        };

        if (phase.id) {
          updateTasks.push(
            Promise.resolve(
              admin
                .from("edital_phases")
                .update(phasePayload)
                .eq("id", phase.id)
                .eq("cargo_id", resolvedCargoId),
            ).then((result) => ({ error: result.error })),
          );
          continue;
        }

        inserts.push({ ...phasePayload, deadline_at: null });
      }

      if (updateTasks.length) {
        const updateResults = await Promise.all(updateTasks);
        for (const { error: phaseUpdateError } of updateResults) {
          if (phaseUpdateError) {
            return { ok: false, message: mapDbErrorMessage("tema", phaseUpdateError) };
          }
        }
      }

      if (inserts.length) {
        const { error: phaseInsertError } = await admin.from("edital_phases").insert(inserts);
        if (phaseInsertError) {
          return { ok: false, message: mapDbErrorMessage("tema novo", phaseInsertError) };
        }
      }
    }
  }

  await syncMemberPhaseAccessForEdital(admin, input.editalId);

  return { ok: true, message: "Edital atualizado com sucesso." };
  } catch (error) {
    console.error("[updateEdital] unexpected", error);
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, message: detail || "Erro inesperado ao salvar o edital." };
  }
}
