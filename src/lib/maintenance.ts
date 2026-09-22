import { z } from "zod";

import { providerFrequencies, providerFrequencyLabels } from "@/lib/providers";

export const maintenanceStatuses = ["PENDIENTE", "EN_CURSO", "FINALIZADA", "CANCELADA", "VENCIDA"] as const;
export const maintenanceStatusLabels: Record<(typeof maintenanceStatuses)[number], string> = {
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
  VENCIDA: "Vencida",
};

export const maintenanceValidationLabels = {
  NO_REQUERIDA: "No requerida",
  PENDIENTE: "Pendiente",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
} as const;

export const evidenceStatusLabels = { PENDIENTE: "Pendiente", APROBADA: "Aprobada", RECHAZADA: "Rechazada" } as const;
export const evidenceTypes = ["FOTOGRAFIA", "ACTA", "CERTIFICADO", "INFORME", "FACTURA", "OTRO"] as const;
export const evidenceTypeLabels: Record<(typeof evidenceTypes)[number], string> = {
  FOTOGRAFIA: "Fotografía",
  ACTA: "Acta",
  CERTIFICADO: "Certificado",
  INFORME: "Informe técnico",
  FACTURA: "Factura",
  OTRO: "Otro",
};

export const maintenancePlanDetailsSchema = z.object({
  elementoServicio: z.string().trim().min(2, "Escribe el elemento o servicio").max(180),
  actividad: z.string().trim().min(5, "Describe la actividad de mantenimiento").max(3000),
  proveedorId: z.union([z.uuid("Selecciona un proveedor válido"), z.literal("")]),
  frecuencia: z.union([z.enum(providerFrequencies), z.literal("")]),
  responsableInterno: z.string().trim().min(2, "Escribe el responsable interno").max(180),
  requiereEvidencia: z.boolean(),
  diasAnticipacion: z.number().int().min(0, "La anticipación no puede ser negativa").max(365),
  observaciones: z.string().trim().max(2000),
});

export const maintenancePlanSchema = maintenancePlanDetailsSchema.extend({
  fechaProgramada: z.iso.date("Selecciona una fecha programada válida"),
});

export const scheduleMaintenanceSchema = z.object({
  fechaProgramada: z.iso.date("Selecciona una fecha válida"),
  observaciones: z.string().trim().max(2000),
});

export const publicEvidenceSchema = z.object({
  actividadRealizada: z.string().trim().min(5, "Describe la actividad realizada").max(3000),
  fechaEjecucion: z.iso.date("Selecciona la fecha de ejecución"),
  tipoEvidencia: z.enum(evidenceTypes),
  observaciones: z.string().trim().max(2000),
});

export function reminderDate(programmedDate: string, daysBefore: number) {
  const date = new Date(`${programmedDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - daysBefore);
  return date.toISOString().slice(0, 10);
}

export function maintenanceFrequencyLabel(value: string | null) {
  if (!value) return "Sin recurrencia definida";
  return providerFrequencyLabels[value as keyof typeof providerFrequencyLabels] ?? value;
}

export function dateInBogota() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
