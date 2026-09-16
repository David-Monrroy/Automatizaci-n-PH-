import { and, count, desc, eq, ilike, isNotNull, ne, or } from "drizzle-orm";
import { ChevronRight, ClipboardList, Search } from "lucide-react";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { solicitudes } from "@/db/schema";
import {
  REQUEST_INFORMATION_LABELS,
  REQUEST_OPERATION_LABELS,
  REQUEST_STATUS_LABELS,
  requestStatusClass,
  type RequestInformationType,
} from "@/lib/request-labels";
import { requireTenantAdmin } from "@/lib/tenant";

type PageProps = {
  searchParams: Promise<{ buscar?: string; estado?: string; tipo?: string; type?: string; message?: string }>;
};

const VISIBLE_REQUEST_STATUSES = ["PENDIENTE", "APROBADA", "RECHAZADA"] as const;
type VisibleRequestStatus = (typeof VISIBLE_REQUEST_STATUSES)[number];

export default async function SolicitudesPage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const buscar = params.buscar?.trim() ?? "";
  const estado = isStatus(params.estado) ? params.estado : undefined;
  const tipo = isInformationType(params.tipo) ? params.tipo : undefined;
  const completedRequest = and(
    ne(solicitudes.estado, "PENDIENTE_VERIFICACION"),
    isNotNull(solicitudes.enviadaAt),
  );

  const data = await withActorContext(actor, async (transaction) => {
    const summary = await transaction
      .select({ estado: solicitudes.estado, total: count() })
      .from(solicitudes)
      .where(completedRequest)
      .groupBy(solicitudes.estado);
    const list = await transaction
      .select()
      .from(solicitudes)
      .where(
        and(
          completedRequest,
          estado ? eq(solicitudes.estado, estado) : undefined,
          tipo ? eq(solicitudes.tipoInformacion, tipo) : undefined,
          buscar
            ? or(
                ilike(solicitudes.codigo, `%${buscar}%`),
                ilike(solicitudes.solicitanteNombre, `%${buscar}%`),
                ilike(solicitudes.solicitanteCorreo, `%${buscar}%`),
                ilike(solicitudes.referencia, `%${buscar}%`),
              )
            : undefined,
        ),
      )
      .orderBy(desc(solicitudes.createdAt))
      .limit(100);
    return { summary, list };
  });

  const totals = new Map(data.summary.map((item) => [item.estado, item.total]));

  return (
    <AppShell active="Solicitudes" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <div>
          <p className="text-sm font-medium text-[var(--primary)]">Bandeja del conjunto</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Solicitudes</h1>
          <p className="mt-2 text-[var(--muted)]">
            Revisa la información enviada a {actor.conjuntoNombre} y consulta su estado.
          </p>
        </div>
        <div className="mt-6"><Notice message={params.message} type={params.type} /></div>

        <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {VISIBLE_REQUEST_STATUSES.map((key) => (
            <Link
              className={`rounded-2xl border p-4 transition hover:border-teal-300 ${estado === key ? "border-teal-400 bg-teal-50/50" : "border-[var(--line)] bg-white"}`}
              href={`/panel/solicitudes?estado=${key}`}
              key={key}
            >
              <p className="text-xs font-medium text-[var(--muted)]">{REQUEST_STATUS_LABELS[key]}</p>
              <p className="mt-2 text-2xl font-semibold">{totals.get(key) ?? 0}</p>
            </Link>
          ))}
        </section>

        <form className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 lg:grid-cols-[1fr_220px_220px_auto]" method="get">
          <label className="flex h-11 items-center gap-3 rounded-xl border border-[var(--line)] px-3">
            <Search className="size-4 text-[var(--muted)]" />
            <span className="sr-only">Buscar solicitudes</span>
            <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" defaultValue={buscar} name="buscar" placeholder="Código, nombre, correo o apartamento" />
          </label>
          <label>
            <span className="sr-only">Filtrar por estado</span>
            <select className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 text-sm" defaultValue={estado ?? ""} name="estado">
              <option value="">Todos los estados</option>
              {VISIBLE_REQUEST_STATUSES.map((key) => <option key={key} value={key}>{REQUEST_STATUS_LABELS[key]}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filtrar por tipo de información</span>
            <select className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 text-sm" defaultValue={tipo ?? ""} name="tipo">
              <option value="">Todos los tipos</option>
              {Object.entries(REQUEST_INFORMATION_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <button className="h-11 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:opacity-90" type="submit">Filtrar</button>
        </form>

        <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          <div className="border-b border-[var(--line)] px-5 py-4">
            <h2 className="font-semibold">Solicitudes recibidas</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">Se muestran hasta 100 resultados recientes.</p>
          </div>
          {data.list.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Solicitud</th>
                    <th className="px-5 py-3 font-semibold">Solicitante</th>
                    <th className="px-5 py-3 font-semibold">Información</th>
                    <th className="px-5 py-3 font-semibold">Referencia</th>
                    <th className="px-5 py-3 font-semibold">Estado</th>
                    <th className="px-5 py-3 font-semibold">Fecha</th>
                    <th className="px-5 py-3"><span className="sr-only">Abrir</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {data.list.map((request) => (
                    <tr className="hover:bg-slate-50" key={request.id}>
                      <td className="px-5 py-4"><p className="font-semibold text-[var(--primary)]">{request.codigo}</p><p className="mt-1 text-xs text-[var(--muted)]">{REQUEST_OPERATION_LABELS[request.operacion]}</p></td>
                      <td className="px-5 py-4"><p className="font-medium">{request.solicitanteNombre}</p><p className="mt-1 text-xs text-[var(--muted)]">{request.solicitanteCorreo}</p></td>
                      <td className="px-5 py-4">{REQUEST_INFORMATION_LABELS[request.tipoInformacion]}</td>
                      <td className="px-5 py-4">{request.referencia || "—"}</td>
                      <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${requestStatusClass(request.estado)}`}>{REQUEST_STATUS_LABELS[request.estado]}</span></td>
                      <td className="px-5 py-4 text-[var(--muted)]">{formatDate(request.createdAt)}</td>
                      <td className="px-5 py-4"><Link aria-label={`Abrir ${request.codigo}`} className="inline-grid size-9 place-items-center rounded-lg border border-[var(--line)] text-[var(--primary)] hover:bg-teal-50" href={`/panel/solicitudes/${request.id}`}><ChevronRight className="size-4" /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid place-items-center px-6 py-16 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><ClipboardList className="size-6" /></span>
              <h2 className="mt-4 font-semibold">No hay solicitudes para mostrar</h2>
              <p className="mt-2 max-w-md text-sm text-[var(--muted)]">Las solicitudes del conjunto aparecerán aquí cuando sean registradas.</p>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function isStatus(value: string | undefined): value is VisibleRequestStatus {
  return VISIBLE_REQUEST_STATUSES.some((status) => status === value);
}

function isInformationType(value: string | undefined): value is RequestInformationType {
  return Boolean(value && value in REQUEST_INFORMATION_LABELS);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(value);
}
