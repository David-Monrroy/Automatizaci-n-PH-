import writeXlsxFile, { type Cell, type CellObject, type SheetData } from "write-excel-file/node";

import { withActorContext } from "@/db/context";
import { dateInBogota, maintenanceFrequencyLabel } from "@/lib/maintenance";
import { isPendingScheduleRow, loadMaintenanceSchedule, maintenanceContractStatus, type MaintenanceScheduleRow, type ScheduleExecution } from "@/lib/maintenance-schedule";
import { requireTenantAdmin } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const monthHeaders = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
const columns = [{ width: 32 }, { width: 28 }, { width: 19 }, { width: 25 }, ...monthHeaders.map(() => ({ width: 12 }))];

export async function GET(request: Request) {
  const actor = await requireTenantAdmin();
  const currentYear = Number(dateInBogota().slice(0, 4));
  const requestedYear = Number(new URL(request.url).searchParams.get("year"));
  const year = Number.isInteger(requestedYear) && requestedYear >= 2020 && requestedYear <= 2100 ? requestedYear : currentYear;
  const rows = await withActorContext(actor, (transaction) => loadMaintenanceSchedule(transaction, year));
  const referenceDate = year === currentYear ? dateInBogota() : `${year}-12-31`;
  const tenantName = actor.conjuntoNombre ?? "Conjunto";

  const output = await writeXlsxFile([
    { data: scheduleSheet(rows.filter((row) => !isPendingScheduleRow(row)), year, tenantName, referenceDate), sheet: `CRONOGRAMA MTTO ${year}`, columns, orientation: "landscape", stickyRowsCount: 3, stickyColumnsCount: 4, showGridLines: true },
    { data: scheduleSheet(rows.filter(isPendingScheduleRow), year, tenantName, referenceDate), sheet: "PENDIENTES POR DEFINIR", columns, orientation: "landscape", stickyRowsCount: 3, stickyColumnsCount: 4, showGridLines: true },
  ], { fontFamily: "Calibri", fontSize: 10 }).toBuffer();

  const safeTenant = tenantName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  const filename = `cronograma-mantenimiento-${safeTenant || "conjunto"}-${year}.xlsx`;
  return new Response(new Uint8Array(output), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  });
}

function scheduleSheet(rows: MaintenanceScheduleRow[], year: number, tenantName: string, referenceDate: string): SheetData {
  const data: SheetData = [
    Array<Cell>(16).fill(null),
    [styledCell(`CRONOGRAMA DE MANTENIMIENTO ${tenantName.toUpperCase()} ${year}`, { columnSpan: 16, backgroundColor: "#087F74", textColor: "#FFFFFF", fontSize: 14, fontWeight: "bold", align: "center", alignVertical: "center", height: 28, wrap: true }), ...Array<Cell>(15).fill(null)],
    ["EQUIPO O SERVICIO", "EMPRESA ENCARGADA DEL MTTO", "FRECUENCIA DEL MTTO", "INFORMACIÓN DEL CONTRATO", ...monthHeaders].map((value) => styledCell(value, { backgroundColor: "#DDEFEA", fontWeight: "bold", align: "center", alignVertical: "center", height: 35, wrap: true })),
  ];

  for (const row of rows) {
    const monthly = Array.from({ length: 12 }, (_, index) => row.executions.filter((execution) => Number(execution.date.slice(5, 7)) === index + 1));
    const contract = contractText(row, maintenanceContractStatus(row, referenceDate));
    data.push([
      styledCell(row.element, { fontWeight: "bold", height: 32 }),
      styledCell(row.providerName ?? "POR DEFINIR"),
      styledCell(maintenanceFrequencyLabel(row.frequency).toUpperCase(), { align: "center" }),
      styledCell(contract, { align: "center", wrap: true }),
      ...monthly.map((executions) => styledCell(monthValue(executions), { align: "center", fontWeight: "bold", backgroundColor: executionFill(executions) })),
    ]);
  }

  if (!rows.length) data.push([styledCell("SIN REGISTROS PARA ESTE GRUPO", { columnSpan: 16, align: "center", textColor: "#64748B", fontStyle: "italic", height: 35 }), ...Array<Cell>(15).fill(null)]);
  data.push(Array<Cell>(16).fill(null));
  data.push([
    styledCell("CONVENCIONES", { backgroundColor: "#DDEFEA", fontWeight: "bold", align: "center" }),
    styledCell("Pendiente", { backgroundColor: "#FEF3C7", align: "center" }),
    styledCell("En curso", { backgroundColor: "#DBEAFE", align: "center" }),
    styledCell("Finalizada", { backgroundColor: "#D1FAE5", align: "center" }),
    styledCell("Vencida", { backgroundColor: "#FEE2E2", align: "center" }),
    styledCell("Cancelada", { backgroundColor: "#E2E8F0", align: "center" }),
  ]);
  return data;
}

function styledCell(value: string, style: Omit<CellObject, "value"> = {}): CellObject {
  return { value, type: String, borderColor: "#CBD5E1", borderStyle: "thin", alignVertical: "center", wrap: true, ...style };
}

function monthValue(executions: ScheduleExecution[]) {
  return executions.map((execution) => Number(execution.date.slice(8, 10))).join(", ");
}

function executionFill(executions: ScheduleExecution[]) {
  if (!executions.length) return undefined;
  if (executions.some((execution) => execution.status === "VENCIDA")) return "#FEE2E2";
  if (executions.some((execution) => execution.status === "EN_CURSO")) return "#DBEAFE";
  if (executions.every((execution) => execution.status === "FINALIZADA")) return "#D1FAE5";
  if (executions.every((execution) => execution.status === "CANCELADA")) return "#E2E8F0";
  return "#FEF3C7";
}

function contractText(row: MaintenanceScheduleRow, status: string) {
  if (!row.requiresContract || !row.contractStart || !row.contractEnd) return status;
  return `${status}\n${row.contractStart} a ${row.contractEnd}`;
}
