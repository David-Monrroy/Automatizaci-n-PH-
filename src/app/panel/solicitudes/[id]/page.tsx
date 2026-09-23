import { and, eq } from "drizzle-orm";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Car,
  ExternalLink,
  MailCheck,
  PawPrint,
  TriangleAlert,
  UserRound,
  UserRoundCheck,
  UserRoundCog,
  Wrench,
  XCircle,
  CheckCircle2,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AppShell } from "@/components/layout/app-shell";
import { RequestDecisionPanel } from "@/components/requests/request-decision-panel";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import {
  actividadesInforme,
  empleadoAutorizaciones,
  empleadosAutorizados,
  mascotas,
  operadorGestiones,
  operadoresTuristicos,
  propietarios,
  propietarioUnidades,
  proveedores,
  planesMantenimiento,
  solicitudes,
  unidades,
  vehiculos,
} from "@/db/schema";
import { activitySchema, activityStatusLabels } from "@/lib/activities";
import { employeeRequestProposalSchema, formatAuthorizedDays } from "@/lib/employees";
import { providerFrequencyLabel, providerRequestProposalSchema } from "@/lib/providers";
import { maintenanceFrequencyLabel, maintenancePlanSchema } from "@/lib/maintenance";
import { operatorPersonTypeLabels, operatorRequestProposalSchema } from "@/lib/tourist-operators";
import {
  REQUEST_OPERATION_LABELS,
  REQUEST_STATUS_LABELS,
  requestStatusClass,
} from "@/lib/request-labels";
import { requireTenantAdmin } from "@/lib/tenant";
import { approveOwnerRequestAction, rejectOwnerRequestAction } from "./actions";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string; message?: string }>;
};

type ApartmentInfo = { torre: string; codigo: string };
type VehicleInfo = { placa: string; tipo: string; marca?: string | null; modelo?: string | null; color?: string | null };
type PetInfo = { nombre: string; especie: string; raza?: string | null; color?: string | null };
type OwnerProposal = {
  tipoDocumento?: string;
  numeroDocumento?: string;
  nombre?: string;
  correo?: string;
  telefono?: string;
  observaciones?: string;
};
type StructuredProposal = {
  propietario: OwnerProposal;
  apartamentos?: ApartmentInfo[];
  vehiculos?: VehicleInfo[];
  mascotas?: PetInfo[];
};

