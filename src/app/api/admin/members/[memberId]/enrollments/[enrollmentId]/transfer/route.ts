import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { transferMemberEnrollmentCore } from "@/lib/editais/transfer-member-enrollment";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type RouteContext = { params: Promise<{ memberId: string; enrollmentId: string }> };

export const runtime = "nodejs";

export async function POST(request: Request, context: RouteContext) {
  try {
    const { memberId, enrollmentId } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ ok: false, message: "Não autenticado." }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, banned")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.banned || profile.role !== "admin") {
      return NextResponse.json({ ok: false, message: "Acesso negado." }, { status: 403 });
    }

    const body = (await request.json().catch(() => null)) as {
      targetEditalId?: string;
      correctionQuota?: number;
    } | null;

    const targetEditalId =
      typeof body?.targetEditalId === "string" ? body.targetEditalId.trim() : "";
    const correctionQuota = Number(body?.correctionQuota);

    if (!targetEditalId) {
      return NextResponse.json(
        { ok: false, message: "Selecione a mentoria de destino." },
        { status: 400 },
      );
    }

    let admin;
    try {
      admin = createAdminClient();
    } catch (error) {
      console.error("[member-enrollment-transfer] admin client", error);
      return NextResponse.json(
        {
          ok: false,
          message: "Servidor sem credencial de administração. Contate o suporte técnico.",
        },
        { status: 503 },
      );
    }

    const result = await transferMemberEnrollmentCore(admin, {
      memberId,
      sourceEnrollmentId: enrollmentId,
      targetEditalId,
      correctionQuota,
    });

    if (!result.ok) {
      return NextResponse.json(result, { status: 400 });
    }

    revalidatePath("/painel/membros");
    revalidatePath(`/painel/membros/${memberId}`);
    revalidatePath("/painel/editais");
    revalidatePath("/painel/admin/editais");

    return NextResponse.json(result);
  } catch (error) {
    console.error("[member-enrollment-transfer] unexpected", error);
    return NextResponse.json(
      { ok: false, message: "Não foi possível trocar a mentoria. Tente novamente." },
      { status: 500 },
    );
  }
}