import "server-only";

import {
  countEnrollmentCorrectionQuotaUsed,
  normalizeAdminEnrollmentQuota,
} from "@/lib/editais/enrollment-quota";
import { enrollMemberInEditalCore } from "@/lib/editais/enroll-member-in-edital";
import { syncMemberPhaseAccessForEnrollment } from "@/lib/editais/sync-member-phase-access";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export type TransferMemberEnrollmentInput = {
  memberId: string;
  sourceEnrollmentId: string;
  targetEditalId: string;
  correctionQuota: number;
};

export type TransferMemberEnrollmentResult =
  | {
      ok: true;
      message: string;
      newEnrollmentId: string;
      previousEnrollmentRemoved: boolean;
    }
  | { ok: false; message: string };

export async function transferMemberEnrollmentCore(
  admin: AdminClient,
  input: TransferMemberEnrollmentInput,
): Promise<TransferMemberEnrollmentResult> {
  const memberId = input.memberId?.trim();
  const sourceEnrollmentId = input.sourceEnrollmentId?.trim();
  const targetEditalId = input.targetEditalId?.trim();

  if (!memberId || !sourceEnrollmentId || !targetEditalId) {
    return { ok: false, message: "Dados inválidos para trocar a mentoria." };
  }

  const { data: source, error: sourceError } = await admin
    .from("member_edital_enrollments")
    .select("id, member_id, edital_id, hidden_from_member")
    .eq("id", sourceEnrollmentId)
    .maybeSingle();

  if (sourceError || !source) {
    return { ok: false, message: "Inscrição atual não encontrada." };
  }

  if (source.member_id !== memberId) {
    return { ok: false, message: "Inscrição não pertence a este membro." };
  }

  if (source.hidden_from_member) {
    return {
      ok: false,
      message: "Esta inscrição já foi encerrada na área do aluno. Troque a partir da mentoria ativa.",
    };
  }

  if (source.edital_id === targetEditalId) {
    return { ok: false, message: "Selecione uma mentoria diferente da atual." };
  }

  const { data: existingTarget } = await admin
    .from("member_edital_enrollments")
    .select("id, hidden_from_member")
    .eq("member_id", memberId)
    .eq("edital_id", targetEditalId)
    .maybeSingle();

  if (existingTarget && !existingTarget.hidden_from_member) {
    return {
      ok: false,
      message: "O aluno já está na mentoria escolhida. Ajuste a cota ou escolha outro edital.",
    };
  }

  const correctionQuota = normalizeAdminEnrollmentQuota(input.correctionQuota);

  let newEnrollmentId: string | undefined;
  let enrollMessage = "";

  if (existingTarget?.hidden_from_member) {
    const usedOnHiddenTarget = await countEnrollmentCorrectionQuotaUsed(existingTarget.id);
    if (usedOnHiddenTarget === 0) {
      const { error: cleanupError } = await admin
        .from("member_edital_enrollments")
        .delete()
        .eq("id", existingTarget.id);

      if (cleanupError) {
        console.error("[transferMemberEnrollment] cleanup hidden target", cleanupError.message);
        return {
          ok: false,
          message: "Não foi possível preparar a nova mentoria. Tente novamente.",
        };
      }
    } else {
      const { error: reactivateError } = await admin
        .from("member_edital_enrollments")
        .update({
          hidden_from_member: false,
          correction_quota: correctionQuota,
        })
        .eq("id", existingTarget.id);

      if (reactivateError) {
        return {
          ok: false,
          message: "Não foi possível reativar o acesso à mentoria escolhida.",
        };
      }

      await syncMemberPhaseAccessForEnrollment(admin, existingTarget.id);
      newEnrollmentId = existingTarget.id;
      enrollMessage = `Acesso reativado na mentoria com cota total de ${correctionQuota} correção(ões).`;
    }
  }

  if (!newEnrollmentId) {
    const enrollResult = await enrollMemberInEditalCore(admin, {
      memberId,
      editalId: targetEditalId,
      correctionQuota,
    });

    if (!enrollResult.ok) {
      return enrollResult;
    }

    enrollMessage = enrollResult.message;

    const { data: newEnrollment } = await admin
      .from("member_edital_enrollments")
      .select("id")
      .eq("member_id", memberId)
      .eq("edital_id", targetEditalId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!newEnrollment) {
      return { ok: false, message: "Não foi possível confirmar a nova inscrição." };
    }
    newEnrollmentId = newEnrollment.id;
  }

  const usedOnSource = await countEnrollmentCorrectionQuotaUsed(sourceEnrollmentId);
  let previousEnrollmentRemoved = false;

  if (usedOnSource === 0) {
    const { error: deleteError } = await admin
      .from("member_edital_enrollments")
      .delete()
      .eq("id", sourceEnrollmentId);

    if (deleteError) {
      console.error("[transferMemberEnrollment] delete source", deleteError.message);
      await admin
        .from("member_edital_enrollments")
        .update({ hidden_from_member: true })
        .eq("id", sourceEnrollmentId);
    } else {
      previousEnrollmentRemoved = true;
    }
  } else {
    const { error: hideError } = await admin
      .from("member_edital_enrollments")
      .update({ hidden_from_member: true })
      .eq("id", sourceEnrollmentId);

    if (hideError) {
      console.error("[transferMemberEnrollment] hide source", hideError.message);
      return {
        ok: false,
        message:
          "Nova mentoria vinculada, mas não foi possível encerrar o acesso à anterior. Contate o suporte.",
      };
    }
  }

  let message =
    enrollMessage === "Membro já estava na mentoria. A cota de correções foi atualizada."
      ? `Acesso transferido. Cota na nova mentoria: ${correctionQuota} correção(ões).`
      : enrollMessage?.startsWith("Acesso reativado")
        ? enrollMessage
        : `Acesso transferido para a nova mentoria com ${correctionQuota} correção(ões) no plano.`;

  if (usedOnSource > 0) {
    message +=
      " A mentoria anterior some da área do aluno, mas os envios antigos permanecem para a equipe.";
  }

  if (!newEnrollmentId) {
    return { ok: false, message: "Não foi possível confirmar a nova inscrição." };
  }

  return {
    ok: true,
    message,
    newEnrollmentId,
    previousEnrollmentRemoved,
  };
}