export default async function SolicitudDetailPage({ params, searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const { id } = await params;
  const notice = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const data = await withActorContext(actor, async (transaction) => {
    const [request] = await transaction.select().from(solicitudes).where(eq(solicitudes.id, id)).limit(1);
    if (!request) return null;
    if (request.estado === "PENDIENTE_VERIFICACION" || !request.enviadaAt) return null;

    const [owner] = request.registroObjetivoId
      ? await transaction.select().from(propietarios).where(eq(propietarios.id, request.registroObjetivoId)).limit(1)
      : [];

    const [currentProvider] = request.tipoInformacion === "PROVEEDOR" && request.registroObjetivoId
      ? await transaction.select().from(proveedores).where(eq(proveedores.id, request.registroObjetivoId)).limit(1)
      : [];
    const [currentMaintenance] = request.tipoInformacion === "MANTENIMIENTO" && request.registroObjetivoId
      ? await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, request.registroObjetivoId)).limit(1) : [];
    const [currentActivity] = request.tipoInformacion === "ACTIVIDAD_INFORME" && request.registroObjetivoId
      ? await transaction.select().from(actividadesInforme).where(eq(actividadesInforme.id, request.registroObjetivoId)).limit(1) : [];

    const proposedAuthorizationId = typeof request.datosPropuestos.autorizacionId === "string"
      ? request.datosPropuestos.autorizacionId
      : null;
    const [currentEmployeeAuthorization] = request.tipoInformacion === "EMPLEADO_AUTORIZADO" && proposedAuthorizationId
      ? await transaction
          .select({ authorization: empleadoAutorizaciones, employee: empleadosAutorizados, unit: unidades })
          .from(empleadoAutorizaciones)
          .innerJoin(empleadosAutorizados, eq(empleadosAutorizados.id, empleadoAutorizaciones.empleadoId))
          .innerJoin(unidades, eq(unidades.id, empleadoAutorizaciones.unidadId))
          .where(eq(empleadoAutorizaciones.id, proposedAuthorizationId))
          .limit(1)
      : [];

    const proposedManagementId = typeof request.datosPropuestos.gestionId === "string"
      ? request.datosPropuestos.gestionId
      : null;
    const [currentOperatorManagement] = request.tipoInformacion === "OPERADOR_TURISTICO" && proposedManagementId
      ? await transaction
          .select({ management: operadorGestiones, operator: operadoresTuristicos, unit: unidades })
          .from(operadorGestiones)
          .innerJoin(operadoresTuristicos, eq(operadoresTuristicos.id, operadorGestiones.operadorId))
          .innerJoin(unidades, eq(unidades.id, operadorGestiones.unidadId))
          .where(eq(operadorGestiones.id, proposedManagementId))
          .limit(1)
      : [];

    const proposedOperatorData = record(request.datosPropuestos.gestion);
    const proposedOperatorUnitId = typeof proposedOperatorData.unidadId === "string" ? proposedOperatorData.unidadId : null;
    const [proposedOperatorUnit] = request.tipoInformacion === "OPERADOR_TURISTICO" && proposedOperatorUnitId
      ? await transaction
          .select({ torre: unidades.torre, codigo: unidades.codigo })
          .from(unidades)
          .where(eq(unidades.id, proposedOperatorUnitId))
          .limit(1)
      : [];

    if (!owner) return { request, owner: null, apartments: [], vehicles: [], pets: [], currentEmployeeAuthorization: null, currentOperatorManagement: null, proposedOperatorUnit: proposedOperatorUnit ?? null, currentProvider: currentProvider ?? null, currentMaintenance: currentMaintenance ?? null, currentActivity: currentActivity ?? null };

    const apartments = await transaction
      .select({ torre: unidades.torre, codigo: unidades.codigo })
      .from(propietarioUnidades)
      .innerJoin(unidades, eq(propietarioUnidades.unidadId, unidades.id))
      .where(and(
        eq(propietarioUnidades.propietarioId, owner.id),
        eq(propietarioUnidades.activo, true),
        eq(unidades.activo, true),
      ));
    const ownerVehicles = await transaction
      .select({ placa: vehiculos.placa, tipo: vehiculos.tipo, marca: vehiculos.marca, modelo: vehiculos.modelo, color: vehiculos.color })
      .from(vehiculos)
      .where(and(eq(vehiculos.propietarioId, owner.id), eq(vehiculos.activo, true)));
    const ownerPets = await transaction
      .select({ nombre: mascotas.nombre, especie: mascotas.especie, raza: mascotas.raza, color: mascotas.color })
      .from(mascotas)
      .where(and(eq(mascotas.propietarioId, owner.id), eq(mascotas.activo, true)));

    return { request, owner, apartments, vehicles: ownerVehicles, pets: ownerPets, currentEmployeeAuthorization: currentEmployeeAuthorization ?? null, currentOperatorManagement: currentOperatorManagement ?? null, proposedOperatorUnit: proposedOperatorUnit ?? null, currentProvider: currentProvider ?? null, currentMaintenance: currentMaintenance ?? null, currentActivity: currentActivity ?? null };
  });

  if (!data) notFound();
  const { request, owner } = data;
  const proposal = request.tipoInformacion === "PROPIETARIO" ? parseProposal(request.datosPropuestos) : null;
  const employeeProposal = request.tipoInformacion === "EMPLEADO_AUTORIZADO"
    ? employeeRequestProposalSchema.safeParse(request.datosPropuestos)
    : null;
  const operatorProposal = request.tipoInformacion === "OPERADOR_TURISTICO"
    ? operatorRequestProposalSchema.safeParse(request.datosPropuestos)
    : null;
  const providerProposal = request.tipoInformacion === "PROVEEDOR"
    ? providerRequestProposalSchema.safeParse(request.datosPropuestos)
    : null;
  const maintenanceProposal = request.tipoInformacion === "MANTENIMIENTO" && request.operacion !== "ELIMINACION" ? maintenancePlanSchema.safeParse(record(request.datosPropuestos.plan)) : null;
  const activityProposal = request.tipoInformacion === "ACTIVIDAD_INFORME" && request.operacion !== "ELIMINACION" ? activitySchema.safeParse(record(request.datosPropuestos.actividad)) : null;
  const approveAction = approveOwnerRequestAction.bind(null, request.id);
  const rejectAction = rejectOwnerRequestAction.bind(null, request.id);
  const title = request.tipoInformacion === "MANTENIMIENTO"
    ? request.operacion === "NUEVA" ? "Registrar mantenimiento" : request.operacion === "ACTUALIZACION" ? "Actualizar mantenimiento" : "Inactivar mantenimiento"
    : request.tipoInformacion === "ACTIVIDAD_INFORME"
    ? request.operacion === "NUEVA" ? "Registrar actividad" : request.operacion === "ACTUALIZACION" ? "Actualizar actividad" : "Inactivar actividad"
    : request.tipoInformacion === "PROVEEDOR"
    ? request.operacion === "NUEVA"
      ? "Registrar proveedor"
      : request.operacion === "ACTUALIZACION"
        ? "Actualizar proveedor"
        : "Inactivar proveedor"
    : request.tipoInformacion === "EMPLEADO_AUTORIZADO"
    ? request.operacion === "NUEVA"
      ? "Autorizar nuevo empleado"
      : request.operacion === "ACTUALIZACION"
        ? "Actualizar empleado autorizado"
        : "Cancelar autorización de ingreso"
    : request.tipoInformacion === "OPERADOR_TURISTICO"
      ? request.operacion === "NUEVA"
        ? "Registrar operador turístico"
        : request.operacion === "ACTUALIZACION"
          ? "Actualizar operador turístico"
          : "Inactivar gestión turística"
    : request.operacion === "NUEVA"
      ? "Registrar nuevo propietario"
      : request.operacion === "ACTUALIZACION"
        ? "Actualizar propietario"
        : "Eliminar o inactivar propietario";

  return (
    <AppShell active="Solicitudes" actor={actor}>
      <div className="mx-auto w-full max-w-6xl min-w-0">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href="/panel/solicitudes">
          <ArrowLeft className="size-4" /> Volver a solicitudes
        </Link>

        <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-[var(--primary)]">{request.codigo}</p>
              <span className="text-sm text-[var(--muted)]">·</span>
              <p className="text-sm text-[var(--muted)]">{REQUEST_OPERATION_LABELS[request.operacion]}</p>
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {request.tipoInformacion === "MANTENIMIENTO" ? "Revisa la programación, el proveedor y los requisitos de evidencia antes de decidir."
                : request.tipoInformacion === "ACTIVIDAD_INFORME" ? "Revisa los datos de la actividad que formará parte de los informes."
                : request.tipoInformacion === "PROVEEDOR"
                ? "Revisa la identificación, los datos comerciales y el contrato antes de tomar una decisión."
                : request.tipoInformacion === "EMPLEADO_AUTORIZADO"
                ? "Revisa el empleado, el apartamento y las condiciones de ingreso antes de tomar una decisión."
                : request.tipoInformacion === "OPERADOR_TURISTICO"
                  ? "Revisa el operador, el propietario y el apartamento antes de tomar una decisión."
                : request.operacion === "NUEVA"
                ? "Revisa los datos que se agregarán al directorio del conjunto."
                : request.operacion === "ACTUALIZACION"
                  ? "Compara la información actual con los cambios solicitados."
                  : "Revisa el propietario y el motivo antes de tomar una decisión."}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${requestStatusClass(request.estado)}`}>
            {REQUEST_STATUS_LABELS[request.estado]}
          </span>
        </header>
        <div className="mt-6"><Notice message={notice.message} type={notice.type} /></div>

        <div className="mt-2 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <main className="min-w-0 space-y-6">
            {request.tipoInformacion === "MANTENIMIENTO" ? (
              request.operacion === "ELIMINACION" ? <OperationalDeleteDetail label="Mantenimiento" title={data.currentMaintenance?.elementoServicio} /> : maintenanceProposal?.success ? <MaintenanceRequestDetail proposal={maintenanceProposal.data} /> : <AlertCard text="La información del mantenimiento no tiene un formato válido." />
            ) : request.tipoInformacion === "ACTIVIDAD_INFORME" ? (
              request.operacion === "ELIMINACION" ? <OperationalDeleteDetail label="Actividad" title={data.currentActivity?.titulo} /> : activityProposal?.success ? <ActivityRequestDetail proposal={activityProposal.data} /> : <AlertCard text="La información de la actividad no tiene un formato válido." />
            ) : request.tipoInformacion === "PROVEEDOR" ? (
              providerProposal?.success ? (
                <ProviderRequestDetail current={data.currentProvider} operation={request.operacion} proposal={providerProposal.data} />
              ) : <AlertCard text="La información del proveedor no tiene un formato válido." />
            ) : request.tipoInformacion === "EMPLEADO_AUTORIZADO" ? (
              employeeProposal?.success ? (
                <EmployeeRequestDetail
                  current={data.currentEmployeeAuthorization}
                  operation={request.operacion}
                  proposal={employeeProposal.data}
                />
              ) : <AlertCard text="La información del empleado no tiene un formato válido." />
            ) : request.tipoInformacion === "OPERADOR_TURISTICO" ? (
              operatorProposal?.success ? (
                <OperatorRequestDetail
                  current={data.currentOperatorManagement}
                  operation={request.operacion}
                  proposal={operatorProposal.data}
                  proposedUnit={data.proposedOperatorUnit}
                />
              ) : <AlertCard text="La información del operador no tiene un formato válido." />
            ) : request.operacion === "NUEVA" ? (
              <NewOwnerRequest proposal={proposal!} />
            ) : request.operacion === "ACTUALIZACION" ? (
              <UpdateOwnerRequest
                apartments={data.apartments}
                owner={owner}
                pets={data.pets}
                proposal={proposal!}
                vehicles={data.vehicles}
              />
            ) : (
              <DeleteOwnerRequest apartments={data.apartments} owner={owner} />
            )}

            <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
              <h2 className="font-semibold">{request.operacion === "ELIMINACION" ? "Motivo de la solicitud" : "Detalle enviado"}</h2>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{request.detalle || "Sin detalle adicional."}</p>
            </section>

          </main>

          <aside className="space-y-5">
            {request.estado === "PENDIENTE" ? (
              <RequestDecisionPanel approveAction={approveAction} operation={request.operacion} rejectAction={rejectAction} />
            ) : request.estado === "APROBADA" || request.estado === "RECHAZADA" ? (
              <DecisionSummary
                date={request.revisadoAt}
                note={request.observacionesAdministrador}
                reviewer="Administrador del conjunto"
                status={request.estado}
              />
            ) : null}

            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <div className="flex items-center gap-2 text-[var(--primary)]">
                <MailCheck className="size-5" />
                <h2 className="font-semibold text-slate-950">{request.correoVerificadoAt ? "Correo verificado" : "Verificación pendiente"}</h2>
              </div>
              <p className="mt-4 text-sm font-semibold">{request.solicitanteNombre}</p>
              <p className="mt-1 break-all text-sm text-[var(--muted)]">{request.solicitanteCorreo}</p>
              <p className="mt-3 text-xs leading-5 text-[var(--muted)]">{request.correoVerificadoAt ? `Verificado el ${formatDate(request.correoVerificadoAt)}.` : "La solicitud todavía no ha verificado el correo."}</p>
            </section>

            {owner ? (
              <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
                <div className="flex items-center gap-2"><UserRound className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Registro relacionado</h2></div>
                <p className="mt-4 text-sm font-semibold">{owner.nombre}</p>
                <p className="mt-1 text-sm text-[var(--muted)]">{owner.tipoDocumento} {owner.numeroDocumento}</p>
                <Link className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href={`/panel/propietarios/${owner.id}`}>
                  Abrir propietario <ExternalLink className="size-3.5" />
                </Link>
              </section>
            ) : null}

            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <div className="flex items-center gap-2"><CalendarDays className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Seguimiento</h2></div>
              <div className="mt-4 space-y-4">
                <Detail label="Recibida" value={formatDate(request.createdAt)} />
                <Detail label="Última actualización" value={formatDate(request.updatedAt)} />
                {request.revisadoAt ? <Detail label="Revisada" value={formatDate(request.revisadoAt)} /> : null}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

function EmployeeRequestDetail({
  operation,
  proposal,
  current,
}: {
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION";
  proposal: z.infer<typeof employeeRequestProposalSchema>;
  current: {
    authorization: typeof empleadoAutorizaciones.$inferSelect;
    employee: typeof empleadosAutorizados.$inferSelect;
    unit: typeof unidades.$inferSelect;
  } | null;
}) {
  if (operation === "ELIMINACION") {
    if (!current) return <AlertCard text="No fue posible encontrar la autorización que se solicita cancelar." />;
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
        <div className="flex items-start gap-3"><TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-700" /><div><h2 className="font-semibold text-amber-950">Autorización que se cancelará</h2><p className="mt-1 text-sm text-amber-800">El registro se conservará como inactivo en el historial.</p></div></div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Detail label="Empleado" value={current.employee.nombre} />
          <Detail label="Documento" value={`${current.employee.tipoDocumento} ${current.employee.numeroDocumento}`} />
          <Detail label="Apartamento" value={formatUnit(current.unit.torre, current.unit.codigo)} />
          <Detail label="Labor" value={current.authorization.labor} />
          <Detail label="Días" value={formatAuthorizedDays(current.authorization.diasAutorizados)} />
          <Detail label="Vigencia" value={`${displayDate(current.authorization.fechaInicio)} – ${displayDate(current.authorization.fechaFin)}`} />
        </div>
      </section>
    );
  }

  if (!proposal.empleado || !proposal.autorizacion) return <AlertCard text="La solicitud no contiene todos los datos del empleado y su autorización." />;
  return (
    <>
      {operation === "ACTUALIZACION" && current ? (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <h2 className="font-semibold">Autorización actual</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Empleado" value={current.employee.nombre} /><Detail label="Documento" value={`${current.employee.tipoDocumento} ${current.employee.numeroDocumento}`} /><Detail label="Apartamento" value={formatUnit(current.unit.torre, current.unit.codigo)} /><Detail label="Labor" value={current.authorization.labor} /><Detail label="Horario" value={`${current.authorization.horaInicio.slice(0, 5)}–${current.authorization.horaFin.slice(0, 5)}`} /><Detail label="Vigencia" value={`${displayDate(current.authorization.fechaInicio)} – ${displayDate(current.authorization.fechaFin)}`} /></div>
        </section>
      ) : null}
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <SectionTitle icon={<UserRoundCheck className="size-5" />} title={operation === "NUEVA" ? "Empleado solicitado" : "Información propuesta"} />
        <div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Nombre" value={proposal.empleado.nombre} /><Detail label="Documento" value={`${proposal.empleado.tipoDocumento} ${proposal.empleado.numeroDocumento}`} /><Detail label="Teléfono" value={display(proposal.empleado.telefono)} /><Detail label="Labor" value={proposal.autorizacion.labor} /><Detail label="Días autorizados" value={formatAuthorizedDays(proposal.autorizacion.diasAutorizados)} /><Detail label="Horario" value={`${proposal.autorizacion.horaInicio}–${proposal.autorizacion.horaFin}`} /><Detail label="Vigencia" value={`${displayDate(proposal.autorizacion.fechaInicio)} – ${displayDate(proposal.autorizacion.fechaFin)}`} /><Detail label="Ingreso autorizado" value={proposal.autorizacion.autorizaIngreso ? "Sí" : "No"} /></div>
        {proposal.autorizacion.observaciones ? <div className="mt-5 border-t border-[var(--line)] pt-5"><Detail label="Observaciones" value={proposal.autorizacion.observaciones} /></div> : null}
      </section>
    </>
  );
}

function OperatorRequestDetail({
  operation,
  proposal,
  current,
  proposedUnit,
}: {
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION";
  proposal: z.infer<typeof operatorRequestProposalSchema>;
  current: {
    management: typeof operadorGestiones.$inferSelect;
    operator: typeof operadoresTuristicos.$inferSelect;
    unit: typeof unidades.$inferSelect;
  } | null;
  proposedUnit: { torre: string; codigo: string } | null;
}) {
  if (operation === "ELIMINACION") {
    if (!current) return <AlertCard text="No fue posible encontrar la gestión que se solicita inactivar." />;
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
        <div className="flex items-start gap-3"><TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-700" /><div><h2 className="font-semibold text-amber-950">Gestión que se inactivará</h2><p className="mt-1 text-sm text-amber-800">El registro se conservará como inactivo en el historial.</p></div></div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Detail label="Operador" value={current.operator.nombre} />
          <Detail label="Documento" value={`${current.operator.tipoDocumento} ${current.operator.numeroDocumento}`} />
          <Detail label="Tipo de persona" value={operatorPersonTypeLabels[current.operator.tipoPersona]} />
          <Detail label="Empresa o agencia" value={display(current.operator.empresaAgencia)} />
          <Detail label="Apartamento" value={formatUnit(current.unit.torre, current.unit.codigo)} />
          <Detail label="Gestión autorizada" value={current.management.autorizaGestion ? "Sí" : "No"} />
        </div>
      </section>
    );
  }

  if (!proposal.operador || !proposal.gestion) return <AlertCard text="La solicitud no contiene todos los datos del operador y su gestión." />;
  return (
    <>
      {operation === "ACTUALIZACION" && current ? (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <h2 className="font-semibold">Gestión actual</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Operador" value={current.operator.nombre} /><Detail label="Documento" value={`${current.operator.tipoDocumento} ${current.operator.numeroDocumento}`} /><Detail label="Tipo de persona" value={operatorPersonTypeLabels[current.operator.tipoPersona]} /><Detail label="Empresa o agencia" value={display(current.operator.empresaAgencia)} /><Detail label="Apartamento" value={formatUnit(current.unit.torre, current.unit.codigo)} /><Detail label="Gestión autorizada" value={current.management.autorizaGestion ? "Sí" : "No"} /></div>
        </section>
      ) : null}
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <SectionTitle icon={<UserRoundCog className="size-5" />} title={operation === "NUEVA" ? "Operador solicitado" : "Información propuesta"} />
        <div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Nombre" value={proposal.operador.nombre} /><Detail label="Documento" value={`${proposal.operador.tipoDocumento} ${proposal.operador.numeroDocumento}`} /><Detail label="Tipo de persona" value={operatorPersonTypeLabels[proposal.operador.tipoPersona]} /><Detail label="Empresa o agencia" value={display(proposal.operador.empresaAgencia)} /><Detail label="Correo" value={display(proposal.operador.correo)} /><Detail label="Teléfono" value={display(proposal.operador.telefono)} /><Detail label="Apartamento" value={proposedUnit ? formatUnit(proposedUnit.torre, proposedUnit.codigo) : "No disponible"} /><Detail label="Gestión autorizada" value={proposal.gestion.autorizaGestion ? "Sí" : "No"} /></div>
        {proposal.gestion.observaciones ? <div className="mt-5 border-t border-[var(--line)] pt-5"><Detail label="Observaciones" value={proposal.gestion.observaciones} /></div> : null}
      </section>
    </>
  );
}

function MaintenanceRequestDetail({ proposal }: { proposal: z.infer<typeof maintenancePlanSchema> }) {
  return <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><SectionTitle icon={<Wrench className="size-5" />} title="Mantenimiento solicitado" /><div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Elemento o servicio" value={proposal.elementoServicio} /><Detail label="Ubicación" value={display(proposal.ubicacion)} /><Detail label="Fecha programada" value={displayDate(proposal.fechaProgramada)} /><Detail label="Actividad" value={proposal.actividad} /><Detail label="Frecuencia" value={maintenanceFrequencyLabel(proposal.frecuencia)} /><Detail label="Responsable interno" value={proposal.responsableInterno} /><Detail label="Requiere evidencia" value={proposal.requiereEvidencia ? "Sí" : "No"} /><Detail label="Anticipación" value={`${proposal.diasAnticipacion} días`} /><Detail label="Observaciones" value={display(proposal.observaciones)} /></div></section>;
}

function ActivityRequestDetail({ proposal }: { proposal: z.infer<typeof activitySchema> }) {
  return <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><SectionTitle icon={<CalendarDays className="size-5" />} title="Actividad solicitada" /><div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Título" value={proposal.titulo} /><Detail label="Fecha" value={displayDate(proposal.fecha)} /><Detail label="Categoría" value={proposal.categoria} /><Detail label="Responsable" value={proposal.responsable} /><Detail label="Estado" value={activityStatusLabels[proposal.estado]} /><Detail label="Descripción" value={proposal.descripcion} /><Detail label="Observaciones" value={display(proposal.observaciones)} /></div></section>;
}

function OperationalDeleteDetail({ label, title }: { label: string; title?: string | null }) {
  return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6"><div className="flex items-start gap-3"><TriangleAlert className="mt-0.5 size-5 text-amber-700"/><div><h2 className="font-semibold text-amber-950">{label} que se inactivará</h2><p className="mt-1 text-sm text-amber-800">{title ?? "No fue posible encontrar el registro relacionado."}</p></div></div></section>;
}

function ProviderRequestDetail({
  operation,
  proposal,
  current,
}: {
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION";
  proposal: z.infer<typeof providerRequestProposalSchema>;
  current: typeof proveedores.$inferSelect | null;
}) {
  if (operation === "ELIMINACION") {
    if (!current) return <AlertCard text="No fue posible encontrar el proveedor que se solicita inactivar." />;
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
        <div className="flex items-start gap-3"><TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-700" /><div><h2 className="font-semibold text-amber-950">Proveedor que se inactivará</h2><p className="mt-1 text-sm text-amber-800">El registro se conservará en el historial.</p></div></div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Proveedor" value={current.nombre} /><Detail label="Documento" value={providerDocument(current)} /><Detail label="Servicio" value={current.servicio} /><Detail label="Correo" value={display(current.correo)} /><Detail label="Teléfono" value={display(current.telefono)} /><Detail label="Frecuencia" value={providerFrequencyLabel(current.frecuencia)} /></div>
      </section>
    );
  }
  if (!proposal.proveedor) return <AlertCard text="La solicitud no contiene todos los datos del proveedor." />;
  const proposed = proposal.proveedor;
  if (operation === "ACTUALIZACION" && current) {
    const changes: ChangeRow[] = [];
    addChange(changes, "Documento", providerDocument(current), `${proposed.tipoDocumento} ${proposed.numeroDocumento}`);
    addChange(changes, "Proveedor", current.nombre, proposed.nombre);
    addChange(changes, "Servicio", current.servicio, proposed.servicio);
    addChange(changes, "Contacto", current.nombreContacto, proposed.nombreContacto);
    addChange(changes, "Cargo", current.cargoContacto, proposed.cargoContacto);
    addChange(changes, "Correo", current.correo, proposed.correo);
    addChange(changes, "Teléfono", current.telefono, proposed.telefono);
    addChange(changes, "Frecuencia", providerFrequencyLabel(current.frecuencia), providerFrequencyLabel(proposed.frecuencia));
    addChange(changes, "Contrato", providerContract(current.requiereContrato, current.fechaInicioContrato, current.fechaFinContrato), providerContract(proposed.requiereContrato, proposed.fechaInicioContrato, proposed.fechaFinContrato));
    addChange(changes, "Observaciones", current.observaciones, proposed.observaciones);
    return <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white"><div className="border-b border-[var(--line)] p-5 sm:p-6"><h2 className="font-semibold">Cambios solicitados</h2><p className="mt-1 text-sm text-[var(--muted)]">Solo se muestran los datos que cambiarían.</p></div>{changes.length ? <div className="divide-y divide-[var(--line)]">{changes.map((change) => <ChangeComparison change={change} key={change.label} />)}</div> : <div className="p-5 sm:p-6"><AlertCard text="La solicitud no contiene cambios diferentes a la información actual." /></div>}</section>;
  }
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
      <SectionTitle icon={<BriefcaseBusiness className="size-5" />} title="Proveedor solicitado" />
      <div className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Proveedor" value={proposed.nombre} /><Detail label="Documento" value={`${proposed.tipoDocumento} ${proposed.numeroDocumento}`} /><Detail label="Servicio" value={proposed.servicio} /><Detail label="Contacto" value={display(proposed.nombreContacto)} /><Detail label="Cargo" value={display(proposed.cargoContacto)} /><Detail label="Correo" value={display(proposed.correo)} /><Detail label="Teléfono" value={display(proposed.telefono)} /><Detail label="Frecuencia" value={providerFrequencyLabel(proposed.frecuencia)} /><Detail label="Contrato" value={providerContract(proposed.requiereContrato, proposed.fechaInicioContrato, proposed.fechaFinContrato)} /></div>
      {proposed.observaciones ? <div className="mt-5 border-t border-[var(--line)] pt-5"><Detail label="Observaciones" value={proposed.observaciones} /></div> : null}
    </section>
  );
}

function providerDocument(provider: { tipoDocumento: string | null; numeroDocumento: string | null }) {
  return provider.tipoDocumento && provider.numeroDocumento ? `${provider.tipoDocumento} ${provider.numeroDocumento}` : "Sin registrar";
}

function providerContract(required: boolean, start: string | null | undefined, end: string | null | undefined) {
  if (!required) return "No requiere";
  if (start && end) return `${displayDate(start)} – ${displayDate(end)}`;
  if (start) return `Desde ${displayDate(start)}`;
  if (end) return `Hasta ${displayDate(end)}`;
  return "Requerido, sin fechas";
}

function NewOwnerRequest({ proposal }: { proposal: StructuredProposal }) {
  return (
    <>
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <SectionTitle icon={<UserRound className="size-5" />} title="Datos del propietario" />
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Detail label="Nombre completo" value={display(proposal.propietario.nombre)} />
          <Detail label="Documento" value={documentLabel(proposal.propietario)} />
          <Detail label="Correo" value={display(proposal.propietario.correo)} />
          <Detail label="Teléfono" value={display(proposal.propietario.telefono)} />
          {proposal.propietario.observaciones ? <Detail label="Observaciones" value={proposal.propietario.observaciones} /> : null}
        </div>
      </section>
      <RelatedInformation proposal={proposal} />
    </>
  );
}

function UpdateOwnerRequest({
  owner,
  proposal,
  apartments,
  vehicles,
  pets,
}: {
  owner: typeof propietarios.$inferSelect | null;
  proposal: StructuredProposal;
  apartments: ApartmentInfo[];
  vehicles: VehicleInfo[];
  pets: PetInfo[];
}) {
  if (!owner) {
    return <AlertCard text="No fue posible encontrar el propietario relacionado con esta actualización." />;
  }

  const changes: ChangeRow[] = [];
  addChange(changes, "Nombre completo", owner.nombre, proposal.propietario.nombre);
  addChange(changes, "Correo", owner.correo, proposal.propietario.correo);
  addChange(changes, "Teléfono", owner.telefono, proposal.propietario.telefono);
  addChange(changes, "Observaciones", owner.observaciones, proposal.propietario.observaciones);
  if (proposal.apartamentos) changes.push({ label: "Apartamentos", current: formatApartments(apartments), proposed: formatApartments(proposal.apartamentos) });
  if (proposal.vehiculos) changes.push({ label: "Vehículos", current: formatVehicles(vehicles), proposed: formatVehicles(proposal.vehiculos) });
  if (proposal.mascotas) changes.push({ label: "Mascotas", current: formatPets(pets), proposed: formatPets(proposal.mascotas) });

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      <div className="border-b border-[var(--line)] p-5 sm:p-6">
        <h2 className="font-semibold">Cambios solicitados</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Solo se muestran los datos que cambiarían.</p>
      </div>
      {changes.length ? (
        <div className="divide-y divide-[var(--line)]">
          {changes.map((change) => <ChangeComparison change={change} key={change.label} />)}
        </div>
      ) : (
        <div className="p-5 sm:p-6"><AlertCard text="La solicitud no contiene cambios diferentes a la información actual." /></div>
      )}
    </section>
  );
}

function DeleteOwnerRequest({ owner, apartments }: { owner: typeof propietarios.$inferSelect | null; apartments: ApartmentInfo[] }) {
  if (!owner) return <AlertCard text="No fue posible encontrar el propietario que se solicita eliminar o inactivar." />;

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-700" />
        <div>
          <h2 className="font-semibold text-amber-950">Registro que se solicita inactivar</h2>
          <p className="mt-1 text-sm leading-6 text-amber-800">Confirma que este sea el propietario correcto antes de continuar.</p>
        </div>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Detail label="Nombre" value={owner.nombre} />
        <Detail label="Documento" value={`${owner.tipoDocumento} ${owner.numeroDocumento}`} />
        <Detail label="Correo" value={display(owner.correo)} />
        <Detail label="Teléfono" value={display(owner.telefono)} />
        <Detail label="Apartamentos" value={formatApartments(apartments)} />
        <Detail label="Estado actual" value={owner.activo ? "Activo" : "Inactivo"} />
      </div>
    </section>
  );
}

function RelatedInformation({ proposal }: { proposal: StructuredProposal }) {
  const groups: Array<{ icon: React.ReactNode; title: string; values: string[] }> = [];
  if (proposal.apartamentos?.length) groups.push({ icon: <Building2 className="size-5" />, title: "Apartamentos", values: proposal.apartamentos.map(formatApartment) });
  if (proposal.vehiculos?.length) groups.push({ icon: <Car className="size-5" />, title: "Vehículos", values: proposal.vehiculos.map(formatVehicle) });
  if (proposal.mascotas?.length) groups.push({ icon: <PawPrint className="size-5" />, title: "Mascotas", values: proposal.mascotas.map(formatPet) });

  if (!groups.length) return null;
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
      <h2 className="font-semibold">Información relacionada</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <div className="rounded-xl border border-[var(--line)] bg-slate-50 p-4" key={group.title}>
            <SectionTitle icon={group.icon} title={group.title} />
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {group.values.map((value, index) => <li key={`${group.title}-${index}`}>{value}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function DecisionSummary({
  status,
  reviewer,
  date,
  note,
}: {
  status: "APROBADA" | "RECHAZADA";
  reviewer: string;
  date: Date | null;
  note: string | null;
}) {
  const approved = status === "APROBADA";
  return (
    <section className={`rounded-2xl border p-5 ${approved ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
      <div className={`flex items-center gap-2 ${approved ? "text-emerald-800" : "text-red-800"}`}>
        {approved ? <CheckCircle2 className="size-5" /> : <XCircle className="size-5" />}
        <h2 className="font-semibold">Solicitud {approved ? "aprobada" : "rechazada"}</h2>
      </div>
      <p className={`mt-4 text-sm font-medium ${approved ? "text-emerald-950" : "text-red-950"}`}>{reviewer}</p>
      {date ? <p className={`mt-1 text-xs ${approved ? "text-emerald-700" : "text-red-700"}`}>{formatDate(date)}</p> : null}
      {note ? <p className={`mt-4 whitespace-pre-wrap border-t pt-4 text-sm leading-6 ${approved ? "border-emerald-200 text-emerald-900" : "border-red-200 text-red-900"}`}>{note}</p> : null}
    </section>
  );
}

