import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { History, Search } from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { authDb } from "@/db";
import { withActorContext } from "@/db/context";
import { auditoria, solicitudes, users } from "@/db/schema";
import { requireTenantAdmin } from "@/lib/tenant";

const historyTypes = [
  "SOLICITUD",
  "PROPIETARIO",
  "EMPLEADO_AUTORIZADO",
  "OPERADOR_TURISTICO",
  "PROVEEDOR",
  "MANTENIMIENTO",
  "EVIDENCIA",
  "ACTIVIDAD",
] as const;

type HistoryType = (typeof historyTypes)[number];

export default async function Page({ searchParams }: { searchParams: Promise<{ buscar?: string; tipo?: string }> }) {
  const actor = await requireTenantAdmin();
  const query = await searchParams;
  const search = query.buscar?.trim() ?? "";
  const type = historyTypes.includes(query.tipo as HistoryType) ? query.tipo as HistoryType : "";
  const matchingUsers = search
    ? await authDb.select({ id: users.id }).from(users).where(ilike(users.name, `%${search}%`)).limit(50)
    : [];
  const matchingUserIds = matchingUsers.map((user) => user.id);

  const rows = await withActorContext(actor, (transaction) =>
    transaction
      .select({ event: auditoria, requestCode: solicitudes.codigo })
      .from(auditoria)
      .leftJoin(solicitudes, eq(solicitudes.id, auditoria.solicitudId))
      .where(and(
        type ? eq(auditoria.tipoRegistro, type) : undefined,
        search
          ? or(
            ilike(auditoria.accion, `%${search}%`),
            ilike(auditoria.tipoRegistro, `%${search}%`),
            ilike(solicitudes.codigo, `%${search}%`),
            matchingUserIds.length ? inArray(auditoria.usuarioId, matchingUserIds) : undefined,
          )
          : undefined,
      ))
      .orderBy(desc(auditoria.creadoEn))
      .limit(200),
  );

  const userIds = [...new Set(rows.map(({ event }) => event.usuarioId).filter((id): id is string => Boolean(id)))];
  const userRows = userIds.length
    ? await authDb.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds))
    : [];
  const userNames = new Map(userRows.map((user) => [user.id, user.name]));

  return (
    <AppShell active="Historial" actor={actor}>
      <div className="mx-auto w-full max-w-7xl">
        <header>
          <p className="text-sm font-medium text-[var(--primary)]">Trazabilidad del conjunto</p>
          <h1 className="mt-1 text-3xl font-semibold">Historial</h1>
          <p className="mt-2 text-[var(--muted)]">Consulta quien realizo cada cambio, cuando ocurrio y que informacion se modifico.</p>
        </header>
        <form className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 sm:grid-cols-[1fr_220px_auto]">
          <label className="flex h-11 items-center gap-3 rounded-xl border border-[var(--line)] px-3">
            <Search className="size-4 text-[var(--muted)]" />
            <input className="min-w-0 flex-1 outline-none" defaultValue={search} name="buscar" placeholder="Accion, solicitud o responsable" />
          </label>
          <select className="h-11 rounded-xl border border-[var(--line)] px-3" defaultValue={type} name="tipo">
            <option value="">Todos los modulos</option>
            {historyTypes.map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </select>
          <button className="rounded-xl bg-[var(--primary)] px-5 font-semibold text-white">Buscar</button>
        </form>
        <section className="mt-6 space-y-3">
          {rows.length ? rows.map(({ event, requestCode }) => (
            <details className="group rounded-2xl border border-[var(--line)] bg-white p-5" key={event.id}>
              <summary className="cursor-pointer list-none">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[var(--primary)]">{label(event.tipoRegistro)}</span>
                      {requestCode ? <span className="text-xs font-semibold text-slate-500">{requestCode}</span> : null}
                    </div>
                    <h2 className="mt-3 font-semibold">{actionLabel(event.accion)}</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">{event.usuarioId ? userNames.get(event.usuarioId) ?? "Administrador" : "Proceso publico o automatico"}</p>
                  </div>
                  <time className="text-xs text-[var(--muted)]">{formatDate(event.creadoEn)}</time>
                </div>
              </summary>
              <div className="mt-5 grid gap-4 border-t border-[var(--line)] pt-5 lg:grid-cols-2">
                <DataCard title="Informacion anterior" value={event.datosAnteriores} />
                <DataCard title="Informacion nueva" value={event.datosNuevos} />
              </div>
            </details>
          )) : (
            <div className="grid place-items-center rounded-2xl border border-[var(--line)] bg-white py-16 text-center">
              <History className="size-9 text-slate-400" />
              <h2 className="mt-4 font-semibold">No hay eventos para mostrar</h2>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function DataCard({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{title}</h3>
      {value ? (
        <dl className="mt-3 space-y-2">
          {flatten(value).slice(0, 30).map(([key, item]) => (
            <div className="grid gap-1 text-sm sm:grid-cols-[150px_1fr]" key={key}>
              <dt className="font-medium text-slate-600">{label(key)}</dt>
              <dd className="break-words">{item}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="mt-3 text-sm text-[var(--muted)]">Sin informacion registrada.</p>}
    </div>
  );
}

function flatten(value: unknown, prefix = ""): Array<[string, string]> {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap((item, index) => flatten(item, `${prefix} ${index + 1}`.trim()));
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).flatMap(([key, item]) => flatten(item, `${prefix} ${key}`.trim()));
  return [[prefix, String(value)]];
}

function label(value: string) {
  if (value === "ACTIVIDAD" || value === "ACTIVIDAD_INFORME") return "Novedad";
  return value.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLocaleLowerCase("es-CO").replace(/^./, (character) => character.toUpperCase());
}

function actionLabel(value: string) {
  return label(value).replace(/\bActividad\b/g, "Novedad");
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(value);
}
