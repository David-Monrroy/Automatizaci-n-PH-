import { asc, eq } from "drizzle-orm";
import { ChevronDown, DoorOpen, Plus } from "lucide-react";

import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/superadmin/notice";
import { authDb } from "@/db";
import { conjuntos, unidades } from "@/db/schema";
import { requireSuperadmin } from "@/lib/superadmin";
import { createUnidadAction, toggleUnidadAction, updateUnidadAction } from "../actions";

type PageProps = {
  searchParams: Promise<{ type?: string; message?: string; conjunto?: string }>;
};

export default async function UnidadesPage({ searchParams }: PageProps) {
  await requireSuperadmin();
  const params = await searchParams;
  const tenants = await authDb.select().from(conjuntos).orderBy(asc(conjuntos.nombre));
  const selected =
    params.conjunto && tenants.some((item) => item.id === params.conjunto)
      ? params.conjunto
      : undefined;
  const baseQuery = authDb
    .select({
      id: unidades.id,
      conjuntoId: unidades.conjuntoId,
      codigo: unidades.codigo,
      torre: unidades.torre,
      activo: unidades.activo,
      conjuntoNombre: conjuntos.nombre,
    })
    .from(unidades)
    .innerJoin(conjuntos, eq(conjuntos.id, unidades.conjuntoId));
  const lista = selected
    ? await baseQuery
        .where(eq(unidades.conjuntoId, selected))
        .orderBy(asc(conjuntos.nombre), asc(unidades.torre), asc(unidades.codigo))
    : await baseQuery.orderBy(asc(conjuntos.nombre), asc(unidades.torre), asc(unidades.codigo));

  return (
    <>
      <Notice message={params.message} type={params.type} />
      <div>
        <p className="text-sm font-medium text-[var(--primary)]">Inventario base</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Unidades y apartamentos</h1>
        <p className="mt-2 text-[var(--muted)]">Administra las unidades privadas de cada conjunto.</p>
      </div>

      <form className="mt-8 rounded-2xl border border-[var(--line)] bg-white p-4" method="get">
        <label className="flex flex-wrap items-center gap-3 text-sm font-medium">
          <span>Filtrar por conjunto</span>
          <select
            className="h-10 min-w-64 flex-1 rounded-xl border border-[var(--line)] bg-white px-3"
            defaultValue={selected ?? ""}
            name="conjunto"
          >
            <option value="">Todos los conjuntos</option>
            {tenants.map((item) => (
              <option key={item.id} value={item.id}>{item.nombre}</option>
            ))}
          </select>
          <button
            className="h-10 rounded-xl border border-[var(--line)] px-4 font-semibold hover:bg-slate-50"
            type="submit"
          >
            Aplicar
          </button>
        </label>
      </form>

      <details className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
          <Plus className="size-4 text-[var(--primary)]" /> Nueva unidad
        </summary>
        <form action={createUnidadAction} className="mt-5 grid gap-4 md:grid-cols-3">
          <SelectConjunto conjuntos={tenants} defaultValue={selected} />
          <Field label="Torre o bloque" name="torre" placeholder="Torre 1" />
          <Field label="Número o código" name="codigo" placeholder="101" required />
          <div className="md:col-span-3">
            <SubmitButton>Crear unidad</SubmitButton>
          </div>
        </form>
      </details>

      <section className="mt-6 space-y-3">
        {lista.map((unidad) => (
          <article className="rounded-2xl border border-[var(--line)] bg-white" key={unidad.id}>
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]">
                  <DoorOpen className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">
                    {unidad.torre ? `${unidad.torre} · ` : ""}{unidad.codigo}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">{unidad.conjuntoNombre}</p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  unidad.activo
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {unidad.activo ? "Activa" : "Inactiva"}
              </span>
            </div>
            <details className="border-t border-[var(--line)] px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[var(--primary)]">
                <ChevronDown className="size-4" /> Editar unidad
              </summary>
              <form action={updateUnidadAction} className="mt-5 grid gap-4 md:grid-cols-3">
                <input name="id" type="hidden" value={unidad.id} />
                <SelectConjunto conjuntos={tenants} defaultValue={unidad.conjuntoId} />
                <Field defaultValue={unidad.torre} label="Torre o bloque" name="torre" />
                <Field defaultValue={unidad.codigo} label="Número o código" name="codigo" required />
                <div className="md:col-span-3">
                  <SubmitButton>Guardar cambios</SubmitButton>
                </div>
              </form>
              <form action={toggleUnidadAction} className="mt-5 border-t border-[var(--line)] pt-4">
                <input name="id" type="hidden" value={unidad.id} />
                <input name="activo" type="hidden" value={String(!unidad.activo)} />
                <button
                  className={`rounded-xl border px-4 py-2 text-sm font-semibold ${
                    unidad.activo
                      ? "border-red-200 text-red-700 hover:bg-red-50"
                      : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  }`}
                  type="submit"
                >
                  {unidad.activo ? "Desactivar unidad" : "Activar unidad"}
                </button>
              </form>
            </details>
          </article>
        ))}
        {!lista.length ? (
          <p className="rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">
            No hay unidades para mostrar.
          </p>
        ) : null}
      </section>
    </>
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
        name={name}
        type={type}
        {...props}
      />
    </label>
  );
}

function SelectConjunto({
  conjuntos: lista,
  defaultValue,
}: {
  conjuntos: (typeof conjuntos.$inferSelect)[];
  defaultValue?: string;
}) {
  return (
    <label className="space-y-2 text-sm font-medium">
      <span>Conjunto</span>
      <select
        className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)]"
        defaultValue={defaultValue ?? ""}
        name="conjuntoId"
        required
      >
        <option disabled value="">Selecciona un conjunto</option>
        {lista.map((item) => (
          <option key={item.id} value={item.id}>{item.nombre}</option>
        ))}
      </select>
    </label>
  );
}
