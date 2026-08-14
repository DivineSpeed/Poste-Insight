import { PredictionMetric } from "@prisma/client";
import { env } from "../../config/env";
import type { PredictedChangeSignal } from "../metrics/metrics.service";

// Metric-specific decision framing, baked into the prompt rather than left
// for the model to invent — project-description.md's own stated purpose for
// forecasting is "informs practical decisions — staffing levels, counter
// hours, resourcing — before a busy period hits," not just restating a
// number. Clients/OpsCount are both about how much work is coming through
// the door (staffing/counter-hours); Revenue is about resourcing/cash-flow.
const METRIC_LABELS: Record<PredictionMetric, string> = {
  [PredictionMetric.CLIENTS_COUNT]: "le nombre de clients",
  [PredictionMetric.OPS_COUNT]: "le volume d'opérations",
  [PredictionMetric.REVENUE]: "le chiffre d'affaires",
};

const METRIC_DECISION_FRAMING: Record<PredictionMetric, string> = {
  [PredictionMetric.CLIENTS_COUNT]: "les niveaux d'effectifs et les horaires de guichet",
  [PredictionMetric.OPS_COUNT]: "la charge de travail et les effectifs nécessaires au traitement des opérations",
  [PredictionMetric.REVENUE]: "les ressources et la trésorerie du bureau",
};

const METRIC_UNITS: Record<PredictionMetric, string> = {
  [PredictionMetric.CLIENTS_COUNT]: "clients",
  [PredictionMetric.OPS_COUNT]: "opérations",
  [PredictionMetric.REVENUE]: "TND",
};

// French: the AI-generated insight text is user-facing product copy, same
// as every other UI string — implementation-plan.md's locked "French only
// for this project's scope" isn't a frontend-only rule (same reasoning
// anomalyAnalysis.prompts.ts already states).
//
// Three fields, not one paragraph — the frontend renders each as its own
// visual element (a bold headline, two icon-led rows) instead of a prose
// block, matching every other tooltip/explanatory panel in this app. A
// fourth field ("urgency") was considered and dropped — not needed.
// Deliberately no "trend"/"confidence level" field: those are derivable
// directly from the numbers already given below (changePercent's sign, the
// confidence band's width), so asking the model to also state them would
// risk a second, possibly-disagreeing source of truth for something we can
// already compute exactly — the frontend renders those itself from data it
// already has (same reasoning modules.md/module H already applies to
// anomaly severity never being derived from anomaly_score).
export const INSIGHT_SYSTEM_PROMPT = `Tu es un analyste des opérations pour La Poste Tunisienne. Tu aides les responsables de bureau de
poste à anticiper l'activité à venir et à prendre de meilleures décisions opérationnelles à partir de
prévisions déjà calculées. On te donne une prévision pour une métrique précise d'un bureau. Réponds
uniquement avec un objet JSON valide de la forme {"headline": string, "explanation": string, "recommendation": string}.
- "headline" : une phrase courte et percutante (moins de 12 mots) qui résume l'essentiel — ce qui va
  se passer, pas les chiffres eux-mêmes.
- "explanation" : une à deux phrases qui expliquent ce que la prévision indique concrètement pour le
  bureau, sans répéter le contenu de "headline".
- "recommendation" : une suggestion concrète et actionnable, en lien direct avec les décisions
  concernées ci-dessous.
- Utilise uniquement les chiffres fournis ci-dessous. N'invente jamais une statistique, une
  comparaison ou une tendance qui ne t'est pas donnée. "headline" reste qualitatif, sans chiffre
  précis (l'écart en pourcentage est déjà affiché à côté) ; "explanation" peut et doit s'appuyer sur
  les chiffres donnés pour justifier son propos.
- Si un intervalle de confiance est fourni et qu'il est large par rapport à la valeur prévue,
  reconnais l'incertitude dans "explanation" au lieu de présenter la prévision comme certaine.`;

export interface InsightPeakMonth {
  periodStart: Date;
  predictedValue: number;
  confidenceLow: number | null;
  confidenceHigh: number | null;
}

export function buildInsightUserPrompt(metric: PredictionMetric, signal: PredictedChangeSignal, peakMonth: InsightPeakMonth | null): string {
  const unit = METRIC_UNITS[metric];

  const baselineLine =
    signal.baselineValue === null
      ? "Valeur de référence : aucune donnée historique disponible pour comparer."
      : `Valeur de référence (période équivalente précédente, ${env.PREDICTION_DAILY_WINDOW_DAYS} jours) : ${Math.round(signal.baselineValue)} ${unit}.`;

  const changeLine = signal.changePercent === null ? "" : `Évolution prévue par rapport à cette référence : ${signal.changePercent.toFixed(1)}%.\n`;

  const peakMonthLine =
    peakMonth === null
      ? "Mois de pointe : aucune donnée mensuelle disponible sur l'horizon prévisionnel."
      : `Mois de pointe prévu sur l'horizon disponible : ${peakMonth.periodStart.toISOString().slice(0, 7)}, avec ${Math.round(peakMonth.predictedValue)} ${unit} prévus` +
        (peakMonth.confidenceLow !== null && peakMonth.confidenceHigh !== null
          ? ` (intervalle de confiance : ${Math.round(peakMonth.confidenceLow)} – ${Math.round(peakMonth.confidenceHigh)} ${unit}).`
          : " (aucun intervalle de confiance fourni par le modèle pour ce mois).");

  return `Métrique : ${METRIC_LABELS[metric]}. Les décisions concernées sont typiquement ${METRIC_DECISION_FRAMING[metric]}.

Prévision pour les ${env.PREDICTION_DAILY_WINDOW_DAYS} prochains jours : ${signal.predictedValue === null ? "aucune donnée" : `${Math.round(signal.predictedValue)} ${unit}`}.
${baselineLine}
${changeLine}${peakMonthLine}`;
}
