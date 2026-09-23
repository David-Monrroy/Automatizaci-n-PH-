import { eq } from "drizzle-orm";
import { FileCheck2, Files, Link2, ShieldCheck, Sparkles } from "lucide-react";

import { PublicFormLinkCard } from "@/components/forms/public-form-link-card";
import { AppShell } from "@/components/layout/app-shell";
import { withActorContext } from "@/db/context";
import { conjuntos } from "@/db/schema";
import { env } from "@/lib/env";
import { requireTenantAdmin } from "@/lib/tenant";

export default async function FormulariosPage() {
  const actor = await requireTenantAdmin();
  const tenant = await withActorContext(actor, async (transaction) => {
    const [record] = await transaction
      .select({ slug: conjuntos.slug })
      .from(conjuntos)
      .where(eq(conjuntos.id, actor.conjuntoId!))
      .limit(1);
    return record;
  });

  if (!tenant) throw new Error("No fue posible obtener el conjunto del administrador");

  const baseUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const ownerRequestUrl = `${baseUrl}/c/${tenant.slug}/solicitud`;
  const employeeRequestUrl = `${baseUrl}/c/${tenant.slug}/empleados`;
  const operatorRequestUrl = `${baseUrl}/c/${tenant.slug}/operadores`;
  const providerRequestUrl = `${baseUrl}/c/${tenant.slug}/proveedores`;
  const maintenanceRequestUrl = `${baseUrl}/c/${tenant.slug}/mantenimientos`;
  const activityRequestUrl = `${baseUrl}/c/${tenant.slug}/actividades`;
  const evidenceUrl = `${baseUrl}/c/${tenant.slug}/evidencias`;

  return (
    <AppShell active="Formularios" actor={actor}>
      <div className="mx-auto w-full max-w-6xl min-w-0">
        <header>
          <p className="text-sm font-medium text-[var(--primary)]">Centro de enlaces públicos</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Formularios</h1>
          <p className="mt-2 max-w-2xl leading-7 text-[var(--muted)]">
            Encuentra aquí los enlaces oficiales de {actor.conjuntoNombre} listos para copiar y compartir.
          </p>
        </header>

        <section className="mt-8 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b5f60] via-[#0c7070] to-[#164f55] p-6 text-white shadow-[0_20px_55px_rgba(12,103,103,0.18)] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/20">
                <Sparkles className="size-3.5" /> Acceso rápido
              </span>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight">Comparte el formulario correcto con confianza</h2>
              <p className="mt-2 text-sm leading-6 text-teal-50/90">
                Cada enlace identifica automáticamente el conjunto y dirige la información a su bandeja correspondiente.
              </p>
            </div>
            <div className="grid min-w-40 grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/10 p-4 text-center ring-1 ring-white/15">
                <p className="text-2xl font-semibold">7</p>
                <p className="mt-1 text-xs text-teal-50/80">Disponible</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 text-center ring-1 ring-white/15">
                <ShieldCheck className="mx-auto size-6" />
                <p className="mt-2 text-xs text-teal-50/80">Protegido</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-4 flex items-center gap-2">
            <Link2 className="size-5 text-[var(--primary)]" />
            <h2 className="font-semibold">Formularios disponibles</h2>
          </div>
          <div className="space-y-5">
            <PublicFormLinkCard url={ownerRequestUrl} />
            <PublicFormLinkCard
              description="Permite verificar al propietario y solicitar una nueva autorización, actualización o cancelación de empleados."
              kind="employees"
              title="Empleados autorizados"
              url={employeeRequestUrl}
            />
            <PublicFormLinkCard
              description="Permite verificar al propietario y solicitar el registro, actualización o inactivación de un operador turístico."
              kind="operators"
              title="Operadores turísticos"
              url={operatorRequestUrl}
            />
            <PublicFormLinkCard
              description="Permite registrar un proveedor o solicitar la actualización o inactivación de uno existente mediante correo verificado."
              kind="providers"
              title="Proveedores"
              url={providerRequestUrl}
            />
            <PublicFormLinkCard description="Permite solicitar nuevos mantenimientos, actualizaciones o inactivaciones con verificación del proveedor." kind="maintenance" title="Mantenimientos" url={maintenanceRequestUrl} />
            <PublicFormLinkCard description="Permite registrar actividades operativas o solicitar cambios para los informes del conjunto." kind="activities" title="Actividades" url={activityRequestUrl} />
            <PublicFormLinkCard description="Enlace permanente para que los proveedores identifiquen un mantenimiento abierto y registren sus evidencias al finalizar el trabajo." kind="evidence" title="Evidencias de mantenimiento" url={evidenceUrl} />
          </div>
        </section>

        <section className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-white/60 p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-600">
              <Files className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold">Preparado para nuevos formularios</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
                Los próximos formularios públicos aparecerán en este mismo espacio cuando estén disponibles.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                <FileCheck2 className="size-3.5" /> Próximas fases
              </div>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
