import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { Archive, CheckCircle2, ExternalLink, FileCheck2, Search, ShieldCheck, XCircle } from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { evidenciasMantenimiento, mantenimientoEjecuciones, planesMantenimiento, proveedores } from "@/db/schema";
import { evidenceResultLabels, evidenceStatusLabels } from "@/lib/maintenance";
import { requireTenantAdmin } from "@/lib/tenant";

type EvidenceState = keyof typeof evidenceStatusLabels;
type PageProps = { searchParams: Promise<{ type?: string; message?: string; buscar?: string; vista?: string; estado?: string }> };

export default async function EvidencePage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const search = params.buscar?.trim() ?? "";
  const view = params.vista === "historial" ? "HISTORIAL" : "PENDIENTES";
  const historicalState = params.estado === "APROBADA" || params.estado === "RECHAZADA" ? params.estado : "TODOS";

  const data = await withActorContext(actor, async (transaction) => {
    const stateFilter = view === "PENDIENTES"
      ? eq(evidenciasMantenimiento.estado, "PENDIENTE")
      : historicalState === "TODOS"
        ? inArray(evidenciasMantenimiento.estado, ["APROBADA", "RECHAZADA"])
        : eq(evidenciasMantenimiento.estado, historicalState);
    const searchFilter = search ? or(
      ilike(evidenciasMantenimiento.codigo, `%${search}%`),
      ilike(evidenciasMantenimiento.actividadRealizada, `%${search}%`),
      ilike(evidenciasMantenimiento.tecnicoNombre, `%${search}%`),
      ilike(planesMantenimiento.codigo, `%${search}%`),
      ilike(planesMantenimiento.elementoServicio, `%${search}%`),
      ilike(proveedores.nombre, `%${search}%`),
    ) : undefined;
    const list = await transaction.select({ evidence: evidenciasMantenimiento, execution: mantenimientoEjecuciones, plan: planesMantenimiento, providerName: proveedores.nombre })
      .from(evidenciasMantenimiento)
      .innerJoin(mantenimientoEjecuciones, eq(mantenimientoEjecuciones.id, evidenciasMantenimiento.ejecucionId))
      .innerJoin(planesMantenimiento, eq(planesMantenimiento.id, mantenimientoEjecuciones.planId))
      .leftJoin(proveedores, eq(proveedores.id, planesMantenimiento.proveedorId))
      .where(and(stateFilter, searchFilter))
      .orderBy(desc(evidenciasMantenimiento.createdAt));
    const [summary] = await transaction.select({
      pending: sql<number>`count(*) filter (where ${evidenciasMantenimiento.estado} = 'PENDIENTE')`,
      approved: sql<number>`count(*) filter (where ${evidenciasMantenimiento.estado} = 'APROBADA')`,
      rejected: sql<number>`count(*) filter (where ${evidenciasMantenimiento.estado} = 'RECHAZADA')`,
    }).from(evidenciasMantenimiento);
    return { list, summary: { pending: Number(summary?.pending ?? 0), approved: Number(summary?.approved ?? 0), rejected: Number(summary?.rejected ?? 0) } };
  });

  const historyCount = data.summary.approved + data.summary.rejected;
  return <AppShell active="Evidencias" actor={actor}><div className="mx-auto w-full max-w-7xl min-w-0">
    <Notice message={params.message} type={params.type} />
    <header><p className="text-sm font-medium text-[var(--primary)]">Control y trazabilidad</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Evidencias</h1><p className="mt-2 max-w-3xl text-[var(--muted)]">Revisa los nuevos envíos y consulta permanentemente las evidencias aprobadas, rechazadas y sus archivos.</p></header>

    <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Summary href="/panel/evidencias?vista=historial" icon={Archive} label="En el historial" value={historyCount} />
      <Summary href="/panel/evidencias?vista=pendientes" icon={FileCheck2} label="Pendientes" value={data.summary.pending} />
      <Summary href="/panel/evidencias?vista=historial&estado=APROBADA" icon={CheckCircle2} label="Aprobadas" value={data.summary.approved} />
      <Summary href="/panel/evidencias?vista=historial&estado=RECHAZADA" icon={XCircle} label="Rechazadas" value={data.summary.rejected} />
    </section>

    <nav aria-label="Vistas de evidencias" className="mt-6 grid gap-2 rounded-2xl border border-[var(--line)] bg-white p-2 sm:inline-grid sm:grid-cols-2">
      <ViewTab active={view === "PENDIENTES"} count={data.summary.pending} href="/panel/evidencias?vista=pendientes" icon={FileCheck2} label="Pendientes de revisión" />
      <ViewTab active={view === "HISTORIAL"} count={historyCount} href="/panel/evidencias?vista=historial" icon={Archive} label="Historial de evidencias" />
    </nav>

    {view === "HISTORIAL" ? <section className="mt-5 flex items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900"><ShieldCheck className="mt-0.5 size-5 shrink-0" /><div><p className="font-semibold">Archivo permanente del conjunto</p><p className="mt-1 leading-6 text-teal-800">Las decisiones y los archivos permanecen disponibles para consulta. Cada corrección se conserva como una evidencia independiente.</p></div></section> : null}

    <form className={`mt-5 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-3 ${view === "HISTORIAL" ? "sm:grid-cols-[minmax(0,1fr)_190px_auto]" : "sm:grid-cols-[minmax(0,1fr)_auto]"}`} method="get">
      <input name="vista" type="hidden" value={view === "HISTORIAL" ? "historial" : "pendientes"} />
      <label className="flex items-center gap-3 px-2"><Search className="size-4 text-[var(--muted)]" /><input className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" defaultValue={search} name="buscar" placeholder="Código, mantenimiento, proveedor o técnico" /></label>
      {view === "HISTORIAL" ? <select className="h-10 rounded-xl border border-[var(--line)] bg-white px-3 text-sm" defaultValue={historicalState} name="estado"><option value="TODOS">Todas las decisiones</option><option value="APROBADA">Aprobadas</option><option value="RECHAZADA">Rechazadas</option></select> : null}
      <button className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white" type="submit">Buscar</button>
    </form>

    <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--line)] px-5 py-4"><div><h2 className="font-semibold">{view === "PENDIENTES" ? "Pendientes de revisión" : "Historial de evidencias"}</h2><p className="mt-1 text-xs text-[var(--muted)]">{data.list.length} {data.list.length === 1 ? "resultado" : "resultados"}</p></div>{view === "HISTORIAL" ? <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">Aprobadas y rechazadas</span> : null}</div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1180px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr><Th>Evidencia</Th><Th>Mantenimiento</Th><Th>Proveedor</Th><Th>Técnico</Th><Th>Ejecución</Th><Th>Envío y revisión</Th><Th>Resultado</Th><Th>Estado</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody className="divide-y divide-[var(--line)]">{data.list.map(({ evidence, plan, providerName }) => <tr className="hover:bg-slate-50/60" key={evidence.id}><Td><p className="font-semibold">{evidence.codigo}</p><p className="mt-1 max-w-44 truncate text-xs text-[var(--muted)]">{evidence.nombreArchivo}</p></Td><Td><p className="font-medium">{plan.elementoServicio}</p><p className="mt-1 text-xs font-medium text-[var(--primary)]">{plan.codigo}</p>{plan.ubicacion ? <p className="mt-1 max-w-48 truncate text-xs text-[var(--muted)]">{plan.ubicacion}</p> : null}</Td><Td>{providerName ?? "Sin asignar"}</Td><Td>{evidence.tecnicoNombre ?? "No informado"}</Td><Td>{displayDate(evidence.fechaEjecucion)}</Td><Td><p>{formatDateTime(evidence.createdAt)}</p><p className="mt-1 text-xs text-[var(--muted)]">{evidence.revisadoAt ? `Revisada: ${formatDateTime(evidence.revisadoAt)}` : "Sin revisar"}</p></Td><Td>{evidence.resultado ? evidenceResultLabels[evidence.resultado as keyof typeof evidenceResultLabels] : "No informado"}</Td><Td><Badge value={evidence.estado} /></Td><Td><Link className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/evidencias/${evidence.id}`}>{evidence.estado === "PENDIENTE" ? "Revisar" : "Consultar"} <ExternalLink className="size-3.5" /></Link></Td></tr>)}</tbody></table></div>
      {!data.list.length ? <div className="px-6 py-14 text-center"><FileCheck2 className="mx-auto size-9 text-slate-300" /><p className="mt-3 font-semibold">{view === "PENDIENTES" ? "No hay evidencias pendientes" : "No hay evidencias en este historial"}</p><p className="mt-2 text-sm text-[var(--muted)]">{search ? "Prueba con otra búsqueda." : view === "PENDIENTES" ? "Los nuevos envíos aparecerán aquí para revisión." : "Las evidencias aparecerán cuando sean aprobadas o rechazadas."}</p></div> : null}
    </section>
  </div></AppShell>;
}

function Summary({ icon: Icon, label, value, href }: { icon: typeof FileCheck2; label: string; value: number; href: string }) { return <Link className="group flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-white p-5 transition hover:border-teal-300 hover:shadow-sm" href={href}><span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><Icon className="size-5" /></span><div><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-[var(--muted)] group-hover:text-slate-700">{label}</p></div></Link>; }
function ViewTab({ active, count, href, icon: Icon, label }: { active: boolean; count: number; href: string; icon: typeof FileCheck2; label: string }) { return <Link aria-current={active ? "page" : undefined} className={`flex items-center justify-between gap-4 rounded-xl px-4 py-3 text-sm font-semibold transition ${active ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"}`} href={href}><span className="inline-flex items-center gap-2"><Icon className="size-4" />{label}</span><span className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600"}`}>{count}</span></Link>; }
function Th({ children }: { children: React.ReactNode }) { return <th className="px-4 py-3 font-semibold">{children}</th>; }
function Td({ children }: { children: React.ReactNode }) { return <td className="px-4 py-4 align-top">{children}</td>; }
function Badge({ value }: { value: EvidenceState }) { const color = value === "APROBADA" ? "bg-emerald-50 text-emerald-700" : value === "RECHAZADA" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"; return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>{evidenceStatusLabels[value]}</span>; }
function displayDate(value: string) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
function formatDateTime(value: Date) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(value); }
