import type { SupabaseClient } from "@supabase/supabase-js";

export const MEMBER_ENROLLMENT_PANEL_SELECT =
  "id, edital_id, correction_quota, created_at, editais(title, submission_period_days, submission_valid_until, grade_scale_max, evaluation_rubric)";

export const MEMBER_ENROLLMENT_PANEL_SELECT_WITH_VISIBILITY =
  "id, edital_id, correction_quota, created_at, hidden_from_member, editais(title, submission_period_days, submission_valid_until, grade_scale_max, evaluation_rubric)";

export const MEMBER_ENROLLMENT_DASHBOARD_SELECT =
  "id, edital_id, created_at, editais(title, submission_period_days, submission_valid_until, grade_scale_max, evaluation_rubric)";

export const MEMBER_ENROLLMENT_DASHBOARD_SELECT_WITH_VISIBILITY =
  "id, edital_id, created_at, hidden_from_member, editais(title, submission_period_days, submission_valid_until, grade_scale_max, evaluation_rubric)";

type EnrollmentRow = Record<string, unknown>;

function isHiddenFromMemberColumnError(message: string, code?: string) {
  if (code === "42703" || code === "PGRST204") return true;
  return /hidden_from_member|column.*does not exist|schema cache/i.test(message);
}

function filterVisibleEnrollments(rows: unknown): EnrollmentRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row) => {
    if (!row || typeof row !== "object") return false;
    return (row as EnrollmentRow).hidden_from_member !== true;
  }) as EnrollmentRow[];
}

export async function fetchMemberPanelEnrollments(
  client: SupabaseClient,
  memberId: string,
): Promise<EnrollmentRow[]> {
  const primary = await client
    .from("member_edital_enrollments")
    .select(MEMBER_ENROLLMENT_PANEL_SELECT_WITH_VISIBILITY)
    .eq("member_id", memberId)
    .eq("hidden_from_member", false);

  if (!primary.error) {
    return filterVisibleEnrollments(primary.data);
  }

  if (!isHiddenFromMemberColumnError(primary.error.message, primary.error.code)) {
    console.error("[fetchMemberPanelEnrollments]", primary.error.message);
    return [];
  }

  const fallback = await client
    .from("member_edital_enrollments")
    .select(MEMBER_ENROLLMENT_PANEL_SELECT)
    .eq("member_id", memberId);

  if (fallback.error) {
    console.error("[fetchMemberPanelEnrollments] fallback", fallback.error.message);
    return [];
  }

  return filterVisibleEnrollments(fallback.data);
}

export async function fetchMemberPanelEnrollmentsAdmin(
  admin: SupabaseClient,
  memberId: string,
): Promise<EnrollmentRow[]> {
  const primary = await admin
    .from("member_edital_enrollments")
    .select(MEMBER_ENROLLMENT_DASHBOARD_SELECT)
    .eq("member_id", memberId)
    .eq("hidden_from_member", false);

  if (!primary.error) {
    return filterVisibleEnrollments(primary.data);
  }

  if (!isHiddenFromMemberColumnError(primary.error.message, primary.error.code)) {
    console.error("[fetchMemberPanelEnrollmentsAdmin]", primary.error.message);
    return [];
  }

  const fallback = await admin
    .from("member_edital_enrollments")
    .select(MEMBER_ENROLLMENT_DASHBOARD_SELECT_WITH_VISIBILITY)
    .eq("member_id", memberId);

  if (fallback.error) {
    const last = await admin
      .from("member_edital_enrollments")
      .select(MEMBER_ENROLLMENT_DASHBOARD_SELECT)
      .eq("member_id", memberId);
    if (last.error) {
      console.error("[fetchMemberPanelEnrollmentsAdmin] last", last.error.message);
      return [];
    }
    return filterVisibleEnrollments(last.data);
  }

  return filterVisibleEnrollments(fallback.data);
}