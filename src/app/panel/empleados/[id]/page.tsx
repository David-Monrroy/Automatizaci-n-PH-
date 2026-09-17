import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, CalendarClock, KeyRound, Power, UserRoundCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { EmployeeAuthorizationForm } from "@/components/employees/employee-authorization-form";
import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { empleadoAutorizaciones, empleadosAutorizados, propietarios, propietarioUnidades, unidades } from "@/db/schema";
import { authorizationStatus, authorizationStatusClass, authorizationStatusLabels, formatAuthorizedDays } from "@/lib/employees";
import { requireTenantAdmin } from "@/lib/tenant";
import { toggleEmployeeAuthorizationAction, updateEmployeeAuthorizationAction } from "../actions";

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string; message?: string }> };

export default async function EmployeeAuthorizationDetailPage({ params, searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const { id } = await params;
  const notice = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const data = await withActorContext(actor, async (transaction) => {
    const [record] = await transaction
      .select({ authorization: empleadoAutorizaciones, employee: empleadosAutorizados, owner: propietarios, unit: unidades })
      .from(empleadoAutorizaciones)
      .innerJoin(empleadosAutorizados, eq(empleadosAutorizados.id, empleadoAutorizaciones.empleadoId))
      .innerJoin(propietarios, eq(propietarios.id, empleadoAutorizaciones.propietarioId))
      .innerJoin(unidades, eq(unidades.id, empleadoAutorizaciones.unidadId))
      .where(eq(empleadoAutorizaciones.id, id))
      .limit(1);
    const ownerUnits = await transaction
      .select({ ownerId: propietarios.id, ownerName: propietarios.nombre, documentType: propietarios.tipoDocumento, documentNumber: propietarios.numeroDocumento, unitId: unidades.id, tower: unidades.torre, unitCode: unidades.codigo })
      .from(propietarioUnidades)
      .innerJoin(propietarios, eq(propietarios.id, propietarioUnidades.propietarioId))
      .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
      .where(and(eq(propietarioUnidades.activo, true), eq(propietarios.activo, true), eq(unidades.activo, true)))
      .orderBy(asc(propietarios.nombre), asc(unidades.torre), asc(unidades.codigo));
    return { record, ownerUnits };
  });
  if (!data.record) notFound();
  const { authorization, employee, owner, unit } = data.record;
  const status = authorizationStatus({ employeeActive: employee.activo, authorizationActive: authorization.activo, autorizaIngreso: authorization.autorizaIngreso, fechaInicio: authorization.fechaInicio, fechaFin: authorization.fechaFin });
  const owners = groupOwnerOptions(data.ownerUnits);

  return (
    <AppShell active="Empleados autorizados" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <Notice message={notice.message} type={notice.type} />
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href="/panel/empleados"><ArrowLeft className="size-4" /> Volver a empleados autorizados</Link>
        <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div><p className="font-mono text-sm font-semibold text-[var(--primary)]">{employee.codigo}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{employee.nombre}</h1><p className="mt-2 text-[var(--muted)]">{employee.tipoDocumento} {employee.numeroDocumento}</p></div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${authorizationStatusClass(status)}`}>{authorizationStatusLabels[status]}</span>
        </header>

        <div className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-[var(--line)] pb-4"><span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><UserRoundCheck className="size-5" /></span><div><h2 className="font-semibold">Empleado y autorización</h2><p className="mt-1 text-xs text-[var(--muted)]">Los cambios quedan vinculados al conjunto de esta sesión.</p></div></div>
            <div className="mt-5"><EmployeeAuthorizationForm action={updateEmployeeAuthorizationAction.bind(null, id)} owners={owners} submitLabel="Guardar cambios" initialValues={{ propietarioId: owner.id, unidadId: unit.id, tipoDocumento: employee.tipoDocumento, numeroDocumento: employee.numeroDocumento, nombre: employee.nombre, telefono: employee.telefono ?? "", labor: authorization.labor, diasAutorizados: authorization.diasAutorizados, horaInicio: authorization.horaInicio.slice(0, 5), horaFin: authorization.horaFin.slice(0, 5), fechaInicio: authorization.fechaInicio, fechaFin: authorization.fechaFin, autorizaIngreso: authorization.autorizaIngreso, observaciones: authorization.observaciones ?? "" }} /></div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="font-semibold">Resumen de acceso</h2><div className="mt-4 space-y-4"><Info icon={KeyRound} label="Responsable" value={owner.nombre} /><Info icon={UserRoundCheck} label="Apartamento" value={unit.torre ? `${unit.torre} · ${unit.codigo}` : unit.codigo} /><Info icon={CalendarClock} label="Días y horario" value={`${formatAuthorizedDays(authorization.diasAutorizados)} · ${authorization.horaInicio.slice(0, 5)}–${authorization.horaFin.slice(0, 5)}`} /></div></section>
            <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><div className="flex items-center gap-2"><Power className="size-4 text-[var(--primary)]" /><h2 className="font-semibold">Estado manual</h2></div><p className="mt-2 text-sm leading-6 text-[var(--muted)]">La fecha límite también inactiva visualmente la autorización de forma automática.</p><form action={toggleEmployeeAuthorizationAction.bind(null, id)} className="mt-4"><button className={`w-full rounded-xl border px-4 py-2.5 text-sm font-semibold ${authorization.activo ? "border-red-200 text-red-700 hover:bg-red-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`} type="submit">{authorization.activo ? "Inactivar autorización" : "Activar autorización"}</button></form></section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

function groupOwnerOptions(rows: Array<{ ownerId: string; ownerName: string; documentType: string; documentNumber: string; unitId: string; tower: string; unitCode: string }>) { const map = new Map<string, { id: string; nombre: string; documento: string; units: Array<{ id: string; label: string }> }>(); for (const row of rows) { const owner = map.get(row.ownerId) ?? { id: row.ownerId, nombre: row.ownerName, documento: `${row.documentType} ${row.documentNumber}`, units: [] }; owner.units.push({ id: row.unitId, label: row.tower ? `${row.tower} · ${row.unitCode}` : row.unitCode }); map.set(row.ownerId, owner); } return [...map.values()]; }
function Info({ icon: Icon, label, value }: { icon: typeof KeyRound; label: string; value: string }) { return <div className="flex items-start gap-3"><Icon className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" /><div><p className="text-xs text-[var(--muted)]">{label}</p><p className="mt-0.5 text-sm font-medium">{value}</p></div></div>; }
