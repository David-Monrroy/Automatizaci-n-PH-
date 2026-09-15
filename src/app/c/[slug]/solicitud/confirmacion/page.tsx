import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PublicShell } from "@/components/public/public-shell";
import { getPublicTenant, PublicTenantNotFoundError } from "@/db/public-context";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ codigo?: string }>;
};

export default async function RequestConfirmationPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { codigo } = await searchParams;
  if (!codigo) notFound();

  let tenant;
  try {
    tenant = await getPublicTenant(slug);
  } catch (error) {
    if (error instanceof PublicTenantNotFoundError) notFound();
    throw error;
  }

  return (
    <PublicShell tenantName={tenant.nombre}>
      <div className="mx-auto max-w-lg rounded-3xl border border-[var(--line)] bg-white p-8 text-center shadow-[0_24px_80px_rgba(17,66,70,0.10)] sm:p-12">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 className="size-8" /></span>
        <p className="mt-6 text-sm font-semibold text-[var(--primary)]">{codigo}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Solicitud recibida</h1>
        <p className="mt-4 text-sm leading-6 text-[var(--muted)]">Tu correo fue verificado y la solicitud ya se encuentra pendiente de revisión por la administración.</p>
        <Link className="mt-7 inline-flex rounded-xl border border-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/c/${slug}/solicitud`}>Enviar otra solicitud</Link>
      </div>
    </PublicShell>
  );
}
