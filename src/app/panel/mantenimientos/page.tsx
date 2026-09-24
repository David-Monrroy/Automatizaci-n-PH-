import { and, asc, eq, ilike, or } from "drizzle-orm";
import { CalendarClock, Check, CircleAlert, ExternalLink, FileSpreadsheet, Plus, Search, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { MaintenancePlanForm } from "@/components/maintenance/maintenance-plan-form";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { mantenimientoEjecuciones, planesMantenimiento, proveedores } from "@/db/schema";
import { dateInBogota, maintenanceFrequencyLabel } from "@/lib/maintenance";
import { maintenancePlanOverview, type MaintenanceOverviewExecution, type MaintenanceOverviewStatus } from "@/lib/maintenance-overview";
import { requireTenantAdmin } from "@/lib/tenant";
import { createMaintenanceAction } from "./actions";

const views = ["TODOS", "PROXIMOS", "VENCIDOS", "EN_CURSO", "FINALIZADOS"] as const;
type View = (typeof views)[number];
type PageProps = { searchParams: Promise<{ type?: string; message?: string; buscar?: string; estado?: string }> };

export default async function MaintenancePage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const search = params.buscar?.trim() ?? "";
  const view = normalizeView(params.estado);
  const today = dateInBogota();
  const year = Number(today.slice(0, 4));
  const data = await withActorContext(actor, async (transaction) => {
    const condition = search ? or(ilike(planesMantenimiento.codigo, `%${search}%`), ilike(planesMantenimiento.elementoServicio, `%${search}%`), ilike(planesMantenimiento.actividad, `%${search}%`), ilike(proveedores.nombre, `%${search}%`)) : undefined;
    const records = await transaction.select({ plan: planesMantenimiento, providerName: proveedores.nombre, executionId: mantenimientoEjecuciones.id, executionDate: mantenimientoEjecuciones.fechaProgramada, executionStatus: mantenimientoEjecuciones.estado, validationStatus: mantenimientoEjecuciones.estadoValidacion }).from(planesMantenimiento).leftJoin(proveedores, eq(proveedores.id, planesMantenimiento.proveedorId)).leftJoin(mantenimientoEjecuciones, eq(mantenimientoEjecuciones.planId, planesMantenimiento.id)).where(and(condition)).orderBy(asc(planesMantenimiento.elementoServicio), asc(mantenimientoEjecuciones.fechaProgramada));
    const providers = await transaction.select({ id: proveedores.id, nombre: proveedores.nombre, servicio: proveedores.servicio }).from(proveedores).where(eq(proveedores.activo, true)).orderBy(asc(proveedores.nombre));
    const grouped = new Map<string, { plan: typeof planesMantenimiento.$inferSelect; providerName: string | null; executions: MaintenanceOverviewExecution[] }>();
    for (const record of records) {
      let group = grouped.get(record.plan.id);
      if (!group) {
        group = { plan: record.plan, providerName: record.providerName, executions: [] };
        grouped.set(record.plan.id, group);
      }
      if (record.executionId && record.executionDate && record.executionStatus && record.validationStatus) group.executions.push({ id: record.executionId, date: record.executionDate, status: record.executionStatus, validationStatus: record.validationStatus });
    }
    const plans = [...grouped.values()].map((group) => ({ ...group, overview: maintenancePlanOverview(group.executions, group.plan.activo, year, today) }));
    plans.sort((left, right) => statusOrder(left.overview.status) - statusOrder(right.overview.status) || (left.overview.focus?.date ?? "9999").localeCompare(right.overview.focus?.date ?? "9999") || left.plan.elementoServicio.localeCompare(right.plan.elementoServicio));
    return { plans, providers };
  });

  const summary = {
    total: data.plans.length,
    upcoming: data.plans.filter((item) => item.overview.status === "PENDIENTE").length,
    overdue: data.plans.filter((item) => item.overview.status === "VENCIDA").length,
    evidence: data.plans.filter((item) => item.overview.evidencePending).length,
  };
  const visiblePlans = data.plans.filter((item) => matchesView(item.overview.status, view));

  return <AppShell active="Mantenimientos" actor={actor}><div className="mx-auto w-full max-w-7xl min-w-0"><Notice message={params.message} type={params.type} />
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-medium text-[var(--primary)]">Programación y control</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Mantenimientos</h1><p className="mt-2 text-[var(--muted)]">Cada mantenimiento aparece una sola vez. Abre su detalle para consultar todas las fechas, evidencias y recordatorios.</p></div><Link className="inline-flex h-11 items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 text-sm font-semibold text-[var(--primary)] hover:bg-teal-100" href="/panel/mantenimientos/cronograma"><FileSpreadsheet className="size-4" />Cronograma anual</Link></header>

    <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Summary icon={Wrench} label="Planes de mantenimiento" value={summary.total} /><Summary icon={CalendarClock} label="Próximos" value={summary.upcoming} /><Summary attention={summary.overdue > 0} icon={CircleAlert} label="Con fechas vencidas" value={summary.overdue} /><Summary attention={summary.evidence > 0} icon={ShieldCheck} label="Esperando evidencia" value={summary.evidence} /></section>

    <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-3"><nav aria-label="Filtros de mantenimiento" className="flex gap-2 overflow-x-auto pb-1">{views.map((item) => { const selected = item === view; return <Link aria-current={selected ? "page" : undefined} className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${selected ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm" : "border-transparent bg-slate-50 text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-[var(--primary)]"}`} href={filterHref(item, search)} key={item}>{selected ? <Check className="size-4" /> : null}{viewLabel(item)}</Link>; })}</nav><form className="mt-3 flex flex-col gap-3 border-t border-[var(--line)] pt-3 sm:flex-row" method="get"><input name="estado" type="hidden" value={view} /><label className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-xl border border-[var(--line)] px-3"><Search className="size-4 text-[var(--muted)]" /><input className="min-w-0 flex-1 bg-transparent text-sm outline-none" defaultValue={search} name="buscar" placeholder="Buscar por código, mantenimiento, actividad o proveedor" /></label><button className="h-11 rounded-xl bg-[var(--primary)] px-6 text-sm font-semibold text-white" type="submit">Buscar</button></form></section>

    <details className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5"><summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-teal-50 text-[var(--primary)]"><Plus className="size-4" /></span>Nuevo mantenimiento</summary><div className="mt-5 border-t border-[var(--line)] pt-5"><MaintenancePlanForm action={createMaintenanceAction} providers={data.providers} submitLabel="Crear y programar mantenimiento" /></div></details>

    <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--line)] px-5 py-4"><div><h2 className="font-semibold">Planes de mantenimiento</h2><p className="mt-1 text-xs text-[var(--muted)]">{visiblePlans.length} {visiblePlans.length === 1 ? "plan encontrado" : "planes encontrados"}</p></div><p className="text-xs text-[var(--muted)]">Cumplimiento calculado con las ejecuciones programadas en {year}</p></div>{visiblePlans.length ? <div className="overflow-x-auto"><table className="w-full min-w-[1180px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr><Th>Estado general</Th><Th>Mantenimiento</Th><Th>Proveedor</Th><Th>Frecuencia</Th><Th>Próxima atención</Th><Th>Cumplimiento {year}</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody className="divide-y divide-[var(--line)]">{visiblePlans.map(({ plan, providerName, overview }) => <tr className="hover:bg-slate-50/70" key={plan.id}><Td><Status value={overview.status} />{overview.evidencePending ? <p className="mt-2 text-xs font-medium text-amber-700">Evidencia pendiente</p> : null}</Td><Td><p className="font-semibold text-slate-950">{plan.elementoServicio}</p><p className="mt-1 text-xs font-medium text-[var(--primary)]">{plan.codigo}</p><p className="mt-2 max-w-sm line-clamp-2 text-xs leading-5 text-[var(--muted)]">{plan.actividad}</p></Td><Td>{providerName ?? <span className="text-amber-700">Sin asignar</span>}</Td><Td><p>{maintenanceFrequencyLabel(plan.frecuencia)}</p><p className="mt-1 text-xs text-[var(--muted)]">{overview.totalExecutions} {overview.totalExecutions === 1 ? "fecha" : "fechas"}</p></Td><Td>{overview.focus ? <><p className="font-semibold">{displayDate(overview.focus.date)}</p><p className="mt-1 text-xs text-[var(--muted)]">{attentionLabel(overview.status)}</p></> : <span className="text-[var(--muted)]">Sin fechas</span>}</Td><Td><Progress completed={overview.yearCompleted} pending={overview.yearPending} percent={overview.progress} total={overview.yearTotal} year={year} /></Td><Td>{overview.focus ? <Link className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/mantenimientos/${overview.focus.id}`}>Ver detalle <ExternalLink className="size-3.5" /></Link> : null}</Td></tr>)}</tbody></table></div> : <div className="px-6 py-16 text-center"><Wrench className="mx-auto size-9 text-slate-300" /><p className="mt-3 font-semibold">No se encontraron planes</p><p className="mt-2 text-sm text-[var(--muted)]">Cambia el filtro o crea un nuevo mantenimiento.</p></div>}</section>
  </div></AppShell>;
}

