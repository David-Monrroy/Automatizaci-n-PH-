import { and, desc, eq, ilike, or } from "drizzle-orm";
import { CalendarDays, Search } from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { withActorContext } from "@/db/context";
import { actividadesInforme } from "@/db/schema";
import { activityStatusLabels, activityStatuses } from "@/lib/activities";
import { requireTenantAdmin } from "@/lib/tenant";

export default async function Page({ searchParams }: { searchParams: Promise<{ buscar?: string; estado?: string }> }) {
  const actor = await requireTenantAdmin();
  const query = await searchParams;
  const search = query.buscar?.trim() ?? "";
  const status = activityStatuses.find((value) => value === query.estado);
  const rows = await withActorContext(actor, (transaction) => transaction.select().from(actividadesInforme).where(and(
    status ? eq(actividadesInforme.estado, status) : undefined,
    search ? or(
      ilike(actividadesInforme.codigo, `%${search}%`),
      ilike(actividadesInforme.titulo, `%${search}%`),
      ilike(actividadesInforme.categoria, `%${search}%`),
      ilike(actividadesInforme.responsable, `%${search}%`),
    ) : undefined,
  )).orderBy(desc(actividadesInforme.fecha)).limit(100));

  return <AppShell active="Novedades" actor={actor}><div className="mx-auto w-full max-w-7xl">
    <header><p className="text-sm font-medium text-[var(--primary)]">Registro operativo</p><h1 className="mt-1 text-3xl font-semibold">Novedades</h1><p className="mt-2 text-[var(--muted)]">Eventos administrativos, operativos, programados o imprevistos registrados para los informes de {actor.conjuntoNombre}.</p></header>
    <form className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 sm:grid-cols-[1fr_200px_auto]"><label className="flex h-11 items-center gap-3 rounded-xl border border-[var(--line)] px-3"><Search className="size-4 text-[var(--muted)]"/><input className="min-w-0 flex-1 outline-none" defaultValue={search} name="buscar" placeholder="Código, título, categoría o responsable"/></label><select className="h-11 rounded-xl border border-[var(--line)] px-3" defaultValue={status ?? ""} name="estado"><option value="">Todos los estados</option>{activityStatuses.map((value) => <option key={value} value={value}>{activityStatusLabels[value]}</option>)}</select><button className="rounded-xl bg-[var(--primary)] px-5 font-semibold text-white">Buscar</button></form>
    <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">{rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr>{["Estado", "Novedad", "Categoría", "Fecha", "Responsable", "Solicitante"].map((value) => <th className="px-5 py-3" key={value}>{value}</th>)}</tr></thead><tbody className="divide-y divide-[var(--line)]">{rows.map((row) => <tr key={row.id}><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.activo ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{row.activo ? activityStatusLabels[row.estado] : "Inactiva"}</span></td><td className="px-5 py-4"><p className="font-semibold">{row.titulo}</p><p className="mt-1 text-xs text-[var(--primary)]">{row.codigo}</p><p className="mt-2 max-w-md text-xs text-[var(--muted)]">{row.descripcion}</p></td><td className="px-5 py-4">{row.categoria}</td><td className="px-5 py-4">{formatDate(row.fecha)}</td><td className="px-5 py-4">{row.responsable}</td><td className="px-5 py-4"><p>{row.solicitanteNombre}</p><p className="text-xs text-[var(--muted)]">{row.solicitanteCorreo}</p></td></tr>)}</tbody></table></div> : <div className="grid place-items-center px-6 py-16 text-center"><CalendarDays className="size-9 text-slate-400"/><h2 className="mt-4 font-semibold">No hay novedades registradas</h2><p className="mt-2 text-sm text-[var(--muted)]">Las solicitudes aprobadas aparecerán aquí.</p></div>}</section>
  </div></AppShell>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}
