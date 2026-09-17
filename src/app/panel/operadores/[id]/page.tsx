import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, Building2, Mail, Phone, ShieldCheck, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { OperatorManagementForm } from "@/components/operators/operator-management-form";
import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { operadorGestiones, operadoresTuristicos, propietarios, propietarioUnidades, unidades } from "@/db/schema";
import { operatorPersonTypeLabels, operatorStatus, operatorStatusClass, operatorStatusLabels } from "@/lib/tourist-operators";
import { requireTenantAdmin } from "@/lib/tenant";
import { toggleOperatorManagementAction, updateOperatorManagementAction } from "../actions";

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string; message?: string }> };

export default async function TouristOperatorDetailPage({ params, searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const { id } = await params;
  const notice = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const data = await withActorContext(actor, async (transaction) => {
    const [record] = await transaction
      .select({ management: operadorGestiones, operator: operadoresTuristicos, owner: propietarios, unit: unidades })
      .from(operadorGestiones)
      .innerJoin(operadoresTuristicos, eq(operadoresTuristicos.id, operadorGestiones.operadorId))
      .innerJoin(propietarios, eq(propietarios.id, operadorGestiones.propietarioId))
      .innerJoin(unidades, eq(unidades.id, operadorGestiones.unidadId))
      .where(and(eq(operadorGestiones.id, id), eq(operadorGestiones.conjuntoId, actor.conjuntoId!)))
      .limit(1);
    if (!record) return null;
    const ownerUnits = await transaction
      .select({ ownerId: propietarios.id, ownerName: propietarios.nombre, documentType: propietarios.tipoDocumento, documentNumber: propietarios.numeroDocumento, unitId: unidades.id, tower: unidades.torre, unitCode: unidades.codigo })
      .from(propietarioUnidades)
      .innerJoin(propietarios, eq(propietarios.id, propietarioUnidades.propietarioId))
      .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
      .where(and(eq(propietarioUnidades.activo, true), eq(propietarios.activo, true), eq(unidades.activo, true)))
      .orderBy(asc(propietarios.nombre), asc(unidades.torre), asc(unidades.codigo));
    return { ...record, ownerUnits };
  });
  if (!data) notFound();

  const { management, operator, owner, unit } = data;
  const status = operatorStatus({ operatorActive: operator.activo, managementActive: management.activo, authorizesManagement: management.autorizaGestion });
  const owners = groupOwnerOptions(data.ownerUnits);

  return (
    <AppShell active="Operadores turísticos" actor={actor}>
      <div className="mx-auto w-full max-w-6xl min-w-0">
        <Notice message={notice.message} type={notice.type} />
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href="/panel/operadores"><ArrowLeft className="size-4" /> Volver a operadores</Link>
        <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-sm font-medium text-[var(--primary)]">Ficha del operador</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">{operator.nombre}</h1><p className="mt-2 text-[var(--muted)]">{operator.tipoDocumento} {operator.numeroDocumento} · {operatorPersonTypeLabels[operator.tipoPersona]}</p></div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${operatorStatusClass(status)}`}>{operatorStatusLabels[status]}</span>
        </header>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-[var(--line)] pb-4"><span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><UserRoundCog className="size-5" /></span><div><h2 className="font-semibold">Operador y autorización</h2><p className="mt-1 text-xs text-[var(--muted)]">Los cambios quedan vinculados al conjunto de esta sesión.</p></div></div>
            <div className="mt-5"><OperatorManagementForm action={updateOperatorManagementAction.bind(null, id)} owners={owners} submitLabel="Guardar cambios" initialValues={{ propietarioId: owner.id, unidadId: unit.id, tipoPersona: operator.tipoPersona, tipoDocumento: operator.tipoDocumento, numeroDocumento: operator.numeroDocumento, nombre: operator.nombre, correo: operator.correo ?? "", telefono: operator.telefono ?? "", empresaAgencia: operator.empresaAgencia ?? "", autorizaGestion: management.autorizaGestion, observaciones: management.observaciones ?? "" }} /></div>
            <form action={toggleOperatorManagementAction.bind(null, id)} className="mt-5 border-t border-[var(--line)] pt-4">
              <button className={`rounded-xl border px-4 py-2 text-sm font-semibold ${management.activo ? "border-red-200 text-red-700 hover:bg-red-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`} type="submit">{management.activo ? "Inactivar gestión" : "Activar gestión"}</button>
            </form>
          </section>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="font-semibold">Resumen de gestión</h2><div className="mt-4 space-y-4"><Info icon={ShieldCheck} label="Propietario responsable" value={owner.nombre} /><Info icon={Building2} label="Apartamento" value={unitLabel(unit.torre, unit.codigo)} /><Info icon={UserRoundCog} label="Empresa o agencia" value={operator.empresaAgencia || "Operador independiente"} /></div></section>
            <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="font-semibold">Contacto</h2><div className="mt-4 space-y-4"><Info icon={Mail} label="Correo" value={operator.correo || "Sin correo"} /><Info icon={Phone} label="Teléfono" value={operator.telefono || "Sin teléfono"} /></div></section>
          </aside>
        </div>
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

function unitLabel(tower: string, code: string) { return tower ? `${tower} · ${code}` : code; }
function Info({ icon: Icon, label, value }: { icon: typeof ShieldCheck; label: string; value: string }) { return <div className="flex items-start gap-3"><Icon className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" /><div><p className="text-xs text-[var(--muted)]">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div></div>; }
