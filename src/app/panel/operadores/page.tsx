import { and, asc, eq, ilike, or } from "drizzle-orm";
import { ExternalLink, Plane, Plus, Search, ShieldCheck, UserRoundCog } from "lucide-react";
import Link from "next/link";

import { OperatorManagementForm } from "@/components/operators/operator-management-form";
import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { operadorGestiones, operadoresTuristicos, propietarios, propietarioUnidades, unidades } from "@/db/schema";
import {
  operatorPersonTypeLabels,
  operatorStatus,
  operatorStatusClass,
  operatorStatusLabels,
  type OperatorStatus,
} from "@/lib/tourist-operators";
import { requireTenantAdmin } from "@/lib/tenant";
import { createOperatorManagementAction } from "./actions";

type PageProps = {
  searchParams: Promise<{ buscar?: string; estado?: string; type?: string; message?: string }>;
};

export default async function TouristOperatorsPage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const search = params.buscar?.trim() ?? "";
  const statusFilter = isStatus(params.estado) ? params.estado : undefined;

  const data = await withActorContext(actor, async (transaction) => {
    const managements = await transaction
      .select({
        id: operadorGestiones.id,
        operatorId: operadoresTuristicos.id,
        name: operadoresTuristicos.nombre,
        personType: operadoresTuristicos.tipoPersona,
        documentType: operadoresTuristicos.tipoDocumento,
        documentNumber: operadoresTuristicos.numeroDocumento,
        email: operadoresTuristicos.correo,
        phone: operadoresTuristicos.telefono,
        agency: operadoresTuristicos.empresaAgencia,
        operatorActive: operadoresTuristicos.activo,
        ownerName: propietarios.nombre,
        ownerDocument: propietarios.numeroDocumento,
        tower: unidades.torre,
        unitCode: unidades.codigo,
        authorizesManagement: operadorGestiones.autorizaGestion,
        observations: operadorGestiones.observaciones,
        managementActive: operadorGestiones.activo,
      })
      .from(operadorGestiones)
      .innerJoin(operadoresTuristicos, eq(operadoresTuristicos.id, operadorGestiones.operadorId))
      .innerJoin(propietarios, eq(propietarios.id, operadorGestiones.propietarioId))
      .innerJoin(unidades, eq(unidades.id, operadorGestiones.unidadId))
      .where(and(
        eq(operadorGestiones.conjuntoId, actor.conjuntoId!),
        search ? or(
          ilike(operadoresTuristicos.nombre, `%${search}%`),
          ilike(operadoresTuristicos.numeroDocumento, `%${search}%`),
          ilike(operadoresTuristicos.empresaAgencia, `%${search}%`),
          ilike(operadoresTuristicos.correo, `%${search}%`),
          ilike(propietarios.nombre, `%${search}%`),
          ilike(unidades.codigo, `%${search}%`),
        ) : undefined,
      ))
      .orderBy(asc(operadoresTuristicos.nombre));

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

    return { managements, ownerUnits };
  });

  const withStatus = data.managements.map((management) => ({
    ...management,
    status: operatorStatus(management),
  }));
  const list = statusFilter ? withStatus.filter((item) => item.status === statusFilter) : withStatus;
  const activeCount = withStatus.filter((item) => item.status === "ACTIVO").length;
  const agencyCount = new Set(withStatus.filter((item) => item.agency).map((item) => item.agency)).size;
  const owners = groupOwnerOptions(data.ownerUnits);

  return (
    <AppShell active="Operadores turísticos" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <Notice message={params.message} type={params.type} />
        <header>
          <p className="text-sm font-medium text-[var(--primary)]">Gestión turística</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Operadores turísticos</h1>
          <p className="mt-2 text-[var(--muted)]">Consulta quién administra cada apartamento y la autorización otorgada por el propietario.</p>
        </header>

        <section className="mt-7 grid gap-4 sm:grid-cols-3">
          <Summary icon={UserRoundCog} label="Gestiones registradas" value={withStatus.length} />
          <Summary icon={ShieldCheck} label="Gestiones activas" value={activeCount} />
          <Summary icon={Plane} label="Agencias relacionadas" value={agencyCount} />
        </section>

        <form className="mt-6 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_210px_auto]" method="get">
          <label className="flex min-w-0 items-center gap-3 px-2">
            <Search className="size-4 shrink-0 text-[var(--muted)]" />
            <span className="sr-only">Buscar operador</span>
            <input className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" defaultValue={search} name="buscar" placeholder="Operador, documento, agencia, propietario o apartamento" />
          </label>
          <select className="h-10 rounded-xl border border-[var(--line)] bg-white px-3 text-sm" defaultValue={statusFilter ?? ""} name="estado">
            <option value="">Todos los estados</option>
            {Object.entries(operatorStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button className="h-10 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700" type="submit">Buscar</button>
        </form>

        <details className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><Plus className="size-4 text-[var(--primary)]" /> Nuevo operador turístico</summary>
          <div className="mt-5 border-t border-[var(--line)] pt-5">
            {owners.length ? <OperatorManagementForm action={createOperatorManagementAction} owners={owners} submitLabel="Registrar operador" /> : <p className="text-sm text-[var(--muted)]">Primero registra un propietario con al menos un apartamento activo.</p>}
          </div>
        </details>

        <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          <div className="border-b border-[var(--line)] px-5 py-4"><h2 className="font-semibold">Directorio de operadores</h2><p className="mt-1 text-xs text-[var(--muted)]">{list.length} resultados</p></div>
          {list.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px] text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600"><tr><Th>Propietario</Th><Th>Apartamento</Th><Th>Operador</Th><Th>Documento</Th><Th>Tipo</Th><Th>Empresa o agencia</Th><Th>Contacto</Th><Th>Gestión</Th><Th>Estado</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {list.map((item) => (
                    <tr className="hover:bg-slate-50/70" key={item.id}>
                      <Td><p className="font-medium">{item.ownerName}</p><p className="mt-1 text-xs text-[var(--muted)]">{item.ownerDocument}</p></Td>
                      <Td>{unitLabel(item.tower, item.unitCode)}</Td>
                      <Td><p className="font-semibold">{item.name}</p></Td>
                      <Td>{item.documentType} {item.documentNumber}</Td>
                      <Td>{operatorPersonTypeLabels[item.personType]}</Td>
                      <Td>{item.agency || "Independiente"}</Td>
                      <Td><p>{item.email || "Sin correo"}</p><p className="mt-1 text-xs text-[var(--muted)]">{item.phone || "Sin teléfono"}</p></Td>
                      <Td>{item.authorizesManagement ? "Autorizada" : "No autorizada"}</Td>
                      <Td><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${operatorStatusClass(item.status)}`}>{operatorStatusLabels[item.status]}</span></Td>
                      <Td><Link className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/operadores/${item.id}`}>Ver y editar <ExternalLink className="size-3.5" /></Link></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="px-6 py-14 text-center"><UserRoundCog className="mx-auto size-9 text-slate-300" /><p className="mt-3 font-semibold">No se encontraron operadores</p></div>}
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

function isStatus(value: string | undefined): value is OperatorStatus {
  return value === "ACTIVO" || value === "INACTIVO";
}
function unitLabel(tower: string, code: string) { return tower ? `${tower} · ${code}` : code; }
function Summary({ icon: Icon, label, value }: { icon: typeof UserRoundCog; label: string; value: number }) { return <article className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-white p-5"><span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><Icon className="size-5" /></span><div><p className="text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-[var(--muted)]">{label}</p></div></article>; }
function Th({ children }: { children: React.ReactNode }) { return <th className="whitespace-nowrap px-4 py-3 font-semibold">{children}</th>; }
function Td({ children }: { children: React.ReactNode }) { return <td className="px-4 py-4 align-top">{children}</td>; }
