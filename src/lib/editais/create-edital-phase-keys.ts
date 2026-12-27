import { cargoDisplayName } from "@/lib/editais/activity-kind";
import type { EditalPhaseLinkOption } from "@/lib/editais/evaluation-rubric-catalog";
import { themeLabel } from "@/lib/editais/theme-label";
import type { CargoInput, PhaseInput } from "@/lib/editais/types";

export function newPhaseClientKey(): string {
  return crypto.randomUUID();
}

export function withPhaseClientKey(phase: PhaseInput): PhaseInput {
  return phase.clientKey ? phase : { ...phase, clientKey: newPhaseClientKey() };
}

export function normalizeCreateCargos(cargos: CargoInput[]): CargoInput[] {
  return cargos.map((cargo) => ({
    ...cargo,
    phasesDissertativa: cargo.phasesDissertativa.map(withPhaseClientKey),
    phasesEstudoCaso: cargo.phasesEstudoCaso.map(withPhaseClientKey),
  }));
}

export function collectCreatePhaseClientKeys(cargos: CargoInput[]): string[] {
  const keys: string[] = [];
  for (const cargo of cargos) {
    if (cargo.offersDissertativa) {
      for (const phase of cargo.phasesDissertativa) {
        if (phase.clientKey) keys.push(phase.clientKey);
      }
    }
    if (cargo.offersEstudoCaso) {
      for (const phase of cargo.phasesEstudoCaso) {
        if (phase.clientKey) keys.push(phase.clientKey);
      }
    }
  }
  return keys;
}

export function buildCreatePhaseLinkOptions(cargos: CargoInput[]): EditalPhaseLinkOption[] {
  const options: EditalPhaseLinkOption[] = [];

  for (const cargo of cargos) {
    const cargoName = cargo.name.trim().toUpperCase() || "CARGO";

    if (cargo.offersDissertativa) {
      cargo.phasesDissertativa.forEach((phase, index) => {
        const key = phase.clientKey;
        if (!key) return;
        const phaseNumber = index + 1;
        options.push({
          id: key,
          cargoName,
          activityKind: "dissertativa",
          phaseNumber,
          title: phase.title.trim() || themeLabel(phaseNumber),
          label: `${cargoDisplayName(cargoName, "dissertativa")} · ${themeLabel(phaseNumber)}`,
        });
      });
    }

    if (cargo.offersEstudoCaso) {
      cargo.phasesEstudoCaso.forEach((phase, index) => {
        const key = phase.clientKey;
        if (!key) return;
        const phaseNumber = index + 1;
        options.push({
          id: key,
          cargoName,
          activityKind: "estudo_caso",
          phaseNumber,
          title: phase.title.trim() || themeLabel(phaseNumber),
          label: `${cargoDisplayName(cargoName, "estudo_caso")} · ${themeLabel(phaseNumber)}`,
        });
      });
    }
  }

  return options;
}