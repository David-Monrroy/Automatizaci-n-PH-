import { asc, count, eq, ilike, or } from "drizzle-orm";
import { CircleUserRound, Plus, Search } from "lucide-react";
import Link from "next/link";

import { SubmitButton } from "@/components/forms/submit-button";
import { AppShell } from "@/components/layout/app-shell";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { propietarios, propietarioUnidades } from "@/db/schema";
import { requireTenantAdmin } from "@/lib/tenant";
import { createPropietarioAction } from "./actions";

type PageProps = {
  searchParams: Promise<{ type?: string; message?: string; buscar?: string }>;
};

export default async function PropietariosPage({ searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const params = await searchParams;
  const buscar = params.buscar?.trim() ?? "";
  const [lista, relationCounts] = await withActorContext(actor, async (transaction) =>
    Promise.all([
      transaction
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
        .orderBy(asc(propietarios.nombre)),
      transaction
        .select({ propietarioId: propietarioUnidades.propietarioId, total: count() })
        .from(propietarioUnidades)
        .where(eq(propietarioUnidades.activo, true))
        .groupBy(propietarioUnidades.propietarioId),
    ]),
  );
  const unitsByOwner = new Map(relationCounts.map((item) => [item.propietarioId, item.total]));

  return (
    <AppShell active="Propietarios" actor={actor}>
      <div className="mx-auto max-w-7xl">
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
            <div className="md:col-span-2">
              <SubmitButton>Crear propietario</SubmitButton>
            </div>
          </form>
        </details>

        <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          {lista.length ? (
            <div className="divide-y divide-[var(--line)]">
              {lista.map((owner) => (
                <Link
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50"
                  href={`/panel/propietarios/${owner.id}`}
                  key={owner.id}
                >
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]">
                      <CircleUserRound className="size-5" />
                    </span>
                    <div>
                      <p className="font-semibold">{owner.nombre}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {owner.tipoDocumento} {owner.numeroDocumento} · {unitsByOwner.get(owner.id) ?? 0} unidades
                      </p>
                    </div>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${owner.activo ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                    {owner.activo ? "Activo" : "Inactivo"}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="p-8 text-center text-sm text-[var(--muted)]">No hay propietarios para mostrar.</p>
          )}
        </section>
      </div>
    </AppShell>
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
