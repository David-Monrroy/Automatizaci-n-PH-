import { z } from "zod";

export const activityStatuses = ["PROGRAMADA", "REALIZADA", "CANCELADA"] as const;
export const activityStatusLabels: Record<(typeof activityStatuses)[number], string> = {
  PROGRAMADA: "Programada",
  REALIZADA: "Realizada",
  CANCELADA: "Cancelada",
};

export const activitySchema = z.object({
  fecha: z.iso.date("Selecciona una fecha válida"),
  categoria: z.string().trim().min(2, "Escribe la categoría").max(100),
  titulo: z.string().trim().min(3, "Escribe el título de la actividad").max(180),
  descripcion: z.string().trim().min(5, "Describe la actividad").max(3000),
  responsable: z.string().trim().min(2, "Escribe el responsable").max(180),
  estado: z.enum(activityStatuses),
  observaciones: z.string().trim().max(2000),
});

export type ActivityInput = z.infer<typeof activitySchema>;
