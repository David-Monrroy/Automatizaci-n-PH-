import { CalendarDays, FileCheck2, MapPin, Search, ShieldCheck, Wrench } from "lucide-react";

import { SubmitButton } from "@/components/forms/submit-button";
import { PublicRequestForm } from "@/components/public/public-request-form";
import { PublicShell } from "@/components/public/public-shell";
import { Notice } from "@/components/superadmin/notice";
import { getPublicTenant } from "@/db/public-context";
import { dateInBogota, evidenceResultLabels, evidenceResults, maintenanceStatusLabels, maintenanceStatusStyles } from "@/lib/maintenance";
import { providerDocumentTypes } from "@/lib/providers";
import { getPublicEvidenceOptions, getPublicEvidenceTarget, type PublicEvidenceTarget } from "@/lib/public-evidence";
import { identifyEvidenceProviderAction, submitEvidenceAction } from "./actions";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ token?: string; acceso?: string; type?: string; message?: string }> };

export default async function PublicEvidencePage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const tenant = await getPublicTenant(slug);
  const directTarget = query.token ? await getPublicEvidenceTarget(slug, query.token) : null;
  const portal = !query.token && query.acceso ? await getPublicEvidenceOptions(slug, query.acceso) : null;
  const options = directTarget ? [directTarget] : portal?.options ?? [];
  const invalidSession = Boolean((query.token && !directTarget) || (query.acceso && !portal));

  return <PublicShell tenantName={tenant.nombre}>
    <div className="mb-7 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_70px_rgba(17,66,70,0.09)] backdrop-blur sm:p-8">
      <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-[var(--primary)]"><FileCheck2 className="size-6" /></span>
      <p className="mt-5 text-sm font-semibold text-[var(--primary)]">Evidencias de mantenimiento</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Registrar trabajo realizado</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">Identifica al proveedor, selecciona el mantenimiento ejecutado y adjunta la información que revisará la administración.</p>
    </div>
    <Notice message={invalidSession ? "El acceso venció o el mantenimiento ya recibió una evidencia. Identifica nuevamente al proveedor." : query.message} type={invalidSession ? "error" : query.type} />

    {!directTarget && !portal ? <ProviderIdentification action={identifyEvidenceProviderAction.bind(null, slug)} /> : null}
    {portal && !options.length ? <EmptyResults slug={slug} /> : null}
    {options.length ? <EvidenceForm access={query.acceso} direct={Boolean(directTarget)} options={options} slug={slug} token={query.token} /> : null}
  </PublicShell>;
}

