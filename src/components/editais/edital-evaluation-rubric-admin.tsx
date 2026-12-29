"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EvaluationRubricCatalogEditor } from "@/components/editais/evaluation-rubric-catalog-editor";
import { EditalDraftStatusBanner } from "@/components/editais/edital-draft-status-banner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  clearEditalAdminDraftSectionClient,
  useEditalAdminDraftSync,
} from "@/hooks/use-edital-admin-draft-sync";
import type { EditalAdminDraftView } from "@/lib/editais/edital-admin-draft";
import { rubricCatalogsEqual } from "@/lib/editais/edital-admin-draft";
import type { EditalGradeScaleMax } from "@/lib/editais/grade-scale";
import { gradeScaleRangeLabel, parseGradeScaleMax } from "@/lib/editais/grade-scale";
import {
  emptyRubricCatalog,
  parseEditalEvaluationRubricCatalog,
  type EditalEvaluationRubricCatalog,
  type EditalPhaseLinkOption,
} from "@/lib/editais/evaluation-rubric-catalog";

type Props = {
  editalId: string;
  publishedRevision: string;
  adminDraft: EditalAdminDraftView | null;
  initialRubricJson: unknown;
  publishedGradeScaleMax: EditalGradeScaleMax;
  phases: EditalPhaseLinkOption[];
  structureDraftPending?: boolean;
};

export function EditalEvaluationRubricAdmin({
  editalId,
  publishedRevision,
  adminDraft,
  initialRubricJson,
  publishedGradeScaleMax,
  phases,
  structureDraftPending = false,
}: Props) {
  const router = useRouter();
  const published = useMemo(() => {
    return (
      parseEditalEvaluationRubricCatalog(initialRubricJson, publishedGradeScaleMax) ??
      emptyRubricCatalog(publishedGradeScaleMax)
    );
  }, [initialRubricJson, publishedGradeScaleMax]);

  const hydratedRef = useRef(false);
  const [catalog, setCatalog] = useState<EditalEvaluationRubricCatalog>(published);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(
    adminDraft?.evaluationRubricCatalog ? adminDraft.updatedAt : null,
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const publishedScale = catalogPrimaryScale(published);
  const hasUnpublishedChanges = !rubricCatalogsEqual(published, catalog);
  const draftRevisionMismatch =
    Boolean(adminDraft?.evaluationRubricCatalog) &&
    adminDraft?.publishedRevision !== publishedRevision;

  const draftPatch = useMemo(
    () => ({ evaluationRubricCatalog: hasUnpublishedChanges ? catalog : null }),
    [hasUnpublishedChanges, catalog],
  );

  useEditalAdminDraftSync({
    editalId,
    publishedRevision,
    enabled: hasUnpublishedChanges,
    patch: draftPatch,
  });

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    const draft = adminDraft?.evaluationRubricCatalog;
    if (draft?.rubrics?.length && !rubricCatalogsEqual(published, draft)) {
      setCatalog(draft);
      setDraftSavedAt(adminDraft?.updatedAt ?? null);
    }
  }, [adminDraft?.evaluationRubricCatalog, adminDraft?.updatedAt, published]);

  const resetToPublished = useCallback(() => {
    setCatalog(published);
    setDraftSavedAt(null);
    setError("");
    setMessage("");
    void clearEditalAdminDraftSectionClient(editalId, "evaluationRubric");
  }, [editalId, published]);

  function confirmDiscardDraft() {
    setDiscardConfirmOpen(false);
    resetToPublished();
    setMessage("Rascunho dos critérios descartado.");
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);

    try {
      const response = await fetch(`/api/admin/editais/${editalId}/evaluation-rubric`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ catalog }),
      });

      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!response.ok || !result?.ok) {
        setError(result?.message ?? "Não foi possível salvar os critérios.");
        return;
      }
      setDraftSavedAt(null);
      setMessage(
        result.message ??
          "Critérios publicados. Cada tema usa o bloco vinculado na correção.",
      );
      router.refresh();
    } catch {
      setError("Não foi possível salvar os critérios. Tente novamente em instantes.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel-card flex flex-col gap-4">
      <div>
        <h2 className="panel-title">Critérios avaliativos</h2>
        <p className="mt-1 text-sm text-muted">
          Adicione um ou mais blocos de critérios e vincule cada tema em{" "}
          <strong className="text-foreground">Vincular ao tema</strong>. O corretor usa o bloco do
          tema na correção. Escala publicada de referência:{" "}
          <strong className="text-foreground">{gradeScaleRangeLabel(publishedScale)}</strong>.
        </p>
      </div>

      {hasUnpublishedChanges ? (
        <EditalDraftStatusBanner
          draftUpdatedAt={draftSavedAt}
          publishedRevisionMismatch={draftRevisionMismatch}
        />
      ) : (
        <p role="status" className="text-sm text-muted">
          Critérios publicados — sem alterações pendentes.
        </p>
      )}

      {structureDraftPending ? (
        <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          Há cargos ou temas novos ainda não publicados em{" "}
          <strong className="font-medium text-foreground">Editar edital</strong>. Salve e publique a
          estrutura antes de vincular esses temas aos critérios; a lista “Vincular ao tema” só mostra
          temas já publicados.
        </p>
      ) : null}

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <EvaluationRubricCatalogEditor
          value={catalog}
          onChange={setCatalog}
          phases={phases}
          defaultGradeScaleMax={publishedGradeScaleMax}
        />
        {error ? <p className="alert-error">{error}</p> : null}
        {message ? <p className="alert-success">{message}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending || !hasUnpublishedChanges}
            className="btn-primary w-fit"
          >
            {pending ? "Publicando..." : "Salvar e publicar critérios"}
          </button>
          <button
            type="button"
            className="btn-secondary w-fit"
            disabled={pending || !hasUnpublishedChanges}
            onClick={() => setDiscardConfirmOpen(true)}
          >
            Cancelar alterações
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={discardConfirmOpen}
        title="Descartar rascunho dos critérios?"
        description="Voltar à versão publicada? As alterações não salvas serão perdidas."
        confirmLabel="Descartar rascunho"
        danger
        onConfirm={confirmDiscardDraft}
        onCancel={() => setDiscardConfirmOpen(false)}
      />
    </section>
  );
}

function catalogPrimaryScale(catalog: EditalEvaluationRubricCatalog): EditalGradeScaleMax {
  let max = 0;
  for (const entry of catalog.rubrics) {
    max = Math.max(max, parseGradeScaleMax(entry.rubric.finalGradeMax));
  }
  return max > 0 ? max : 1000;
}