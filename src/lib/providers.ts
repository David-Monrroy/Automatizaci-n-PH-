export const providerFrequencies = [
  "UNICA",
  "MENSUAL",
  "BIMESTRAL",
  "TRIMESTRAL",
  "SEMESTRAL",
  "ANUAL",
  "SEGUN_NECESIDAD",
] as const;

export type ProviderFrequency = (typeof providerFrequencies)[number];

export const providerFrequencyLabels: Record<ProviderFrequency, string> = {
  UNICA: "Única vez",
  MENSUAL: "Mensual",
  BIMESTRAL: "Bimestral",
  TRIMESTRAL: "Trimestral",
  SEMESTRAL: "Semestral",
  ANUAL: "Anual",
  SEGUN_NECESIDAD: "Según necesidad",
};

export function providerFrequencyLabel(value: string | null) {
  if (!value) return "Sin definir";
  return providerFrequencyLabels[value as ProviderFrequency] ?? value;
}
