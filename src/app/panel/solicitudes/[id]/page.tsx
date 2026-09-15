import { eq } from "drizzle-orm";
import { ArrowLeft, CalendarDays, ClipboardList, Mail, Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AppShell } from "@/components/layout/app-shell";
import { withActorContext } from "@/db/context";
import { propietarios, solicitudes } from "@/db/schema";
import {
  REQUEST_INFORMATION_LABELS,
  REQUEST_OPERATION_LABELS,
  REQUEST_STATUS_LABELS,
  requestStatusClass,
} from "@/lib/request-labels";
import { requireTenantAdmin } from "@/lib/tenant";

type PageProps = { params: Promise<{ id: string }> };

export default async function SolicitudDetailPage({ params }: PageProps) {
  const actor = await requireTenantAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const data = await withActorContext(actor, async (transaction) => {
    const [request] = await transaction.select().from(solicitudes).where(eq(solicitudes.id, id)).limit(1);
    if (!request) return { request: null, owner: null };

    const [owner] = request.tipoInformacion === "PROPIETARIO" && request.registroObjetivoId
      ? await transaction.select().from(propietarios).where(eq(propietarios.id, request.registroObjetivoId)).limit(1)
      : [];
    return { request, owner: owner ?? null };
  });

  if (!data.request) notFound();
  const request = data.request;

  return (
    <AppShell active="Solicitudes" actor={actor}>
      <div className="mx-auto w-full max-w-5xl min-w-0">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]" href="/panel/solicitudes"><ArrowLeft className="size-4" /> Volver a solicitudes</Link>

        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--primary)]">{request.codigo}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">Detalle de solicitud</h1>
            <p className="mt-2 text-[var(--muted)]">{REQUEST_OPERATION_LABELS[request.operacion]} · {REQUEST_INFORMATION_LABELS[request.tipoInformacion]}</p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${requestStatusClass(request.estado)}`}>{REQUEST_STATUS_LABELS[request.estado]}</span>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <h2 className="font-semibold">Información enviada</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Detail label="Tipo de solicitud" value={REQUEST_OPERATION_LABELS[request.operacion]} />
                <Detail label="Tipo de información" value={REQUEST_INFORMATION_LABELS[request.tipoInformacion]} />
                <Detail label="Apartamento o área" value={request.referencia || "No especificado"} />
                <Detail label="Correo verificado" value={request.correoVerificadoAt ? formatDate(request.correoVerificadoAt) : "Pendiente"} />
              </div>
              <div className="mt-5 border-t border-[var(--line)] pt-5">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Detalle</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{request.detalle || "Sin detalle adicional."}</p>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <h2 className="font-semibold">Datos propuestos</h2>
              <div className="mt-5 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
                {Object.entries(request.datosPropuestos).length ? Object.entries(request.datosPropuestos).map(([key, value]) => (
                  <div className="grid gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]" key={key}>
                    <p className="text-sm font-medium text-[var(--muted)]">{fieldLabel(key)}</p>
                    <p className="whitespace-pre-wrap break-words text-sm">{formatValue(value)}</p>
                  </div>
                )) : <p className="px-4 py-6 text-sm text-[var(--muted)]">La solicitud no contiene datos estructurados.</p>}
              </div>
            </section>

            {data.owner ? (
              <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
                <h2 className="font-semibold">Propietario relacionado actualmente</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Detail label="Nombre" value={data.owner.nombre} />
                  <Detail label="Documento" value={`${data.owner.tipoDocumento} ${data.owner.numeroDocumento}`} />
                  <Detail label="Correo" value={data.owner.correo || "No registrado"} />
                  <Detail label="Teléfono" value={data.owner.telefono || "No registrado"} />
                  <Detail label="Estado" value={data.owner.activo ? "Activo" : "Inactivo"} />
                </div>
                <Link className="mt-5 inline-flex rounded-xl border border-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary)] hover:bg-teal-50" href={`/panel/propietarios/${data.owner.id}`}>Abrir propietario</Link>
              </section>
            ) : null}
          </div>

          <aside className="space-y-6">
            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <div className="flex items-center gap-2"><UserRound className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Solicitante</h2></div>
              <p className="mt-4 text-sm font-semibold">{request.solicitanteNombre}</p>
              <p className="mt-3 flex items-center gap-2 break-all text-sm text-[var(--muted)]"><Mail className="size-4 shrink-0" /> {request.solicitanteCorreo}</p>
              <p className="mt-3 flex items-center gap-2 text-sm text-[var(--muted)]"><Phone className="size-4 shrink-0" /> {request.solicitanteTelefono || "Sin teléfono"}</p>
            </section>

            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <div className="flex items-center gap-2"><CalendarDays className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Seguimiento</h2></div>
              <Detail label="Recibida" value={formatDate(request.createdAt)} />
              <div className="mt-4"><Detail label="Última actualización" value={formatDate(request.updatedAt)} /></div>
              {request.revisadoAt ? <div className="mt-4"><Detail label="Revisada" value={formatDate(request.revisadoAt)} /></div> : null}
            </section>

            <section className="rounded-2xl border border-[var(--line)] bg-white p-5">
              <div className="flex items-center gap-2"><ClipboardList className="size-5 text-[var(--primary)]" /><h2 className="font-semibold">Observaciones administrativas</h2></div>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{request.observacionesAdministrador || "Sin observaciones registradas."}</p>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">{label}</p><p className="mt-1.5 text-sm font-medium">{value}</p></div>;
}

function fieldLabel(value: string) {
  return value.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "No especificado";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value)) return value.map((item) => formatValue(item)).join(" · ");
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeStyle: "short" }).format(value);
}