function ProviderIdentification({ action }: { action: (formData: FormData) => void | Promise<void> }) {
  return <PublicRequestForm action={action}><section className="rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-7">
    <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700"><Search className="size-5" /></span><div><h2 className="text-lg font-semibold">1. Identifica al proveedor</h2><p className="mt-1 text-sm leading-6 text-[var(--muted)]">Usa el mismo documento o NIT registrado por la administración.</p></div></div>
    <div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="space-y-2 text-sm font-medium"><span>Tipo de documento</span><select className={inputClass} name="tipoDocumento" required defaultValue="NIT">{providerDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label><label className="space-y-2 text-sm font-medium"><span>Número de documento o NIT</span><input autoComplete="off" className={inputClass} maxLength={40} minLength={3} name="numeroDocumento" required /></label></div>
    <div className="mt-6"><SubmitButton><Search className="size-4" /> Buscar mantenimientos</SubmitButton></div>
  </section></PublicRequestForm>;
}

function EvidenceForm({ slug, token, access, options, direct }: { slug: string; token?: string; access?: string; options: PublicEvidenceTarget[]; direct: boolean }) {
  const providerName = options[0]?.proveedor_nombre ?? "Proveedor verificado";
  return <PublicRequestForm action={submitEvidenceAction.bind(null, slug)}>
    {token ? <input name="token" type="hidden" value={token} /> : null}
    {access ? <input name="acceso" type="hidden" value={access} /> : null}
    <section className="rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">Proveedor verificado</p><h2 className="mt-1 text-xl font-semibold">{providerName}</h2></div>{!direct ? <a className="text-sm font-semibold text-[var(--primary)]" href={`/c/${slug}/evidencias`}>Cambiar proveedor</a> : null}</div>
      <div className="mt-6"><h3 className="font-semibold">{direct ? "Mantenimiento identificado" : "2. Selecciona el trabajo realizado"}</h3><p className="mt-1 text-sm text-[var(--muted)]">{direct ? "Este enlace ya está asociado con la ejecución correcta." : `${options.length} ${options.length === 1 ? "mantenimiento disponible" : "mantenimientos disponibles"}.`}</p></div>
      <div className="mt-4 grid gap-3">{options.map((option, index) => <label className="group cursor-pointer rounded-2xl border border-[var(--line)] p-4 transition has-[:checked]:border-teal-500 has-[:checked]:bg-teal-50/70 has-[:checked]:ring-2 has-[:checked]:ring-teal-100" key={option.ejecucion_id}><div className="flex items-start gap-3">{direct ? <input name="ejecucionId" type="hidden" value={option.ejecucion_id} /> : <input className="mt-1 size-4 accent-[var(--primary)]" defaultChecked={options.length === 1 || index === 0} name="ejecucionId" required type="radio" value={option.ejecucion_id} />}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-950">{option.elemento_servicio}</p><span className={`rounded-full border px-2.5 py-1 text-xs font-bold shadow-sm ${maintenanceStatusStyles[option.estado]}`}>{maintenanceStatusLabels[option.estado]}</span></div><p className="mt-1 text-xs font-medium text-[var(--primary)]">{option.plan_codigo}</p><p className="mt-3 text-sm leading-6 text-slate-700">{option.actividad}</p><div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--muted)]"><span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" /> {displayDate(option.fecha_programada)}</span><span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" /> {option.ubicacion || "Ubicación no registrada"}</span></div></div></div></label>)}</div>
    </section>

    <section className="rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-7"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]"><Wrench className="size-5" /></span><div><h2 className="text-lg font-semibold">{direct ? "1" : "3"}. Describe la ejecución</h2><p className="mt-1 text-sm text-[var(--muted)]">Registra quién realizó el trabajo y cuál fue el resultado.</p></div></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2"><Field label="Nombre del técnico" name="tecnicoNombre" maxLength={180} required /><Field label="Documento del técnico (opcional)" name="tecnicoDocumento" maxLength={40} /><Field defaultValue={dateInBogota()} label="Fecha de ejecución" name="fechaEjecucion" required type="date" /><label className="space-y-2 text-sm font-medium"><span>Resultado</span><select className={inputClass} name="resultado" required>{evidenceResults.map((result) => <option key={result} value={result}>{evidenceResultLabels[result]}</option>)}</select></label><Field label="Hora de inicio (opcional)" name="horaInicio" type="time" /><Field label="Hora de finalización (opcional)" name="horaFin" type="time" /><label className="space-y-2 text-sm font-medium sm:col-span-2"><span>Trabajo realizado</span><textarea className={textareaClass} maxLength={3000} minLength={5} name="actividadRealizada" required /></label><TextArea label="Hallazgos (opcional)" name="hallazgos" /><TextArea label="Materiales o repuestos utilizados (opcional)" name="materiales" /><TextArea label="Recomendaciones (opcional)" name="recomendaciones" /><TextArea label="Observaciones adicionales (opcional)" name="observaciones" /></div>
    </section>

    <section className="rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-7"><h2 className="text-lg font-semibold">{direct ? "2" : "4"}. Adjunta las evidencias</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Puedes cargar hasta 8 archivos en total. Cada archivo admite máximo 10 MB y el envío completo 25 MB.</p><div className="mt-5 grid gap-4 sm:grid-cols-3"><FileInput label="Fotos antes (opcional)" name="fotosAntes" /><FileInput label="Fotos después (opcional)" name="fotosDespues" /><FileInput acceptPdf label="Informe, acta o certificado (opcional)" name="soportes" /></div><p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Debes adjuntar al menos un archivo en cualquiera de las tres categorías.</p><div className="mt-6"><SubmitButton><ShieldCheck className="size-4" /> Enviar evidencia para revisión</SubmitButton></div></section>
  </PublicRequestForm>;
}

function EmptyResults({ slug }: { slug: string }) { return <section className="rounded-3xl border border-[var(--line)] bg-white p-8 text-center"><FileCheck2 className="mx-auto size-10 text-slate-300" /><h2 className="mt-4 text-xl font-semibold">No hay mantenimientos disponibles</h2><p className="mt-2 text-sm text-[var(--muted)]">Los trabajos pueden estar finalizados, cancelados o tener una evidencia pendiente de revisión.</p><a className="mt-6 inline-flex rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-semibold text-[var(--primary)]" href={`/c/${slug}/evidencias`}>Consultar otro proveedor</a></section>; }
function Field({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) { return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className={inputClass} name={name} {...props} /></label>; }
function TextArea({ label, name }: { label: string; name: string }) { return <label className="space-y-2 text-sm font-medium"><span>{label}</span><textarea className={textareaClass} maxLength={3000} name={name} /></label>; }
function FileInput({ label, name, acceptPdf = false }: { label: string; name: string; acceptPdf?: boolean }) { const accept = acceptPdf ? ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" : ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"; return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input accept={accept} className="block w-full rounded-xl border border-[var(--line)] bg-slate-50 p-3 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold" multiple name={name} type="file" /></label>; }
const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
const textareaClass = "min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
function displayDate(value: string) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
