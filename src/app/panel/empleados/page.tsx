import { and, asc, eq, ilike, or } from "drizzle-orm";
import { CalendarClock, ExternalLink, Plus, Search, ShieldCheck, UserRoundCheck } from "lucide-react";
import Link from "next/link";

import { EmployeeAuthorizationForm } from "@/components/employees/employee-authorization-form";
import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { empleadoAutorizaciones, empleadosAutorizados, propietarios, propietarioUnidades, unidades } from "@/db/schema";
import { authorizationStatus, authorizationStatusClass, authorizationStatusLabels, formatAuthorizedDays, type AuthorizationStatus } from "@/lib/employees";
import { requireTenantAdmin } from "@/lib/tenant";
import { createEmployeeAuthorizationAction } from "./actions";

type PageProps = {
  searchParams: Promise<{ buscar?: string; estado?: string; type?: string; message?: string }>;
};

export default async function EmployeesPage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const search = params.buscar?.trim() ?? "";
  const statusFilter = isStatus(params.estado) ? params.estado : undefined;

  const data = await withActorContext(actor, async (transaction) => {
    const authorizations = await transaction
      .select({
        id: empleadoAutorizaciones.id,
        employeeId: empleadosAutorizados.id,
        code: empleadosAutorizados.codigo,
        name: empleadosAutorizados.nombre,
        documentType: empleadosAutorizados.tipoDocumento,
        documentNumber: empleadosAutorizados.numeroDocumento,
        phone: empleadosAutorizados.telefono,
        employeeActive: empleadosAutorizados.activo,
        ownerName: propietarios.nombre,
        ownerDocument: propietarios.numeroDocumento,
        tower: unidades.torre,
        unitCode: unidades.codigo,
        labor: empleadoAutorizaciones.labor,
        days: empleadoAutorizaciones.diasAutorizados,
        startTime: empleadoAutorizaciones.horaInicio,
        endTime: empleadoAutorizaciones.horaFin,
        startDate: empleadoAutorizaciones.fechaInicio,
        endDate: empleadoAutorizaciones.fechaFin,
        entryAllowed: empleadoAutorizaciones.autorizaIngreso,
        authorizationActive: empleadoAutorizaciones.activo,
      })
      .from(empleadoAutorizaciones)
      .innerJoin(empleadosAutorizados, eq(empleadosAutorizados.id, empleadoAutorizaciones.empleadoId))
      .innerJoin(propietarios, eq(propietarios.id, empleadoAutorizaciones.propietarioId))
      .innerJoin(unidades, eq(unidades.id, empleadoAutorizaciones.unidadId))
      .where(and(
        eq(empleadoAutorizaciones.conjuntoId, actor.conjuntoId!),
        search ? or(
          ilike(empleadosAutorizados.codigo, `%${search}%`),
          ilike(empleadosAutorizados.nombre, `%${search}%`),
          ilike(empleadosAutorizados.numeroDocumento, `%${search}%`),
          ilike(propietarios.nombre, `%${search}%`),
          ilike(unidades.codigo, `%${search}%`),
          ilike(empleadoAutorizaciones.labor, `%${search}%`),
        ) : undefined,
      ))
      .orderBy(asc(empleadosAutorizados.nombre));

    const ownerUnits = await transaction
      .select({
        ownerId: propietarios.id,
        ownerName: propietarios.nombre,
        documentType: propietarios.tipoDocumento,
        documentNumber: propietarios.numeroDocumento,
        unitId: unidades.id,
        tower: unidades.torre,
        unitCode: unidades.codigo,
      })
      .from(propietarioUnidades)
      .innerJoin(propietarios, eq(propietarios.id, propietarioUnidades.propietarioId))
      .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
      .where(and(eq(propietarioUnidades.activo, true), eq(propietarios.activo, true), eq(unidades.activo, true)))
      .orderBy(asc(propietarios.nombre), asc(unidades.torre), asc(unidades.codigo));

    return { authorizations, ownerUnits };
  });

  const withStatus = data.authorizations.map((authorization) => ({
    ...authorization,
    status: authorizationStatus({
      employeeActive: authorization.employeeActive,
      authorizationActive: authorization.authorizationActive,
      autorizaIngreso: authorization.entryAllowed,
      fechaInicio: authorization.startDate,
      fechaFin: authorization.endDate,
    }),
  }));
  const list = statusFilter ? withStatus.filter((item) => item.status === statusFilter) : withStatus;
  const activeCount = withStatus.filter((item) => item.status === "ACTIVA").length;
  const expiredCount = withStatus.filter((item) => item.status === "VENCIDA").length;
  const owners = groupOwnerOptions(data.ownerUnits);

  return (
    <AppShell active="Empleados autorizados" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <Notice message={params.message} type={params.type} />
        <header>
          <p className="text-sm font-medium text-[var(--primary)]">Control de acceso</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Empleados autorizados</h1>
          <p className="mt-2 text-[var(--muted)]">Consulta quién puede ingresar, para qué propietario y hasta qué fecha.</p>
        </header>

        <section className="mt-7 grid gap-4 sm:grid-cols-3">
          <Summary icon={UserRoundCheck} label="Autorizaciones registradas" value={withStatus.length} />
          <Summary icon={ShieldCheck} label="Autorizaciones activas" value={activeCount} />
          <Summary icon={CalendarClock} label="Vencidas automáticamente" value={expiredCount} />
        </section>

        <form className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_210px_auto]" method="get">
          <label className="flex min-w-0 items-center gap-3 px-2">
            <Search className="size-4 shrink-0 text-[var(--muted)]" />
            <span className="sr-only">Buscar empleado</span>
            <input className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" defaultValue={search} name="buscar" placeholder="Empleado, documento, propietario o apartamento" />
          </label>
          <select className="h-10 rounded-xl border border-[var(--line)] bg-white px-3 text-sm" defaultValue={statusFilter ?? ""} name="estado">
            <option value="">Todos los estados</option>
            {Object.entries(authorizationStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700" type="submit">Buscar</button>
        </form>

        <details className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><Plus className="size-4 text-[var(--primary)]" /> Nueva autorización</summary>
          <div className="mt-5 border-t border-[var(--line)] pt-5">
            {owners.length ? <EmployeeAuthorizationForm action={createEmployeeAuthorizationAction} owners={owners} submitLabel="Crear autorización" /> : <p className="text-sm text-[var(--muted)]">Primero registra un propietario con al menos un apartamento activo.</p>}
          </div>
        </details>

        <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          <div className="border-b border-[var(--line)] px-5 py-4"><h2 className="font-semibold">Directorio de autorizaciones</h2><p className="mt-1 text-xs text-[var(--muted)]">{list.length} resultados</p></div>
          {list.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600"><tr><Th>Propietario</Th><Th>Apartamento</Th><Th>Empleado</Th><Th>Documento</Th><Th>Labor y horario</Th><Th>Vigencia</Th><Th>Estado</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {list.map((item) => (
                    <tr className="hover:bg-slate-50/70" key={item.id}>
                      <Td><p className="font-medium">{item.ownerName}</p><p className="mt-1 text-xs text-[var(--muted)]">{item.ownerDocument}</p></Td>
                      <Td>{unitLabel(item.tower, item.unitCode)}</Td>
                      <Td><p className="font-semibold">{item.name}</p><p className="mt-1 font-mono text-xs text-[var(--primary)]">{item.code}</p></Td>
                      <Td>{item.documentType} {item.documentNumber}</Td>
                      <Td><p>{item.labor}</p><p className="mt-1 text-xs text-[var(--muted)]">{formatAuthorizedDays(item.days)} · {shortTime(item.startTime)}–{shortTime(item.endTime)}</p></Td>
                      <Td>{formatDate(item.startDate)} – {formatDate(item.endDate)}</Td>
                      <Td><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${authorizationStatusClass(item.status)}`}>{authorizationStatusLabels[item.status]}</span></Td>
                      <Td><Link className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/empleados/${item.id}`}>Ver y editar <ExternalLink className="size-3.5" /></Link></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="px-6 py-14 text-center"><UserRoundCheck className="mx-auto size-9 text-slate-300" /><p className="mt-3 font-semibold">No se encontraron autorizaciones</p></div>}
        </section>
      </div>
    </AppShell>
  );
}