type ChangeRow = { label: string; current: string; proposed: string };

function ChangeComparison({ change }: { change: ChangeRow }) {
  return (
    <div className="grid gap-3 p-5 sm:p-6 md:grid-cols-[140px_minmax(0,1fr)_24px_minmax(0,1fr)] md:items-center">
      <p className="text-sm font-semibold">{change.label}</p>
      <div className="rounded-xl bg-slate-100 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">Actual</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{change.current}</p>
      </div>
      <ArrowRight className="hidden size-4 text-slate-400 md:block" />
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Solicitado</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-emerald-950">{change.proposed}</p>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return <div className="flex items-center gap-2 text-[var(--primary)]">{icon}<h2 className="font-semibold text-slate-950">{title}</h2></div>;
}

function AlertCard({ text }: { text: string }) {
  return <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><p>{text}</p></div>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">{label}</p><p className="mt-1.5 whitespace-pre-wrap break-words text-sm font-medium">{value}</p></div>;
}

function addChange(changes: ChangeRow[], label: string, current: string | null, proposed: string | undefined) {
  if (proposed === undefined || normalized(current) === normalized(proposed)) return;
  changes.push({ label, current: display(current), proposed: display(proposed) });
}

function parseProposal(value: Record<string, unknown>): StructuredProposal {
  const owner = record(value.propietario);
  return {
    propietario: {
      tipoDocumento: stringValue(owner.tipoDocumento),
      numeroDocumento: stringValue(owner.numeroDocumento),
      nombre: stringValue(owner.nombre),
      correo: stringValue(owner.correo),
      telefono: stringValue(owner.telefono),
      observaciones: stringValue(owner.observaciones),
    },
    apartamentos: parseArray(value.apartamentos, (item) => {
      const row = record(item);
      const codigo = stringValue(row.codigo);
      return codigo ? { torre: stringValue(row.torre) ?? "", codigo } : null;
    }),
    vehiculos: parseArray(value.vehiculos, (item) => {
      const row = record(item);
      const placa = stringValue(row.placa);
      const tipo = stringValue(row.tipo);
      return placa && tipo ? {
        placa,
        tipo,
        marca: stringValue(row.marca),
        modelo: stringValue(row.modelo),
        color: stringValue(row.color),
      } : null;
    }),
    mascotas: parseArray(value.mascotas, (item) => {
      const row = record(item);
      const nombre = stringValue(row.nombre);
      const especie = stringValue(row.especie);
      return nombre && especie ? {
        nombre,
        especie,
        raza: stringValue(row.raza),
        color: stringValue(row.color),
      } : null;
    }),
  };
}

function parseArray<T>(value: unknown, parse: (item: unknown) => T | null): T[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.map(parse).filter((item): item is T => item !== null);
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function normalized(value: string | null | undefined) {
  return value?.trim().toLocaleLowerCase("es-CO") ?? "";
}

function display(value: string | null | undefined) {
  return value?.trim() || "Sin registrar";
}

function documentLabel(owner: OwnerProposal) {
  return [owner.tipoDocumento, owner.numeroDocumento].filter(Boolean).join(" ") || "Sin registrar";
}

function formatApartment(apartment: ApartmentInfo) {
  return apartment.torre ? `${apartment.torre} · ${apartment.codigo}` : apartment.codigo;
}

function formatApartments(apartments: ApartmentInfo[]) {
  return apartments.length ? apartments.map(formatApartment).join("\n") : "Ninguno registrado";
}

function formatVehicle(vehicle: VehicleInfo) {
  const labels: Record<string, string> = { AUTOMOVIL: "Automóvil", MOTO: "Moto", BICICLETA: "Bicicleta", OTRO: "Otro" };
  return [vehicle.placa, labels[vehicle.tipo] ?? vehicle.tipo, vehicle.marca, vehicle.modelo, vehicle.color].filter(Boolean).join(" · ");
}

function formatVehicles(vehicles: VehicleInfo[]) {
  return vehicles.length ? vehicles.map(formatVehicle).join("\n") : "Ninguno registrado";
}

function formatPet(pet: PetInfo) {
  return [pet.nombre, pet.especie, pet.raza, pet.color].filter(Boolean).join(" · ");
}

function formatPets(pets: PetInfo[]) {
  return pets.length ? pets.map(formatPet).join("\n") : "Ninguna registrada";
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" }).format(value);
}

function displayDate(value: string) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

function formatUnit(tower: string, code: string) {
  return tower ? `${tower} · ${code}` : code;
}
