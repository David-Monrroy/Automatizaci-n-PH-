export const REQUEST_STATUS_LABELS = {
  PENDIENTE_VERIFICACION: "Pendiente de verificación",
  PENDIENTE: "Pendiente",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
} as const;

export const REQUEST_OPERATION_LABELS = {
  NUEVA: "Nueva información",
  ACTUALIZACION: "Actualización",
  ELIMINACION: "Eliminación",
} as const;

export const REQUEST_INFORMATION_LABELS = {
  PROPIETARIO: "Datos del propietario",
  EMPLEADO_AUTORIZADO: "Empleado autorizado",
  OPERADOR_TURISTICO: "Operador turístico",
  PROVEEDOR: "Proveedor",
  MANTENIMIENTO: "Mantenimiento",
  ACTIVIDAD_INFORME: "Actividad para informe",
} as const;

export type RequestStatus = keyof typeof REQUEST_STATUS_LABELS;
export type RequestOperation = keyof typeof REQUEST_OPERATION_LABELS;
export type RequestInformationType = keyof typeof REQUEST_INFORMATION_LABELS;

export function requestStatusClass(status: RequestStatus) {
  if (status === "APROBADA") return "bg-emerald-50 text-emerald-700";
  if (status === "RECHAZADA") return "bg-red-50 text-red-700";
  if (status === "PENDIENTE") return "bg-amber-50 text-amber-800";
  return "bg-sky-50 text-sky-700";
}
