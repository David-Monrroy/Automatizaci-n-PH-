"use client";

import { useMemo, useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import { employeeDocumentTypes, weekDayLabels, weekDays } from "@/lib/employees";

type ExistingAuthorization = {
  id: string;
  unitId: string;
  employeeName: string;
  documentType: (typeof employeeDocumentTypes)[number];
  documentNumber: string;
  phone: string | null;
  labor: string;
  days: string[];
  startTime: string;
  endTime: string;
  startDate: string;
  endDate: string;
  entryAllowed: boolean;
  active: boolean;
  tower: string;
  unitCode: string;
};

export function EmployeeRequestCompletionForm({
  action,
  requestId,
  token,
  operation,
  units,
  authorizations,
}: {
  action: (formData: FormData) => void | Promise<void>;
  requestId: string;
  token: string;
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION";
  units: Array<{ id: string; tower: string; code: string }>;
  authorizations: ExistingAuthorization[];
}) {
  const [authorizationId, setAuthorizationId] = useState("");
  const selected = useMemo(() => authorizations.find((item) => item.id === authorizationId), [authorizationId, authorizations]);
  const editsInformation = operation !== "ELIMINACION";

  return (
    <form action={action} className="space-y-6">
      <input name="solicitudId" type="hidden" value={requestId} />
      <input name="token" type="hidden" value={token} />

      {operation !== "NUEVA" ? (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">Paso 1</p>
          <h2 className="mt-2 text-lg font-semibold">Selecciona la autorización</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Solo aparecen empleados vinculados con este propietario.</p>
          <select className={`${inputClass} mt-4`} name="autorizacionId" onChange={(event) => setAuthorizationId(event.target.value)} required value={authorizationId}>
            <option value="">Selecciona un empleado y apartamento</option>
            {authorizations.map((item) => <option key={item.id} value={item.id}>{item.employeeName} · {item.documentType} {item.documentNumber} · {unitLabel(item.tower, item.unitCode)}</option>)}
          </select>
          {!authorizations.length ? <p className="mt-3 text-sm font-medium text-amber-700">Este propietario no tiene autorizaciones registradas para modificar o cancelar.</p> : null}
        </section>
      ) : null}

      {editsInformation && (operation === "NUEVA" || selected) ? (
        <div className="space-y-6" key={selected?.id ?? "new"}>
          <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">{operation === "NUEVA" ? "Paso 1" : "Paso 2"}</p>
            <h2 className="mt-2 text-lg font-semibold">Información del empleado</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium"><span>Tipo de documento</span><select className={inputClass} defaultValue={selected?.documentType ?? "CC"} name="tipoDocumento">{employeeDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
              <Field defaultValue={selected?.documentNumber} label="Número de documento" maxLength={40} name="numeroDocumento" required />
              <Field defaultValue={selected?.employeeName} label="Nombre completo" maxLength={180} name="nombre" required />
              <Field defaultValue={selected?.phone ?? ""} label="Teléfono" maxLength={40} name="telefono" type="tel" />
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">{operation === "NUEVA" ? "Paso 2" : "Paso 3"}</p>
            <h2 className="mt-2 text-lg font-semibold">Condiciones de ingreso</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium"><span>Apartamento</span><select className={inputClass} defaultValue={selected?.unitId ?? ""} name="unidadId" required><option value="">Selecciona un apartamento</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unitLabel(unit.tower, unit.code)}</option>)}</select></label>
              <Field defaultValue={selected?.labor} label="Tipo de labor" maxLength={160} name="labor" placeholder="Ej. Servicio doméstico" required />
              <fieldset className="rounded-xl border border-[var(--line)] p-4 sm:col-span-2" data-required-group="Selecciona al menos un día autorizado."><legend className="px-1 text-sm font-medium">Días autorizados</legend><div className="mt-1 grid gap-3 sm:grid-cols-4 lg:grid-cols-7">{weekDays.map((day) => <label className="flex items-center gap-2 text-sm" key={day}><input className="size-4 accent-[var(--primary)]" defaultChecked={selected?.days.includes(day)} name="diasAutorizados" type="checkbox" value={day} />{weekDayLabels[day]}</label>)}</div></fieldset>
              <Field defaultValue={selected?.startTime.slice(0, 5) ?? "08:00"} label="Hora inicial" name="horaInicio" required type="time" />
              <Field defaultValue={selected?.endTime.slice(0, 5) ?? "17:00"} label="Hora final" name="horaFin" required type="time" />
              <Field defaultValue={selected?.startDate} label="Fecha inicial" name="fechaInicio" required type="date" />
              <Field defaultValue={selected?.endDate} label="Fecha límite" name="fechaFin" required type="date" />
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-slate-50 px-4 text-sm font-medium sm:col-span-2"><input className="size-4 accent-[var(--primary)]" defaultChecked={selected?.entryAllowed ?? true} name="autorizaIngreso" type="checkbox" value="true" />Autorizo el ingreso bajo estas condiciones</label>
            </div>
          </section>
        </div>
      ) : null}

      {(operation === "NUEVA" || selected) ? (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <label className="space-y-2 text-sm font-medium"><span>{operation === "ELIMINACION" ? "Motivo de la cancelación (opcional)" : "Detalle adicional (opcional)"}</span><textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)]" maxLength={3000} name="detalle" /></label>
          <div className="mt-5"><SubmitButton>Enviar solicitud completa</SubmitButton></div>
        </section>
      ) : null}
    </form>
  );
}

const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
function Field({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) { return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className={inputClass} name={name} {...props} /></label>; }
function unitLabel(tower: string, code: string) { return tower ? `${tower} · ${code}` : code; }
