import { asc, eq } from "drizzle-orm";
import { ChevronDown, KeyRound, Plus, UserCog } from "lucide-react";

import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/superadmin/notice";
import { authDb } from "@/db";
import { conjuntos, perfiles, users, usuarioConjuntos } from "@/db/schema";
import { requireSuperadmin } from "@/lib/superadmin";
import {
  createAdminAction,
  resetAdminPasswordAction,
  toggleAdminAction,
  updateAdminAction,
} from "../actions";

type PageProps = { searchParams: Promise<{ type?: string; message?: string }> };

export default async function AdministradoresPage({ searchParams }: PageProps) {
  await requireSuperadmin();
  const params = await searchParams;
  const [tenants, admins] = await Promise.all([
    authDb.select().from(conjuntos).orderBy(asc(conjuntos.nombre)),
    authDb
      .select({
        userId: users.id,
        nombre: users.name,
        correo: users.email,
        activo: perfiles.activo,
        conjuntoId: usuarioConjuntos.conjuntoId,
        conjuntoNombre: conjuntos.nombre,
      })
      .from(users)
      .innerJoin(perfiles, eq(perfiles.userId, users.id))
      .leftJoin(usuarioConjuntos, eq(usuarioConjuntos.userId, users.id))
      .leftJoin(conjuntos, eq(conjuntos.id, usuarioConjuntos.conjuntoId))
      .where(eq(perfiles.role, "ADMIN_CONJUNTO"))
      .orderBy(asc(users.name)),
  ]);
  const activeTenants = tenants.filter((item) => item.activo);

  return (
    <>
      <Notice message={params.message} type={params.type} />
      <div>
        <p className="text-sm font-medium text-[var(--primary)]">Accesos</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Administradores</h1>
        <p className="mt-2 text-[var(--muted)]">Gestiona la cuenta responsable de cada conjunto.</p>
      </div>

      <details className="mt-8 rounded-2xl border border-[var(--line)] bg-white p-5">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
          <Plus className="size-4 text-[var(--primary)]" /> Nuevo administrador
        </summary>
        <form action={createAdminAction} className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label="Nombre completo" name="nombre" required />
          <Field label="Correo electrónico" name="correo" type="email" required />
          <SelectConjunto conjuntos={activeTenants} />
          <Field
            autoComplete="new-password"
            label="Contraseña temporal"
            minLength={12}
            name="password"
            type="password"
            required
          />
          <p className="text-xs text-[var(--muted)] md:col-span-2">
            Comunica la contraseña por un medio seguro. El administrador podrá iniciar sesión inmediatamente.
          </p>
          <div className="md:col-span-2">
            <SubmitButton>Crear administrador</SubmitButton>
          </div>
        </form>
      </details>

      <section className="mt-6 space-y-3">
        {admins.map((admin) => (
          <article className="rounded-2xl border border-[var(--line)] bg-white" key={admin.userId}>
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]">
                  <UserCog className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">{admin.nombre}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {admin.correo} · {admin.conjuntoNombre ?? "Sin conjunto"}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  admin.activo
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {admin.activo ? "Activo" : "Inactivo"}
              </span>
            </div>
            <details className="border-t border-[var(--line)] px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[var(--primary)]">
                <ChevronDown className="size-4" /> Gestionar cuenta
              </summary>
              <form action={updateAdminAction} className="mt-5 grid gap-4 md:grid-cols-2">
                <input name="userId" type="hidden" value={admin.userId} />
                <Field defaultValue={admin.nombre} label="Nombre completo" name="nombre" required />
                <Field
                  defaultValue={admin.correo}
                  label="Correo electrónico"
                  name="correo"
                  type="email"
                  required
                />
                <SelectConjunto
                  conjuntos={activeTenants}
                  defaultValue={admin.conjuntoId ?? ""}
                />
                <div className="self-end">
                  <SubmitButton>Guardar cambios</SubmitButton>
                </div>
              </form>
              <div className="mt-5 grid gap-4 border-t border-[var(--line)] pt-5 lg:grid-cols-2">
                <form action={resetAdminPasswordAction} className="rounded-xl bg-slate-50 p-4">
                  <input name="userId" type="hidden" value={admin.userId} />
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <KeyRound className="size-4" /> Restablecer contraseña
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      className="h-10 min-w-52 flex-1 rounded-xl border border-[var(--line)] bg-white px-3 text-sm outline-none focus:border-[var(--primary)]"
                      minLength={12}
                      name="password"
                      placeholder="Nueva contraseña temporal"
                      required
                      type="password"
                    />
                    <SubmitButton>Actualizar</SubmitButton>
                  </div>
                </form>
                <form action={toggleAdminAction} className="flex items-center rounded-xl bg-slate-50 p-4">
                  <input name="userId" type="hidden" value={admin.userId} />
                  <input name="activo" type="hidden" value={String(!admin.activo)} />
                  <button
                    className={`rounded-xl border px-4 py-2 text-sm font-semibold ${
                      admin.activo
                        ? "border-red-200 text-red-700 hover:bg-red-50"
                        : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                    }`}
                    type="submit"
                  >
                    {admin.activo ? "Desactivar acceso" : "Activar acceso"}
                  </button>
                </form>
              </div>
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

function SelectConjunto({
  conjuntos: lista,
  defaultValue,
}: {
  conjuntos: (typeof conjuntos.$inferSelect)[];
  defaultValue?: string;
}) {
  return (
    <label className="space-y-2 text-sm font-medium">
      <span>Conjunto asignado</span>
      <select
        className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)]"
        defaultValue={defaultValue}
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
