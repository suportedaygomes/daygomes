"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createEdital } from "@/app/actions/editais";
import { EvaluationRubricCatalogEditor } from "@/components/editais/evaluation-rubric-catalog-editor";
import { CargoActivityPhasesFields } from "@/components/editais/cargo-activity-phases-fields";
import { CorrectionQuotaSelect } from "@/components/editais/correction-quota-select";
import {
  buildCreatePhaseLinkOptions,
  withPhaseClientKey,
} from "@/lib/editais/create-edital-phase-keys";
import {
  emptyRubricCatalog,
  type EditalEvaluationRubricCatalog,
} from "@/lib/editais/evaluation-rubric-catalog";
import type { CargoInput, PhaseInput } from "@/lib/editais/types";

type AttachmentDraft = {
  file: File;
  title: string;
  description: string;
};

const emptyPhase = (): PhaseInput => withPhaseClientKey({ title: "", description: "" });

const emptyCargo = (): CargoInput => ({
  name: "",
  offersDissertativa: true,
  offersEstudoCaso: false,
  phasesDissertativa: [emptyPhase()],
  phasesEstudoCaso: [],
});

function ensureCargoPhaseKeys(cargo: CargoInput): CargoInput {
  return {
    ...cargo,
    phasesDissertativa: cargo.phasesDissertativa.map(withPhaseClientKey),
    phasesEstudoCaso: cargo.phasesEstudoCaso.map(withPhaseClientKey),
  };
}

