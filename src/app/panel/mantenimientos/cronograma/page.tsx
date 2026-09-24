import { CalendarRange, Download, RefreshCw, Wrench } from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { dateInBogota, maintenanceFrequencyLabel, maintenanceStatusLabels } from "@/lib/maintenance";
import { isPendingScheduleRow, loadMaintenanceSchedule, maintenanceContractStatus, type ScheduleExecution } from "@/lib/maintenance-schedule";
import { requireTenantAdmin } from "@/lib/tenant";
import { syncMaintenanceYearAction } from "../actions";

const months = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

type PageProps = { searchParams: Promise<{ year?: string; type?: string; message?: string }> };

export default async function MaintenanceSchedulePage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const currentYear = Number(dateInBogota().slice(0, 4));
  const requestedYear = Number(params.year);
  const year = Number.isInteger(requestedYear) && requestedYear >= 2020 && requestedYear <= 2100 ? requestedYear : currentYear;
  const rows = await withActorContext(actor, (transaction) => loadMaintenanceSchedule(transaction, year));
  const planned = rows.reduce((total, row) => total + row.executions.length, 0);
  const pendingDefinitions = rows.filter(isPendingScheduleRow).length;
  const referenceDate = year === currentYear ? dateInBogota() : `${year}-12-31`;

  return <AppShell active="Mantenimientos" actor={actor}><div className="mx-auto w-full max-w-[1700px] min-w-0">
    <Notice message={params.message} type={params.type} />
    <header className="flex flex-wrap items-start justify-between gap-5">
      <div><p className="text-sm font-medium text-[var(--primary)]">Planeación anual</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Cronograma de mantenimiento {year}</h1><p className="mt-2 max-w-3xl text-[var(--muted)]">Consulta equipos, proveedores, contratos y fechas programadas de {actor.conjuntoNombre} en una sola vista.</p></div>
      <div className="flex flex-wrap gap-2"><Link className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50" href="/panel/mantenimientos"><Wrench className="size-4" />Programación</Link><a className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:opacity-90" href={`/api/mantenimientos/cronograma?year=${year}`}><Download className="size-4" />Exportar Excel</a></div>
    </header>

    <section className="mt-7 grid gap-4 sm:grid-cols-3"><Summary label="Planes registrados" value={rows.length} /><Summary label="Fechas del año" value={planned} /><Summary attention={pendingDefinitions > 0} label="Pendientes por definir" value={pendingDefinitions} /></section>

    <section className="mt-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-[var(--line)] bg-white p-4">
      <form className="flex flex-wrap items-end gap-3" method="get"><label className="space-y-1.5 text-sm font-medium"><span>Año del cronograma</span><select className="block h-11 min-w-32 rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)]" defaultValue={year} name="year">{Array.from({ length: 9 }, (_, index) => currentYear - 3 + index).map((value) => <option key={value} value={value}>{value}</option>)}</select></label><button className="h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white" type="submit">Consultar</button></form>
      <form action={syncMaintenanceYearAction}><input name="year" type="hidden" value={year} /><button className="inline-flex h-11 items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 text-sm font-semibold text-[var(--primary)] hover:bg-teal-100" type="submit"><RefreshCw className="size-4" />Completar fechas automáticamente</button></form>
    </section>

    <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4"><div><h2 className="font-semibold">Vista anual</h2><p className="mt-1 text-xs text-[var(--muted)]">Los números indican el día programado. Selecciona una fecha para abrir su detalle.</p></div><Legend /></div>
      {rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[1900px] text-left text-xs"><thead className="sticky top-0 z-10 bg-slate-50 text-slate-600"><tr><Th wide>Equipo o servicio</Th><Th wide>Empresa encargada</Th><Th>Frecuencia</Th><Th wide>Información del contrato</Th>{months.map((month) => <Th key={month}>{month}</Th>)}</tr></thead><tbody className="divide-y divide-[var(--line)]">{rows.map((row) => <tr className={!row.active ? "bg-slate-50/80 text-slate-500" : "hover:bg-slate-50/60"} key={row.planId}><Td><p className="font-semibold text-slate-900">{row.element}</p><p className="mt-1 text-[11px] text-[var(--muted)]">{row.code}</p></Td><Td><p className="font-medium">{row.providerName ?? "Por definir"}</p>{row.providerActive === false ? <p className="mt-1 text-[11px] text-red-700">Proveedor inactivo</p> : null}</Td><Td>{maintenanceFrequencyLabel(row.frequency)}</Td><Td><ContractBadge value={maintenanceContractStatus(row, referenceDate)} /></Td>{months.map((_, monthIndex) => <Td key={monthIndex}><MonthExecutions executions={row.executions.filter((item) => Number(item.date.slice(5, 7)) === monthIndex + 1)} /></Td>)}</tr>)}</tbody></table></div> : <div className="grid place-items-center px-6 py-20 text-center"><CalendarRange className="size-10 text-slate-300" /><h2 className="mt-4 font-semibold">No hay planes de mantenimiento</h2><p className="mt-2 text-sm text-[var(--muted)]">Crea el primer mantenimiento para generar su cronograma anual.</p></div>}
    </section>
  </div></AppShell>;
}

