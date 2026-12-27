import type { ActivityKind } from "@/lib/editais/activity-kind";
import type { EditalEvaluationRubricCatalog } from "@/lib/editais/evaluation-rubric-catalog";

export type PhaseInput = {
  /** Chave estável no rascunho de criação (vincula critérios antes do tema existir no banco). */
  clientKey?: string;
  title: string;
  description: string;
};

export type PhaseEditInput = PhaseInput & {
  id?: string;
  activityKind: ActivityKind;
};

export type CargoInput = {
  name: string;
  offersDissertativa: boolean;
  offersEstudoCaso: boolean;
  phasesDissertativa: PhaseInput[];
  phasesEstudoCaso: PhaseInput[];
};

export type CargoEditInput = {
  id?: string;
  name: string;
  offersDissertativa: boolean;
  offersEstudoCaso: boolean;
  phases: PhaseEditInput[];
};

export type UpdateEditalInput = {
  editalId: string;
  title: string;
  submissionValidUntil: string;
  defaultCorrectionQuota: number;
  cargos: CargoEditInput[];
};

export type CreateEditalInput = {
  title: string;
  submissionValidUntil: string;
  defaultCorrectionQuota: number;
  cargos: CargoInput[];
  evaluationRubricCatalog?: EditalEvaluationRubricCatalog | null;
};
