import { FileCheck2, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";

import { SubmitButton } from "@/components/forms/submit-button";
import { PublicRequestForm } from "@/components/public/public-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { evidenceTypeLabels, evidenceTypes } from "@/lib/maintenance";
import { getPublicEvidenceTarget } from "@/lib/public-evidence";
import { submitEvidenceAction } from "./actions";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ token?: string; type?: string; message?: string }> };
export default async function PublicEvidencePage({ params, searchParams }: PageProps) {
  const { slug } = await params; const query = await searchParams; if (!query.token) notFound();
  const target = await getPublicEvidenceTarget(slug, query.token); if (!target) notFound();
  return <PublicShell tenantName={target.conjunto_nombre}><div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8"><span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-[var(--primary)]"><FileCheck2 className="size-6" /></span><p className="mt-5 text-sm font-semibold text-[var(--primary)]">{target.plan_codigo}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Registrar evidencia</h1><p className="mt-3 text-sm leading-6 text-[var(--muted)]">{target.elemento_servicio} · Programado para {displayDate(target.fecha_programada)}</p></div><Notice message={query.message} type={query.type} />
    <section className="mb-6 rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><h2 className="font-semibold">Mantenimiento identificado</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2"><Detail label="Actividad programada" value={target.actividad} /><Detail label="Proveedor" value={target.proveedor_nombre} /></dl></section>
    <PublicRequestForm action={submitEvidenceAction.bind(null, slug)}><input name="token" type="hidden" value={query.token} /><section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7"><div className="grid gap-4 sm:grid-cols-2"><label className="space-y-2 text-sm font-medium sm:col-span-2"><span>Actividad realizada</span><textarea className={textareaClass} maxLength={3000} name="actividadRealizada" required /></label><label className="space-y-2 text-sm font-medium"><span>Fecha de ejecución</span><input className={inputClass} name="fechaEjecucion" required type="date" /></label><label className="space-y-2 text-sm font-medium"><span>Tipo de evidencia</span><select className={inputClass} name="tipoEvidencia">{evidenceTypes.map((type) => <option key={type} value={type}>{evidenceTypeLabels[type]}</option>)}</select></label><label className="space-y-2 text-sm font-medium sm:col-span-2"><span>Archivo</span><input accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" className="block w-full rounded-xl border border-[var(--line)] bg-white p-3 text-sm" name="archivo" required type="file" /><span className="block text-xs font-normal text-[var(--muted)]">PDF, JPG, PNG o WebP. Máximo 10 MB.</span></label><label className="space-y-2 text-sm font-medium sm:col-span-2"><span>Observaciones (opcional)</span><textarea className={textareaClass} maxLength={2000} name="observaciones" /></label></div><div className="mt-6"><SubmitButton><ShieldCheck className="size-4" /> Enviar evidencia para revisión</SubmitButton></div></section></PublicRequestForm>
  </PublicShell>;
}
const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)]"; const textareaClass = "min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)]";
function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</dt><dd className="mt-1.5 text-sm font-medium">{value}</dd></div>; }
function displayDate(value: string) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
