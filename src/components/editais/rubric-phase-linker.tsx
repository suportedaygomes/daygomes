"use client";

import { useMemo, useState } from "react";
import type { EditalPhaseLinkOption } from "@/lib/editais/evaluation-rubric-catalog";

type Props = {
  phases: EditalPhaseLinkOption[];
  linkedPhaseIds: string[];
  phasesTakenElsewhere: Set<string>;
  onChange: (nextLinked: string[]) => void;
};

export function RubricPhaseLinker({
  phases,
  linkedPhaseIds,
  phasesTakenElsewhere,
  onChange,
}: Props) {
  const [open, setOpen] = useState(false);

  const linkedLabels = useMemo(() => {
    return linkedPhaseIds
      .map((id) => phases.find((p) => p.id === id))
      .filter((p): p is EditalPhaseLinkOption => Boolean(p));
  }, [linkedPhaseIds, phases]);

  const available = useMemo(
    () =>
      phases.filter((p) => !phasesTakenElsewhere.has(p.id) || linkedPhaseIds.includes(p.id)),
    [phases, phasesTakenElsewhere, linkedPhaseIds],
  );

  function togglePhase(phaseId: string) {
    if (linkedPhaseIds.includes(phaseId)) {
      onChange(linkedPhaseIds.filter((id) => id !== phaseId));
      return;
    }
    onChange([...linkedPhaseIds, phaseId]);
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/15 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-purple">Vincular ao tema</p>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Fechar lista" : "Escolher temas"}
        </button>
      </div>

      {linkedLabels.length ? (
        <ul className="flex flex-col gap-1.5 text-sm">
          {linkedLabels.map((phase) => (
            <li
              key={phase.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-purple/20 bg-purple/5 px-3 py-2"
            >
              <span>
                <span className="font-medium text-foreground">{phase.label}</span>
                <span className="text-muted"> · {phase.title}</span>
              </span>
              <button
                type="button"
                className="text-action-danger text-xs font-medium"
                onClick={() => togglePhase(phase.id)}
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted">Nenhum tema vinculado a este critério.</p>
      )}

      {open ? (
        <div className="mt-1 max-h-64 overflow-y-auto rounded-lg border border-white/10">
          {available.length ? (
            <ul className="flex flex-col divide-y divide-white/5">
              {available.map((phase) => {
                const checked = linkedPhaseIds.includes(phase.id);
                const taken = phasesTakenElsewhere.has(phase.id) && !checked;
                return (
                  <li key={phase.id}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm ${
                        taken ? "cursor-not-allowed opacity-50" : "hover:bg-white/5"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        disabled={taken}
                        onChange={() => !taken && togglePhase(phase.id)}
                      />
                      <span>
                        <span className="font-medium">{phase.label}</span>
                        <span className="block text-xs text-muted">{phase.title}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-3 py-4 text-sm text-muted">
              Cadastre cargos e temas no edital para vincular critérios.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}