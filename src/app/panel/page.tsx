import { and, count, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { BriefcaseBusiness, Building, ClipboardClock, FileCheck2, UserRoundCheck, UserRoundCog, Users, Wrench } from "lucide-react";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { withActorContext } from "@/db/context";
import { empleadoAutorizaciones, empleadosAutorizados, evidenciasMantenimiento, mantenimientoEjecuciones, operadorGestiones, operadoresTuristicos, propietarios, proveedores, solicitudes, unidades } from "@/db/schema";
import { todayInBogota } from "@/lib/employees";
import { requireActor } from "@/lib/current-actor";

export default async function PanelPage() {
  const actor = await requireActor();

  if (actor.role === "SUPERADMIN") {
    redirect("/superadmin");
  }

  const summary = await withActorContext(actor, async (transaction) => {
    const [unitSummary] = await transaction
      .select({ total: count() })
      .from(unidades)
      .where(eq(unidades.activo, true));
    const [ownerSummary] = await transaction
      .select({ total: count() })
      .from(propietarios)
      .where(eq(propietarios.activo, true));
    const [requestSummary] = await transaction
      .select({ total: count() })
      .from(solicitudes)
      .where(and(
        eq(solicitudes.estado, "PENDIENTE"),
        isNotNull(solicitudes.enviadaAt),
      ));
    const [providerSummary] = await transaction
      .select({ total: count() })
      .from(proveedores)
      .where(eq(proveedores.activo, true));
    const today = todayInBogota();
    const [employeeSummary] = await transaction
      .select({ total: count() })
      .from(empleadoAutorizaciones)
      .innerJoin(empleadosAutorizados, eq(empleadosAutorizados.id, empleadoAutorizaciones.empleadoId))
      .where(and(
        eq(empleadoAutorizaciones.activo, true),
        eq(empleadoAutorizaciones.autorizaIngreso, true),
        eq(empleadosAutorizados.activo, true),
        lte(empleadoAutorizaciones.fechaInicio, today),
        gte(empleadoAutorizaciones.fechaFin, today),
      ));
    const [operatorSummary] = await transaction
      .select({ total: count() })
      .from(operadorGestiones)
      .innerJoin(operadoresTuristicos, eq(operadoresTuristicos.id, operadorGestiones.operadorId))
      .where(and(
        eq(operadorGestiones.activo, true),
        eq(operadorGestiones.autorizaGestion, true),
        eq(operadoresTuristicos.activo, true),
      ));
    const [maintenanceSummary] = await transaction.select({ total: count() }).from(mantenimientoEjecuciones).where(and(inArray(mantenimientoEjecuciones.estado, ["PENDIENTE", "EN_CURSO", "VENCIDA"]), gte(mantenimientoEjecuciones.fechaProgramada, today)));
    const [evidenceSummary] = await transaction.select({ total: count() }).from(evidenciasMantenimiento).where(eq(evidenciasMantenimiento.estado, "PENDIENTE"));
    return {
      units: unitSummary?.total ?? 0,
      owners: ownerSummary?.total ?? 0,
      requests: requestSummary?.total ?? 0,
      providers: providerSummary?.total ?? 0,
      employees: employeeSummary?.total ?? 0,
      operators: operatorSummary?.total ?? 0,
      maintenances: maintenanceSummary?.total ?? 0,
      evidences: evidenceSummary?.total ?? 0,
    };
  });

  const cards = [
    { label: "Unidades registradas", value: summary.units, icon: Building },
    { label: "Propietarios activos", value: summary.owners, icon: Users },
    { label: "Solicitudes pendientes", value: summary.requests, icon: ClipboardClock },
    { label: "Empleados autorizados", value: summary.employees, icon: UserRoundCheck },
    { label: "Operadores turísticos", value: summary.operators, icon: UserRoundCog },
    { label: "Proveedores activos", value: summary.providers, icon: BriefcaseBusiness },
    { label: "Mantenimientos próximos", value: summary.maintenances, icon: Wrench },
    { label: "Evidencias pendientes", value: summary.evidences, icon: FileCheck2 },
  ];

  return (
    <AppShell actor={actor}>
      <div className="mx-auto max-w-7xl">
        <div>
          <p className="text-sm font-medium text-[var(--primary)]">Resumen general</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Buenos días, {actor.nombre}</h1>
          <p className="mt-2 text-[var(--muted)]">
            Esta vista contiene exclusivamente información de {actor.conjuntoNombre}.
          </p>
        </div>

        <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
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

        <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-6">
          <h2 className="text-lg font-semibold">Base del sistema configurada</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Los módulos operativos se habilitarán por fases. La sesión, el conjunto y las políticas de
            base de datos ya protegen el acceso a esta información.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
