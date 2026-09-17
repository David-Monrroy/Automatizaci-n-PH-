import { z } from "zod";

export const operatorPersonTypes = ["NATURAL", "JURIDICA"] as const;
export const operatorDocumentTypes = ["CC", "CE", "PASAPORTE", "NIT", "OTRO"] as const;

export const operatorPersonTypeLabels: Record<(typeof operatorPersonTypes)[number], string> = {
  NATURAL: "Persona natural",
  JURIDICA: "Persona jurídica",
};

export const touristOperatorSchema = z.object({
  tipoPersona: z.enum(operatorPersonTypes),
  tipoDocumento: z.enum(operatorDocumentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento o NIT del operador").max(40),
  nombre: z.string().trim().min(2, "Escribe el nombre del operador").max(180),
  correo: z.union([z.literal(""), z.email("Escribe un correo válido")]),
  telefono: z.string().trim().max(40),
  empresaAgencia: z.string().trim().max(180),
});

export const operatorManagementSchema = z.object({
  unidadId: z.uuid("Selecciona un apartamento válido"),
  autorizaGestion: z.boolean(),
  observaciones: z.string().trim().max(2000),
});

export const operatorRequestProposalSchema = z.object({
  operador: touristOperatorSchema.optional(),
  gestion: operatorManagementSchema.optional(),
  gestionId: z.uuid().optional(),
});

export type TouristOperatorValues = z.infer<typeof touristOperatorSchema>;
export type OperatorManagementValues = z.infer<typeof operatorManagementSchema>;
export type OperatorStatus = "ACTIVO" | "INACTIVO";

export const operatorStatusLabels: Record<OperatorStatus, string> = {
  ACTIVO: "Activo",
  INACTIVO: "Inactivo",
};

export function operatorStatus(values: {
  operatorActive: boolean;
  managementActive: boolean;
  authorizesManagement: boolean;
}): OperatorStatus {
  return values.operatorActive && values.managementActive && values.authorizesManagement ? "ACTIVO" : "INACTIVO";
}

export function operatorStatusClass(status: OperatorStatus) {
  return status === "ACTIVO" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600";
}
