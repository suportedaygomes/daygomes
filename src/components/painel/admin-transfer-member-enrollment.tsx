"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  MAX_CORRECTION_QUOTA,
  MIN_ADMIN_CORRECTION_QUOTA,
} from "@/lib/editais/enrollment-quota";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type EditalOption = { id: string; title: string };

type Props = {
  memberId: string;
  enrollmentId: string;
  currentEditalId: string;
  currentEditalTitle: string;
  correctionsUsed: number;
  editais: EditalOption[];
};

export function AdminTransferMemberEnrollment({
  memberId,
  enrollmentId,
  currentEditalId,
  currentEditalTitle,
  correctionsUsed,
  editais,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [targetEditalId, setTargetEditalId] = useState("");
  const [correctionQuota, setCorrectionQuota] = useState(4);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const options = useMemo(
    () => editais.filter((edital) => edital.id !== currentEditalId),
    [editais, currentEditalId],
  );

  const targetTitle =
    options.find((option) => option.id === targetEditalId)?.title ?? "Nova mentoria";

  async function confirmTransfer() {
    setOpen(false);
    setError("");
    setMessage("");
    setPending(true);

    try {
      const response = await fetch(
        `/api/admin/members/${memberId}/enrollments/${enrollmentId}/transfer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetEditalId, correctionQuota }),
        },
      );

      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;

      if (!response.ok || !result?.ok) {
        setError(result?.message ?? "Não foi possível trocar a mentoria.");
        return;
      }

      setMessage(result.message ?? "Mentoria alterada.");
      router.refresh();
    } catch {
      setError("Falha de comunicação. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!targetEditalId) {
      setError("Selecione a mentoria de destino.");
      return;
    }
    setOpen(true);
  }

  if (!options.length) {
    return (
      <p className="mt-4 text-xs text-muted">
        Cadastre outra mentoria no sistema para permitir troca de edital.
      </p>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-4 rounded-xl border border-white/15 bg-black/20 p-3"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground">
        Trocar mentoria do aluno
      </p>
      <p className="mt-1 text-xs text-muted">
        O aluno passa a enviar correções na nova mentoria, com a cota que você definir abaixo
        (começa do zero nesta inscrição).
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
          Nova mentoria
          <select
            className="field-input"
            value={targetEditalId}
            onChange={(event) => setTargetEditalId(event.target.value)}
            required
            disabled={pending}
            onFocus={() => {
              if (!targetEditalId && options[0]) setTargetEditalId(options[0].id);
            }}
          >
            <option value="" disabled>
              Selecione…
            </option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Correções no novo plano
          <input
            type="number"
            className="field-input max-w-xs tabular-nums"
            min={MIN_ADMIN_CORRECTION_QUOTA}
            max={MAX_CORRECTION_QUOTA}
            value={correctionQuota}
            onChange={(event) => setCorrectionQuota(Number(event.target.value))}
            required
            disabled={pending}
          />
        </label>
      </div>

      {correctionsUsed > 0 ? (
        <p className="mt-2 text-xs text-amber-200/90">
          Este aluno já usou {correctionsUsed} correção(ões) na mentoria atual. Ela deixará de
          aparecer para ele, mas o histórico de envios fica disponível para corretores e admin.
        </p>
      ) : null}

      {error ? <p className="alert-error mt-2 text-xs">{error}</p> : null}
      {message ? <p className="alert-success mt-2 text-xs">{message}</p> : null}

      <button type="submit" className="btn-secondary btn-sm mt-3" disabled={pending}>
        {pending ? "Transferindo…" : "Transferir para outra mentoria"}
      </button>

      <ConfirmDialog
        open={open}
        title="Confirmar troca de mentoria?"
        description={
          <>
            Mover o acesso de <strong className="text-foreground">{currentEditalTitle}</strong> para{" "}
            <strong className="text-foreground">{targetTitle}</strong> com{" "}
            <strong className="text-foreground">{correctionQuota}</strong> correção(ões) no plano?
          </>
        }
        confirmLabel="Confirmar troca"
        danger
        pending={pending}
        onConfirm={confirmTransfer}
        onCancel={() => setOpen(false)}
      />
    </form>
  );
}