function MonthExecutions({ executions }: { executions: ScheduleExecution[] }) {
  if (!executions.length) return <span className="text-slate-300">—</span>;
  return <div className="flex flex-wrap gap-1">{executions.map((execution) => <Link aria-label={`${maintenanceStatusLabels[execution.status]} el ${execution.date}`} className={`grid size-7 place-items-center rounded-lg font-semibold ${statusClass(execution.status)}`} href={`/panel/mantenimientos/${execution.id}`} key={execution.id} title={`${maintenanceStatusLabels[execution.status]} · ${execution.date}`}>{Number(execution.date.slice(8, 10))}</Link>)}</div>;
}

function statusClass(status: ScheduleExecution["status"]) {
  if (status === "FINALIZADA") return "bg-emerald-300 text-emerald-950 ring-1 ring-inset ring-emerald-500 shadow-sm";
  if (status === "VENCIDA") return "bg-red-300 text-red-950 ring-1 ring-inset ring-red-500 shadow-sm";
  if (status === "CANCELADA") return "bg-slate-300 text-slate-950 ring-1 ring-inset ring-slate-500 shadow-sm";
  return "bg-amber-300 text-amber-950 ring-1 ring-inset ring-amber-500 shadow-sm";
}

function ContractBadge({ value }: { value: string }) { const color = value === "VIGENTE" || value === "NO REQUIERE" ? "border-emerald-400 bg-emerald-200 text-emerald-950" : value === "PRÓXIMO" ? "border-blue-400 bg-blue-200 text-blue-950" : value === "VENCIDO" ? "border-red-400 bg-red-200 text-red-950" : "border-amber-400 bg-amber-200 text-amber-950"; return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-sm ${color}`}>{value}</span>; }
function Summary({ label, value, attention = false }: { label: string; value: number; attention?: boolean }) { return <article className={`rounded-2xl border bg-white p-5 ${attention ? "border-amber-200" : "border-[var(--line)]"}`}><p className="text-sm text-[var(--muted)]">{label}</p><p className="mt-2 text-3xl font-semibold">{value}</p></article>; }
function Legend() { return <div className="flex flex-wrap gap-3 text-[11px] font-medium text-slate-700"><Key color="bg-amber-400 ring-amber-600" label="Pendiente" /><Key color="bg-emerald-500 ring-emerald-700" label="Finalizada" /><Key color="bg-red-500 ring-red-700" label="Vencida" /><Key color="bg-slate-500 ring-slate-700" label="Cancelada" /></div>; }
function Key({ color, label }: { color: string; label: string }) { return <span className="inline-flex items-center gap-1.5"><span className={`size-2.5 rounded-full ring-1 ring-offset-1 ${color}`} />{label}</span>; }
function Th({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) { return <th className={`border-r border-[var(--line)] px-3 py-3 font-semibold last:border-r-0 ${wide ? "min-w-48" : "min-w-24"}`}>{children}</th>; }
function Td({ children }: { children: React.ReactNode }) { return <td className="border-r border-[var(--line)] px-3 py-3 align-top last:border-r-0">{children}</td>; }
