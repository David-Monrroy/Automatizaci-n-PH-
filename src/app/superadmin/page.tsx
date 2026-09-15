import { asc, count, eq } from "drizzle-orm";
import { Building2, CircleCheckBig, Shield, Users } from "lucide-react";
import { redirect } from "next/navigation";

import { LogoutButton } from "@/components/layout/logout-button";
import { withActorContext } from "@/db/context";
import { conjuntos, perfiles } from "@/db/schema";
import { requireActor } from "@/lib/current-actor";

export default async function SuperadminPage() {
  const actor = await requireActor();

  if (actor.role !== "SUPERADMIN") {
    redirect("/panel");
  }

  const data = await withActorContext(actor, async (transaction) => {
    const [lista, [usuarios]] = await Promise.all([
      transaction.select().from(conjuntos).orderBy(asc(conjuntos.nombre)),
      transaction
        .select({ total: count() })
        .from(perfiles)
        .where(eq(perfiles.activo, true)),
    ]);
    return { lista, usuarios: usuarios?.total ?? 0 };
  });

  return (
    <main className="min-h-screen p-5 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-[var(--primary)] text-white">
              <Shield className="size-5" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                Superadministración
              </p>
              <h1 className="text-xl font-semibold">Control general</h1>
            </div>
          </div>
          <LogoutButton />
        </header>

        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          <article className="rounded-2xl border border-[var(--line)] bg-white p-5">
            <Building2 className="size-5 text-[var(--primary)]" />
            <p className="mt-5 text-sm text-[var(--muted)]">Conjuntos configurados</p>
            <p className="mt-1 text-3xl font-semibold">{data.lista.length}</p>
          </article>
          <article className="rounded-2xl border border-[var(--line)] bg-white p-5">
            <Users className="size-5 text-[var(--primary)]" />
            <p className="mt-5 text-sm text-[var(--muted)]">Usuarios activos</p>
            <p className="mt-1 text-3xl font-semibold">{data.usuarios}</p>
          </article>
        </section>

        <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          <div className="border-b border-[var(--line)] px-6 py-5">
            <h2 className="font-semibold">Conjuntos residenciales</h2>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {data.lista.map((conjunto) => (
              <div className="flex items-center justify-between gap-4 px-6 py-4" key={conjunto.id}>
                <div>
                  <p className="font-medium">{conjunto.nombre}</p>
                  <p className="mt-1 text-sm text-[var(--muted)]">/{conjunto.slug}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                    conjunto.activo ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <CircleCheckBig className="size-3.5" />
                  {conjunto.activo ? "Activo" : "Inactivo"}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
