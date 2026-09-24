"use client";

import { useMemo, useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import { employeeDocumentTypes, weekDayLabels, weekDays } from "@/lib/employees";

type OwnerOption = {
  id: string;
  nombre: string;
  documento: string;
  units: Array<{ id: string; label: string }>;
};

export type EmployeeAuthorizationFormValues = {
  propietarioId: string;
  unidadId: string;
  tipoDocumento: (typeof employeeDocumentTypes)[number];
  numeroDocumento: string;
  nombre: string;
  telefono: string;
  labor: string;
  diasAutorizados: string[];
  horaInicio: string;
  horaFin: string;
  fechaInicio: string;
  fechaFin: string;
  autorizaIngreso: boolean;
  observaciones: string;
};

export function EmployeeAuthorizationForm({
  action,
  owners,
  initialValues,
  submitLabel,
}: {
  action: (formData: FormData) => void | Promise<void>;
  owners: OwnerOption[];
  initialValues?: EmployeeAuthorizationFormValues;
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
        <span>Apartamento autorizado</span>
        <select className={inputClass} defaultValue={initialValues?.unidadId ?? ""} key={ownerId} name="unidadId" required>
          <option value="">Selecciona un apartamento</option>
          {selectedOwner?.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}
        </select>
      </label>

      <label className="space-y-2 text-sm font-medium">
        <span>Tipo de documento del empleado</span>
        <select className={inputClass} defaultValue={initialValues?.tipoDocumento ?? "CC"} name="tipoDocumento">
          {employeeDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
      </label>
      <Field defaultValue={initialValues?.numeroDocumento} label="Número de documento" maxLength={40} name="numeroDocumento" required />
      <Field defaultValue={initialValues?.nombre} label="Nombre completo del empleado" maxLength={180} name="nombre" required />
      <Field defaultValue={initialValues?.telefono} label="Teléfono" maxLength={40} name="telefono" type="tel" />
      <Field defaultValue={initialValues?.labor} label="Tipo de labor" maxLength={160} name="labor" placeholder="Ej. Servicio doméstico" required />

      <fieldset className="rounded-xl border border-[var(--line)] p-4 md:col-span-2" data-required-group="Selecciona al menos un día autorizado.">
        <legend className="px-1 text-sm font-medium">Días autorizados</legend>
        <div className="mt-1 grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {weekDays.map((day) => (
            <label className="flex items-center gap-2 text-sm" key={day}>
              <input
                className="size-4 accent-[var(--primary)]"
                defaultChecked={initialValues?.diasAutorizados.includes(day)}
                name="diasAutorizados"
                type="checkbox"
                value={day}
              />
              {weekDayLabels[day]}
            </label>
          ))}
        </div>
      </fieldset>

      <Field defaultValue={initialValues?.horaInicio ?? "08:00"} label="Hora inicial" name="horaInicio" required type="time" />
      <Field defaultValue={initialValues?.horaFin ?? "17:00"} label="Hora final" name="horaFin" required type="time" />
      <Field defaultValue={initialValues?.fechaInicio} label="Fecha inicial" name="fechaInicio" required type="date" />
      <Field defaultValue={initialValues?.fechaFin} label="Fecha límite" name="fechaFin" required type="date" />

      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-slate-50 px-4 text-sm font-medium md:col-span-2">
        <input
          className="size-4 accent-[var(--primary)]"
          defaultChecked={initialValues?.autorizaIngreso ?? true}
          name="autorizaIngreso"
          type="checkbox"
          value="true"
        />
        El propietario autoriza el ingreso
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
