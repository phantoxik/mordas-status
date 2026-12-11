// Dvikalbiai tekstai, kuriuos kuria variklis (incidentų pranešimai, laiškai). Svetainės sąsajos tekstai – src/content.

export const STATE_NAME = {
  operational: { en: "Operational", lt: "Veikia" },
  degraded: { en: "Degraded Performance", lt: "Sulėtėjęs veikimas" },
  partial_outage: { en: "Partial Outage", lt: "Dalinis sutrikimas" },
  major_outage: { en: "Major Outage", lt: "Didelis sutrikimas" },
  maintenance: { en: "Under Maintenance", lt: "Techninė priežiūra" },
  unknown: { en: "Unknown", lt: "Nežinoma" },
  not_monitored: { en: "Not Monitored", lt: "Nestebima" },
};

export const INCIDENT_STATUS_NAME = {
  investigating: { en: "Investigating", lt: "Tiriama" },
  identified: { en: "Identified", lt: "Priežastis nustatyta" },
  monitoring: { en: "Monitoring", lt: "Stebima" },
  resolved: { en: "Resolved", lt: "Išspręsta" },
};

/** Automatiniai incidento pranešimai (be išgalvotų priežasčių: sakoma tik tai, kas išmatuota). */
export function autoUpdateText(u, nameOf) {
  const impact = STATE_NAME[u.params?.impact]?.en ?? "";
  const impactLt = STATE_NAME[u.params?.impact]?.lt ?? "";
  const svc = u.params?.service ? nameOf(u.params.service) : null;
  switch (u.key) {
    case "detected":
      return {
        en: `Automated monitoring confirmed a problem (${impact}). We are investigating.`,
        lt: `Automatinė stebėsena patvirtino sutrikimą (${impactLt}). Tiriame priežastį.`,
      };
    case "service_added":
      return {
        en: `Another service is affected: ${svc?.en}.`,
        lt: `Paveikta dar viena paslauga: ${svc?.lt}.`,
      };
    case "impact_increased":
      return { en: `${svc?.en}: impact increased to ${impact}.`, lt: `${svc?.lt}: poveikis padidėjo iki lygio „${impactLt}“.` };
    case "impact_decreased":
      return { en: `${svc?.en}: impact decreased to ${impact}.`, lt: `${svc?.lt}: poveikis sumažėjo iki lygio „${impactLt}“.` };
    case "service_recovered":
      return { en: `${svc?.en} is responding normally again.`, lt: `${svc?.lt} vėl veikia įprastai.` };
    case "resolved":
      return {
        en: "Automated monitoring confirmed that all affected services are operating normally again.",
        lt: "Automatinė stebėsena patvirtino, kad visos paveiktos paslaugos vėl veikia įprastai.",
      };
    default:
      return { en: "", lt: "" };
  }
}

export function incidentTitle(merged, nameOf) {
  if (merged.manual?.title) return merged.manual.title;
  const ids = merged.services.map((s) => s.id);
  if (ids.length > 1) return { en: "Multiple services affected", lt: "Paveikta kelios paslaugos" };
  const n = nameOf(ids[0]);
  const imp = merged.peakImpact;
  const verbEn = imp === "degraded" ? "Degraded performance" : imp === "partial_outage" ? "Partial outage" : "Service outage";
  const verbLt = imp === "degraded" ? "Sulėtėjęs veikimas" : imp === "partial_outage" ? "Dalinis sutrikimas" : "Paslaugos sutrikimas";
  return { en: `${verbEn}: ${n.en}`, lt: `${verbLt}: ${n.lt}` };
}

/** Bendros būsenos antraštė (tas pats žodynas kaip svetainėje). */
export const OVERALL_TEXT = {
  operational: { en: "All systems operational", lt: "Visos sistemos veikia" },
  unknown_some: { en: "Some systems have an unknown status", lt: "Kai kurių sistemų būsena nežinoma" },
  unknown: { en: "Status unknown", lt: "Būsena nežinoma" },
  degraded: { en: "Some systems are slower than usual", lt: "Kai kurios sistemos veikia lėčiau" },
  partial_outage: { en: "Partial outage", lt: "Dalinis sutrikimas" },
  major_outage: { en: "Major outage", lt: "Didelis sutrikimas" },
  maintenance: { en: "Planned maintenance in progress", lt: "Vyksta planuota priežiūra" },
  not_monitored: { en: "Monitoring is not connected yet", lt: "Stebėsena dar neprijungta" },
};
