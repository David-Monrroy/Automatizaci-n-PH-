import { asc, eq } from "drizzle-orm";
import { ArrowLeft, Building, CarFront, Cat, PencilLine, Plus, UserRoundCheck, UserRoundCog } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SubmitButton } from "@/components/forms/submit-button";
import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { empleadoAutorizaciones, empleadosAutorizados, mascotas, operadorGestiones, operadoresTuristicos, propietarios, propietarioUnidades, unidades, vehiculos } from "@/db/schema";
import { authorizationStatus, authorizationStatusClass, authorizationStatusLabels, formatAuthorizedDays } from "@/lib/employees";
import { requireTenantAdmin } from "@/lib/tenant";
import { operatorStatus, operatorStatusClass, operatorStatusLabels } from "@/lib/tourist-operators";
import {
  assignUnidadAction,
  createMascotaAction,
  createVehiculoAction,
  setPrincipalUnidadAction,
  toggleMascotaAction,
  togglePropietarioAction,
  toggleUnidadPropietarioAction,
  toggleVehiculoAction,
  updateMascotaAction,
  updatePropietarioAction,
  updateVehiculoAction,
} from "../actions";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string; message?: string }>;
};

export default async function PropietarioDetailPage({ params, searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const { id } = await params;
  const notice = await searchParams;
  const data = await withActorContext(actor, async (transaction) => {
    const [owner] = await transaction.select().from(propietarios).where(eq(propietarios.id, id)).limit(1);
    const ownerUnits = await transaction
      .select({
        unidadId: propietarioUnidades.unidadId,
        torre: unidades.torre,
        codigo: unidades.codigo,
        principal: propietarioUnidades.principal,
        activo: propietarioUnidades.activo,
      })
      .from(propietarioUnidades)
      .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
      .where(eq(propietarioUnidades.propietarioId, id))
      .orderBy(asc(unidades.torre), asc(unidades.codigo));
    const ownerVehicles = await transaction
      .select()
      .from(vehiculos)
      .where(eq(vehiculos.propietarioId, id))
      .orderBy(asc(vehiculos.placa));
    const ownerPets = await transaction
      .select()
      .from(mascotas)
      .where(eq(mascotas.propietarioId, id))
      .orderBy(asc(mascotas.nombre));
    const employeeAuthorizations = await transaction
      .select({
        id: empleadoAutorizaciones.id,
        name: empleadosAutorizados.nombre,
        documentType: empleadosAutorizados.tipoDocumento,
        documentNumber: empleadosAutorizados.numeroDocumento,
        employeeActive: empleadosAutorizados.activo,
        labor: empleadoAutorizaciones.labor,
        days: empleadoAutorizaciones.diasAutorizados,
        startTime: empleadoAutorizaciones.horaInicio,
        endTime: empleadoAutorizaciones.horaFin,
        startDate: empleadoAutorizaciones.fechaInicio,
        endDate: empleadoAutorizaciones.fechaFin,
        entryAllowed: empleadoAutorizaciones.autorizaIngreso,
        authorizationActive: empleadoAutorizaciones.activo,
        tower: unidades.torre,
        unitCode: unidades.codigo,
      })
      .from(empleadoAutorizaciones)
      .innerJoin(empleadosAutorizados, eq(empleadosAutorizados.id, empleadoAutorizaciones.empleadoId))
      .innerJoin(unidades, eq(unidades.id, empleadoAutorizaciones.unidadId))
      .where(eq(empleadoAutorizaciones.propietarioId, id))
      .orderBy(asc(empleadosAutorizados.nombre));
    const operatorManagements = await transaction
      .select({
        id: operadorGestiones.id,
        name: operadoresTuristicos.nombre,
        documentType: operadoresTuristicos.tipoDocumento,
        documentNumber: operadoresTuristicos.numeroDocumento,
        agency: operadoresTuristicos.empresaAgencia,
        operatorActive: operadoresTuristicos.activo,
        authorizesManagement: operadorGestiones.autorizaGestion,
        managementActive: operadorGestiones.activo,
        tower: unidades.torre,
        unitCode: unidades.codigo,
      })
      .from(operadorGestiones)
      .innerJoin(operadoresTuristicos, eq(operadoresTuristicos.id, operadorGestiones.operadorId))
      .innerJoin(unidades, eq(unidades.id, operadorGestiones.unidadId))
      .where(eq(operadorGestiones.propietarioId, id))
      .orderBy(asc(operadoresTuristicos.nombre));
    return { owner, ownerUnits, ownerVehicles, ownerPets, employeeAuthorizations, operatorManagements };
  });

  if (!data.owner) notFound();
  const owner = data.owner;

  return (
    <AppShell active="Propietarios" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <Notice message={notice.message} type={notice.type} />
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href="/panel/propietarios">
          <ArrowLeft className="size-4" /> Volver a propietarios
        </Link>
        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--primary)]">Ficha del propietario</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{owner.nombre}</h1>
            <p className="mt-2 text-[var(--muted)]">{owner.tipoDocumento} {owner.numeroDocumento}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${owner.activo ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
            {owner.activo ? "Activo" : "Inactivo"}
          </span>
        </div>

        <section className="mt-8 rounded-2xl border border-[var(--line)] bg-white p-5">
          <h2 className="font-semibold">Información personal</h2>
          <form action={updatePropietarioAction} className="mt-5 grid gap-4 md:grid-cols-2">
            <input name="propietarioId" type="hidden" value={owner.id} />
            <SelectDocumento defaultValue={owner.tipoDocumento} />
            <Field defaultValue={owner.numeroDocumento} label="Número de documento" name="numeroDocumento" required />
            <Field defaultValue={owner.nombre} label="Nombre completo" name="nombre" required />
            <Field defaultValue={owner.correo ?? ""} label="Correo electrónico" name="correo" type="email" />
            <Field defaultValue={owner.telefono ?? ""} label="Teléfono" name="telefono" type="tel" />
            <label className="space-y-2 text-sm font-medium">
              <span>Observaciones</span>
              <textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)]" defaultValue={owner.observaciones ?? ""} maxLength={2000} name="observaciones" />
            </label>
            <div className="md:col-span-2"><SubmitButton>Guardar datos</SubmitButton></div>
          </form>
          <form action={togglePropietarioAction} className="mt-5 border-t border-[var(--line)] pt-4">
            <input name="propietarioId" type="hidden" value={owner.id} />
            <input name="activo" type="hidden" value={String(!owner.activo)} />
            <button className={`rounded-xl border px-4 py-2 text-sm font-semibold ${owner.activo ? "border-red-200 text-red-700 hover:bg-red-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`} type="submit">
              {owner.activo ? "Desactivar propietario" : "Activar propietario"}
            </button>
          </form>
        </section>

        <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-5">
          <div className="flex items-center gap-2"><Building className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Apartamentos vinculados</h2></div>
          <p className="mt-2 text-sm text-[var(--muted)]">Escribe el apartamento para agregarlo. Si ya existe en el conjunto, se reutilizará.</p>
          <form action={assignUnidadAction} className="mt-5 grid items-end gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto_auto]">
            <input name="propietarioId" type="hidden" value={owner.id} />
            <label className="space-y-2 text-sm font-medium">
              <span>Torre o bloque</span>
              <input className="h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)]" maxLength={80} name="apartamentoTorre" placeholder="Ej. Torre 1" />
            </label>
            <label className="space-y-2 text-sm font-medium">
              <span>Número o apartamento</span>
              <input className="h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)]" maxLength={40} name="apartamentoCodigo" placeholder="Ej. 101" required />
            </label>
            <label className="flex h-10 items-center gap-2 text-sm"><input name="principal" type="checkbox" /> Apartamento principal</label>
            <SubmitButton>Agregar apartamento</SubmitButton>
          </form>
          <div className="mt-4 divide-y divide-[var(--line)]">
            {data.ownerUnits.map((unit) => (
              <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={unit.unidadId}>
                <div><p className="text-sm font-semibold">{unit.torre ? `${unit.torre} · ` : ""}{unit.codigo}</p><p className="mt-1 text-xs text-[var(--muted)]">{unit.principal ? "Unidad principal" : "Unidad adicional"} · {unit.activo ? "Vínculo activo" : "Vínculo inactivo"}</p></div>
                <div className="flex flex-wrap gap-2">
                  {unit.activo ? (
                    <form action={setPrincipalUnidadAction}>
                      <input name="propietarioId" type="hidden" value={owner.id} />
                      <input name="unidadId" type="hidden" value={unit.unidadId} />
                      <input name="principal" type="hidden" value={String(!unit.principal)} />
                      <button className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold hover:bg-slate-50" type="submit">
                        {unit.principal ? "Quitar como principal" : "Marcar como principal"}
                      </button>
                    </form>
                  ) : null}
                  <form action={toggleUnidadPropietarioAction}>
                    <input name="propietarioId" type="hidden" value={owner.id} />
                    <input name="unidadId" type="hidden" value={unit.unidadId} />
                    <input name="activo" type="hidden" value={String(!unit.activo)} />
                    <button className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold hover:bg-slate-50" type="submit">{unit.activo ? "Desvincular" : "Reactivar"}</button>
                  </form>
                </div>
              </div>
            ))}
            {!data.ownerUnits.length ? <p className="py-5 text-sm text-[var(--muted)]">No tiene unidades vinculadas.</p> : null}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2"><UserRoundCheck className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Empleados autorizados</h2></div>
            <Link className="text-sm font-semibold text-[var(--primary)]" href="/panel/empleados">Abrir módulo general</Link>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">Autorizaciones relacionadas con este propietario y sus apartamentos.</p>
          <div className="mt-4 divide-y divide-[var(--line)]">
            {data.employeeAuthorizations.map((authorization) => {
              const status = authorizationStatus({ employeeActive: authorization.employeeActive, authorizationActive: authorization.authorizationActive, autorizaIngreso: authorization.entryAllowed, fechaInicio: authorization.startDate, fechaFin: authorization.endDate });
              return (
                <div className="flex flex-wrap items-center justify-between gap-4 py-4" key={authorization.id}>
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{authorization.name}</p><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${authorizationStatusClass(status)}`}>{authorizationStatusLabels[status]}</span></div>
                    <p className="mt-1 text-xs text-[var(--muted)]">{authorization.documentType} {authorization.documentNumber} · {authorization.tower ? `${authorization.tower} · ` : ""}{authorization.unitCode}</p>
                    <p className="mt-1 text-xs text-[var(--muted)]">{authorization.labor} · {formatAuthorizedDays(authorization.days)} · {authorization.startTime.slice(0, 5)}–{authorization.endTime.slice(0, 5)}</p>
                  </div>
                  <Link className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/empleados/${authorization.id}`}>Ver autorización</Link>
                </div>
              );
            })}
            {!data.employeeAuthorizations.length ? <p className="py-5 text-sm text-[var(--muted)]">No tiene empleados autorizados.</p> : null}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2"><UserRoundCog className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Operadores turísticos</h2></div>
            <Link className="text-sm font-semibold text-[var(--primary)]" href="/panel/operadores">Abrir módulo general</Link>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">Gestiones relacionadas con este propietario y sus apartamentos.</p>
          <div className="mt-4 divide-y divide-[var(--line)]">
            {data.operatorManagements.map((management) => {
              const status = operatorStatus({ operatorActive: management.operatorActive, managementActive: management.managementActive, authorizesManagement: management.authorizesManagement });
              return (
                <div className="flex flex-wrap items-center justify-between gap-4 py-4" key={management.id}>
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{management.name}</p><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${operatorStatusClass(status)}`}>{operatorStatusLabels[status]}</span></div>
                    <p className="mt-1 text-xs text-[var(--muted)]">{management.documentType} {management.documentNumber} · {management.tower ? `${management.tower} · ` : ""}{management.unitCode}</p>
                    <p className="mt-1 text-xs text-[var(--muted)]">{management.agency || "Operador independiente"} · {management.authorizesManagement ? "Gestión autorizada" : "Gestión no autorizada"}</p>
                  </div>
                  <Link className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/operadores/${management.id}`}>Ver gestión</Link>
                </div>
              );
            })}
            {!data.operatorManagements.length ? <p className="py-5 text-sm text-[var(--muted)]">No tiene operadores turísticos registrados.</p> : null}
          </div>
        </section>

        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
            <div className="flex items-center gap-2"><CarFront className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Vehículos</h2></div>
            <details className="mt-4 rounded-xl bg-slate-50 p-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold"><Plus className="size-4" /> Registrar vehículo</summary>
              <form action={createVehiculoAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input name="propietarioId" type="hidden" value={owner.id} />
                <label className="space-y-2 text-sm"><span>Tipo</span><select className="h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3" name="tipo"><option value="AUTOMOVIL">Automóvil</option><option value="MOTO">Moto</option><option value="BICICLETA">Bicicleta</option><option value="OTRO">Otro</option></select></label>
                <SmallField label="Placa o identificación" name="placa" required />
                <SmallField label="Marca" name="marca" /><SmallField label="Modelo" name="modelo" /><SmallField label="Color" name="color" />
                <div className="sm:col-span-2"><SubmitButton>Registrar vehículo</SubmitButton></div>
              </form>
            </details>
            <div className="mt-4 divide-y divide-[var(--line)]">
              {data.ownerVehicles.map((vehicle) => (
                <details className="py-3" key={vehicle.id}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{vehicle.placa}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">{vehicle.tipo} · {[vehicle.marca, vehicle.modelo, vehicle.color].filter(Boolean).join(" · ") || "Sin detalles"}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)]">
                      <PencilLine className="size-3.5" /> Editar
                    </span>
                  </summary>
                  <form action={updateVehiculoAction} className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                    <input name="propietarioId" type="hidden" value={owner.id} />
                    <input name="id" type="hidden" value={vehicle.id} />
                    <label className="space-y-2 text-sm"><span>Tipo</span><select className="h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3" defaultValue={vehicle.tipo} name="tipo"><option value="AUTOMOVIL">Automóvil</option><option value="MOTO">Moto</option><option value="BICICLETA">Bicicleta</option><option value="OTRO">Otro</option></select></label>
                    <SmallField defaultValue={vehicle.placa} label="Placa o identificación" name="placa" required />
                    <SmallField defaultValue={vehicle.marca ?? ""} label="Marca" name="marca" />
                    <SmallField defaultValue={vehicle.modelo ?? ""} label="Modelo" name="modelo" />
                    <SmallField defaultValue={vehicle.color ?? ""} label="Color" name="color" />
                    <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                      <SubmitButton>Guardar vehículo</SubmitButton>
                    </div>
                  </form>
                  <form action={toggleVehiculoAction} className="mt-3">
                    <input name="propietarioId" type="hidden" value={owner.id} />
                    <input name="id" type="hidden" value={vehicle.id} />
                    <input name="activo" type="hidden" value={String(!vehicle.activo)} />
                    <button className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold" type="submit">{vehicle.activo ? "Desactivar vehículo" : "Activar vehículo"}</button>
                  </form>
                </details>
              ))}
              {!data.ownerVehicles.length ? <p className="py-5 text-sm text-[var(--muted)]">No tiene vehículos registrados.</p> : null}
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
            <div className="flex items-center gap-2"><Cat className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Mascotas</h2></div>
            <details className="mt-4 rounded-xl bg-slate-50 p-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold"><Plus className="size-4" /> Registrar mascota</summary>
              <form action={createMascotaAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input name="propietarioId" type="hidden" value={owner.id} />
                <SmallField label="Nombre" name="nombre" required /><SmallField label="Especie" name="especie" placeholder="Perro, gato…" required /><SmallField label="Raza" name="raza" /><SmallField label="Color" name="color" />
                <div className="sm:col-span-2"><SubmitButton>Registrar mascota</SubmitButton></div>
              </form>
            </details>
            <div className="mt-4 divide-y divide-[var(--line)]">
              {data.ownerPets.map((pet) => (
                <details className="py-3" key={pet.id}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{pet.nombre}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">{pet.especie} · {[pet.raza, pet.color].filter(Boolean).join(" · ") || "Sin detalles"}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)]">
                      <PencilLine className="size-3.5" /> Editar
                    </span>
                  </summary>
                  <form action={updateMascotaAction} className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                    <input name="propietarioId" type="hidden" value={owner.id} />
                    <input name="id" type="hidden" value={pet.id} />
                    <SmallField defaultValue={pet.nombre} label="Nombre" name="nombre" required />
                    <SmallField defaultValue={pet.especie} label="Especie" name="especie" required />
                    <SmallField defaultValue={pet.raza ?? ""} label="Raza" name="raza" />
                    <SmallField defaultValue={pet.color ?? ""} label="Color" name="color" />
                    <div className="sm:col-span-2">
                      <SubmitButton>Guardar mascota</SubmitButton>
                    </div>
                  </form>
                  <form action={toggleMascotaAction} className="mt-3">
                    <input name="propietarioId" type="hidden" value={owner.id} />
                    <input name="id" type="hidden" value={pet.id} />
                    <input name="activo" type="hidden" value={String(!pet.activo)} />
                    <button className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-semibold" type="submit">{pet.activo ? "Desactivar mascota" : "Activar mascota"}</button>
                  </form>
                </details>
              ))}
              {!data.ownerPets.length ? <p className="py-5 text-sm text-[var(--muted)]">No tiene mascotas registradas.</p> : null}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

function Field({ label, name, type = "text", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={320} name={name} type={type} {...props} /></label>;
}

function SmallField({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return <label className="space-y-2 text-sm"><span>{label}</span><input className="h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)]" maxLength={120} name={name} {...props} /></label>;
}

function SelectDocumento({ defaultValue }: { defaultValue: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>Tipo de documento</span><select className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3" defaultValue={defaultValue} name="tipoDocumento"><option value="CC">Cédula de ciudadanía</option><option value="CE">Cédula de extranjería</option><option value="PASAPORTE">Pasaporte</option><option value="NIT">NIT</option><option value="OTRO">Otro</option></select></label>;
}
