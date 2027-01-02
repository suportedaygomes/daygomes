import type { SupabaseClient } from "@supabase/supabase-js";

type SubmissionRow = {
  enrollment_id: string;
  phase_id: string;
  member_id: string;
  storage_path: string;
  preview_storage_path: string | null;
  original_filename: string;
  mime_type: string;
  file_size: number;
  status: "enviado";
  submitted_at: string;
  assigned_corrector_id: null;
};

type DbError = { code?: string; message?: string };

export function mapPhaseSubmissionPersistError(error: DbError): string {
  if (error.code === "23505") {
    return "Você já enviou este tema. Atualize a página e confira o status.";
  }
  if (error.code === "23514") {
    return "O arquivo processado ficou vazio. Envie outra foto ou PDF.";
  }
  if (error.code === "42501") {
    return "Permissão negada ao salvar o envio. Atualize a página e tente de novo.";
  }
  if (error.message) {
    console.error("[persistPhaseSubmission]", error.code, error.message);
  }
  return "Não foi possível registrar o envio.";
}

export async function insertPhaseSubmission(
  admin: SupabaseClient,
  memberClient: SupabaseClient,
  payload: SubmissionRow,
): Promise<{ ok: true } | { ok: false; error: DbError }> {
  const adminResult = await admin.from("phase_submissions").insert(payload);

  if (!adminResult.error) {
    return { ok: true };
  }

  console.error("[persistPhaseSubmission] admin insert", adminResult.error.code, adminResult.error.message);

  const memberResult = await memberClient.from("phase_submissions").insert(payload);
  if (!memberResult.error) {
    return { ok: true };
  }

  console.error(
    "[persistPhaseSubmission] member insert",
    memberResult.error.code,
    memberResult.error.message,
  );

  return {
    ok: false,
    error: memberResult.error ?? adminResult.error,
  };
}