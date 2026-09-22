import { notFound } from "next/navigation";

import { ProviderRequestCompletionForm } from "@/components/public/provider-request-completion-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicProviderCompletionData } from "@/lib/public-provider-request-data";
import { completeProviderRequestAction } from "../actions";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string; token?: string; type?: string; message?: string }> };
export default async function CompleteProviderRequestPage({ params, searchParams }: PageProps) {
  const { slug } = await params; const query = await searchParams; if (!query.id || !query.token) notFound();
  const data = await getPublicProviderCompletionData(slug, query.id, query.token); if (!data) notFound();
  const identification = data.request.datosPropuestos.identificacion;
  const identificationRecord = identification && typeof identification === "object" && !Array.isArray(identification) ? identification as Record<string, unknown> : null;
  const initialDocument = identificationRecord
    ? { type: typeof identificationRecord.tipoDocumento === "string" ? identificationRecord.tipoDocumento : "NIT", number: typeof identificationRecord.numeroDocumento === "string" ? identificationRecord.numeroDocumento : "" }
    : null;
  return <PublicShell tenantName={data.tenant.nombre}><div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8"><p className="text-sm font-semibold text-[var(--primary)]">{data.request.codigo}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Completa la solicitud</h1><p className="mt-3 text-sm leading-6 text-[var(--muted)]">Correo verificado. La administración solo recibirá la solicitud cuando envíes este formulario completo.</p></div><Notice message={query.message} type={query.type} /><ProviderRequestCompletionForm action={completeProviderRequestAction.bind(null, slug)} initialDocument={initialDocument} operation={data.request.operacion} provider={data.provider} requestId={data.request.id} token={query.token} verifiedEmail={data.request.solicitanteCorreo} /></PublicShell>;
}
