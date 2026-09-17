import { ShieldCheck, UserRoundCog } from "lucide-react";
import { notFound } from "next/navigation";

import { SubmitButton } from "@/components/forms/submit-button";
import { PublicRequestForm } from "@/components/public/public-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
import { operatorDocumentTypes } from "@/lib/tourist-operators";
import { startOperatorRequestAction } from "./actions";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ type?: string; message?: string; operacion?: string }> };

export default async function PublicOperatorsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  let tenant;
  try { tenant = await getPublicTenant(slug); } catch (error) { if (error instanceof PublicTenantNotFoundError) notFound(); throw error; }
  const initialOperation = query.operacion === "ACTUALIZACION" || query.operacion === "ELIMINACION" ? query.operacion : "NUEVA";
  return (
    <PublicShell tenantName={tenant.nombre}>
      <div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8">
        <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-[var(--primary)]"><UserRoundCog className="size-6" /></span>
        <p className="mt-5 text-sm font-semibold text-[var(--primary)]">Solicitud pública</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Operadores turísticos</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">Verificaremos al propietario mediante su correo registrado antes de mostrar apartamentos o gestiones existentes.</p>
      </div>
      <Notice message={query.message} type={query.type} />
      <PublicRequestForm action={startOperatorRequestAction.bind(null, slug)}>
        <label aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden"><span>Empresa</span><input autoComplete="off" name="empresa" tabIndex={-1} /></label>
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="text-lg font-semibold">Tipo de solicitud</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">{[["NUEVA", "Nueva gestión"], ["ACTUALIZACION", "Actualizar gestión"], ["ELIMINACION", "Inactivar gestión"]].map(([value, label]) => <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--line)] p-4 text-sm font-medium has-[:checked]:border-teal-500 has-[:checked]:bg-teal-50" key={value}><input defaultChecked={initialOperation === value} name="operacion" type="radio" value={value} />{label}</label>)}</div>
        </section>
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="text-lg font-semibold">Verifica al propietario responsable</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">Escribe exactamente el documento registrado en la administración.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium"><span>Tipo de documento</span><select className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3" name="tipoDocumento">{operatorDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
            <label className="space-y-2 text-sm font-medium"><span>Número de documento</span><input className="h-11 w-full rounded-xl border border-[var(--line)] px-3 outline-none focus:border-[var(--primary)]" maxLength={40} name="numeroDocumento" required /></label>
          </div>
          <label className="mt-5 flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm leading-6"><input className="mt-1 size-4 accent-[var(--primary)]" name="consentimiento" required type="checkbox" /><span>Confirmo que soy el propietario o una persona autorizada para realizar esta solicitud.</span></label>
          <div className="mt-5 flex items-center gap-3"><SubmitButton>Verificar y continuar</SubmitButton><span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)]"><ShieldCheck className="size-3.5" /> Código por correo</span></div>
        </section>
      </PublicRequestForm>
    </PublicShell>
  );
}
