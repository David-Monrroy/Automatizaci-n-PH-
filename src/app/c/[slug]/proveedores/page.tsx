import { BriefcaseBusiness, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";

import { SubmitButton } from "@/components/forms/submit-button";
import { PublicRequestForm } from "@/components/public/public-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
import { providerDocumentTypes } from "@/lib/providers";
import { startProviderRequestAction } from "./actions";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ type?: string; message?: string; operacion?: string }> };

export default async function PublicProvidersPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  let tenant;
  try { tenant = await getPublicTenant(slug); } catch (error) { if (error instanceof PublicTenantNotFoundError) notFound(); throw error; }
  const initialOperation = query.operacion === "ACTUALIZACION" || query.operacion === "ELIMINACION" ? query.operacion : "NUEVA";
  return (
    <PublicShell tenantName={tenant.nombre}>
      <div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8">
        <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-[var(--primary)]"><BriefcaseBusiness className="size-6" /></span>
        <p className="mt-5 text-sm font-semibold text-[var(--primary)]">Solicitud pública</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Proveedores</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">Registra un proveedor o solicita la actualización o inactivación de un registro existente.</p>
      </div>
      <Notice message={query.message} type={query.type} />
      <PublicRequestForm action={startProviderRequestAction.bind(null, slug)}>
        <label aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><span>Empresa</span><input autoComplete="off" name="empresa" tabIndex={-1} /></label>
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="text-lg font-semibold">Tipo de solicitud</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">{[["NUEVA", "Nuevo proveedor"], ["ACTUALIZACION", "Actualizar proveedor"], ["ELIMINACION", "Inactivar proveedor"]].map(([value, label]) => <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--line)] p-4 text-sm font-medium has-[:checked]:border-teal-500 has-[:checked]:bg-teal-50" key={value}><input defaultChecked={initialOperation === value} name="operacion" type="radio" value={value} />{label}</label>)}</div>
        </section>
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="text-lg font-semibold">Identifica al proveedor</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">Para actualizar o inactivar, usa exactamente el documento registrado. En un registro nuevo, el correo recibirá el código de verificación.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium"><span>Tipo de documento o NIT</span><select className={inputClass} defaultValue="NIT" name="tipoDocumento">{providerDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
            <label className="space-y-2 text-sm font-medium"><span>Número de documento o NIT</span><input className={inputClass} maxLength={40} name="numeroDocumento" required /></label>
            <label className="space-y-2 text-sm font-medium sm:col-span-2"><span>Correo para un proveedor nuevo</span><input className={inputClass} maxLength={320} name="correo" placeholder="Solo se usa al crear un registro nuevo" type="email" /></label>
          </div>
        </section>
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
          <label className="flex items-start gap-3 text-sm leading-6"><input className="mt-1 size-4 accent-[var(--primary)]" name="consentimiento" required type="checkbox" /><span>Confirmo que estoy autorizado para enviar esta solicitud y que la información es correcta.</span></label>
          <div className="mt-5"><SubmitButton><ShieldCheck className="size-4" /> Verificar correo y continuar</SubmitButton></div>
        </section>
      </PublicRequestForm>
    </PublicShell>
  );
}

const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
