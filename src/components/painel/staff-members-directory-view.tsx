"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatCpf } from "@/lib/cpf";
import {
  EMPTY_STAFF_MEMBER_FILTERS,
  filterStaffMemberDirectory,
  type StaffMemberDirectoryFilters,
} from "@/lib/members/filter-staff-member-directory";
import type { StaffMemberDirectoryRow } from "@/lib/members/staff-member-directory";

type StaffMembersDirectoryViewProps = {
  members: StaffMemberDirectoryRow[];
};

function formatWhatsApp(value: string | null) {
  const digits = (value ?? "").replace(/\D/g, "");
  if (!digits) return "—";
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return value;
}

function formatJoinedAt(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function StaffMembersDirectoryView({ members }: StaffMembersDirectoryViewProps) {
  const [filters, setFilters] = useState<StaffMemberDirectoryFilters>(EMPTY_STAFF_MEMBER_FILTERS);

  const filtered = useMemo(
    () => filterStaffMemberDirectory(members, filters),
    [members, filters],
  );

  const hasActiveFilters = Object.values(filters).some((value) => value.trim().length > 0);

  function setField<K extends keyof StaffMemberDirectoryFilters>(key: K, value: string) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="panel-card flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-sm font-semibold">Buscar membros</h2>
          {hasActiveFilters ? (
            <button
              type="button"
              className="text-sm font-medium text-purple hover:underline"
              onClick={() => setFilters(EMPTY_STAFF_MEMBER_FILTERS)}
            >
              Limpar filtros
            </button>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Nome
            <input
              type="search"
              className="field-input"
              placeholder="Parte do nome"
              value={filters.name}
              onChange={(e) => setField("name", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            E-mail
            <input
              type="search"
              className="field-input"
              placeholder="exemplo@gmail.com"
              value={filters.email}
              onChange={(e) => setField("email", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            CPF
            <input
              type="search"
              className="field-input"
              placeholder="Somente números ou formatado"
              value={filters.cpf}
              onChange={(e) => setField("cpf", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Telefone
            <input
              type="search"
              className="field-input"
              placeholder="DDD + número"
              value={filters.phone}
              onChange={(e) => setField("phone", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Entrada a partir de
            <input
              type="date"
              className="field-input"
              value={filters.joinedFrom}
              onChange={(e) => setField("joinedFrom", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Entrada até
            <input
              type="date"
              className="field-input"
              value={filters.joinedTo}
              onChange={(e) => setField("joinedTo", e.target.value)}
            />
          </label>
        </div>
        <p className="text-sm text-muted">
          Exibindo <strong className="text-foreground">{filtered.length}</strong> de{" "}
          <strong className="text-foreground">{members.length}</strong> membros
        </p>
      </div>

      <div className="rounded-2xl border border-white/10">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-white/[0.04] text-xs text-muted sm:text-sm">
            <tr>
              <th className="w-[min(42%,1fr)] px-2 py-2.5 font-medium sm:px-3 sm:py-3">
                Membro
              </th>
              <th className="hidden w-[4.75rem] px-1 py-2.5 font-medium tabular-nums sm:table-cell sm:px-2 sm:py-3">
                Entrada
              </th>
              <th
                className="w-[2.75rem] px-1 py-2.5 text-center font-medium sm:w-[3.25rem] sm:px-2 sm:py-3"
                title="Editais vinculados"
              >
                Ed.
              </th>
              <th
                className="w-[3.25rem] px-1 py-2.5 text-center font-medium sm:w-[4rem] sm:px-2 sm:py-3"
                title="Correções usadas"
              >
                <span className="sm:hidden">Us.</span>
                <span className="hidden sm:inline">Usadas</span>
              </th>
              <th
                className="w-[4.5rem] px-1 py-2.5 text-center font-medium sm:w-[5.5rem] sm:px-2 sm:py-3"
                title="Correções disponíveis / cota total"
              >
                <span className="sm:hidden">Disp.</span>
                <span className="hidden sm:inline">Dispon.</span>
              </th>
              <th className="w-[2.75rem] px-1 py-2.5 font-medium sm:w-[3.25rem] sm:px-2 sm:py-3" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((member) => (
              <tr key={member.id} className="border-t border-white/8">
                <td className="px-2 py-2.5 sm:px-3 sm:py-3">
                  <div className="flex items-center gap-2 sm:gap-3">
                    {member.avatarUrl ? (
                      <Image
                        src={member.avatarUrl}
                        alt=""
                        width={36}
                        height={36}
                        className="size-9 shrink-0 rounded-full object-cover sm:size-10"
                      />
                    ) : (
                      <span
                        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-purple/25 text-sm font-semibold text-purple sm:size-10"
                        aria-hidden
                      >
                        {(member.full_name?.trim() || member.email || "?").charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium leading-snug">
                        {member.full_name?.trim() || "Sem nome"}
                      </p>
                      <p className="truncate text-[11px] text-muted sm:text-xs">
                        {member.email?.trim() || "—"}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-muted/90 sm:hidden">
                        {member.cpf ? formatCpf(member.cpf) : formatWhatsApp(member.whatsapp)}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="hidden px-1 py-2.5 text-xs text-muted tabular-nums sm:table-cell sm:px-2 sm:py-3 sm:text-sm">
                  {formatJoinedAt(member.joinedAt)}
                </td>
                <td className="px-1 py-2.5 text-center tabular-nums sm:px-2 sm:py-3">
                  {member.editalCount}
                </td>
                <td className="px-1 py-2.5 text-center tabular-nums sm:px-2 sm:py-3">
                  {member.correctionsUsed}
                </td>
                <td className="px-1 py-2.5 text-center sm:px-2 sm:py-3">
                  <span className="block text-xs tabular-nums leading-tight sm:text-sm">
                    {member.correctionsRemaining}
                    <span className="text-muted"> / {member.correctionsQuota}</span>
                  </span>
                  {member.correctionsQuota === 0 && member.editalCount > 0 ? (
                    <span className="mt-0.5 block text-[10px] leading-tight text-muted">
                      conteúdo
                    </span>
                  ) : null}
                </td>
                <td className="px-1 py-2.5 text-right sm:px-2 sm:py-3">
                  <Link
                    href={`/painel/membros/${member.id}`}
                    className="text-xs font-medium text-purple hover:underline sm:text-sm"
                  >
                    Ver
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!members.length ? (
          <p className="px-4 py-8 text-sm text-muted">Nenhum membro cadastrado ainda.</p>
        ) : !filtered.length ? (
          <p className="px-4 py-8 text-sm text-muted">
            Nenhum membro corresponde aos filtros aplicados.
          </p>
        ) : null}
      </div>

      {members.length > 0 ? (
        <p className="text-xs text-muted">
          <strong>Entrada:</strong> data de criação da conta (a partir de telas médias). CPF e telefone
          aparecem na ficha ao clicar em Ver. <strong>Ed.</strong> = editais; <strong>Usadas</strong>{" "}
          e <strong>Disp.</strong> = correções (disponíveis / cota total, soma de todas as mentorias).{" "}
          <strong>0 / 0</strong> = só conteúdo; <strong>0 / N</strong> = cota esgotada.
        </p>
      ) : null}
    </div>
  );
}
