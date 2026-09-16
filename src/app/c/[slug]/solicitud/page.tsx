import { notFound } from "next/navigation";

import { OwnerRequestFields } from "@/components/public/owner-request-fields";
import { PublicRequestForm } from "@/components/public/public-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
import { createPublicRequestAction } from "./actions";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string; message?: string; operacion?: string }>;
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
  const initialOperation = query.operacion === "ACTUALIZACION" || query.operacion === "ELIMINACION"
    ? query.operacion
    : "NUEVA";

  return (
    <PublicShell tenantName={tenant.nombre}>
      <div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8">
        <p className="text-sm font-semibold text-[var(--primary)]">Solicitud pública</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Gestiona información del propietario</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">Empieza seleccionando el tipo de solicitud. Antes de enviarla a la administración verificaremos el correo correspondiente.</p>
      </div>
      <Notice message={query.message} type={query.type} />
      <PublicRequestForm action={action}>
        <label aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><span>Empresa</span><input autoComplete="off" name="empresa" tabIndex={-1} /></label>

        <OwnerRequestFields initialOperation={initialOperation} />
      </PublicRequestForm>
    </PublicShell>
  );
}