export function CreateEditalForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [submissionValidUntil, setSubmissionValidUntil] = useState("");
  const [defaultCorrectionQuota, setDefaultCorrectionQuota] = useState(4);
  const [cargos, setCargos] = useState<CargoInput[]>([emptyCargo()]);
  const [attachmentDrafts, setAttachmentDrafts] = useState<AttachmentDraft[]>([]);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [evaluationRubricCatalog, setEvaluationRubricCatalog] =
    useState<EditalEvaluationRubricCatalog>(emptyRubricCatalog(100));
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const phaseLinkOptions = useMemo(() => buildCreatePhaseLinkOptions(cargos), [cargos]);
  const phaseLinkIds = useMemo(
    () => phaseLinkOptions.map((phase) => phase.id).join("\n"),
    [phaseLinkOptions],
  );

  useEffect(() => {
    const validIds = new Set(phaseLinkOptions.map((phase) => phase.id));
    setEvaluationRubricCatalog((current) => {
      const rubrics = current.rubrics.map((entry) => ({
        ...entry,
        linkedPhaseIds: entry.linkedPhaseIds.filter((id) => validIds.has(id)),
      }));
      const unchanged = rubrics.every(
        (entry, index) =>
          entry.linkedPhaseIds.length === current.rubrics[index]!.linkedPhaseIds.length &&
          entry.linkedPhaseIds.every(
            (id, i) => id === current.rubrics[index]!.linkedPhaseIds[i],
          ),
      );
      return unchanged ? current : { ...current, rubrics };
    });
  }, [phaseLinkIds, phaseLinkOptions]);

  function setCargosNormalized(next: CargoInput[] | ((current: CargoInput[]) => CargoInput[])) {
    setCargos((current) => {
      const resolved = typeof next === "function" ? next(current) : next;
      return resolved.map(ensureCargoPhaseKeys);
    });
  }

  function updateCargo(index: number, cargo: CargoInput) {
    setCargosNormalized((current) =>
      current.map((item, i) => (i === index ? cargo : item)),
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);

    let leavingPage = false;
    try {
      const result = await createEdital({
        title,
        submissionValidUntil,
        defaultCorrectionQuota,
        cargos,
        evaluationRubricCatalog,
      });
      if (!result.ok || !result.editalId) {
        setError(result.ok ? "Edital criado, mas o ID não foi retornado." : result.message);
        return;
      }

      for (const draft of attachmentDrafts) {
        const form = new FormData();
        form.append("file", draft.file);
        form.append("title", draft.title);
        form.append("description", draft.description);
        const upload = await fetch(`/api/editais/${result.editalId}/attachments`, {
          method: "POST",
          body: form,
        });
        if (!upload.ok) {
          const payload = (await upload.json().catch(() => null)) as { error?: string } | null;
          setError(
            payload?.error ??
              `Edital criado, mas falhou ao enviar o anexo "${draft.title}". Você pode adicionar na página do edital.`,
          );
          leavingPage = true;
          router.push(`/painel/admin/editais/${result.editalId}`);
          return;
        }
      }

      leavingPage = true;
      router.push(`/painel/admin/editais/${result.editalId}`);
    } catch {
      setError("Falha de comunicação ao criar o edital. Tente novamente.");
    } finally {
      if (!leavingPage) setPending(false);
    }
  }

  function addAttachmentDraft() {
    if (!draftFile) {
      setError("Selecione um arquivo para o anexo.");
      return;
    }
    const trimmedTitle = draftTitle.trim();
    if (trimmedTitle.length < 2) {
      setError("Informe o título do anexo.");
      return;
    }
    setError("");
    setAttachmentDrafts((current) => [
      ...current,
      {
        file: draftFile,
        title: trimmedTitle,
        description: draftDescription.trim(),
      },
    ]);
    setDraftTitle("");
    setDraftDescription("");
    setDraftFile(null);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-8">
      <label className="flex flex-col gap-2 text-sm font-medium">
        Título do edital
        <input
          className="field-input"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="SESP Prova 29/12/2026"
          required
          maxLength={180}
        />
      </label>

      <label className="flex max-w-md flex-col gap-2 text-sm font-medium">
        Validade para envio das atividades
        <input
          type="date"
          className="field-input max-w-xs"
          value={submissionValidUntil}
          onChange={(event) => setSubmissionValidUntil(event.target.value)}
          required
        />
        <span className="text-xs font-normal text-muted">
          Após a compra ou vínculo, o aluno pode enviar correções em qualquer tema até esta data
          (último dia incluso, horário de Brasília).
        </span>
      </label>

      <CorrectionQuotaSelect
        variant="edital-default"
        value={defaultCorrectionQuota}
        onChange={setDefaultCorrectionQuota}
        id="create-edital-default-quota"
      />

      {cargos.map((cargo, cargoIndex) => (
        <section key={cargoIndex} className="panel-card flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="panel-title">Cargo {cargoIndex + 1}</h3>
            {cargos.length > 1 ? (
              <button
                type="button"
                className="text-action-danger text-sm"
                onClick={() =>
                  setCargosNormalized((current) => current.filter((_, i) => i !== cargoIndex))
                }
              >
                Remover cargo
              </button>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm font-medium sm:col-span-2">
              Nome do cargo
              <input
                className="field-input"
                value={cargo.name}
                onChange={(event) =>
                  updateCargo(cargoIndex, { ...cargo, name: event.target.value })
                }
                placeholder="AGRICULTOR"
                required
              />
            </label>
            <div className="flex flex-col gap-2 text-sm font-medium sm:col-span-2">
              <span>Modalidades deste cargo</span>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 font-normal">
                  <input
                    type="checkbox"
                    checked={cargo.offersDissertativa}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      updateCargo(cargoIndex, {
                        ...cargo,
                        offersDissertativa: checked,
                        phasesDissertativa:
                          checked && !cargo.phasesDissertativa.length
                            ? [emptyPhase()]
                            : cargo.phasesDissertativa,
                      });
                    }}
                  />
                  Redação dissertativa
                </label>
                <label className="flex items-center gap-2 font-normal">
                  <input
                    type="checkbox"
                    checked={cargo.offersEstudoCaso}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      updateCargo(cargoIndex, {
                        ...cargo,
                        offersEstudoCaso: checked,
                        phasesEstudoCaso:
                          checked && !cargo.phasesEstudoCaso.length
                            ? [emptyPhase()]
                            : cargo.phasesEstudoCaso,
                      });
                    }}
                  />
                  Estudo de caso
                </label>
              </div>
            </div>
          </div>

          {cargo.offersDissertativa ? (
            <CargoActivityPhasesFields
              activityKind="dissertativa"
              phases={cargo.phasesDissertativa}
              onChange={(phases) =>
                updateCargo(cargoIndex, {
                  ...cargo,
                  phasesDissertativa: phases.map(withPhaseClientKey),
                })
              }
            />
          ) : null}
          {cargo.offersEstudoCaso ? (
            <CargoActivityPhasesFields
              activityKind="estudo_caso"
              phases={cargo.phasesEstudoCaso}
              onChange={(phases) =>
                updateCargo(cargoIndex, {
                  ...cargo,
                  phasesEstudoCaso: phases.map(withPhaseClientKey),
                })
              }
            />
          ) : null}
        </section>
      ))}

      <button
        type="button"
        className="btn-secondary w-fit"
        onClick={() => setCargosNormalized((current) => [...current, emptyCargo()])}
      >
        Adicionar cargo
      </button>

      <section className="panel-card flex flex-col gap-4">
        <div>
          <h3 className="panel-title">Métodos de correção (opcional)</h3>
          <p className="mt-1 text-sm text-muted">
            Cada bloco é um método (quesitos, escala e fórmula). Use{" "}
            <strong className="text-foreground">+ Adicionar método de correção</strong> quando temas
            usarem critérios diferentes (ex.: dissertativa CAC/OT/DLP e outro método para carta).
            Em cada bloco, abra <strong className="text-foreground">Vincular ao tema</strong> e
            escolha quais temas usam aquele método — cada tema só pode ter um vínculo.
          </p>
        </div>
        <EvaluationRubricCatalogEditor
          value={evaluationRubricCatalog}
          onChange={setEvaluationRubricCatalog}
          phases={phaseLinkOptions}
          defaultGradeScaleMax={100}
        />
      </section>

      <section className="panel-card flex flex-col gap-4">
        <div>
          <h3 className="panel-title">Anexos (opcional)</h3>
          <p className="mt-1 text-sm text-muted">
            Materiais do edital para membros e corretores baixarem. Qualquer formato, até 25 MB.
          </p>
        </div>
        <div className="grid gap-3 rounded-xl border border-white/10 p-4">
          <label className="flex flex-col gap-2 text-sm font-medium">
            Título do anexo
            <input
              className="field-input"
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              maxLength={160}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            Descrição
            <textarea
              className="field-input min-h-20 resize-y py-3"
              value={draftDescription}
              onChange={(event) => setDraftDescription(event.target.value)}
              maxLength={2000}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            Arquivo
            <input
              type="file"
              className="field-input py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-purple/20 file:px-3 file:py-1.5 file:text-sm file:font-medium"
              onChange={(event) => setDraftFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <button type="button" className="btn-secondary btn-sm w-fit" onClick={addAttachmentDraft}>
            Incluir na lista
          </button>
        </div>
        {attachmentDrafts.length ? (
          <ul className="flex flex-col gap-2 text-sm">
            {attachmentDrafts.map((draft, index) => (
              <li
                key={`${draft.title}-${index}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2"
              >
                <span>
                  <strong>{draft.title}</strong> · {draft.file.name}
                </span>
                <button
                  type="button"
                  className="text-action-danger text-xs"
                  onClick={() =>
                    setAttachmentDrafts((current) => current.filter((_, i) => i !== index))
                  }
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {error ? <p className="alert-error">{error}</p> : null}
      <button type="submit" disabled={pending} className="btn-primary w-fit">
        {pending ? "Salvando..." : "Criar edital"}
      </button>
    </form>
  );
}