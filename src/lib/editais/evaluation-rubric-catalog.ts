import { parseGradeScaleMax, type EditalGradeScaleMax } from "@/lib/editais/grade-scale";
import {
  emptyEvaluationRubric,
  parseEvaluationRubric,
  validateEvaluationRubric,
  type EditalEvaluationRubric,
} from "@/lib/editais/evaluation-rubric";

export const EVALUATION_RUBRIC_CATALOG_VERSION = 2 as const;

export type EditalRubricCatalogEntry = {
  id: string;
  title: string;
  rubric: EditalEvaluationRubric;
  linkedPhaseIds: string[];
};

export type EditalEvaluationRubricCatalog = {
  version: typeof EVALUATION_RUBRIC_CATALOG_VERSION;
  rubrics: EditalRubricCatalogEntry[];
};

export type EditalPhaseLinkOption = {
  id: string;
  label: string;
  cargoName: string;
  activityKind: "dissertativa" | "estudo_caso";
  phaseNumber: number;
  title: string;
};

export function newRubricCatalogEntryId(): string {
  return crypto.randomUUID();
}

export function emptyRubricCatalogEntry(
  gradeScaleMax: EditalGradeScaleMax = 1000,
  title?: string,
): EditalRubricCatalogEntry {
  return {
    id: newRubricCatalogEntryId(),
    title: title ?? "Critérios avaliativos",
    rubric: emptyEvaluationRubric(gradeScaleMax),
    linkedPhaseIds: [],
  };
}

export function emptyRubricCatalog(
  gradeScaleMax: EditalGradeScaleMax = 1000,
): EditalEvaluationRubricCatalog {
  return {
    version: EVALUATION_RUBRIC_CATALOG_VERSION,
    rubrics: [emptyRubricCatalogEntry(gradeScaleMax, "Critérios avaliativos 1")],
  };
}

function isCatalogShape(value: Record<string, unknown>): boolean {
  return (
    value.version === EVALUATION_RUBRIC_CATALOG_VERSION &&
    Array.isArray(value.rubrics)
  );
}

export function catalogFromSingleRubric(
  rubric: EditalEvaluationRubric,
  opts?: { id?: string; title?: string; linkedPhaseIds?: string[] },
): EditalEvaluationRubricCatalog {
  return {
    version: EVALUATION_RUBRIC_CATALOG_VERSION,
    rubrics: [
      {
        id: opts?.id ?? "default",
        title: opts?.title ?? "Critérios avaliativos",
        rubric,
        linkedPhaseIds: opts?.linkedPhaseIds ?? [],
      },
    ],
  };
}

export function parseEditalEvaluationRubricCatalog(
  value: unknown,
  defaultGradeScaleMax: EditalGradeScaleMax = 1000,
): EditalEvaluationRubricCatalog | null {
  if (!value || typeof value !== "object") return null;

  const row = value as Record<string, unknown>;

  if (isCatalogShape(row)) {
    const rubrics: EditalRubricCatalogEntry[] = [];
    for (const item of row.rubrics as unknown[]) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Partial<EditalRubricCatalogEntry>;
      const id = typeof entry.id === "string" ? entry.id.trim() : "";
      const title = typeof entry.title === "string" ? entry.title.trim() : "";
      const rubric = parseEvaluationRubric(entry.rubric);
      if (!id || !title || !rubric) continue;
      const linkedPhaseIds: string[] = [];
      if (Array.isArray(entry.linkedPhaseIds)) {
        for (const phaseId of entry.linkedPhaseIds) {
          if (typeof phaseId === "string" && phaseId.trim()) {
            linkedPhaseIds.push(phaseId.trim());
          }
        }
      }
      rubrics.push({
        id,
        title,
        rubric: { ...rubric, finalGradeMax: parseGradeScaleMax(rubric.finalGradeMax) },
        linkedPhaseIds,
      });
    }
    return { version: EVALUATION_RUBRIC_CATALOG_VERSION, rubrics };
  }

  const legacy = parseEvaluationRubric(value);
  if (!legacy) return null;
  return catalogFromSingleRubric(legacy);
}

export function resolveCatalogEntry(
  catalog: EditalEvaluationRubricCatalog | null,
  rubricId: string | null | undefined,
): EditalRubricCatalogEntry | null {
  if (!catalog || !rubricId) return null;
  return catalog.rubrics.find((r) => r.id === rubricId) ?? null;
}

export function resolveRubricForPhase(
  catalog: EditalEvaluationRubricCatalog | null,
  phaseId: string,
  phaseRubricId: string | null | undefined,
  columnMax?: unknown,
): EditalEvaluationRubric | null {
  if (!catalog) return null;

  let entry: EditalRubricCatalogEntry | null = null;

  if (phaseRubricId) {
    entry = resolveCatalogEntry(catalog, phaseRubricId);
  }

  if (!entry) {
    entry =
      catalog.rubrics.find((r) => r.linkedPhaseIds.includes(phaseId)) ?? null;
  }

  if (!entry) {
    const withQuesitos = catalog.rubrics.filter((r) => r.rubric.quesitos.length > 0);
    if (
      withQuesitos.length === 1 &&
      withQuesitos[0]!.linkedPhaseIds.length === 0
    ) {
      entry = withQuesitos[0]!;
    }
  }

  if (!entry) return null;

  const rubric = entry.rubric;
  const max = parseGradeScaleMax(rubric.finalGradeMax ?? columnMax);
  return { ...rubric, finalGradeMax: max };
}

