import type { Anomaly } from "@prisma/client";
import { PATTERN_HISTORY_WINDOW_DAYS } from "./anomaly.constants";

// French: the AI-generated description/pattern-insight is user-facing
// product copy, same as every other UI string — implementation-plan.md's
// locked "French only for this project's scope" isn't a frontend-only rule.
// anomaly_score is deliberately never included here — modules.md/module H
// are explicit that severity is NOT derived from anomaly_score (statistical
// unusualness vs. business risk are different things); only `details` (and,
// for the pattern-insight, recent history) should ever influence it.
export const ANOMALY_ANALYSIS_SYSTEM_PROMPT = `Tu es un analyste des opérations pour La Poste Tunisienne. On te donne les détails
bruts d'une anomalie opérationnelle détectée par un modèle de détection statistique, ainsi que
l'historique récent des anomalies de ce même bureau de poste. Réponds uniquement avec un objet JSON
valide de la forme {"description": string, "severity": "LOW" | "MEDIUM" | "HIGH", "patternInsight": string | null}.
- "description": une description brève et claire de l'anomalie, en français, à destination d'un
  responsable de bureau ou d'un administrateur.
- "severity": ton évaluation du risque métier (LOW, MEDIUM, ou HIGH) basée uniquement sur les
  détails de l'opération elle-même (jamais sur un score statistique qui ne t'est pas fourni).
- "patternInsight": une courte note en français si les anomalies récentes de ce bureau (fournies
  ci-dessous) révèlent un schéma récurrent réellement significatif, sinon null. Ne force jamais une
  conclusion sur un historique qui ne la justifie pas.`;

export function buildAnomalyAnalysisUserPrompt(anomaly: Anomaly, recentHistory: Anomaly[]): string {
  const historyLines =
    recentHistory.length === 0
      ? "(aucune anomalie récente pour ce bureau)"
      : recentHistory.map((entry) => `- ${entry.occurredAt.toISOString()}: ${JSON.stringify(entry.details)}`).join("\n");

  return `Anomalie à analyser (survenue le ${anomaly.occurredAt.toISOString()}) :
${JSON.stringify(anomaly.details)}

Anomalies des ${PATTERN_HISTORY_WINDOW_DAYS} derniers jours pour ce même bureau :
${historyLines}`;
}
