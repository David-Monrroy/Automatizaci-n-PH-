import { and, asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { ExternalLink, PencilLine, Plus, Search } from "lucide-react";
import Link from "next/link";

import { SubmitButton } from "@/components/forms/submit-button";
import { AppShell } from "@/components/layout/app-shell";
import { ApartmentFields } from "@/components/owners/apartment-fields";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { mascotas, propietarios, propietarioUnidades, unidades, vehiculos } from "@/db/schema";
import { requireTenantAdmin } from "@/lib/tenant";
import { createPropietarioAction } from "./actions";

type PageProps = {
  searchParams: Promise<{ type?: string; message?: string; buscar?: string }>;
};

export default async function PropietariosPage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const buscar = params.buscar?.trim() ?? "";
  const data = await withActorContext(actor, async (transaction) => {
    const lista = await transaction
      .select()
      .from(propietarios)
      .where(
        buscar
          ? or(
              ilike(propietarios.nombre, `%${buscar}%`),
              ilike(propietarios.numeroDocumento, `%${buscar}%`),
              ilike(propietarios.correo, `%${buscar}%`),
            )
          : undefined,
      )
      .orderBy(asc(propietarios.nombre));

    if (!lista.length) return { lista, ownerUnits: [], ownerVehicles: [], ownerPets: [] };
    const ownerIds = lista.map((owner) => owner.id);
    const ownerUnits = await transaction
      .select({
        propietarioId: propietarioUnidades.propietarioId,
        torre: unidades.torre,
        codigo: unidades.codigo,
        principal: propietarioUnidades.principal,
      })
      .from(propietarioUnidades)
      .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
      .where(
        and(
          inArray(propietarioUnidades.propietarioId, ownerIds),
          eq(propietarioUnidades.activo, true),
        ),
      )
      .orderBy(desc(propietarioUnidades.principal), asc(unidades.torre), asc(unidades.codigo));
    const ownerVehicles = await transaction
      .select({
        propietarioId: vehiculos.propietarioId,
        placa: vehiculos.placa,
        tipo: vehiculos.tipo,
        marca: vehiculos.marca,
        modelo: vehiculos.modelo,
        color: vehiculos.color,
      })
      .from(vehiculos)
      .where(and(inArray(vehiculos.propietarioId, ownerIds), eq(vehiculos.activo, true)))
      .orderBy(asc(vehiculos.placa));
    const ownerPets = await transaction
      .select({
        propietarioId: mascotas.propietarioId,
        nombre: mascotas.nombre,
        especie: mascotas.especie,
        raza: mascotas.raza,
        color: mascotas.color,
      })
      .from(mascotas)
      .where(and(inArray(mascotas.propietarioId, ownerIds), eq(mascotas.activo, true)))
      .orderBy(asc(mascotas.nombre));
    return { lista, ownerUnits, ownerVehicles, ownerPets };
  });

  const unitsByOwner = groupByOwner(data.ownerUnits);
  const vehiclesByOwner = groupByOwner(data.ownerVehicles);
  const petsByOwner = groupByOwner(data.ownerPets);
  const maxUnits = Math.max(1, ...Array.from(unitsByOwner.values(), (items) => items.length));
  const maxVehicles = Math.max(1, ...Array.from(vehiclesByOwner.values(), (items) => items.length));
  const maxPets = Math.max(1, ...Array.from(petsByOwner.values(), (items) => items.length));
  const totalColumns = 11 + maxUnits + maxVehicles * 5 + maxPets * 4;

  return (
    <AppShell active="Propietarios" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <Notice message={params.message} type={params.type} />
        <div>
          <p className="text-sm font-medium text-[var(--primary)]">Directorio del conjunto</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Propietarios</h1>
          <p className="mt-2 text-[var(--muted)]">
            Personas vinculadas con una o varias unidades de {actor.conjuntoNombre}.
          </p>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_auto]">
          <form className="flex rounded-2xl border border-[var(--line)] bg-white p-3" method="get">
            <label className="flex flex-1 items-center gap-3">
              <Search className="ml-1 size-4 text-[var(--muted)]" />
              <span className="sr-only">Buscar propietario</span>
              <input
                className="h-10 flex-1 bg-transparent px-1 text-sm outline-none"
                defaultValue={buscar}
                name="buscar"
                placeholder="Buscar por nombre, documento o correo"
              />
            </label>
            <button className="rounded-xl border border-[var(--line)] px-4 text-sm font-semibold hover:bg-slate-50" type="submit">
              Buscar
            </button>
          </form>
        </div>

        <details className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
            <Plus className="size-4 text-[var(--primary)]" /> Nuevo propietario
          </summary>
          <form action={createPropietarioAction} className="mt-5 grid gap-4 md:grid-cols-2">
            <SelectDocumento />
            <Field label="Número de documento" name="numeroDocumento" required />
            <Field label="Nombre completo" name="nombre" required />
            <Field label="Correo electrónico" name="correo" type="email" />
            <Field label="Teléfono" name="telefono" type="tel" />
            <label className="space-y-2 text-sm font-medium">
              <span>Observaciones</span>
              <textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={2000} name="observaciones" />
            </label>
            <ApartmentFields />
            <div className="md:col-span-2">
              <SubmitButton>Crear propietario</SubmitButton>
            </div>
          </form>
        </details>

        <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white">
          <div className="border-b border-[var(--line)] px-4 py-3">
            <p className="text-sm font-semibold">Base general de propietarios</p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {data.lista.length} registros · Desplázate horizontalmente para consultar todas las columnas.
            </p>
          </div>
          <div className="max-h-[65vh] overflow-auto">
            <table className="min-w-max border-separate border-spacing-0 text-xs">
              <caption className="sr-only">Información completa de propietarios</caption>
              <thead>
                <tr>
                  <GridHeader>ID propietario</GridHeader>
                  <GridHeader>Fecha registro</GridHeader>
                  <GridHeader>Estado</GridHeader>
                  {range(maxUnits).map((index) => (
                    <GridHeader key={`unit-${index}`}>Apartamento {index + 1}</GridHeader>
                  ))}
                  <GridHeader>Nombre completo</GridHeader>
                  <GridHeader>Documento</GridHeader>
                  <GridHeader>Teléfono</GridHeader>
                  <GridHeader>Correo</GridHeader>
                  <GridHeader>Tiene vehículo</GridHeader>
                  {range(maxVehicles).flatMap((index) => [
                    <GridHeader key={`vehicle-plate-${index}`}>Placa vehículo {index + 1}</GridHeader>,
                    <GridHeader key={`vehicle-type-${index}`}>Tipo vehículo {index + 1}</GridHeader>,
                    <GridHeader key={`vehicle-brand-${index}`}>Marca vehículo {index + 1}</GridHeader>,
                    <GridHeader key={`vehicle-model-${index}`}>Modelo vehículo {index + 1}</GridHeader>,
                    <GridHeader key={`vehicle-color-${index}`}>Color vehículo {index + 1}</GridHeader>,
                  ])}
                  <GridHeader>Tiene mascota</GridHeader>
                  {range(maxPets).flatMap((index) => [
                    <GridHeader key={`pet-name-${index}`}>Nombre mascota {index + 1}</GridHeader>,
                    <GridHeader key={`pet-type-${index}`}>Tipo mascota {index + 1}</GridHeader>,
                    <GridHeader key={`pet-breed-${index}`}>Raza mascota {index + 1}</GridHeader>,
                    <GridHeader key={`pet-color-${index}`}>Color mascota {index + 1}</GridHeader>,
                  ])}
                  <GridHeader>Observaciones</GridHeader>
                  <th
                    className="sticky top-0 right-0 z-20 whitespace-nowrap border-b border-l border-slate-300 bg-slate-200 px-3 py-2.5 text-center font-semibold text-slate-700 shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.45)]"
                    scope="col"
                  >
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.lista.map((owner) => {
                  const ownerUnits = unitsByOwner.get(owner.id) ?? [];
                  const ownerVehicles = vehiclesByOwner.get(owner.id) ?? [];
                  const ownerPets = petsByOwner.get(owner.id) ?? [];

                  return (
                    <tr className="group hover:bg-teal-50/40" key={owner.id}>
                      <GridCell>
                        <Link
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--primary)] hover:underline"
                          href={`/panel/propietarios/${owner.id}`}
                          title={owner.id}
                        >
                          {owner.id.slice(0, 8).toUpperCase()}
                          <ExternalLink className="size-3" />
                        </Link>
                      </GridCell>
                      <GridCell>{formatDate(owner.createdAt)}</GridCell>
                      <GridCell>
                        <span className={owner.activo ? "font-semibold text-emerald-700" : "font-semibold text-slate-500"}>
                          {owner.activo ? "Activo" : "Inactivo"}
                        </span>
                      </GridCell>
                      {range(maxUnits).map((index) => {
                        const unit = ownerUnits[index];
                        return <GridCell key={`unit-${owner.id}-${index}`}>{unit ? formatUnit(unit) : ""}</GridCell>;
                      })}
                      <GridCell>
                        <Link className="font-semibold text-[var(--foreground)] hover:text-[var(--primary)] hover:underline" href={`/panel/propietarios/${owner.id}`}>
                          {owner.nombre}
                        </Link>
                      </GridCell>
                      <GridCell>{owner.tipoDocumento} {owner.numeroDocumento}</GridCell>
                      <GridCell>{owner.telefono ?? ""}</GridCell>
                      <GridCell>{owner.correo ?? ""}</GridCell>
                      <GridCell>{ownerVehicles.length ? "Sí" : "No"}</GridCell>
                      {range(maxVehicles).flatMap((index) => {
                        const vehicle = ownerVehicles[index];
                        return [
                          <GridCell key={`vehicle-plate-${owner.id}-${index}`}>{vehicle?.placa ?? ""}</GridCell>,
                          <GridCell key={`vehicle-type-${owner.id}-${index}`}>{vehicle ? vehicleTypeLabel(vehicle.tipo) : ""}</GridCell>,
                          <GridCell key={`vehicle-brand-${owner.id}-${index}`}>{vehicle?.marca ?? ""}</GridCell>,
                          <GridCell key={`vehicle-model-${owner.id}-${index}`}>{vehicle?.modelo ?? ""}</GridCell>,
                          <GridCell key={`vehicle-color-${owner.id}-${index}`}>{vehicle?.color ?? ""}</GridCell>,
                        ];
                      })}
                      <GridCell>{ownerPets.length ? "Sí" : "No"}</GridCell>
                      {range(maxPets).flatMap((index) => {
                        const pet = ownerPets[index];
                        return [
                          <GridCell key={`pet-name-${owner.id}-${index}`}>{pet?.nombre ?? ""}</GridCell>,
                          <GridCell key={`pet-type-${owner.id}-${index}`}>{pet?.especie ?? ""}</GridCell>,
                          <GridCell key={`pet-breed-${owner.id}-${index}`}>{pet?.raza ?? ""}</GridCell>,
                          <GridCell key={`pet-color-${owner.id}-${index}`}>{pet?.color ?? ""}</GridCell>,
                        ];
                      })}
                      <GridCell title={owner.observaciones ?? undefined}>{owner.observaciones ?? ""}</GridCell>
                      <td className="sticky right-0 border-b border-l border-slate-200 bg-white px-3 py-1.5 text-center shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.35)] group-hover:bg-teal-50">
                        <Link
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--primary)] px-3 font-semibold text-[var(--primary)] transition hover:bg-teal-50"
                          href={`/panel/propietarios/${owner.id}`}
                        >
                          <PencilLine className="size-3.5" /> Editar
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {!data.lista.length ? (
                  <tr>
                    <td className="px-5 py-10 text-center text-sm text-[var(--muted)]" colSpan={totalColumns}>
                      No hay propietarios para mostrar.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function groupByOwner<T extends { propietarioId: string }>(items: T[]) {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const current = grouped.get(item.propietarioId) ?? [];
    current.push(item);
    grouped.set(item.propietarioId, current);
  }
  return grouped;
}

function range(length: number) {
  return Array.from({ length }, (_, index) => index);
}

function formatUnit(unit: { torre: string; codigo: string }) {
  return unit.torre ? `${unit.torre} · ${unit.codigo}` : unit.codigo;
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function vehicleTypeLabel(type: "AUTOMOVIL" | "MOTO" | "BICICLETA" | "OTRO") {
  return type === "AUTOMOVIL" ? "Automóvil" : type === "MOTO" ? "Moto" : type === "BICICLETA" ? "Bicicleta" : "Otro";
}

function GridHeader({ children }: { children: React.ReactNode }) {
  return (
    <th className="sticky top-0 z-10 whitespace-nowrap border-r border-b border-slate-300 bg-slate-100 px-3 py-2.5 text-left font-semibold text-slate-700" scope="col">
      {children}
    </th>
  );
}

function GridCell({ children, title }: { children?: React.ReactNode; title?: string }) {
  return (
    <td className="h-9 max-w-72 whitespace-nowrap border-r border-b border-slate-200 bg-white px-3 py-2 group-hover:bg-transparent" title={title}>
      <span className="block max-w-64 overflow-hidden text-ellipsis">{children}</span>
    </td>
  );
}

function Field({
  label,
  name,
  type = "text",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return (
    <label className="space-y-2 text-sm font-medium">
      <span>{label}</span>
      <input
        className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
        maxLength={320}
        name={name}
        type={type}
        {...props}
      />
    </label>
  );
}

function SelectDocumento({ defaultValue = "CC" }: { defaultValue?: string }) {
  return (
    <label className="space-y-2 text-sm font-medium">
      <span>Tipo de documento</span>
      <select className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3" defaultValue={defaultValue} name="tipoDocumento">
        <option value="CC">Cédula de ciudadanía</option>
        <option value="CE">Cédula de extranjería</option>
        <option value="PASAPORTE">Pasaporte</option>
        <option value="NIT">NIT</option>
        <option value="OTRO">Otro</option>
      </select>
    </label>
  );
}
