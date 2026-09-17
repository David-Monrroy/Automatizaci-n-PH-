import { notFound } from "next/navigation";

import { OperatorRequestCompletionForm } from "@/components/public/operator-request-completion-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicOperatorCompletionData } from "@/lib/public-operator-request-data";
import { completeOperatorRequestAction } from "../actions";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ id?: string; token?: string; type?: string; message?: string }> };

export default async function CompleteOperatorRequestPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  if (!query.id || !query.token) notFound();
  const data = await getPublicOperatorCompletionData(slug, query.id, query.token);
  if (!data) notFound();
  return (
    <PublicShell tenantName={data.tenant.nombre}>
      <div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8">
        <p className="text-sm font-semibold text-[var(--primary)]">{data.request.codigo}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Completa la solicitud</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">Propietario verificado: <strong>{data.owner.nombre}</strong>. La administración solo recibirá la solicitud cuando termines este formulario.</p>
      </div>
      <Notice message={query.message} type={query.type} />
      <OperatorRequestCompletionForm action={completeOperatorRequestAction.bind(null, slug)} managements={data.managements} operation={data.request.operacion} requestId={data.request.id} token={query.token} units={data.units} />
    </PublicShell>
  );
}
