import { z } from "zod";

export const employeeDocumentTypes = ["CC", "CE", "PASAPORTE", "NIT", "OTRO"] as const;
export const weekDays = ["LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADO", "DOMINGO"] as const;

export const weekDayLabels: Record<(typeof weekDays)[number], string> = {
  LUNES: "Lunes",
  MARTES: "Martes",
  MIERCOLES: "Miércoles",
  JUEVES: "Jueves",
  VIERNES: "Viernes",
  SABADO: "Sábado",
  DOMINGO: "Domingo",
};

export const employeeSchema = z.object({
  tipoDocumento: z.enum(employeeDocumentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento del empleado").max(40),
  nombre: z.string().trim().min(2, "Escribe el nombre del empleado").max(180),
  telefono: z.string().trim().max(40),
});

export const authorizationSchema = z
  .object({
    unidadId: z.uuid("Selecciona un apartamento válido"),
    labor: z.string().trim().min(2, "Escribe la labor que realizará").max(160),
    diasAutorizados: z.array(z.enum(weekDays)).min(1, "Selecciona al menos un día autorizado"),
    horaInicio: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora inicial no es válida"),
    horaFin: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora final no es válida"),
    fechaInicio: z.iso.date("La fecha inicial no es válida"),
    fechaFin: z.iso.date("La fecha límite no es válida"),
    autorizaIngreso: z.boolean(),
    observaciones: z.string().trim().max(2000),
  })
  .superRefine((data, context) => {
    if (data.fechaFin < data.fechaInicio) {
      context.addIssue({ code: "custom", path: ["fechaFin"], message: "La fecha límite debe ser igual o posterior a la fecha inicial" });
    }
    if (data.horaFin <= data.horaInicio) {
      context.addIssue({ code: "custom", path: ["horaFin"], message: "La hora final debe ser posterior a la hora inicial" });
    }
  });

export const employeeRequestProposalSchema = z.object({
  empleado: employeeSchema.optional(),
  autorizacion: authorizationSchema.optional(),
  autorizacionId: z.uuid().optional(),
});

export type EmployeeValues = z.infer<typeof employeeSchema>;
export type AuthorizationValues = z.infer<typeof authorizationSchema>;

export type AuthorizationStatus = "ACTIVA" | "PROGRAMADA" | "VENCIDA" | "INACTIVA";

export function authorizationStatus(values: {
  employeeActive: boolean;
  authorizationActive: boolean;
  autorizaIngreso: boolean;
  fechaInicio: string;
  fechaFin: string;
}, today = todayInBogota()): AuthorizationStatus {
  if (!values.employeeActive || !values.authorizationActive || !values.autorizaIngreso) return "INACTIVA";
  if (values.fechaFin < today) return "VENCIDA";
  if (values.fechaInicio > today) return "PROGRAMADA";
  return "ACTIVA";
}

export const authorizationStatusLabels: Record<AuthorizationStatus, string> = {
  ACTIVA: "Activa",
  PROGRAMADA: "Programada",
  VENCIDA: "Inactiva por vencimiento",
  INACTIVA: "Inactiva",
};

export function authorizationStatusClass(status: AuthorizationStatus) {
  if (status === "ACTIVA") return "bg-emerald-50 text-emerald-700";
  if (status === "PROGRAMADA") return "bg-sky-50 text-sky-700";
  if (status === "VENCIDA") return "bg-amber-50 text-amber-800";
  return "bg-slate-100 text-slate-600";
}

export function formatAuthorizedDays(days: string[]) {
  return days.map((day) => weekDayLabels[day as keyof typeof weekDayLabels] ?? day).join(", ");
}

export function todayInBogota() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}
