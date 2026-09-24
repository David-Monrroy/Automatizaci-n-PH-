import { and, asc, eq, gte, lte } from "drizzle-orm";

import type { AppTransaction } from "@/db/context";
import { mantenimientoEjecuciones, planesMantenimiento, proveedores } from "@/db/schema";
import { dateInBogota, reminderDate } from "@/lib/maintenance";
import type { ProviderFrequency } from "@/lib/providers";

const frequencyMonths: Partial<Record<ProviderFrequency, number>> = {
  MENSUAL: 1,
  BIMESTRAL: 2,
  TRIMESTRAL: 3,
  SEMESTRAL: 6,
  ANUAL: 12,
};

export type ScheduleExecution = {
  id: string;
  date: string;
  executedDate: string | null;
  status: "PENDIENTE" | "FINALIZADA" | "CANCELADA" | "VENCIDA";
  validationStatus: "NO_REQUERIDA" | "PENDIENTE" | "APROBADA" | "RECHAZADA";
};

export type MaintenanceScheduleRow = {
  planId: string;
  code: string;
  element: string;
  activity: string;
  frequency: string | null;
  active: boolean;
  providerName: string | null;
  providerActive: boolean | null;
  requiresContract: boolean | null;
  contractStart: string | null;
  contractEnd: string | null;
  executions: ScheduleExecution[];
};

function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) throw new Error("La fecha inicial del mantenimiento no es válida");
  return { year, month, day };
}

function isoDate(year: number, month: number, day: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

export function recurringMaintenanceDates(firstDate: string, frequency: string | null, throughYear: number) {
  const first = parseDate(firstDate);
  const interval = frequencyMonths[frequency as ProviderFrequency];
  if (!interval) return first.year <= throughYear ? [firstDate] : [];

  const dates: string[] = [];
  const firstMonthIndex = first.year * 12 + first.month - 1;
  const lastMonthIndex = throughYear * 12 + 11;
  for (let monthIndex = firstMonthIndex; monthIndex <= lastMonthIndex; monthIndex += interval) {
    const year = Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    dates.push(isoDate(year, month, first.day));
  }
  return dates;
}

export async function insertRecurringExecutions(
  transaction: AppTransaction,
  values: {
    tenantId: string;
    planId: string;
    firstDate: string;
    frequency: string | null;
    daysBefore: number;
    requiresEvidence: boolean;
    throughYear: number;
    fromYear?: number;
  },
) {
  const dates = recurringMaintenanceDates(values.firstDate, values.frequency, values.throughYear)
    .filter((date) => !values.fromYear || date >= `${values.fromYear}-01-01`);
  if (!dates.length) return [];
  return transaction
    .insert(mantenimientoEjecuciones)
    .values(dates.map((date) => ({
      conjuntoId: values.tenantId,
      planId: values.planId,
      fechaProgramada: date,
      fechaRecordatorio: reminderDate(date, values.daysBefore),
      estadoValidacion: values.requiresEvidence ? "PENDIENTE" as const : "NO_REQUERIDA" as const,
    })))
    .onConflictDoNothing({ target: [mantenimientoEjecuciones.planId, mantenimientoEjecuciones.fechaProgramada] })
    .returning();
}

export async function loadMaintenanceSchedule(transaction: AppTransaction, year: number) {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const records = await transaction
    .select({
      plan: planesMantenimiento,
      providerName: proveedores.nombre,
      providerActive: proveedores.activo,
      requiresContract: proveedores.requiereContrato,
      contractStart: proveedores.fechaInicioContrato,
      contractEnd: proveedores.fechaFinContrato,
      executionId: mantenimientoEjecuciones.id,
      executionDate: mantenimientoEjecuciones.fechaProgramada,
      executedDate: mantenimientoEjecuciones.fechaEjecucion,
      executionStatus: mantenimientoEjecuciones.estado,
      validationStatus: mantenimientoEjecuciones.estadoValidacion,
    })
    .from(planesMantenimiento)
    .leftJoin(proveedores, eq(proveedores.id, planesMantenimiento.proveedorId))
    .leftJoin(
      mantenimientoEjecuciones,
      and(
        eq(mantenimientoEjecuciones.planId, planesMantenimiento.id),
        gte(mantenimientoEjecuciones.fechaProgramada, from),
        lte(mantenimientoEjecuciones.fechaProgramada, to),
      ),
    )
    .orderBy(asc(planesMantenimiento.elementoServicio), asc(mantenimientoEjecuciones.fechaProgramada));

  const grouped = new Map<string, MaintenanceScheduleRow>();
  for (const record of records) {
    let row = grouped.get(record.plan.id);
    if (!row) {
      row = {
        planId: record.plan.id,
        code: record.plan.codigo,
        element: record.plan.elementoServicio,
        activity: record.plan.actividad,
        frequency: record.plan.frecuencia,
        active: record.plan.activo,
        providerName: record.providerName,
        providerActive: record.providerActive,
        requiresContract: record.requiresContract,
        contractStart: record.contractStart,
        contractEnd: record.contractEnd,
        executions: [],
      };
      grouped.set(record.plan.id, row);
    }
    if (record.executionId && record.executionDate && record.executionStatus && record.validationStatus) {
      const effectiveStatus = record.executionStatus === "PENDIENTE" && record.executionDate < dateInBogota() ? "VENCIDA" : record.executionStatus;
      row.executions.push({ id: record.executionId, date: record.executionDate, executedDate: record.executedDate, status: effectiveStatus, validationStatus: record.validationStatus });
    }
  }
  return [...grouped.values()];
}

export function maintenanceContractStatus(row: MaintenanceScheduleRow, referenceDate: string) {
  if (!row.providerName || row.providerActive === false) return "INACTIVO";
  if (!row.requiresContract) return "NO REQUIERE";
  if (!row.contractStart || !row.contractEnd) return "INACTIVO";
  return row.contractStart <= referenceDate && row.contractEnd >= referenceDate ? "ACTIVO" : "INACTIVO";
}

export function maintenanceScheduleCellValue(executions: ScheduleExecution[]) {
  return executions
    .flatMap((execution) => execution.status === "FINALIZADA" && execution.executedDate ? [Number(execution.executedDate.slice(8, 10))] : [])
    .join(", ");
}

export function isPendingScheduleRow(row: MaintenanceScheduleRow) {
  return !row.providerName || row.providerActive === false || (row.requiresContract === true && (!row.contractStart || !row.contractEnd));
}
