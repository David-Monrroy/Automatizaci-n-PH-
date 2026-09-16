import { KeyRound, MailCheck } from "lucide-react";
import { notFound } from "next/navigation";

import { SubmitButton } from "@/components/forms/submit-button";
import { PublicRequestForm } from "@/components/public/public-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";
import { verifyPublicRequestAction } from "../actions";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    id?: string;
    correo?: string;
    solicitud?: string;
    codigoLocal?: string;
    type?: string;
    message?: string;
  }>;
};

export default async function VerifyRequestPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  if (!query.id || !query.solicitud) notFound();

  let tenant;
  try {
    tenant = await getPublicTenant(slug);
  } catch (error) {
    if (error instanceof PublicTenantNotFoundError) notFound();
    throw error;
  }
  const action = verifyPublicRequestAction.bind(null, slug);

  return (
    <PublicShell tenantName={tenant.nombre}>
      <div className="mx-auto max-w-lg rounded-3xl border border-[var(--line)] bg-white p-7 shadow-[0_24px_80px_rgba(17,66,70,0.10)] sm:p-10">
        <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-[var(--primary)]"><MailCheck className="size-6" /></span>
        <p className="mt-6 text-sm font-semibold text-[var(--primary)]">{query.solicitud}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Verifica tu correo</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">Enviamos un código de seis dígitos a <strong>{query.correo || "tu correo"}</strong>. El código vence en 10 minutos.</p>

        {query.codigoLocal ? (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p className="font-semibold">Prueba local</p>
            <p className="mt-1">Código: <span className="font-mono text-lg font-bold tracking-[0.18em]">{query.codigoLocal}</span></p>
          </div>
        ) : null}
        <div className="mt-5"><Notice message={query.message} type={query.type} /></div>

        <div className="mt-6">
          <PublicRequestForm action={action}>
            <input name="solicitudId" type="hidden" value={query.id} />
            <input name="correo" type="hidden" value={query.correo ?? ""} />
            <input name="solicitud" type="hidden" value={query.solicitud} />
            <label className="block space-y-2 text-sm font-medium"><span>Código de verificación</span><div className="flex h-14 items-center gap-3 rounded-xl border border-[var(--line)] px-4 focus-within:border-[var(--primary)] focus-within:ring-3 focus-within:ring-teal-100"><KeyRound className="size-4 text-[var(--muted)]" /><input autoComplete="one-time-code" className="min-w-0 flex-1 bg-transparent font-mono text-xl tracking-[0.25em] outline-none" inputMode="numeric" maxLength={6} name="codigo" pattern="[0-9]{6}" placeholder="000000" required /></div></label>
            <SubmitButton>Confirmar solicitud</SubmitButton>
          </PublicRequestForm>
        </div>
      </div>
    </PublicShell>
  );
}
