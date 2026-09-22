import { CheckCircle2 } from "lucide-react";
import { PublicShell } from "@/components/public/public-shell";
import { getPublicTenant } from "@/db/public-context";
type PageProps = { params: Promise<{ slug: string }> };
export default async function EvidenceConfirmationPage({ params }: PageProps) { const { slug } = await params; const tenant = await getPublicTenant(slug); return <PublicShell tenantName={tenant.nombre}><div className="mx-auto max-w-lg rounded-3xl border border-[var(--line)] bg-white p-8 text-center shadow-[0_24px_80px_rgba(17,66,70,0.10)] sm:p-12"><span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 className="size-8" /></span><h1 className="mt-6 text-3xl font-semibold tracking-tight">Evidencia recibida</h1><p className="mt-4 text-sm leading-6 text-[var(--muted)]">La administración revisará el archivo y confirmará si el mantenimiento puede finalizarse.</p></div></PublicShell>; }
