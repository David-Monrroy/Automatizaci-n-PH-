import { and, asc, count, eq, ilike, or, sql } from "drizzle-orm";
import { CalendarClock, CircleAlert, ExternalLink, Plus, Search, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { MaintenancePlanForm } from "@/components/maintenance/maintenance-plan-form";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { mantenimientoEjecuciones, planesMantenimiento, proveedores } from "@/db/schema";
import { dateInBogota, maintenanceFrequencyLabel, maintenanceStatusLabels } from "@/lib/maintenance";
import { requireTenantAdmin } from "@/lib/tenant";
import { createMaintenanceAction } from "./actions";

type PageProps = { searchParams: Promise<{ type?: string; message?: string; buscar?: string; estado?: string }> };

export default async function MaintenancePage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin(); const params = await searchParams; const search = params.buscar?.trim() ?? "";
  const status = ["PENDIENTE", "EN_CURSO", "FINALIZADA", "CANCELADA", "VENCIDA"].includes(params.estado ?? "") ? params.estado! : "TODOS";
  const today = dateInBogota();
  const data = await withActorContext(actor, async (transaction) => {
    const condition = and(
      status === "TODOS" ? undefined : eq(mantenimientoEjecuciones.estado, status as "PENDIENTE" | "EN_CURSO" | "FINALIZADA" | "CANCELADA" | "VENCIDA"),
      search ? or(ilike(planesMantenimiento.codigo, `%${search}%`), ilike(planesMantenimiento.elementoServicio, `%${search}%`), ilike(planesMantenimiento.actividad, `%${search}%`), ilike(proveedores.nombre, `%${search}%`)) : undefined,
    );
    const executions = await transaction.select({ execution: mantenimientoEjecuciones, plan: planesMantenimiento, providerName: proveedores.nombre }).from(mantenimientoEjecuciones).innerJoin(planesMantenimiento, eq(planesMantenimiento.id, mantenimientoEjecuciones.planId)).leftJoin(proveedores, eq(proveedores.id, planesMantenimiento.proveedorId)).where(condition).orderBy(asc(mantenimientoEjecuciones.fechaProgramada));
    const [summary] = await transaction.select({ total: count(), pending: sql<number>`count(*) filter (where ${mantenimientoEjecuciones.estado} in ('PENDIENTE', 'EN_CURSO', 'VENCIDA'))`, overdue: sql<number>`count(*) filter (where ${mantenimientoEjecuciones.estado} in ('PENDIENTE', 'EN_CURSO') and ${mantenimientoEjecuciones.fechaProgramada} < ${today})`, evidence: sql<number>`count(*) filter (where ${mantenimientoEjecuciones.estadoValidacion} = 'PENDIENTE' and ${mantenimientoEjecuciones.estado} not in ('FINALIZADA', 'CANCELADA'))` }).from(mantenimientoEjecuciones);
    const providers = await transaction.select({ id: proveedores.id, nombre: proveedores.nombre, servicio: proveedores.servicio }).from(proveedores).where(eq(proveedores.activo, true)).orderBy(asc(proveedores.nombre));
    return { executions, providers, summary: { total: Number(summary?.total ?? 0), pending: Number(summary?.pending ?? 0), overdue: Number(summary?.overdue ?? 0), evidence: Number(summary?.evidence ?? 0) } };
  });
  return <AppShell active="Mantenimientos" actor={actor}><div className="mx-auto w-full max-w-7xl min-w-0"><Notice message={params.message} type={params.type} />
    <header><p className="text-sm font-medium text-[var(--primary)]">Programación y control</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Mantenimientos</h1><p className="mt-2 text-[var(--muted)]">Programa actividades, controla vencimientos y solicita evidencias a los proveedores de {actor.conjuntoNombre}.</p></header>
    <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Summary icon={Wrench} label="Ejecuciones registradas" value={data.summary.total} /><Summary icon={CalendarClock} label="Abiertas" value={data.summary.pending} /><Summary icon={CircleAlert} label="Vencidas por fecha" value={data.summary.overdue} /><Summary icon={ShieldCheck} label="Validación pendiente" value={data.summary.evidence} /></section>
    <form className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_190px_auto]" method="get"><label className="flex min-w-0 items-center gap-3 px-2"><Search className="size-4 text-[var(--muted)]" /><input className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" defaultValue={search} name="buscar" placeholder="Código, elemento, actividad o proveedor" /></label><select className={selectClass} defaultValue={status} name="estado"><option value="TODOS">Todos los estados</option>{Object.entries(maintenanceStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white" type="submit">Buscar</button></form>
    <details className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5"><summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-teal-50 text-[var(--primary)]"><Plus className="size-4" /></span>Nuevo mantenimiento</summary><div className="mt-5 border-t border-[var(--line)] pt-5"><MaintenancePlanForm action={createMaintenanceAction} providers={data.providers} submitLabel="Crear y programar mantenimiento" /></div></details>
    <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="border-b border-[var(--line)] px-5 py-4"><h2 className="font-semibold">Programación</h2><p className="mt-1 text-xs text-[var(--muted)]">{data.executions.length} resultados</p></div><div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr><Th>Mantenimiento</Th><Th>Proveedor</Th><Th>Programado</Th><Th>Recordatorio</Th><Th>Frecuencia</Th><Th>Estado</Th><Th>Validación</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody className="divide-y divide-[var(--line)]">{data.executions.map(({ execution, plan, providerName }) => { const effective = execution.estado === "PENDIENTE" && execution.fechaProgramada < today ? "VENCIDA" : execution.estado; return <tr className="hover:bg-slate-50/70" key={execution.id}><Td><p className="font-semibold">{plan.elementoServicio}</p><p className="mt-1 text-xs text-[var(--muted)]">{plan.codigo}</p></Td><Td>{providerName ?? "Sin asignar"}</Td><Td>{displayDate(execution.fechaProgramada)}</Td><Td>{displayDate(execution.fechaRecordatorio)}</Td><Td>{maintenanceFrequencyLabel(plan.frecuencia)}</Td><Td><Status value={effective} /></Td><Td>{validationLabel(execution.estadoValidacion)}</Td><Td><Link className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/mantenimientos/${execution.id}`}>Ver detalle <ExternalLink className="size-3.5" /></Link></Td></tr>; })}</tbody></table></div>{!data.executions.length ? <div className="px-6 py-14 text-center"><Wrench className="mx-auto size-9 text-slate-300" /><p className="mt-3 font-semibold">No se encontraron mantenimientos</p></div> : null}</section>
  </div></AppShell>;
}

const selectClass = "h-10 rounded-xl border border-[var(--line)] bg-white px-3 text-sm outline-none";
function Summary({ icon: Icon, label, value }: { icon: typeof Wrench; label: string; value: number }) { return <article className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-white p-5"><span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><Icon className="size-5" /></span><div><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-[var(--muted)]">{label}</p></div></article>; }
function Th({ children }: { children: React.ReactNode }) { return <th className="whitespace-nowrap px-4 py-3 font-semibold">{children}</th>; }
function Td({ children }: { children: React.ReactNode }) { return <td className="px-4 py-4 align-top">{children}</td>; }
function Status({ value }: { value: keyof typeof maintenanceStatusLabels }) { const colors = value === "FINALIZADA" ? "bg-emerald-50 text-emerald-700" : value === "CANCELADA" ? "bg-slate-100 text-slate-600" : value === "VENCIDA" ? "bg-red-50 text-red-700" : value === "EN_CURSO" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"; return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${colors}`}>{maintenanceStatusLabels[value]}</span>; }
function validationLabel(value: string) { return ({ NO_REQUERIDA: "No requerida", PENDIENTE: "Pendiente", APROBADA: "Aprobada", RECHAZADA: "Rechazada" } as Record<string, string>)[value] ?? value; }
function displayDate(value: string) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
