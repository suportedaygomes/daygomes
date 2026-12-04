"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cargoDisplayName } from "@/lib/editais/activity-kind";
import { themeLabel } from "@/lib/editais/theme-label";
import type { MissedDeadlineRow } from "@/lib/staff/missed-deadline-report";

type Props = {
  rows: MissedDeadlineRow[];
};

export function MissedDeadlinesPanel({ rows }: Props) {
  const [query, setQuery] = useState("");
  const [editalFilter, setEditalFilter] = useState("");

  const editalOptions = useMemo(() => {
    const set = new Set(rows.map((row) => row.editalTitle));
    return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (editalFilter && row.editalTitle !== editalFilter) return false;
      if (!q) return true;
      return (
        row.memberName.toLowerCase().includes(q) ||
        row.editalTitle.toLowerCase().includes(q) ||
        row.cargoName.toLowerCase().includes(q) ||
        row.phaseTitle.toLowerCase().includes(q)
      );
    });
  }, [editalFilter, query, rows]);

  const distinctMembers = useMemo(
    () => new Set(filtered.map((row) => row.memberId)).size,
    [filtered],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="panel-card flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="flex min-w-[12rem] flex-1 flex-col gap-2 text-sm font-medium">
          Buscar membro, edital ou tema
          <input
            type="search"
            className="field-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nome da aluna, edital…"
          />
        </label>
        <label className="flex min-w-[12rem] flex-col gap-2 text-sm font-medium">
          Edital
          <select
            className="field-input"
            value={editalFilter}
            onChange={(event) => setEditalFilter(event.target.value)}
          >
            <option value="">Todos</option>
            {editalOptions.map((title) => (
              <option key={title} value={title}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="text-sm text-muted">
        {filtered.length} tema(s) em atraso · {distinctMembers} membro(s)
      </p>

      {filtered.length === 0 ? (
        <p className="panel-card text-sm text-muted">
          Nenhum membro com prazo perdido nos filtros atuais.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {filtered.map((item) => (
            <li key={`${item.memberId}-${item.phaseNumber}-${item.phaseTitle}-${item.deadlineAt}`}>
              <Link
                href={`/painel/membros/${item.memberId}`}
                className="panel-card block transition hover:border-amber-400/35"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-semibold">{item.memberName}</p>
                    <p className="mt-1 text-sm font-medium text-purple">{item.editalTitle}</p>
                  </div>
                  <p className="text-xs text-red-300">
                    Encerrou{" "}
                    {new Date(item.deadlineAt).toLocaleString("pt-BR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
                <p className="mt-2 text-sm text-muted">
                  {cargoDisplayName(item.cargoName, item.activityKind)} · {item.phaseTitle} (
                  {themeLabel(item.phaseNumber)})
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}