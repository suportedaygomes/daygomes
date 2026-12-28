import "server-only";

import type { ActivityKind } from "@/lib/editais/activity-kind";
import {
  parseSubmissionValidUntilFromDb,
  resolveMemberSubmissionDeadlineAt,
} from "@/lib/editais/edital-submission-validity";
import { normalizeSubmissionPeriodDays } from "@/lib/editais/member-phase-deadline";
import { countPhasesInTrack } from "@/lib/editais/phase-track-count";
import { memberNeedsPhaseSubmission } from "@/lib/editais/phase-submission-pending";
import { createAdminClient } from "@/lib/supabase/admin";

export type MissedDeadlineRow = {
  memberId: string;
  memberName: string;
  editalTitle: string;
  cargoName: string;
  activityKind: ActivityKind;
  phaseTitle: string;
  phaseNumber: number;
  deadlineAt: string;
};

type AccessRow = {
  enrollment_id: string;
  phase_id: string;
  unlocked_at: string;
  member_edital_enrollments: {
    member_id: string;
    created_at: string;
  } | null;
  edital_phases: {
    title: string;
    phase_number: number;
    activity_kind: ActivityKind;
    deadline_at: string | null;
    cargo_id: string;
    edital_cargos: {
      name: string;
      editais:
        | {
            title: string;
            submission_period_days: number | null;
            submission_valid_until: string | null;
          }
        | {
            title: string;
            submission_period_days: number | null;
            submission_valid_until: string | null;
          }[]
        | null;
    } | null;
  } | null;
};

function unwrap<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export async function loadMissedDeadlineRows(): Promise<MissedDeadlineRow[]> {
  const admin = createAdminClient();
  const now = Date.now();

  const { data: activeMembers } = await admin
    .from("profiles")
    .select("id, full_name")
    .eq("role", "membro")
    .eq("banned", false);

  const activeMemberById = new Map(
    (activeMembers ?? []).map((item) => [item.id, item.full_name ?? "Membro"]),
  );

  const { data: accessRows } = await admin.from("member_phase_access").select(
    `
      enrollment_id,
      phase_id,
      unlocked_at,
      member_edital_enrollments (
        member_id,
        created_at
      ),
      edital_phases (
        title,
        phase_number,
        activity_kind,
        deadline_at,
        cargo_id,
        edital_cargos (
          name,
          editais ( title, submission_period_days, submission_valid_until )
        )
      )
    `,
  );

  const rows = (accessRows ?? []) as unknown as AccessRow[];
  const enrollmentIds = [...new Set(rows.map((row) => row.enrollment_id))];
  const hiddenEnrollmentIds = new Set<string>();
  if (enrollmentIds.length) {
    const { data: hiddenRows } = await admin
      .from("member_edital_enrollments")
      .select("id")
      .in("id", enrollmentIds)
      .eq("hidden_from_member", true);
    for (const item of hiddenRows ?? []) hiddenEnrollmentIds.add(item.id);
  }

  const { data: submissions } = enrollmentIds.length
    ? await admin
        .from("phase_submissions")
        .select("id, enrollment_id, phase_id, status")
        .in("enrollment_id", enrollmentIds)
    : { data: [] };

  const submissionByKey = new Map(
    (submissions ?? []).map((item) => [`${item.enrollment_id}:${item.phase_id}`, item]),
  );

  const submissionIds = (submissions ?? []).map((item) => item.id);
  const { data: corrections } = submissionIds.length
    ? await admin
        .from("phase_corrections")
        .select("submission_id, allow_resubmit")
        .in("submission_id", submissionIds)
    : { data: [] };

  const allowResubmitBySubmission = new Map(
    (corrections ?? []).map((item) => [item.submission_id, item.allow_resubmit === true]),
  );

  const missed: MissedDeadlineRow[] = [];
  const phasesInTrackCache = new Map<string, number>();

  for (const row of rows) {
    const enrollment = unwrap(row.member_edital_enrollments);
    const phase = unwrap(row.edital_phases);
    if (!enrollment || !phase) continue;
    if (!activeMemberById.has(enrollment.member_id)) continue;
    if (hiddenEnrollmentIds.has(row.enrollment_id)) continue;

    const cargo = unwrap(phase.edital_cargos);
    const edital = unwrap(cargo?.editais);
    const activityKind =
      phase.activity_kind === "estudo_caso" ? "estudo_caso" : "dissertativa";
    const phasesInTrack = await countPhasesInTrack(
      admin,
      phase.cargo_id,
      activityKind,
      phasesInTrackCache,
    );

    const phaseDeadlineAt = resolveMemberSubmissionDeadlineAt({
      submissionValidUntil: parseSubmissionValidUntilFromDb(
        edital?.submission_valid_until,
      ),
      enrolledAt: enrollment.created_at,
      phaseNumber: phase.phase_number,
      submissionPeriodDays: normalizeSubmissionPeriodDays(edital?.submission_period_days),
      phasesInCargo: phasesInTrack,
      legacyDeadlineAt: phase.deadline_at,
    });

    if (new Date(phaseDeadlineAt).getTime() > now) continue;

    const submission = submissionByKey.get(`${row.enrollment_id}:${row.phase_id}`);
    const allowResubmit = submission
      ? allowResubmitBySubmission.get(submission.id) ?? false
      : false;

    if (!memberNeedsPhaseSubmission(submission, allowResubmit)) continue;

    missed.push({
      memberId: enrollment.member_id,
      memberName: activeMemberById.get(enrollment.member_id) ?? "Membro",
      editalTitle: edital?.title ?? "Edital",
      cargoName: cargo?.name ?? "—",
      activityKind,
      phaseTitle: phase.title,
      phaseNumber: phase.phase_number,
      deadlineAt: phaseDeadlineAt,
    });
  }

  missed.sort((a, b) => new Date(b.deadlineAt).getTime() - new Date(a.deadlineAt).getTime());
  return missed;
}