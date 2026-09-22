import { eq } from "drizzle-orm";
import {
  ArrowLeft,
  BriefcaseBusiness,
  CalendarDays,
  Mail,
  Phone,
  Power,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { ProviderForm } from "@/components/providers/provider-form";
import { Notice } from "@/components/superadmin/notice";
import { withActorContext } from "@/db/context";
import { proveedores } from "@/db/schema";
import { providerFrequencyLabel } from "@/lib/providers";
import { requireTenantAdmin } from "@/lib/tenant";
import { toggleProveedorAction, updateProveedorAction } from "../actions";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string; message?: string }>;
};

export default async function ProveedorDetailPage({ params, searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const { id } = await params;
  const notice = await searchParams;
  const provider = await withActorContext(actor, async (transaction) => {
    const [record] = await transaction.select().from(proveedores).where(eq(proveedores.id, id)).limit(1);
    return record;
  });

  if (!provider) notFound();

  const updateAction = updateProveedorAction.bind(null, provider.id);
  const toggleAction = toggleProveedorAction.bind(null, provider.id);

  return (
    <AppShell active="Proveedores" actor={actor}>
      <div className="mx-auto w-full max-w-7xl min-w-0">
        <Notice message={notice.message} type={notice.type} />
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href="/panel/proveedores">
          <ArrowLeft className="size-4" /> Volver a proveedores
        </Link>

        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-[var(--primary)]">{provider.tipoDocumento && provider.numeroDocumento ? `${provider.tipoDocumento} ${provider.numeroDocumento}` : "Documento pendiente"}</p>
              <StatusBadge active={provider.activo} />
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">{provider.nombre}</h1>
            <p className="mt-2 text-[var(--muted)]">{provider.servicio}</p>
          </div>
        </div>

        <div className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-[var(--line)] pb-4">
              <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]">
                <BriefcaseBusiness className="size-5" />
              </span>
              <div>
                <h2 className="font-semibold">Información del proveedor</h2>
                <p className="mt-1 text-xs text-[var(--muted)]">Actualiza los datos comerciales, de contacto y contrato.</p>
              </div>
            </div>
            <div className="mt-5">
              <ProviderForm
                action={updateAction}
                initialValues={{
                  tipoDocumento: provider.tipoDocumento ?? "NIT",
                  numeroDocumento: provider.numeroDocumento ?? "",
                  nombre: provider.nombre,
                  servicio: provider.servicio,
                  nombreContacto: provider.nombreContacto ?? "",
                  cargoContacto: provider.cargoContacto ?? "",
                  correo: provider.correo ?? "",
                  telefono: provider.telefono ?? "",
                  frecuencia: provider.frecuencia ?? "",
                  requiereContrato: provider.requiereContrato,
                  fechaInicioContrato: provider.fechaInicioContrato ?? "",
                  fechaFinContrato: provider.fechaFinContrato ?? "",
                  observaciones: provider.observaciones ?? "",
                }}
                submitLabel="Guardar cambios"
              />
            </div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <h2 className="font-semibold">Resumen</h2>
              <dl className="mt-4 space-y-4 text-sm">
                <SummaryRow icon={Mail} label="Correo" value={provider.correo || "Sin registrar"} />
                <SummaryRow icon={Phone} label="Teléfono" value={provider.telefono || "Sin registrar"} />
                <SummaryRow icon={CalendarDays} label="Frecuencia" value={providerFrequencyLabel(provider.frecuencia)} />
                <SummaryRow
                  icon={ShieldCheck}
                  label="Contrato"
                  value={contractSummary(provider.requiereContrato, provider.fechaInicioContrato, provider.fechaFinContrato)}
                />
              </dl>
            </section>

            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <div className="flex items-center gap-2">
                <Power className="size-4 text-[var(--primary)]" />
                <h2 className="font-semibold">Estado del proveedor</h2>
              </div>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                {provider.activo
                  ? "Al inactivarlo se conservarán sus datos y su historial para futuras consultas."
                  : "Actívalo para volver a incluirlo en la operación vigente del conjunto."}
              </p>
              <form action={toggleAction} className="mt-4">
                <button
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                    provider.activo
                      ? "border-red-200 text-red-700 hover:bg-red-50"
                      : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                  }`}
                  type="submit"
                >
                  {provider.activo ? "Inactivar proveedor" : "Activar proveedor"}
                </button>
              </form>
            </section>

            <section className="rounded-2xl bg-slate-900 p-5 text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">Registro</p>
              <p className="mt-3 text-sm">Creado el {formatDate(provider.createdAt)}</p>
              <p className="mt-1 text-sm text-slate-300">Última actualización: {formatDate(provider.updatedAt)}</p>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

function SummaryRow({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-[var(--primary)]" />
      <div className="min-w-0">
        <dt className="text-xs text-[var(--muted)]">{label}</dt>
        <dd className="mt-0.5 break-words font-medium">{value}</dd>
      </div>
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{active ? "Activo" : "Inactivo"}</span>;
}

function contractSummary(required: boolean, start: string | null, end: string | null) {
  if (!required) return "No requiere";
  if (start && end) return `${formatShortDate(start)} – ${formatShortDate(end)}`;
  if (start) return `Desde ${formatShortDate(start)}`;
  if (end) return `Hasta ${formatShortDate(end)}`;
  return "Requerido, sin fechas";
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(value);
}
