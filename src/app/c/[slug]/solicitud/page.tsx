import { notFound } from "next/navigation";

import { SubmitButton } from "@/components/forms/submit-button";
import { OwnerRequestFields } from "@/components/public/owner-request-fields";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
import { createPublicRequestAction } from "./actions";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string; message?: string }>;
};

export default async function PublicRequestPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  let tenant;
  try {
    tenant = await getPublicTenant(slug);
  } catch (error) {
    if (error instanceof PublicTenantNotFoundError) notFound();
    throw error;
  }
  const action = createPublicRequestAction.bind(null, slug);

  return (
    <PublicShell tenantName={tenant.nombre}>
      <div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8">
        <p className="text-sm font-semibold text-[var(--primary)]">Solicitud pública</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Actualiza información del propietario</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">Completa una sola solicitud con los apartamentos, vehículos y mascotas relacionados. Verificaremos tu correo antes de enviarla a la administración.</p>
      </div>
      <Notice message={query.message} type={query.type} />
      <form action={action} className="space-y-5">
        <label aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><span>Empresa</span><input autoComplete="off" name="empresa" tabIndex={-1} /></label>

        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Datos del solicitante</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Enviaremos el código de verificación al correo indicado.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field label="Nombre completo" name="solicitanteNombre" required />
            <Field label="Correo electrónico" name="solicitanteCorreo" required type="email" />
            <Field label="Teléfono" name="solicitanteTelefono" type="tel" />
          </div>
        </section>

        <OwnerRequestFields />

        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Detalle de la solicitud</h2>
          <label className="mt-4 block space-y-2 text-sm font-medium"><span>Explica brevemente qué necesitas</span><textarea className="min-h-32 w-full rounded-xl border border-[var(--line)] p-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={3000} minLength={10} name="detalle" required /></label>
          <label className="mt-4 flex items-start gap-3 text-sm text-[var(--muted)]"><input className="mt-1" name="consentimiento" required type="checkbox" /><span>Confirmo que la información suministrada es correcta y autorizo su validación para gestionar esta solicitud.</span></label>
          <div className="mt-6"><SubmitButton>Enviar y verificar correo</SubmitButton></div>
        </section>
      </form>
    </PublicShell>
  );
}

function Field({ label, name, type = "text", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={320} name={name} type={type} {...props} /></label>;
}
