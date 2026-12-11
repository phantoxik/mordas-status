import registryJson from "../../registry/services.json";

/** Stebimų paslaugų registras build metu. Čia tik viešai leistini laukai – patikrų adresai niekada nerodomi. */
export type RegService = {
  id: string;
  group: string;
  name: { en: string; lt: string };
  description: { en: string; lt: string };
  publicUrl?: string;
  monitored: boolean;
  probe?: { interval: number };
};

export const registryServices = (registryJson as { services: RegService[] }).services;
export const registryGroups = (registryJson as { groups: { id: string; name: { en: string; lt: string } }[] }).groups;
export const monitoredServices = registryServices.filter((s) => s.monitored);
export const notMonitoredServices = registryServices.filter((s) => !s.monitored);
export const checkMinutes = Math.round(Math.min(...monitoredServices.map((s) => s.probe?.interval ?? 300)) / 60);