function normalizeView(value: string | undefined): View { if (value === "PENDIENTE") return "PROXIMOS"; if (value === "VENCIDA") return "VENCIDOS"; if (value === "FINALIZADA") return "FINALIZADOS"; return views.includes(value as View) ? value as View : "TODOS"; }
function matchesView(status: MaintenanceOverviewStatus, view: View) { if (view === "TODOS") return true; if (view === "PROXIMOS") return status === "PENDIENTE"; if (view === "VENCIDOS") return status === "VENCIDA"; if (view === "EN_CURSO") return status === "EN_CURSO"; return status === "FINALIZADA"; }
function statusOrder(status: MaintenanceOverviewStatus) { return ({ VENCIDA: 0, EN_CURSO: 1, PENDIENTE: 2, FINALIZADA: 3, CANCELADA: 4, INACTIVO: 5 })[status]; }
function filterHref(view: View, search: string) { const query = new URLSearchParams(); if (view !== "TODOS") query.set("estado", view); if (search) query.set("buscar", search); const value = query.toString(); return value ? `/panel/mantenimientos?${value}` : "/panel/mantenimientos"; }
function viewLabel(view: View) { return ({ TODOS: "Todos", PROXIMOS: "Próximos", VENCIDOS: "Vencidos", EN_CURSO: "En curso", FINALIZADOS: "Finalizados" })[view]; }
function attentionLabel(status: MaintenanceOverviewStatus) { return ({ VENCIDA: "Requiere atención", EN_CURSO: "Actualmente en curso", PENDIENTE: "Siguiente fecha programada", FINALIZADA: "Última ejecución realizada", CANCELADA: "Última fecha registrada", INACTIVO: "Plan inactivo" })[status]; }
function Summary({ icon: Icon, label, value, attention = false }: { icon: typeof Wrench; label: string; value: number; attention?: boolean }) { return <article className={`flex items-center gap-4 rounded-2xl border bg-white p-5 ${attention ? "border-amber-200" : "border-[var(--line)]"}`}><span className={`grid size-11 place-items-center rounded-xl ${attention ? "bg-amber-50 text-amber-700" : "bg-teal-50 text-[var(--primary)]"}`}><Icon className="size-5" /></span><div><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-[var(--muted)]">{label}</p></div></article>; }
function Status({ value }: { value: MaintenanceOverviewStatus }) { const colors = value === "FINALIZADA" ? "bg-emerald-50 text-emerald-700" : value === "VENCIDA" ? "bg-red-50 text-red-700" : value === "EN_CURSO" ? "bg-blue-50 text-blue-700" : value === "PENDIENTE" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"; const label = ({ PENDIENTE: "Próximo", EN_CURSO: "En curso", FINALIZADA: "Finalizado", CANCELADA: "Cancelado", VENCIDA: "Vencido", INACTIVO: "Inactivo" })[value]; return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${colors}`}>{label}</span>; }
function Progress({ completed, pending, total, percent, year }: { completed: number; pending: number; total: number; percent: number; year: number }) {
  if (!total) return <div className="min-w-48"><p className="text-xs font-medium text-[var(--muted)]">Sin ejecuciones programadas en {year}</p></div>;
  return <div className="min-w-48"><div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold">Cumplimiento anual</span><span className="text-sm font-bold text-[var(--primary)]">{percent}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${percent}%` }} /></div><dl className="mt-3 grid grid-cols-3 gap-2 text-center"><ExecutionCount label="Programadas" value={total} /><ExecutionCount label="Finalizadas" value={completed} /><ExecutionCount label="Pendientes" value={pending} /></dl></div>;
}
function ExecutionCount({ label, value }: { label: string; value: number }) { return <div className="flex flex-col rounded-lg bg-slate-50 px-2 py-2"><dt className="order-2 mt-0.5 text-[10px] text-[var(--muted)]">{label}</dt><dd className="order-1 font-semibold text-slate-900">{value}</dd></div>; }
function Th({ children }: { children: React.ReactNode }) { return <th className="whitespace-nowrap px-4 py-3 font-semibold">{children}</th>; }
function Td({ children }: { children: React.ReactNode }) { return <td className="px-4 py-4 align-top">{children}</td>; }
function displayDate(value: string) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
