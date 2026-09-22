"use client";

import { useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import { providerDocumentTypes, providerFrequencies, providerFrequencyLabels } from "@/lib/providers";

export type ProviderFormValues = {
  tipoDocumento: (typeof providerDocumentTypes)[number];
  numeroDocumento: string;
  nombre: string;
  servicio: string;
  nombreContacto: string;
  cargoContacto: string;
  correo: string;
  telefono: string;
  frecuencia: string;
  requiereContrato: boolean;
  fechaInicioContrato: string;
  fechaFinContrato: string;
  observaciones: string;
};

const emptyValues: ProviderFormValues = {
  tipoDocumento: "NIT",
  numeroDocumento: "",
  nombre: "",
  servicio: "",
  nombreContacto: "",
  cargoContacto: "",
  correo: "",
  telefono: "",
  frecuencia: "",
  requiereContrato: false,
  fechaInicioContrato: "",
  fechaFinContrato: "",
  observaciones: "",
};

export function ProviderForm({
  action,
  initialValues = emptyValues,
  submitLabel,
}: {
  action: (formData: FormData) => void | Promise<void>;
  initialValues?: ProviderFormValues;
  submitLabel: string;
}) {
  const [requiresContract, setRequiresContract] = useState(initialValues.requiereContrato);

  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <label className="space-y-2 text-sm font-medium">
        <span>Tipo de documento o NIT</span>
        <select className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" defaultValue={initialValues.tipoDocumento} name="tipoDocumento">
          {providerDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
      </label>
      <Field defaultValue={initialValues.numeroDocumento} label="Número de documento o NIT" maxLength={40} name="numeroDocumento" required />
      <Field
        defaultValue={initialValues.nombre}
        label="Empresa o proveedor"
        maxLength={180}
        name="nombre"
        placeholder="Ej. Ascensores del Caribe"
        required
      />
      <Field
        defaultValue={initialValues.servicio}
        label="Servicio que presta"
        maxLength={180}
        name="servicio"
        placeholder="Ej. Mantenimiento de ascensores"
        required
      />
      <Field
        defaultValue={initialValues.nombreContacto}
        label="Nombre del contacto"
        maxLength={180}
        name="nombreContacto"
      />
      <Field
        defaultValue={initialValues.cargoContacto}
        label="Cargo del contacto"
        maxLength={120}
        name="cargoContacto"
      />
      <Field
        defaultValue={initialValues.correo}
        label="Correo electrónico"
        maxLength={320}
        name="correo"
        type="email"
      />
      <Field
        defaultValue={initialValues.telefono}
        label="Teléfono"
        maxLength={40}
        name="telefono"
        type="tel"
      />
      <label className="space-y-2 text-sm font-medium">
        <span>Frecuencia del servicio</span>
        <select
          className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
          defaultValue={initialValues.frecuencia}
          name="frecuencia"
        >
          <option value="">Sin definir</option>
          {providerFrequencies.map((frequency) => (
            <option key={frequency} value={frequency}>
              {providerFrequencyLabels[frequency]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-slate-50 px-4 text-sm font-medium">
        <input
          checked={requiresContract}
          className="size-4 accent-[var(--primary)]"
          name="requiereContrato"
          onChange={(event) => setRequiresContract(event.target.checked)}
          type="checkbox"
          value="true"
        />
        Requiere contrato
      </label>

      {requiresContract ? (
        <>
          <Field
            defaultValue={initialValues.fechaInicioContrato}
            label="Inicio del contrato"
            name="fechaInicioContrato"
            type="date"
          />
          <Field
            defaultValue={initialValues.fechaFinContrato}
            label="Fin del contrato"
            min={initialValues.fechaInicioContrato || undefined}
            name="fechaFinContrato"
            type="date"
          />
        </>
      ) : null}

      <label className="space-y-2 text-sm font-medium md:col-span-2">
        <span>Observaciones</span>
        <textarea
          className="min-h-28 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
          defaultValue={initialValues.observaciones}
          maxLength={2000}
          name="observaciones"
          placeholder="Información útil para la administración (opcional)"
        />
      </label>

      <div className="md:col-span-2">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return (
    <label className="space-y-2 text-sm font-medium">
      <span>{label}</span>
      <input
        className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
        name={name}
        {...props}
      />
    </label>
  );
}
