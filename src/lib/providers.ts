import { z } from "zod";

export const providerDocumentTypes = ["CC", "CE", "PASAPORTE", "NIT", "OTRO"] as const;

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

const dateSchema = z.union([z.iso.date("La fecha no es válida"), z.literal("")]);

export const providerSchema = z
  .object({
    tipoDocumento: z.enum(providerDocumentTypes),
    numeroDocumento: z.string().trim().min(3, "Escribe el documento o NIT del proveedor").max(40),
    nombre: z.string().trim().min(2, "Escribe el nombre de la empresa o proveedor").max(180),
    servicio: z.string().trim().min(2, "Escribe el servicio que presta").max(180),
    nombreContacto: z.string().trim().max(180),
    cargoContacto: z.string().trim().max(120),
    correo: z.union([z.email("El correo no es válido").max(320), z.literal("")]),
    telefono: z.string().trim().max(40),
    frecuencia: z.union([z.enum(providerFrequencies), z.literal("")]),
    requiereContrato: z.boolean(),
    fechaInicioContrato: dateSchema,
    fechaFinContrato: dateSchema,
    observaciones: z.string().trim().max(2000),
  })
  .superRefine((data, context) => {
    if (data.requiereContrato && data.fechaInicioContrato && data.fechaFinContrato && data.fechaFinContrato < data.fechaInicioContrato) {
      context.addIssue({ code: "custom", message: "La fecha final del contrato debe ser posterior a la fecha inicial", path: ["fechaFinContrato"] });
    }
  });

export const providerRequestProposalSchema = z.object({
  proveedor: providerSchema.optional(),
  proveedorId: z.uuid().optional(),
});

export type ProviderValues = z.infer<typeof providerSchema>;

export function normalizeProviderValues(values: ProviderValues) {
  return {
    tipoDocumento: values.tipoDocumento,
    numeroDocumento: values.numeroDocumento.toUpperCase(),
    nombre: values.nombre,
    servicio: values.servicio,
    nombreContacto: values.nombreContacto || null,
    cargoContacto: values.cargoContacto || null,
    correo: values.correo ? values.correo.toLowerCase() : null,
    telefono: values.telefono || null,
    frecuencia: values.frecuencia || null,
    requiereContrato: values.requiereContrato,
    fechaInicioContrato: values.requiereContrato ? values.fechaInicioContrato || null : null,
    fechaFinContrato: values.requiereContrato ? values.fechaFinContrato || null : null,
    observaciones: values.observaciones || null,
  };
}
