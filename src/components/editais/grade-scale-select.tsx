"use client";

import { useEffect, useState } from "react";
import {
  GRADE_SCALE_PRESETS,
  gradeScaleRangeLabel,
  isGradeScalePreset,
  MAX_GRADE_SCALE_MAX,
  MIN_GRADE_SCALE_MAX,
  parseGradeScaleMax,
  type EditalGradeScaleMax,
} from "@/lib/editais/grade-scale";

const CUSTOM_SCALE_FALLBACK = 30;

type Props = {
  value: EditalGradeScaleMax;
  onChange: (next: EditalGradeScaleMax) => void;
  id?: string;
};

function clampScale(value: number) {
  return parseGradeScaleMax(value);
}

export function GradeScaleSelect({ value, onChange, id }: Props) {
  const scale = clampScale(value);
  const customActive = !isGradeScalePreset(scale);
  const [customMax, setCustomMax] = useState(
    customActive ? scale : CUSTOM_SCALE_FALLBACK,
  );

  useEffect(() => {
    if (!isGradeScalePreset(scale)) {
      setCustomMax(scale);
    }
  }, [scale]);

  const baseId = id ?? "grade-scale";

  function selectCustom() {
    onChange(clampScale(customMax));
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-medium">Escala da nota final do edital</legend>
      <p className="text-sm text-muted">
        Define o intervalo da nota que o corretor informa (ou que o sistema calcula) e como o membro
        vê o resultado neste edital.
      </p>
      <div className="flex flex-wrap gap-3">
        {GRADE_SCALE_PRESETS.map((option) => {
          const inputId = `${baseId}-preset-${option}`;
          return (
            <label
              key={option}
              htmlFor={inputId}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-3 text-sm transition ${
                !customActive && scale === option
                  ? "border-purple/50 bg-purple/10"
                  : "border-white/10 hover:border-white/20"
              }`}
            >
              <input
                id={inputId}
                type="radio"
                name={baseId}
                className="sr-only"
                checked={!customActive && scale === option}
                onChange={() => onChange(option)}
              />
              <span className="font-semibold">{gradeScaleRangeLabel(option)}</span>
            </label>
          );
        })}

        <label
          htmlFor={`${baseId}-custom-max`}
          className={`flex min-w-[12rem] cursor-pointer flex-col gap-2 rounded-xl border px-4 py-3 text-sm transition ${
            customActive
              ? "border-purple/50 bg-purple/10"
              : "border-white/10 hover:border-white/20"
          }`}
        >
          <span className="flex items-center gap-2">
            <input
              type="radio"
              name={baseId}
              className="sr-only"
              checked={customActive}
              onChange={selectCustom}
            />
            <span className="font-semibold">Outro máximo</span>
          </span>
          <span className="flex items-center gap-2 font-normal text-muted">
            0 a
            <input
              id={`${baseId}-custom-max`}
              type="number"
              className="field-input w-24 tabular-nums"
              min={MIN_GRADE_SCALE_MAX}
              max={MAX_GRADE_SCALE_MAX}
              step={1}
              value={customMax}
              disabled={!customActive}
              onFocus={selectCustom}
              onChange={(event) => {
                const raw = event.target.value;
                if (raw === "") return;
                const next = clampScale(Number(raw));
                setCustomMax(next);
                if (customActive || !isGradeScalePreset(scale)) {
                  onChange(next);
                }
              }}
              onBlur={() => {
                const next = clampScale(customMax);
                setCustomMax(next);
                if (customActive) onChange(next);
              }}
            />
          </span>
        </label>
      </div>
      <p className="text-xs text-muted">
        Use um atalho (10, 100 ou 1000) ou informe outro teto entre {MIN_GRADE_SCALE_MAX} e{" "}
        {MAX_GRADE_SCALE_MAX} — por exemplo, prova de 0 a 30.
      </p>
    </fieldset>
  );
}