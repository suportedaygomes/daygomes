import { computeEditalAverageByPhases } from "@/lib/editais/edital-phase-average";
import type { EditalGradeScaleMax } from "@/lib/editais/grade-scale";
import {
  gradeScaleHintsFromEvaluationRubric,
  parseGradeScaleMax,
  type GradeScaleDisplayHints,
} from "@/lib/editais/grade-scale";
import { parseSubmissionGrade } from "@/lib/editais/grades";
import {
  isDefinitiveCorrection,
  isSubmittedForCorrection,
} from "@/lib/editais/correction-finalized";
import {
  isMemberSubmissionDeadlineExpired,
  parseSubmissionValidUntilFromDb,
  resolveMemberSubmissionDeadlineAt,
} from "@/lib/editais/edital-submission-validity";
import { fetchMemberPanelEnrollmentsAdmin } from "@/lib/editais/fetch-member-panel-enrollments";
import { normalizeSubmissionPeriodDays } from "@/lib/editais/member-phase-deadline";
import {
  daysUntilDeadline,
  memberNeedsPhaseSubmission,
  MS_PER_DAY,
} from "@/lib/editais/phase-submission-pending";
import { createAdminClient } from "@/lib/supabase/admin";

/** Sem alertas de “prazo se aproximando” logo após a inscrição, exceto prazos urgentes. */
const ENROLLMENT_DEADLINE_GRACE_MS = 3 * MS_PER_DAY;
const URGENT_DEADLINE_DAYS_LEFT = 2;

export type MemberNotification = {
  id: string;
  kind: "correction" | "deadline" | "resubmit" | "support";
  title: string;
  body: string;
  href: string;
  sortAt: string;
};

const NOTIFICATION_KIND_PRIORITY: Record<MemberNotification["kind"], number> = {
  correction: 0,
  support: 1,
  resubmit: 2,
  deadline: 3,
};

export type MemberEnrollmentSummary = {
  enrollmentId: string;
  editalTitle: string;
  cargoName: string;
  phasesTotal: number;
  phasesOpen: number;
  submissionsCount: number;
  nextDeadlineAt: string | null;
  averageGrade: number | null;
  gradeScaleMax: EditalGradeScaleMax;
  gradeScaleHints: GradeScaleDisplayHints;
};

export type MemberRecentCorrection = {
  submissionId: string;
  editalTitle: string;
  phaseTitle: string;
  phaseNumber: number;
  grade: number | null;
  gradeScaleMax: EditalGradeScaleMax;
  gradeScaleHints: GradeScaleDisplayHints;
  updatedAt: string;
};

export type MemberDashboardStats = {
  enrollmentCount: number;
  phasesOpenCount: number;
  submittedForCorrection: number;
  finalizedActivitiesCount: number;
  pendingActionCount: number;
  enrollments: MemberEnrollmentSummary[];
  notifications: MemberNotification[];
  recentCorrections: MemberRecentCorrection[];
};

