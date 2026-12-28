import Link from "next/link";
import { redirect } from "next/navigation";
import { MemberContactCard } from "@/components/painel/member-contact-card";
import { DeletePlatformUserButton } from "@/components/painel/delete-platform-user-button";
import { ResendMemberAccessButton } from "@/components/painel/resend-member-access-button";
import { StaffMemberEnrollmentsPanel } from "@/components/painel/staff-member-enrollments-panel";
import { PainelPage } from "@/components/painel/painel-page";
import { getCurrentProfile } from "@/lib/auth/profile";
import {
  getStaffMemberContact,
  isStaffRole,
} from "@/lib/members/staff-member-profile";
import { listStaffMemberEnrollments } from "@/lib/members/staff-member-enrollments";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { themeLabel } from "@/lib/editais/theme-label";

export const dynamic = "force-dynamic";

export default async function StaffMembroDetailPage({
  params,
}: PageProps<"/painel/membros/[id]">) {
  const { id } = await params;
  const { user, profile } = await getCurrentProfile();
  if (!profile || !isStaffRole(profile.role)) {
    redirect("/painel");
  }

  const member = await getStaffMemberContact(id, profile);
  if (!member) {
    redirect("/painel/membros");
  }

  const enrollments = await listStaffMemberEnrollments(id);

  let editaisForTransfer: { id: string; title: string }[] = [];
  if (profile.role === "admin") {
    const admin = createAdminClient();
    const { data: editais } = await admin
      .from("editais")
      .select("id, title")
      .order("title");
    editaisForTransfer = (editais ?? []).map((row) => ({
      id: row.id,
      title: row.title,
    }));
  }

  const supabase = await createClient();
  const { data: submissions } = await supabase
    .from("phase_submissions")
    .select("id, status, submitted_at, edital_phases(title, phase_number)")
    .eq("member_id", id)
    .order("submitted_at", { ascending: false })
    .limit(10);

  return (
    <PainelPage>
      <div>
        <Link href="/painel/membros" className="text-sm text-muted hover:text-foreground">
          ← Voltar aos membros
        </Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">
          {member.full_name?.trim() || "Membro"}
        </h1>
      </div>

      <MemberContactCard member={member} />

      {profile.role === "admin" ? (
        <section className="panel-card">
          <h2 className="text-lg font-semibold">Acesso à plataforma</h2>
          <p className="mt-1 text-sm text-muted">
            Para alunos que não receberam o e-mail da Kiwify ou do importação CSV.
          </p>
          <div className="mt-4">
            <ResendMemberAccessButton memberId={member.id} memberEmail={member.email} />
          </div>
        </section>
      ) : null}

      {profile.role === "admin" && user ? (
        <section className="panel-card border-red-400/20">
          <h2 className="text-lg font-semibold text-red-200">Excluir membro</h2>
          <p className="mt-1 text-sm text-muted">
            Remove o login e os dados deste aluno na plataforma. Use quando a conta foi criada por
            engano ou o aluno não deve mais acessar o sistema.
          </p>
          <div className="mt-4">
            <DeletePlatformUserButton
              userId={member.id}
              displayName={member.full_name?.trim() || member.email || "Membro"}
              currentAdminId={user.id}
              redirectTo="/painel/membros"
            />
          </div>
        </section>
      ) : null}

      <StaffMemberEnrollmentsPanel
        memberId={member.id}
        enrollments={enrollments}
        allowAdminQuotaEdit={profile.role === "admin"}
        editaisForTransfer={editaisForTransfer}
      />

      <section className="panel-card">
        <h2 className="text-lg font-semibold">Envios recentes</h2>
        <ul className="mt-4 flex flex-col gap-3">
          {(submissions ?? []).map((submission) => {
            const phase = Array.isArray(submission.edital_phases)
              ? submission.edital_phases[0]
              : submission.edital_phases;
            return (
              <li key={submission.id}>
                <Link
                  href={`/painel/correcoes/${submission.id}`}
                  prefetch={false}
                  className="block rounded-xl border border-white/10 bg-field/50 px-3 py-2 text-sm transition hover:border-purple/40"
                >
                  <p className="font-medium">
                    {phase?.title ?? "Tema"}
                    {phase?.phase_number != null ? ` · ${themeLabel(phase.phase_number)}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {submission.status} ·{" "}
                    {new Date(submission.submitted_at).toLocaleString("pt-BR")}
                  </p>
                </Link>
              </li>
            );
          })}
          {!submissions?.length ? (
            <p className="text-sm text-muted">Nenhum envio encontrado.</p>
          ) : null}
        </ul>
      </section>
    </PainelPage>
  );
}
