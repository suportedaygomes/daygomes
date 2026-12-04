import { NextResponse } from "next/server";
import { createAdminApiClientOrError } from "@/lib/admin/create-admin-api-client";
import { verifyAdminApi } from "@/lib/admin/verify-admin-api";
import { parseGradeScaleMax } from "@/lib/editais/grade-scale";
import { updateEditalGradeScaleCore } from "@/lib/editais/update-edital-grade-scale-core";

type RouteContext = { params: Promise<{ editalId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await verifyAdminApi();
    if (auth.error) return auth.error;

    const { editalId } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      gradeScaleMax?: unknown;
    } | null;

    if (body?.gradeScaleMax === undefined) {
      return NextResponse.json(
        { ok: false, message: "Informe a escala da nota." },
        { status: 400 },
      );
    }

    const adminResult = createAdminApiClientOrError();
    if (adminResult.error) return adminResult.error;

    const result = await updateEditalGradeScaleCore(
      adminResult.admin,
      editalId,
      parseGradeScaleMax(body.gradeScaleMax),
    );

    if (!result.ok) {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("[admin/editais/grade-scale] unexpected", error);
    return NextResponse.json(
      { ok: false, message: "Não foi possível salvar a escala." },
      { status: 500 },
    );
  }
}