function groupOwnerOptions(rows: Array<{ ownerId: string; ownerName: string; documentType: string; documentNumber: string; unitId: string; tower: string; unitCode: string }>) {
  const map = new Map<string, { id: string; nombre: string; documento: string; units: Array<{ id: string; label: string }> }>();
  for (const row of rows) {
    const owner = map.get(row.ownerId) ?? { id: row.ownerId, nombre: row.ownerName, documento: `${row.documentType} ${row.documentNumber}`, units: [] };
    owner.units.push({ id: row.unitId, label: unitLabel(row.tower, row.unitCode) });
    map.set(row.ownerId, owner);
  }
  return [...map.values()];
}

function isStatus(value: string | undefined): value is AuthorizationStatus {
  return value === "ACTIVA" || value === "PROGRAMADA" || value === "VENCIDA" || value === "INACTIVA";
}
function unitLabel(tower: string, code: string) { return tower ? `${tower} · ${code}` : code; }
function shortTime(value: string) { return value.slice(0, 5); }
function formatDate(value: string) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
function Summary({ icon: Icon, label, value }: { icon: typeof UserRoundCheck; label: string; value: number }) { return <article className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-white p-5"><span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><Icon className="size-5" /></span><div><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-[var(--muted)]">{label}</p></div></article>; }
function Th({ children }: { children: React.ReactNode }) { return <th className="whitespace-nowrap px-4 py-3 font-semibold">{children}</th>; }
function Td({ children }: { children: React.ReactNode }) { return <td className="px-4 py-4 align-top">{children}</td>; }
