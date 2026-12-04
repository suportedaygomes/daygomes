import Link from "next/link";
import { redirect } from "next/navigation";
import { MissedDeadlinesPanel } from "@/components/painel/missed-deadlines-panel";
import { PainelPage } from "@/components/painel/painel-page";
import { getCurrentProfile } from "@/lib/auth/profile";
import { loadMissedDeadlineRows } from "@/lib/staff/missed-deadline-report";

export const dynamic = "force-dynamic";

export default async function PrazosPerdidosPage() {
  const { profile } = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "corretor")) {
    redirect("/painel");
  }

  const rows = await loadMissedDeadlineRows();
  const memberCount = new Set(rows.map((row) => row.memberId)).size;

  return (
    <PainelPage gap="lg">
      <div>
        <Link href="/painel" className="text-sm text-muted hover:text-foreground">
          ← Voltar ao início
        </Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Prazos perdidos</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          Membros ativos com tema liberado, prazo de envio já encerrado e atividade ainda
          pendente (sem envio ou sem reenvio liberado pelo corretor). Clique no nome para abrir
          o perfil do membro.
        </p>
        <p className="mt-2 text-sm text-muted">
          Total: <strong className="text-foreground">{rows.length}</strong> tema(s) ·{" "}
          <strong className="text-foreground">{memberCount}</strong> membro(s)
        </p>
      </div>

      <MissedDeadlinesPanel rows={rows} />
    </PainelPage>
  );
}