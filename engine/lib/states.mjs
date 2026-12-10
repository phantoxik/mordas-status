// Paslaugų būsenos (MONITORING-CONTRACT.md §3). Būsena visada išvedama iš matavimų.

export const STATES = [
  "operational",
  "degraded",
  "partial_outage",
  "major_outage",
  "maintenance",
  "unknown",
  "not_monitored",
];

/** Poveikio svoris: kuo didesnis, tuo blogiau. maintenance – planuota, todėl žemiau nei degraded. */
export const IMPACT_RANK = {
  operational: 0,
  maintenance: 1,
  degraded: 2,
  partial_outage: 3,
  major_outage: 4,
};

export function isOutageClass(state) {
  return state === "degraded" || state === "partial_outage" || state === "major_outage";
}

export function worstImpact(states) {
  let worst = "operational";
  for (const s of states) {
    if (s in IMPACT_RANK && IMPACT_RANK[s] > IMPACT_RANK[worst]) worst = s;
  }
  return worst;
}

/**
 * Bendra būsena pagal visų paslaugų būsenas.
 * Taisyklė: „All systems operational“ rodoma tik tada, kai KIEKVIENA stebima paslauga pasirodo operational.
 * Jei bent viena stebima paslauga Unknown – negalima teigti, kad viskas veikia.
 */
export function overallState(states) {
  const monitored = states.filter((s) => s !== "not_monitored");
  if (monitored.length === 0) return "not_monitored";
  const impact = worstImpact(monitored);
  if (IMPACT_RANK[impact] >= IMPACT_RANK.degraded) return impact;
  if (monitored.every((s) => s === "unknown")) return "unknown";
  if (monitored.some((s) => s === "unknown")) return "unknown_some";
  if (monitored.some((s) => s === "maintenance")) return "maintenance";
  return "operational";
}
