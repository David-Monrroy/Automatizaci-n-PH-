import { and, asc, count, eq } from "drizzle-orm";
import { Building2, ChevronDown, Plus } from "lucide-react";

import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/superadmin/notice";
import { authDb } from "@/db";
import { conjuntos, perfiles, unidades, usuarioConjuntos } from "@/db/schema";
import { requireSuperadmin } from "@/lib/superadmin";
import {
  createConjuntoAction,
  toggleConjuntoAction,
  updateConjuntoAction,
} from "../actions";

type PageProps = { searchParams: Promise<{ type?: string; message?: string }> };

export default async function ConjuntosPage({ searchParams }: PageProps) {
  await requireSuperadmin();
  const params = await searchParams;
  const [lista, adminCounts, unitCounts] = await Promise.all([
    authDb.select().from(conjuntos).orderBy(asc(conjuntos.nombre)),
    authDb
      .select({ conjuntoId: usuarioConjuntos.conjuntoId, total: count() })
      .from(usuarioConjuntos)
      .innerJoin(perfiles, eq(perfiles.userId, usuarioConjuntos.userId))
      .where(and(eq(usuarioConjuntos.activo, true), eq(perfiles.activo, true)))
      .groupBy(usuarioConjuntos.conjuntoId),
    authDb
      .select({ conjuntoId: unidades.conjuntoId, total: count() })
      .from(unidades)
      .where(eq(unidades.activo, true))
      .groupBy(unidades.conjuntoId),
  ]);
  const admins = new Map(adminCounts.map((item) => [item.conjuntoId, item.total]));
  const units = new Map(unitCounts.map((item) => [item.conjuntoId, item.total]));

  return (
    <>
      <Notice message={params.message} type={params.type} />
      <div>
        <p className="text-sm font-medium text-[var(--primary)]">Configuración</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Conjuntos residenciales</h1>
        <p className="mt-2 text-[var(--muted)]">Crea conjuntos y actualiza sus datos generales.</p>
      </div>

      <details className="mt-8 rounded-2xl border border-[var(--line)] bg-white p-5">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
          <Plus className="size-4 text-[var(--primary)]" /> Nuevo conjunto
        </summary>
        <form action={createConjuntoAction} className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label="Nombre" name="nombre" required />
          <Field label="Identificador URL" name="slug" placeholder="torres-del-parque" required />
          <Field label="NIT" name="nit" />
          <Field label="Correo de administración" name="correoAdministracion" type="email" />
          <Field label="Dirección" name="direccion" />
          <Field label="Zona horaria" name="zonaHoraria" defaultValue="America/Bogota" required />
          <div className="md:col-span-2">
            <SubmitButton>Crear conjunto</SubmitButton>
          </div>
        </form>
      </details>

      <section className="mt-6 space-y-3">
        {lista.map((conjunto) => (
          <article className="rounded-2xl border border-[var(--line)] bg-white" key={conjunto.id}>
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]">
                  <Building2 className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">{conjunto.nombre}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    /{conjunto.slug} · {admins.get(conjunto.id) ?? 0} administradores ·{" "}
                    {units.get(conjunto.id) ?? 0} unidades
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  conjunto.activo
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {conjunto.activo ? "Activo" : "Inactivo"}
              </span>
            </div>
            <details className="border-t border-[var(--line)] px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[var(--primary)]">
                <ChevronDown className="size-4" /> Editar información
              </summary>
              <form action={updateConjuntoAction} className="mt-5 grid gap-4 md:grid-cols-2">
                <input name="id" type="hidden" value={conjunto.id} />
                <Field defaultValue={conjunto.nombre} label="Nombre" name="nombre" required />
                <Field defaultValue={conjunto.slug} label="Identificador URL" name="slug" required />
                <Field defaultValue={conjunto.nit ?? ""} label="NIT" name="nit" />
                <Field
                  defaultValue={conjunto.correoAdministracion ?? ""}
                  label="Correo de administración"
                  name="correoAdministracion"
                  type="email"
                />
                <Field defaultValue={conjunto.direccion ?? ""} label="Dirección" name="direccion" />
                <Field defaultValue={conjunto.zonaHoraria} label="Zona horaria" name="zonaHoraria" required />
                <div className="md:col-span-2">
                  <SubmitButton>Guardar cambios</SubmitButton>
                </div>
              </form>
              <form action={toggleConjuntoAction} className="mt-5 border-t border-[var(--line)] pt-4">
                <input name="id" type="hidden" value={conjunto.id} />
                <input name="activo" type="hidden" value={String(!conjunto.activo)} />
                <button
                  className={`rounded-xl border px-4 py-2 text-sm font-semibold ${
                    conjunto.activo
                      ? "border-red-200 text-red-700 hover:bg-red-50"
                      : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  }`}
                  type="submit"
                >
                  {conjunto.activo ? "Desactivar conjunto" : "Activar conjunto"}
                </button>
              </form>
            </details>
          </article>
        ))}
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