export async function getMemberDashboardStats(
  memberId: string,
): Promise<MemberDashboardStats> {
  const admin = createAdminClient();
  const now = Date.now();

  const enrollmentRows = await fetchMemberPanelEnrollmentsAdmin(admin, memberId);
  const enrollments = enrollmentRows as Array<{
    id: string;
    edital_id: string;
    created_at: string;
    editais:
      | {
          title: string;
          submission_period_days: number | null;
          submission_valid_until: string | null;
          grade_scale_max: number | null;
          evaluation_rubric: unknown;
        }
      | {
          title: string;
          submission_period_days: number | null;
          submission_valid_until: string | null;
          grade_scale_max: number | null;
          evaluation_rubric: unknown;
        }[]
      | null;
  }>;

  const enrollmentSummaries: MemberEnrollmentSummary[] = [];
  const notifications: MemberNotification[] = [];
  const recentCorrections: MemberRecentCorrection[] = [];

  let submittedForCorrection = 0;
  let finalizedActivitiesCount = 0;
  let pendingActionCount = 0;
  let phasesOpenCount = 0;

  for (const enrollment of enrollments ?? []) {
    const edital = Array.isArray(enrollment.editais)
      ? enrollment.editais[0]
      : enrollment.editais;
    const editalTitle = edital?.title ?? "Edital";
    const gradeScaleMax = parseGradeScaleMax(edital?.grade_scale_max);
    const gradeScaleHints = gradeScaleHintsFromEvaluationRubric(edital?.evaluation_rubric);
    const cargoName = "Todos os cargos";

    const { data: editalCargos } = await admin
      .from("edital_cargos")
      .select("id")
      .eq("edital_id", enrollment.edital_id);

    const cargoIds = (editalCargos ?? []).map((row) => row.id);
    const { data: phases } = cargoIds.length
      ? await admin
          .from("edital_phases")
          .select("id, cargo_id, activity_kind, phase_number, title, deadline_at")
          .in("cargo_id", cargoIds)
          .order("phase_number")
      : { data: [] };

    const allCargoPhases = phases ?? [];
    const phasesInTrackByKey = new Map<string, number>();
    for (const phase of allCargoPhases) {
      const key = `${phase.cargo_id}:${phase.activity_kind}`;
      phasesInTrackByKey.set(key, (phasesInTrackByKey.get(key) ?? 0) + 1);
    }

    const { data: submissions } = await admin
      .from("phase_submissions")
      .select("id, phase_id, status, submitted_at")
      .eq("enrollment_id", enrollment.id);

    const submissionByPhase = new Map(
      (submissions ?? []).map((item) => [item.phase_id, item]),
    );
    const submissionIds = (submissions ?? []).map((item) => item.id);
    const { data: corrections } = submissionIds.length
      ? await admin
          .from("phase_corrections")
          .select("submission_id, grade, allow_resubmit, updated_at")
          .in("submission_id", submissionIds)
      : { data: [] };

    const correctionBySubmission = new Map(
      (corrections ?? []).map((item) => [item.submission_id, item]),
    );

    const submissionPeriodDays = normalizeSubmissionPeriodDays(edital?.submission_period_days);
    const submissionValidUntil = parseSubmissionValidUntilFromDb(
      edital?.submission_valid_until,
    );

    let enrollmentSubmissions = 0;
    const pendingTrackKeys = new Set<string>();
    let nextDeadline: Date | null = null;
    const deadlineCandidates: MemberNotification[] = [];
    const enrolledMs = new Date(enrollment.created_at).getTime();
    const isNewEnrollment = now - enrolledMs < ENROLLMENT_DEADLINE_GRACE_MS;

    for (const phase of phases ?? []) {
      const trackKey = `${phase.cargo_id}:${phase.activity_kind}`;
      const phasesInTrack = phasesInTrackByKey.get(trackKey) ?? 1;
      const submissionDeadline = {
        submissionValidUntil,
        enrolledAt: enrollment.created_at,
        phaseNumber: phase.phase_number,
        submissionPeriodDays,
        phasesInCargo: phasesInTrack,
        legacyDeadlineAt: phase.deadline_at,
      };
      const phaseDeadlineAt = resolveMemberSubmissionDeadlineAt(submissionDeadline);
      const isOpen = !isMemberSubmissionDeadlineExpired(submissionDeadline);
      const deadlineMs = new Date(phaseDeadlineAt).getTime();

      const submission = submissionByPhase.get(phase.id);
      const correction = submission
        ? correctionBySubmission.get(submission.id)
        : null;
      const allowResubmit = correction?.allow_resubmit ?? false;

      if (isOpen && memberNeedsPhaseSubmission(submission ?? null, allowResubmit)) {
        pendingTrackKeys.add(trackKey);
      }
      const gradeValue = parseSubmissionGrade(correction?.grade);

      if (submission) {
        if (isSubmittedForCorrection(submission)) {
          submittedForCorrection += 1;
        }

        const isFinal = isDefinitiveCorrection(submission, correction);
        if (isFinal && gradeValue != null) {
          enrollmentSubmissions += 1;
          finalizedActivitiesCount += 1;

          const updatedAt = correction?.updated_at ?? submission.submitted_at;
          recentCorrections.push({
            submissionId: submission.id,
            editalTitle,
            phaseTitle: phase.title,
            phaseNumber: phase.phase_number,
            grade: gradeValue,
            gradeScaleMax,
            gradeScaleHints,
            updatedAt,
          });

          const twoWeeksAgo = now - 14 * 86_400_000;
          if (new Date(updatedAt).getTime() > twoWeeksAgo) {
            notifications.push({
              id: `correction-${submission.id}`,
              kind: "correction",
              title: "Correção definitiva disponível",
              body: `${editalTitle} · ${phase.title}: nota ${gradeValue}`,
              href: `/painel/editais/correcao/${submission.id}`,
              sortAt: updatedAt,
            });
          }
        }
      }

      if (isOpen && memberNeedsPhaseSubmission(submission ?? null, allowResubmit)) {
        pendingActionCount += 1;

        const daysLeft = daysUntilDeadline(phaseDeadlineAt, now);
        const isUrgentDeadline = daysLeft >= 0 && daysLeft <= URGENT_DEADLINE_DAYS_LEFT;
        const showApproachingDeadline =
          daysLeft >= 0 &&
          daysLeft <= 7 &&
          (!isNewEnrollment || isUrgentDeadline);

        if (showApproachingDeadline && !allowResubmit) {
          deadlineCandidates.push({
            id: `deadline-${enrollment.id}-${phase.id}`,
            kind: "deadline",
            title: "Prazo se aproximando",
            body: `${editalTitle} · ${phase.title}: ${
              daysLeft === 0 ? "encerra hoje" : `faltam ${daysLeft} dia(s)`
            }`,
            href: "/painel/editais",
            sortAt: phaseDeadlineAt,
          });
        }

        if (allowResubmit && submission) {
          notifications.push({
            id: `resubmit-${submission.id}`,
            kind: "resubmit",
            title: "Reenvie sua atividade",
            body: `${editalTitle} · ${phase.title}`,
            href: "/painel/editais",
            sortAt: correction?.updated_at ?? submission.submitted_at,
          });
        }
      }

      if (isOpen) {
        const deadline = new Date(phaseDeadlineAt);
        if (!nextDeadline || deadline < nextDeadline) {
          nextDeadline = deadline;
        }
      }
    }

    if (deadlineCandidates.length > 0) {
      deadlineCandidates.sort(
        (a, b) => new Date(a.sortAt).getTime() - new Date(b.sortAt).getTime(),
      );
      notifications.push(deadlineCandidates[0]);
    }

    if (pendingTrackKeys.size > 0) {
      phasesOpenCount += 1;
    }

    const { average: averageGrade, phasesTotal } = computeEditalAverageByPhases(
      allCargoPhases ?? [],
      submissions ?? [],
      (corrections ?? []).map((item) => ({
        submission_id: item.submission_id,
        grade: item.grade,
        allow_resubmit: item.allow_resubmit,
      })),
    );

    enrollmentSummaries.push({
      enrollmentId: enrollment.id,
      editalTitle,
      cargoName,
      phasesTotal,
      phasesOpen: pendingTrackKeys.size,
      submissionsCount: enrollmentSubmissions,
      nextDeadlineAt: nextDeadline?.toISOString() ?? null,
      averageGrade,
      gradeScaleMax,
      gradeScaleHints,
    });
  }

  const { data: supportTickets } = await admin
    .from("support_tickets")
    .select("id, title, status, updated_at")
    .eq("member_id", memberId)
    .in("status", ["em_atendimento", "aberto"])
    .order("updated_at", { ascending: false })
    .limit(5);

  for (const ticket of supportTickets ?? []) {
    if (ticket.status === "em_atendimento") {
      notifications.push({
        id: `support-${ticket.id}`,
        kind: "support",
        title: "Resposta no suporte",
        body: ticket.title,
        href: `/painel/suporte/chamado/${ticket.id}`,
        sortAt: ticket.updated_at,
      });
    }
  }

  const dedupedNotifications = notifications.filter(
    (item, index, arr) => arr.findIndex((x) => x.id === item.id) === index,
  );

  dedupedNotifications.sort((a, b) => {
    const priorityDiff =
      NOTIFICATION_KIND_PRIORITY[a.kind] - NOTIFICATION_KIND_PRIORITY[b.kind];
    if (priorityDiff !== 0) return priorityDiff;
    return new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime();
  });

  recentCorrections.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );

  return {
    enrollmentCount: enrollments?.length ?? 0,
    phasesOpenCount,
    submittedForCorrection,
    finalizedActivitiesCount,
    pendingActionCount,
    enrollments: enrollmentSummaries,
    notifications: dedupedNotifications.slice(0, 5),
    recentCorrections: recentCorrections.slice(0, 5),
  };
}
