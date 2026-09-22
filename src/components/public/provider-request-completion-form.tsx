"use client";

import { useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import { providerDocumentTypes, providerFrequencies, providerFrequencyLabels } from "@/lib/providers";

type ExistingProvider = {
  id: string;
  tipoDocumento: (typeof providerDocumentTypes)[number] | null;
  numeroDocumento: string | null;
  nombre: string;
  servicio: string;
  nombreContacto: string | null;
  cargoContacto: string | null;
  correo: string | null;
  telefono: string | null;
  frecuencia: string | null;
  requiereContrato: boolean;
  fechaInicioContrato: string | null;
  fechaFinContrato: string | null;
  observaciones: string | null;
};

export function ProviderRequestCompletionForm({
  action,
  requestId,
  token,
  operation,
  provider,
  initialDocument,
  verifiedEmail,
}: {
  action: (formData: FormData) => void | Promise<void>;
  requestId: string;
  token: string;
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION";
  provider: ExistingProvider | null;
  initialDocument: { type: string; number: string } | null;
  verifiedEmail: string;
}) {
  const [requiresContract, setRequiresContract] = useState(provider?.requiereContrato ?? false);

  return (
    <form action={action} className="space-y-6">
      <input name="solicitudId" type="hidden" value={requestId} />
      <input name="token" type="hidden" value={token} />

      {operation === "ELIMINACION" && provider ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">Proveedor seleccionado</p>
          <h2 className="mt-2 text-xl font-semibold text-amber-950">{provider.nombre}</h2>
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
            <Detail label="Documento" value={`${provider.tipoDocumento} ${provider.numeroDocumento}`} />
            <Detail label="Servicio" value={provider.servicio} />
            <Detail label="Correo" value={provider.correo || "Sin registrar"} />
            <Detail label="Teléfono" value={provider.telefono || "Sin registrar"} />
          </dl>
        </section>
      ) : (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">Información del proveedor</p>
          <h2 className="mt-2 text-lg font-semibold">{operation === "NUEVA" ? "Completa el registro" : "Actualiza los datos"}</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium"><span>Tipo de documento o NIT</span><select className={inputClass} defaultValue={provider?.tipoDocumento ?? initialDocument?.type ?? "NIT"} name="tipoDocumento">{providerDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
            <Field defaultValue={provider?.numeroDocumento ?? initialDocument?.number ?? ""} label="Número de documento o NIT" maxLength={40} name="numeroDocumento" required />
            <Field defaultValue={provider?.nombre ?? ""} label="Empresa o proveedor" maxLength={180} name="nombre" required />
            <Field defaultValue={provider?.servicio ?? ""} label="Servicio que presta" maxLength={180} name="servicio" required />
            <Field defaultValue={provider?.nombreContacto ?? ""} label="Nombre del contacto" maxLength={180} name="nombreContacto" />
            <Field defaultValue={provider?.cargoContacto ?? ""} label="Cargo del contacto" maxLength={120} name="cargoContacto" />
            <Field defaultValue={provider?.correo ?? verifiedEmail} label="Correo electrónico" maxLength={320} name="correo" required type="email" />
            <Field defaultValue={provider?.telefono ?? ""} label="Teléfono" maxLength={40} name="telefono" type="tel" />
            <label className="space-y-2 text-sm font-medium"><span>Frecuencia del servicio</span><select className={inputClass} defaultValue={provider?.frecuencia ?? ""} name="frecuencia"><option value="">Sin definir</option>{providerFrequencies.map((frequency) => <option key={frequency} value={frequency}>{providerFrequencyLabels[frequency]}</option>)}</select></label>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-slate-50 px-4 text-sm font-medium"><input checked={requiresContract} className="size-4 accent-[var(--primary)]" name="requiereContrato" onChange={(event) => setRequiresContract(event.target.checked)} type="checkbox" value="true" />Requiere contrato</label>
            {requiresContract ? <><Field defaultValue={provider?.fechaInicioContrato ?? ""} label="Inicio del contrato" name="fechaInicioContrato" type="date" /><Field defaultValue={provider?.fechaFinContrato ?? ""} label="Fin del contrato" name="fechaFinContrato" type="date" /></> : null}
            <label className="space-y-2 text-sm font-medium sm:col-span-2"><span>Observaciones (opcional)</span><textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)]" defaultValue={provider?.observaciones ?? ""} maxLength={2000} name="observaciones" /></label>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <label className="space-y-2 text-sm font-medium"><span>{operation === "ELIMINACION" ? "Motivo de la inactivación (opcional)" : "Detalle adicional (opcional)"}</span><textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)]" maxLength={3000} name="detalle" /></label>
        <div className="mt-5"><SubmitButton>Enviar solicitud completa</SubmitButton></div>
      </section>
    </form>
  );
}

const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
function Field({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) { return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className={inputClass} name={name} {...props} /></label>; }
function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-xs font-medium uppercase tracking-wide text-amber-700">{label}</dt><dd className="mt-1 font-medium text-amber-950">{value}</dd></div>; }
