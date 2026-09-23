import { asc, eq } from "drizzle-orm";
import { ArrowLeft, Clock3, Download, FileCheck2, MapPin, UserRound, Wrench } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AppShell } from "@/components/layout/app-shell";
import { RequestDecisionPanel } from "@/components/requests/request-decision-panel";
import { Notice } from "@/components/superadmin/notice";
import { authDb } from "@/db";
import { withActorContext } from "@/db/context";
import { evidenciaArchivos, evidenciasMantenimiento, mantenimientoEjecuciones, planesMantenimiento, proveedores, users } from "@/db/schema";
import { evidenceResultLabels, evidenceStatusLabels, maintenanceStatusLabels } from "@/lib/maintenance";
import { requireTenantAdmin } from "@/lib/tenant";
import { approveEvidenceAction, rejectEvidenceAction } from "../actions";

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string; message?: string }> };

export default async function EvidenceDetailPage({ params, searchParams }: PageProps) {
  const actor = await requireTenantAdmin();
  const { id } = await params;
  const notice = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const data = await withActorContext(actor, async (transaction) => {
    const [record] = await transaction.select({ evidence: evidenciasMantenimiento, execution: mantenimientoEjecuciones, plan: planesMantenimiento, provider: proveedores }).from(evidenciasMantenimiento).innerJoin(mantenimientoEjecuciones, eq(mantenimientoEjecuciones.id, evidenciasMantenimiento.ejecucionId)).innerJoin(planesMantenimiento, eq(planesMantenimiento.id, mantenimientoEjecuciones.planId)).leftJoin(proveedores, eq(proveedores.id, planesMantenimiento.proveedorId)).where(eq(evidenciasMantenimiento.id, id)).limit(1);
    if (!record) return null;
    const files = await transaction.select().from(evidenciaArchivos).where(eq(evidenciaArchivos.evidenciaId, id)).orderBy(asc(evidenciaArchivos.categoria), asc(evidenciaArchivos.createdAt));
    return { ...record, files };
  });
  if (!data) notFound();
  const { evidence, execution, plan, provider } = data;
  const [reviewer] = evidence.revisadoPor ? await authDb.select({ name: users.name }).from(users).where(eq(users.id, evidence.revisadoPor)).limit(1) : [];
  const files = data.files.length ? data.files : [{ id: "legacy", categoria: "SOPORTE", nombreArchivo: evidence.nombreArchivo, tamanoBytes: evidence.tamanoBytes, mimeType: evidence.mimeType }];

  return <AppShell active="Evidencias" actor={actor}><div className="mx-auto w-full max-w-6xl min-w-0">
    <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href="/panel/evidencias"><ArrowLeft className="size-4" /> Volver a evidencias</Link>
    <div className="mt-5"><Notice message={notice.message} type={notice.type} /></div>
    <header className="mt-3"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold text-[var(--primary)]">{evidence.codigo}</p><EvidenceBadge value={evidence.estado} /></div><h1 className="mt-2 text-3xl font-semibold tracking-tight">{plan.elementoServicio}</h1><p className="mt-2 text-[var(--muted)]">{plan.codigo} · Evidencia enviada el {formatDateTime(evidence.createdAt)}</p></header>

    <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_310px]"><main className="space-y-6">
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><SectionTitle icon={<Wrench className="size-5" />} title="Trabajo programado" /><dl className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Actividad programada" value={plan.actividad} /><Detail label="Fecha programada" value={displayDate(execution.fechaProgramada)} /><Detail label="Ubicación" value={plan.ubicacion ?? "Sin registrar"} /><Detail label="Proveedor" value={provider?.nombre ?? "Sin asignar"} /><Detail label="Responsable interno" value={plan.responsableInterno} /><Detail label="Estado actual" value={maintenanceStatusLabels[execution.estado]} /></dl><Link className="mt-5 inline-flex text-sm font-semibold text-[var(--primary)]" href={`/panel/mantenimientos/${execution.id}`}>Abrir mantenimiento</Link></section>

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><SectionTitle icon={<FileCheck2 className="size-5" />} title="Trabajo reportado" /><dl className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Resultado" value={evidence.resultado ? evidenceResultLabels[evidence.resultado as keyof typeof evidenceResultLabels] : "No informado"} /><Detail label="Fecha ejecutada" value={displayDate(evidence.fechaEjecucion)} /><Detail label="Actividad realizada" value={evidence.actividadRealizada} /><Detail label="Horario" value={timeRange(evidence.horaInicio, evidence.horaFin)} /><Detail label="Hallazgos" value={evidence.hallazgos ?? "Sin hallazgos informados"} /><Detail label="Materiales o repuestos" value={evidence.materiales ?? "Sin información"} /><Detail label="Recomendaciones" value={evidence.recomendaciones ?? "Sin recomendaciones"} /><Detail label="Observaciones" value={evidence.observaciones ?? "Sin observaciones"} /></dl></section>

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><SectionTitle icon={<UserRound className="size-5" />} title="Responsable de la ejecución" /><dl className="mt-5 grid gap-5 sm:grid-cols-2"><Detail label="Técnico" value={evidence.tecnicoNombre ?? "No informado"} /><Detail label="Documento" value={evidence.tecnicoDocumento ?? "No informado"} /><Detail label="Proveedor" value={provider?.nombre ?? "Sin asignar"} /><Detail label="Documento del proveedor" value={provider?.numeroDocumento ? `${provider.tipoDocumento ?? ""} ${provider.numeroDocumento}`.trim() : "No registrado"} /></dl></section>

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6"><SectionTitle icon={<Download className="size-5" />} title={`Archivos adjuntos (${files.length})`} /><div className="mt-5 grid gap-3 sm:grid-cols-2">{files.map((file) => <a className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-4 transition hover:border-teal-300 hover:bg-teal-50" href={file.id === "legacy" ? `/api/evidencias/${evidence.id}/archivo` : `/api/evidencias/${evidence.id}/archivos/${file.id}`} key={file.id} target="_blank"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--primary)]">{fileCategory(file.categoria)}</p><p className="mt-1 truncate text-sm font-medium">{file.nombreArchivo}</p><p className="mt-1 text-xs text-[var(--muted)]">{formatBytes(file.tamanoBytes)}</p></div><Download className="size-4 shrink-0 text-[var(--primary)]" /></a>)}</div></section>
    </main>

    <aside className="space-y-5">{evidence.estado === "PENDIENTE" ? <RequestDecisionPanel approveAction={approveEvidenceAction.bind(null, evidence.id)} kind="evidence" rejectAction={rejectEvidenceAction.bind(null, evidence.id)} /> : <section className={`rounded-2xl border p-5 ${evidence.estado === "APROBADA" ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}><h2 className="font-semibold">Evidencia {evidence.estado === "APROBADA" ? "aprobada" : "rechazada"}</h2><p className="mt-3 text-sm">{reviewer?.name ?? "Administrador"}</p>{evidence.revisadoAt ? <p className="mt-1 text-xs">{formatDateTime(evidence.revisadoAt)}</p> : null}{evidence.motivoRevision ? <p className="mt-4 border-t border-current/15 pt-4 text-sm">{evidence.motivoRevision}</p> : null}</section>}
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><div className="flex items-center gap-2"><Clock3 className="size-4 text-[var(--primary)]" /><h2 className="font-semibold">Trazabilidad</h2></div><p className="mt-3 text-sm text-[var(--muted)]">Esta evidencia se conserva como una versión independiente. Si se rechaza, el proveedor podrá enviar una corrección sin borrar este registro.</p></section>
      {plan.ubicacion ? <section className="rounded-2xl border border-[var(--line)] bg-white p-5"><div className="flex items-center gap-2"><MapPin className="size-4 text-[var(--primary)]" /><h2 className="font-semibold">Ubicación</h2></div><p className="mt-3 text-sm">{plan.ubicacion}</p></section> : null}
    </aside></div>
  </div></AppShell>;
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) { return <div className="flex items-center gap-2 text-[var(--primary)]">{icon}<h2 className="font-semibold text-slate-950">{title}</h2></div>; }
function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</dt><dd className="mt-1.5 whitespace-pre-wrap text-sm font-medium">{value}</dd></div>; }
function EvidenceBadge({ value }: { value: keyof typeof evidenceStatusLabels }) { const color = value === "APROBADA" ? "bg-emerald-50 text-emerald-700" : value === "RECHAZADA" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"; return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>{evidenceStatusLabels[value]}</span>; }
function fileCategory(value: string) { return value === "ANTES" ? "Antes" : value === "DESPUES" ? "Después" : "Informe o soporte"; }
function timeRange(start: string | null, end: string | null) { if (!start && !end) return "No informado"; return `${start?.slice(0, 5) ?? "Sin inicio"} – ${end?.slice(0, 5) ?? "Sin finalización"}`; }
function displayDate(value: string) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
function formatDateTime(value: Date) { return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(value); }
function formatBytes(value: number) { return value < 1024 * 1024 ? `${Math.ceil(value / 1024)} KB` : `${(value / 1024 / 1024).toFixed(1)} MB`; }