export function catalogPrimaryGradeScaleMax(
  catalog: EditalEvaluationRubricCatalog,
): EditalGradeScaleMax {
  let max = 0;
  for (const entry of catalog.rubrics) {
    max = Math.max(max, parseGradeScaleMax(entry.rubric.finalGradeMax));
  }
  return max > 0 ? max : 1000;
}

/** Troca chaves temporárias (criação) pelos IDs reais dos temas no banco. */
export function remapCatalogDraftPhaseLinks(
  catalog: EditalEvaluationRubricCatalog,
  draftKeyToPhaseId: Map<string, string>,
): EditalEvaluationRubricCatalog {
  return {
    ...catalog,
    rubrics: catalog.rubrics.map((entry) => ({
      ...entry,
      linkedPhaseIds: entry.linkedPhaseIds
        .map((id) => draftKeyToPhaseId.get(id))
        .filter((id): id is string => Boolean(id)),
    })),
  };
}

export function catalogHasConfiguredQuesitos(
  catalog: EditalEvaluationRubricCatalog,
): boolean {
  return catalog.rubrics.some((entry) => entry.rubric.quesitos.length > 0);
}

function rubricEntryHasContent(entry: EditalRubricCatalogEntry): boolean {
  return entry.rubric.quesitos.length > 0 || entry.linkedPhaseIds.length > 0;
}

/** Remove blocos vazios criados por engano (ex.: “+ Adicionar método” sem quesitos). */
export function pruneRubricCatalogForSave(
  catalog: EditalEvaluationRubricCatalog,
  defaultGradeScaleMax: EditalGradeScaleMax = 1000,
): EditalEvaluationRubricCatalog {
  const withContent = catalog.rubrics.filter(rubricEntryHasContent);
  if (!withContent.length) {
    return emptyRubricCatalog(defaultGradeScaleMax);
  }
  if (withContent.length === catalog.rubrics.length) {
    return catalog;
  }
  return { ...catalog, rubrics: withContent };
}

export function buildPhaseRubricIdMap(
  catalog: EditalEvaluationRubricCatalog,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of catalog.rubrics) {
    for (const phaseId of entry.linkedPhaseIds) {
      map.set(phaseId, entry.id);
    }
  }
  return map;
}

export function catalogsEqual(
  a: EditalEvaluationRubricCatalog,
  b: EditalEvaluationRubricCatalog,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function validateRubricCatalogForPublish(
  catalog: EditalEvaluationRubricCatalog,
  allPhaseIds: string[],
): { ok: true } | { ok: false; message: string } {
  const assigned = new Map<string, string>();
  const validPhaseIds = new Set(allPhaseIds);

  for (const entry of catalog.rubrics) {
    const title = entry.title.trim() || "Sem título";
    if (entry.rubric.quesitos.length > 0) {
      const check = validateEvaluationRubric({
        ...entry.rubric,
        finalGradeMax: parseGradeScaleMax(entry.rubric.finalGradeMax),
      });
      if (!check.ok) {
        return { ok: false, message: `${title}: ${check.message}` };
      }
    }

    for (const phaseId of entry.linkedPhaseIds) {
      if (!validPhaseIds.has(phaseId)) continue;
      if (assigned.has(phaseId)) {
        return {
          ok: false,
          message:
            "Cada tema só pode ter um critério avaliativo. Há um tema vinculado a mais de um bloco.",
        };
      }
      assigned.set(phaseId, entry.id);
    }
  }

  const rubricsWithQuesitos = catalog.rubrics.filter((r) => r.rubric.quesitos.length > 0);
  if (!rubricsWithQuesitos.length) {
    return { ok: true };
  }

  if (!allPhaseIds.length) {
    return { ok: true };
  }

  const singleRubricLegacy =
    rubricsWithQuesitos.length === 1 && rubricsWithQuesitos[0]!.linkedPhaseIds.length === 0;
  if (singleRubricLegacy) {
    return { ok: true };
  }

  if (rubricsWithQuesitos.length <= 1) {
    return { ok: true };
  }

  for (const phaseId of allPhaseIds) {
    if (!assigned.has(phaseId)) {
      return {
        ok: false,
        message:
          "Vincule cada tema a um critério avaliativo antes de publicar (use “Vincular ao tema”).",
      };
    }
  }

  return { ok: true };
}

/** API / banco: objeto JSON gravado em evaluation_rubric */
export function serializeRubricCatalog(
  catalog: EditalEvaluationRubricCatalog,
): EditalEvaluationRubricCatalog {
  const pruned = pruneRubricCatalogForSave(
    catalog,
    catalogPrimaryGradeScaleMax(catalog),
  );
  return {
    version: EVALUATION_RUBRIC_CATALOG_VERSION,
    rubrics: pruned.rubrics.map((entry) => ({
      id: entry.id,
      title: entry.title.trim(),
      linkedPhaseIds: [...entry.linkedPhaseIds],
      rubric: {
        ...entry.rubric,
        finalGradeMax: parseGradeScaleMax(entry.rubric.finalGradeMax),
        quesitos: entry.rubric.quesitos.map((q) => ({
          ...q,
          code: q.code.trim().toUpperCase(),
        })),
      },
    })),
  };
}