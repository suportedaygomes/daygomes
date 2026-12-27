import type { EditalEvaluationRubricCatalog } from "@/lib/editais/evaluation-rubric-catalog";
import { catalogsEqual } from "@/lib/editais/evaluation-rubric-catalog";
import type { EditalEditFormSnapshot } from "@/lib/editais/edital-edit-draft";

export type EditalAdminDraftRow = {
  edital_id: string;
  published_revision: string;
  structure: EditalEditFormSnapshot | null;
  evaluation_rubric: EditalEvaluationRubricCatalog | null;
  updated_at: string;
  updated_by: string | null;
};

export type EditalAdminDraftView = {
  publishedRevision: string;
  structure: EditalEditFormSnapshot | null;
  evaluationRubricCatalog: EditalEvaluationRubricCatalog | null;
  updatedAt: string;
};

export type EditalAdminDraftPatch = {
  publishedRevision: string;
  structure?: EditalEditFormSnapshot | null;
  evaluationRubricCatalog?: EditalEvaluationRubricCatalog | null;
};

export function mapEditalAdminDraft(row: EditalAdminDraftRow): EditalAdminDraftView {
  return {
    publishedRevision: row.published_revision,
    structure: row.structure,
    evaluationRubricCatalog: row.evaluation_rubric,
    updatedAt: row.updated_at,
  };
}

export function rubricCatalogsEqual(
  a: EditalEvaluationRubricCatalog,
  b: EditalEvaluationRubricCatalog,
) {
  return catalogsEqual(a, b);
}