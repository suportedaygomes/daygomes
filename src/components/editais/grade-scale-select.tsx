"use client";

import {
  GRADE_SCALE_OPTIONS,
  gradeScaleRangeLabel,
  parseGradeScaleMax,
  type EditalGradeScaleMax,
} from "@/lib/editais/grade-scale";

type Props = {
  value: EditalGradeScaleMax;
  onChange: (next: EditalGradeScaleMax) => void;
  id?: string;
};

export function GradeScaleSelect({ value, onChange, id }: Props) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-medium">Escala da nota final do edital</legend>
      <p className="text-sm text-muted">
        Define o intervalo da nota que o corretor informa (ou que o sistema calcula) e como o membro
        vê o resultado neste edital.
      </p>
      <div className="flex flex-wrap gap-3">
        {GRADE_SCALE_OPTIONS.map((option) => {
          const inputId = id ? `${id}-${option}` : `grade-scale-${option}`;
          return (
            <label
              key={option}
              htmlFor={inputId}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-3 text-sm transition ${
                value === option
                  ? "border-purple/50 bg-purple/10"
                  : "border-white/10 hover:border-white/20"
              }`}
            >
              <input
                id={inputId}
                type="radio"
                name={id ?? "grade-scale"}
                className="sr-only"
                checked={value === option}
                onChange={() => onChange(parseGradeScaleMax(option))}
              />
              <span className="font-semibold">{gradeScaleRangeLabel(option)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}