"use client";

import { useMemo, useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import {
  operatorDocumentTypes,
  operatorPersonTypeLabels,
  operatorPersonTypes,
} from "@/lib/tourist-operators";

type OwnerOption = {
  id: string;
  nombre: string;
  documento: string;
  units: Array<{ id: string; label: string }>;
};

export type OperatorManagementFormValues = {
  propietarioId: string;
  unidadId: string;
  tipoPersona: (typeof operatorPersonTypes)[number];
  tipoDocumento: (typeof operatorDocumentTypes)[number];
  numeroDocumento: string;
  nombre: string;
  correo: string;
  telefono: string;
  empresaAgencia: string;
  autorizaGestion: boolean;
  observaciones: string;
};

export function OperatorManagementForm({
  action,
  owners,
  initialValues,
  submitLabel,
}: {
  action: (formData: FormData) => void | Promise<void>;
  owners: OwnerOption[];
  initialValues?: OperatorManagementFormValues;
  submitLabel: string;
}) {
  const initialOwnerId = initialValues?.propietarioId ?? owners[0]?.id ?? "";
  const [ownerId, setOwnerId] = useState(initialOwnerId);
  const selectedOwner = useMemo(() => owners.find((owner) => owner.id === ownerId), [ownerId, owners]);

  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <label className="space-y-2 text-sm font-medium">
        <span>Propietario responsable</span>
        <select className={inputClass} name="propietarioId" onChange={(event) => setOwnerId(event.target.value)} required value={ownerId}>
          <option value="">Selecciona un propietario</option>
          {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.nombre} · {owner.documento}</option>)}
        </select>
      </label>
      <label className="space-y-2 text-sm font-medium">
        <span>Apartamento gestionado</span>
        <select className={inputClass} defaultValue={initialValues?.unidadId ?? ""} key={ownerId} name="unidadId" required>
          <option value="">Selecciona un apartamento</option>
          {selectedOwner?.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}
        </select>
      </label>

      <label className="space-y-2 text-sm font-medium">
        <span>Tipo de persona</span>
        <select className={inputClass} defaultValue={initialValues?.tipoPersona ?? "NATURAL"} name="tipoPersona">
          {operatorPersonTypes.map((type) => <option key={type} value={type}>{operatorPersonTypeLabels[type]}</option>)}
        </select>
      </label>
      <label className="space-y-2 text-sm font-medium">
        <span>Tipo de documento o NIT</span>
        <select className={inputClass} defaultValue={initialValues?.tipoDocumento ?? "CC"} name="tipoDocumento">
          {operatorDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
      </label>
      <Field defaultValue={initialValues?.numeroDocumento} label="Número de documento o NIT" maxLength={40} name="numeroDocumento" required />
      <Field defaultValue={initialValues?.nombre} label="Nombre del operador" maxLength={180} name="nombre" required />
      <Field defaultValue={initialValues?.correo} label="Correo electrónico" maxLength={320} name="correo" type="email" />
      <Field defaultValue={initialValues?.telefono} label="Teléfono" maxLength={40} name="telefono" type="tel" />
      <Field defaultValue={initialValues?.empresaAgencia} label="Empresa o agencia" maxLength={180} name="empresaAgencia" />

      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-slate-50 px-4 text-sm font-medium">
        <input
          className="size-4 accent-[var(--primary)]"
          defaultChecked={initialValues?.autorizaGestion ?? true}
          name="autorizaGestion"
          type="checkbox"
          value="true"
        />
        El propietario autoriza la gestión
      </label>

      <label className="space-y-2 text-sm font-medium md:col-span-2">
        <span>Observaciones</span>
        <textarea
          className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
          defaultValue={initialValues?.observaciones}
          maxLength={2000}
          name="observaciones"
        />
      </label>
      <div className="md:col-span-2"><SubmitButton>{submitLabel}</SubmitButton></div>
    </form>
  );
}

const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";

function Field({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className={inputClass} name={name} {...props} /></label>;
}
