import { redirect } from "next/navigation";
import { EditalAttachmentsAdmin } from "@/components/editais/edital-attachments-admin";
import { EditEditalForm } from "@/components/editais/edit-edital-form";
import { EditalEvaluationRubricAdmin } from "@/components/editais/edital-evaluation-rubric-admin";
import { parseGradeScaleMax } from "@/lib/editais/grade-scale";
import type { ActivityKind } from "@/lib/editais/activity-kind";
import { cargoDisplayName } from "@/lib/editais/activity-kind";
import type { EditalPhaseLinkOption } from "@/lib/editais/evaluation-rubric-catalog";
import { themeLabel } from "@/lib/editais/theme-label";
import { formatEditalDefaultCorrectionQuota } from "@/components/editais/correction-quota-select";
import { normalizeCorrectionQuota } from "@/lib/editais/enrollment-quota";
import { formatSubmissionValidUntilForInput } from "@/lib/editais/edital-submission-validity";
import { parseSubmissionValidUntilFromDb } from "@/lib/editais/edital-submission-validity";
import { hasEditalEditDraftChanges } from "@/lib/editais/edital-edit-draft";
import { EditalEnrollmentsList } from "@/components/editais/edital-enrollments-list";
import { EnrollMemberForm } from "@/components/editais/enroll-member-form";
import { loadEditalAdminDraft } from "@/lib/editais/edital-admin-draft-server";
import { listEditalAttachments } from "@/lib/editais/attachments";
import { createAdminClient } from "@/lib/supabase/admin";
import { PainelPage } from "@/components/painel/painel-page";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function EditalDetailPage({ params }: PageProps<"/painel/admin/editais/[id]">) {
  const { id } = await params;
  const { profile } = await getCurrentProfile();
  if (!profile || profile.role !== "admin") redirect("/painel");

  const supabase = await createClient();
  const { data: edital } = await supabase
    .from("editais")
    .select(
      "id, title, evaluation_rubric, grade_scale_max, submission_valid_until, default_correction_quota, updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (!edital) redirect("/painel/admin/editais");

  const { data: cargos } = await supabase
    .from("edital_cargos")
    .select("id, name, offers_dissertativa, offers_estudo_caso, sort_order")
    .eq("edital_id", id)
    .order("sort_order");

  const cargoIds = (cargos ?? []).map((cargo) => cargo.id);
  const { data: phases } = cargoIds.length
    ? await supabase
        .from("edital_phases")
        .select("id, cargo_id, activity_kind, phase_number, title, description, deadline_at")
        .in("cargo_id", cargoIds)
        .order("phase_number")
    : { data: [] };

  const { data: members } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .eq("role", "membro")
    .order("full_name");

  const { data: enrollments } = await supabase
    .from("member_edital_enrollments")
    .select("id, member_id, correction_quota, profiles(full_name, email)")
    .eq("edital_id", id);

  const attachments = await listEditalAttachments(id, { includeUnpublished: true });

  const phaseLinkOptions: EditalPhaseLinkOption[] = [];
  for (const cargo of cargos ?? []) {
    const kinds: ActivityKind[] = [];
    if (cargo.offers_dissertativa) kinds.push("dissertativa");
    if (cargo.offers_estudo_caso) kinds.push("estudo_caso");
    for (const activityKind of kinds) {
      const trackPhases = (phases ?? []).filter(
        (phase) => phase.cargo_id === cargo.id && phase.activity_kind === activityKind,
      );
      for (const phase of trackPhases) {
        phaseLinkOptions.push({
          id: phase.id,
          cargoName: cargo.name,
          activityKind,
          phaseNumber: phase.phase_number,
          title: phase.title,
          label: `${cargoDisplayName(cargo.name, activityKind)} · ${themeLabel(phase.phase_number)}`,
        });
      }
    }
  }

  let adminDraft = null;
  try {
    adminDraft = await loadEditalAdminDraft(createAdminClient(), id);
  } catch {
    adminDraft = null;
  }

  const initialCargos = (cargos ?? []).map((cargo) => ({
    id: cargo.id,
    name: cargo.name,
    offersDissertativa: cargo.offers_dissertativa,
    offersEstudoCaso: cargo.offers_estudo_caso,
    phases: (phases ?? [])
      .filter((phase) => phase.cargo_id === cargo.id)
      .map((phase) => ({
        id: phase.id,
        activityKind:
          phase.activity_kind === "estudo_caso" ? ("estudo_caso" as const) : ("dissertativa" as const),
        title: phase.title,
        description: phase.description,
      })),
  }));

  const publishedStructure = {
    title: edital.title,
    submissionValidUntil: formatSubmissionValidUntilForInput(
      parseSubmissionValidUntilFromDb(edital.submission_valid_until),
    ),
    defaultCorrectionQuota: normalizeCorrectionQuota(edital.default_correction_quota),
    cargos: initialCargos.map((cargo) => ({
      id: cargo.id,
      name: cargo.name,
      offersDissertativa: cargo.offersDissertativa,
      offersEstudoCaso: cargo.offersEstudoCaso,
      phases: cargo.phases.map((phase) => ({
        id: phase.id,
        activityKind: phase.activityKind,
        title: phase.title,
        description: phase.description,
      })),
    })),
  };

  const structureDraftPending = Boolean(
    adminDraft?.structure &&
      hasEditalEditDraftChanges(publishedStructure, adminDraft.structure),
  );

  return (
    <PainelPage gap="lg">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{edital.title}</h1>
        <p className="mt-2 text-muted">
          Edite estrutura, quesitos e anexos abaixo. Membros vinculados no final da página.
        </p>
        <p className="mt-2 text-sm text-muted">
          Compra principal na Kiwify:{" "}
          <strong className="text-foreground">
            {formatEditalDefaultCorrectionQuota(
              normalizeCorrectionQuota(edital.default_correction_quota),
            )}
          </strong>
          {" · "}
          <a href="/painel/admin/kiwify" className="text-purple hover:underline">
            Mapear produtos
          </a>
        </p>
      </div>

      <EditalAttachmentsAdmin editalId={id} initialAttachments={attachments} />

      <EditEditalForm
        editalId={id}
        publishedRevision={edital.updated_at}
        adminDraft={adminDraft}
        initialTitle={edital.title}
        initialSubmissionValidUntil={parseSubmissionValidUntilFromDb(
          edital.submission_valid_until,
        )}
        initialDefaultCorrectionQuota={normalizeCorrectionQuota(
          edital.default_correction_quota,
        )}
        initialCargos={initialCargos}
      />

      <EditalEvaluationRubricAdmin
        editalId={id}
        publishedRevision={edital.updated_at}
        adminDraft={adminDraft}
        initialRubricJson={edital.evaluation_rubric}
        publishedGradeScaleMax={parseGradeScaleMax(edital.grade_scale_max)}
        phases={phaseLinkOptions}
        structureDraftPending={structureDraftPending}
      />

      <section className="panel-card h-fit max-w-xl">
        <h2 className="panel-title">Vincular membro</h2>
        <div className="mt-4">
          <EnrollMemberForm editalId={id} members={members ?? []} />
        </div>
      </section>

      <section>
        <h2 className="panel-title">Membros inscritos</h2>
        <div className="mt-4">
          <EditalEnrollmentsList
            editalId={id}
            enrollments={(enrollments ?? []).map((row) => {
              const member = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
              return {
                id: row.id,
                correctionQuota: row.correction_quota,
                memberName: member?.full_name ?? "—",
                memberEmail: member?.email ?? "—",
              };
            })}
          />
        </div>
      </section>
    </PainelPage>
  );
}
