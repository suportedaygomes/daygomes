"use client";

import { useMemo } from "react";
import { EvaluationRubricEditor } from "@/components/editais/evaluation-rubric-editor";
import { RubricPhaseLinker } from "@/components/editais/rubric-phase-linker";
import type { EditalGradeScaleMax } from "@/lib/editais/grade-scale";
import {
  emptyRubricCatalog,
  emptyRubricCatalogEntry,
  type EditalEvaluationRubricCatalog,
  type EditalPhaseLinkOption,
} from "@/lib/editais/evaluation-rubric-catalog";

type Props = {
  value: EditalEvaluationRubricCatalog;
  onChange: (next: EditalEvaluationRubricCatalog) => void;
  phases: EditalPhaseLinkOption[];
  defaultGradeScaleMax: EditalGradeScaleMax;
};

export function EvaluationRubricCatalogEditor({
  value,
  onChange,
  phases,
  defaultGradeScaleMax,
}: Props) {
  const catalog =
    value?.rubrics?.length ? value : emptyRubricCatalog(defaultGradeScaleMax);

  const phasesTakenByEntry = useMemo(() => {
    const map = new Map<number, Set<string>>();
    catalog.rubrics.forEach((entry, index) => {
      const taken = new Set<string>();
      catalog.rubrics.forEach((other, otherIndex) => {
        if (otherIndex === index) return;
        for (const id of other.linkedPhaseIds) taken.add(id);
      });
      map.set(index, taken);
    });
    return map;
  }, [catalog.rubrics]);

  function updateEntry(index: number, patch: Partial<(typeof catalog.rubrics)[number]>) {
    const rubrics = catalog.rubrics.map((entry, i) =>
      i === index ? { ...entry, ...patch } : entry,
    );
    onChange({ ...catalog, rubrics });
  }

  function removeEntry(index: number) {
    if (catalog.rubrics.length <= 1) return;
    onChange({
      ...catalog,
      rubrics: catalog.rubrics.filter((_, i) => i !== index),
    });
  }

  function addEntry() {
    const n = catalog.rubrics.length + 1;
    onChange({
      ...catalog,
      rubrics: [
        ...catalog.rubrics,
        emptyRubricCatalogEntry(defaultGradeScaleMax, `Critérios avaliativos ${n}`),
      ],
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {catalog.rubrics.map((entry, index) => (
        <div
          key={entry.id}
          className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-black/20 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm font-medium">
              Nome deste critério
              <input
                className="field-input"
                value={entry.title}
                onChange={(event) => updateEntry(index, { title: event.target.value })}
                maxLength={120}
              />
            </label>
            {catalog.rubrics.length > 1 ? (
              <button
                type="button"
                className="text-action-danger text-sm font-medium"
                onClick={() => removeEntry(index)}
              >
                Remover bloco
              </button>
            ) : null}
          </div>

          <RubricPhaseLinker
            phases={phases}
            linkedPhaseIds={entry.linkedPhaseIds}
            phasesTakenElsewhere={phasesTakenByEntry.get(index) ?? new Set()}
            onChange={(linkedPhaseIds) => updateEntry(index, { linkedPhaseIds })}
          />

          <EvaluationRubricEditor
            value={entry.rubric}
            onChange={(rubric) => updateEntry(index, { rubric })}
          />
        </div>
      ))}

      <button type="button" className="btn-secondary w-fit" onClick={addEntry}>
        + Adicionar método de correção
      </button>
    </div>
  );
}