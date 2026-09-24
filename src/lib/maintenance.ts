import { z } from "zod";

import { providerFrequencies, providerFrequencyLabels } from "@/lib/providers";

export const maintenanceStatuses = ["PENDIENTE", "FINALIZADA", "CANCELADA", "VENCIDA"] as const;
export const maintenanceStatusLabels: Record<(typeof maintenanceStatuses)[number], string> = {
  PENDIENTE: "Pendiente",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
  VENCIDA: "Vencida",
};

export const maintenanceStatusStyles: Record<(typeof maintenanceStatuses)[number], string> = {
  PENDIENTE: "border-amber-400 bg-amber-200 text-amber-950",
  FINALIZADA: "border-emerald-500 bg-emerald-200 text-emerald-950",
  CANCELADA: "border-slate-400 bg-slate-300 text-slate-950",
  VENCIDA: "border-red-500 bg-red-200 text-red-950",
};

export const maintenanceValidationLabels = {
  NO_REQUERIDA: "No requerida",
  PENDIENTE: "Pendiente",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
} as const;

export const evidenceStatusLabels = { PENDIENTE: "Pendiente", APROBADA: "Aprobada", RECHAZADA: "Rechazada" } as const;
export const evidenceResults = ["COMPLETADO", "PARCIAL", "NO_REALIZADO"] as const;
export const evidenceResultLabels: Record<(typeof evidenceResults)[number], string> = {
  COMPLETADO: "Trabajo completado",
  PARCIAL: "Trabajo completado parcialmente",
  NO_REALIZADO: "Trabajo no realizado",
};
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
  ubicacion: z.string().trim().max(240).default(""),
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
  tecnicoNombre: z.string().trim().min(2, "Escribe el nombre del técnico").max(180),
  tecnicoDocumento: z.string().trim().max(40),
  horaInicio: z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora de inicio no es válida"), z.literal("")]),
  horaFin: z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora de finalización no es válida"), z.literal("")]),
  resultado: z.enum(evidenceResults),
  hallazgos: z.string().trim().max(3000),
  materiales: z.string().trim().max(3000),
  recomendaciones: z.string().trim().max(3000),
  observaciones: z.string().trim().max(2000),
}).superRefine((data, context) => {
  if (data.horaInicio && data.horaFin && data.horaFin <= data.horaInicio) {
    context.addIssue({ code: "custom", message: "La hora de finalización debe ser posterior a la hora de inicio", path: ["horaFin"] });
  }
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
