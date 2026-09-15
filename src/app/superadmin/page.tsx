import { count, desc, eq } from "drizzle-orm";
import { Building2, DoorOpen, History, UsersRound } from "lucide-react";

import { authDb } from "@/db";
import { auditoria, conjuntos, perfiles, unidades, users } from "@/db/schema";
import { requireSuperadmin } from "@/lib/superadmin";

export default async function SuperadminPage() {
  await requireSuperadmin();

  const [[conjuntosActivos], [administradores], [unidadesActivas], actividad] =
    await Promise.all([
      authDb.select({ total: count() }).from(conjuntos).where(eq(conjuntos.activo, true)),
      authDb
        .select({ total: count() })
        .from(perfiles)
        .where(eq(perfiles.role, "ADMIN_CONJUNTO")),
      authDb.select({ total: count() }).from(unidades).where(eq(unidades.activo, true)),
      authDb
        .select({
          id: auditoria.id,
          accion: auditoria.accion,
          tipoRegistro: auditoria.tipoRegistro,
          creadoEn: auditoria.creadoEn,
          usuario: users.name,
        })
        .from(auditoria)
        .leftJoin(users, eq(users.id, auditoria.usuarioId))
        .orderBy(desc(auditoria.creadoEn))
        .limit(8),
    ]);

  const cards = [
    { label: "Conjuntos activos", value: conjuntosActivos?.total ?? 0, icon: Building2 },
    { label: "Administradores", value: administradores?.total ?? 0, icon: UsersRound },
    { label: "Unidades activas", value: unidadesActivas?.total ?? 0, icon: DoorOpen },
    { label: "Acciones recientes", value: actividad.length, icon: History },
  ];

  return (
    <>
      <div>
        <p className="text-sm font-medium text-[var(--primary)]">Control general</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Resumen del sistema</h1>
        <p className="mt-2 text-[var(--muted)]">Estado de todos los conjuntos administrados.</p>
      </div>

      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <article className="rounded-2xl border border-[var(--line)] bg-white p-5" key={label}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-[var(--muted)]">{label}</p>
                <p className="mt-3 text-3xl font-semibold">{value}</p>
              </div>
              <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]">
                <Icon className="size-5" />
              </span>
            </div>
          </article>
        ))}
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
        <div className="border-b border-[var(--line)] px-6 py-5">
          <h2 className="font-semibold">Actividad reciente</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Cambios administrativos registrados en auditoría.
          </p>
        </div>
        {actividad.length ? (
          <div className="divide-y divide-[var(--line)]">
            {actividad.map((item) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-4"
                key={item.id}
              >
                <div>
                  <p className="text-sm font-medium">{item.accion.replaceAll("_", " ")}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {item.tipoRegistro} · {item.usuario ?? "Sistema"}
                  </p>
                </div>
                <time className="text-xs text-[var(--muted)]">
                  {new Intl.DateTimeFormat("es-CO", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(item.creadoEn)}
                </time>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-6 py-8 text-sm text-[var(--muted)]">
            Aún no hay acciones administrativas registradas.
          </p>
        )}
      </section>
    </>
  );
}
