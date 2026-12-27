import {
  isMemberPhaseDeadlineExpired,
  memberSubmissionDeadlinesEnforced,
  resolveMemberPhaseDeadlineAt,
} from "@/lib/editais/member-phase-deadline";

const BRAZIL_TZ = "America/Sao_Paulo";
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function brazilCalendarDateYmd(date: Date = new Date()): string {
  return date.toLocaleDateString("en-CA", { timeZone: BRAZIL_TZ });
}

export function parseSubmissionValidUntilFromDb(
  value: unknown,
): string | null {
  if (value == null || value === "") return null;
  const raw = String(value).trim();
  const match = DATE_RE.exec(raw);
  if (!match) return null;
  const [, y, m, d] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

export function parseSubmissionValidUntilInput(
  value: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: false, message: "Informe a validade para envio das atividades." };
  }
  const parsed = parseSubmissionValidUntilFromDb(trimmed);
  if (!parsed) {
    return { ok: false, message: "Data de validade inválida." };
  }
  return { ok: true, value: parsed };
}

export function formatSubmissionValidUntilForInput(value: string | null | undefined): string {
  return parseSubmissionValidUntilFromDb(value) ?? "";
}

export function formatSubmissionValidUntilLabel(value: string | null | undefined): string {
  const ymd = parseSubmissionValidUntilFromDb(value);
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  const local = new Date(y, m - 1, d);
  return local.toLocaleDateString("pt-BR", { dateStyle: "long" });
}

export function isPastSubmissionValidUntil(
  validUntilYmd: string | null | undefined,
  now = new Date(),
): boolean {
  const ymd = parseSubmissionValidUntilFromDb(validUntilYmd);
  if (!ymd) return false;
  return brazilCalendarDateYmd(now) > ymd;
}

export type MemberSubmissionDeadlineContext = {
  submissionValidUntil?: string | null;
  enrolledAt: string;
  phaseNumber?: number;
  submissionPeriodDays: number;
  phasesInCargo: number;
  legacyDeadlineAt?: string | null;
};

/** ISO usado na UI (fim do último dia de validade no fuso do Brasil). */
export function resolveMemberSubmissionDeadlineAt(
  ctx: MemberSubmissionDeadlineContext,
): string {
  const validUntil = parseSubmissionValidUntilFromDb(ctx.submissionValidUntil);
  if (validUntil) {
    const [y, m, d] = validUntil.split("-").map(Number);
    return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
  }

  return resolveMemberPhaseDeadlineAt({
    enrolledAt: ctx.enrolledAt,
    phaseNumber: ctx.phaseNumber,
    submissionPeriodDays: ctx.submissionPeriodDays,
    phasesInCargo: ctx.phasesInCargo,
    legacyDeadlineAt: ctx.legacyDeadlineAt,
  });
}

export function isMemberSubmissionDeadlineExpired(
  ctx: MemberSubmissionDeadlineContext,
  nowMs = Date.now(),
): boolean {
  if (!memberSubmissionDeadlinesEnforced()) return false;

  const validUntil = parseSubmissionValidUntilFromDb(ctx.submissionValidUntil);
  if (validUntil) {
    return isPastSubmissionValidUntil(validUntil, new Date(nowMs));
  }

  const legacyAt = resolveMemberPhaseDeadlineAt({
    enrolledAt: ctx.enrolledAt,
    phaseNumber: ctx.phaseNumber,
    submissionPeriodDays: ctx.submissionPeriodDays,
    phasesInCargo: ctx.phasesInCargo,
    legacyDeadlineAt: ctx.legacyDeadlineAt,
  });
  return isMemberPhaseDeadlineExpired(legacyAt, nowMs);
}