"use client";

import { useMemo, useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import {
  operatorDocumentTypes,
  operatorPersonTypeLabels,
  operatorPersonTypes,
} from "@/lib/tourist-operators";

type ExistingManagement = {
  id: string;
  unitId: string;
  operatorName: string;
  personType: (typeof operatorPersonTypes)[number];
  documentType: (typeof operatorDocumentTypes)[number];
  documentNumber: string;
  email: string | null;
  phone: string | null;
  agency: string | null;
  authorizesManagement: boolean;
  observations: string | null;
  active: boolean;
  tower: string;
  unitCode: string;
};

export function OperatorRequestCompletionForm({
  action,
  requestId,
  token,
  operation,
  units,
  managements,
}: {
  action: (formData: FormData) => void | Promise<void>;
  requestId: string;
  token: string;
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION";
  units: Array<{ id: string; tower: string; code: string }>;
  managements: ExistingManagement[];
}) {
  const [managementId, setManagementId] = useState("");
  const selected = useMemo(() => managements.find((item) => item.id === managementId), [managementId, managements]);
  const editsInformation = operation !== "ELIMINACION";

  return (
    <form action={action} className="space-y-6">
      <input name="solicitudId" type="hidden" value={requestId} />
      <input name="token" type="hidden" value={token} />

      {operation !== "NUEVA" ? (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">Paso 1</p>
          <h2 className="mt-2 text-lg font-semibold">Selecciona la gestión</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Solo aparecen operadores vinculados con este propietario.</p>
          <select className={`${inputClass} mt-4`} name="gestionId" onChange={(event) => setManagementId(event.target.value)} required value={managementId}>
            <option value="">Selecciona un operador y apartamento</option>
            {managements.map((item) => <option key={item.id} value={item.id}>{item.operatorName} · {item.documentType} {item.documentNumber} · {unitLabel(item.tower, item.unitCode)}</option>)}
          </select>
          {!managements.length ? <p className="mt-3 text-sm font-medium text-amber-700">Este propietario no tiene operadores registrados para modificar o inactivar.</p> : null}
        </section>
      ) : null}

      {editsInformation && (operation === "NUEVA" || selected) ? (
        <div className="space-y-6" key={selected?.id ?? "new"}>
          <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">{operation === "NUEVA" ? "Paso 1" : "Paso 2"}</p>
            <h2 className="mt-2 text-lg font-semibold">Información del operador</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium"><span>Tipo de persona</span><select className={inputClass} defaultValue={selected?.personType ?? "NATURAL"} name="tipoPersona">{operatorPersonTypes.map((type) => <option key={type} value={type}>{operatorPersonTypeLabels[type]}</option>)}</select></label>
              <label className="space-y-2 text-sm font-medium"><span>Tipo de documento o NIT</span><select className={inputClass} defaultValue={selected?.documentType ?? "CC"} name="tipoDocumento">{operatorDocumentTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
              <Field defaultValue={selected?.documentNumber} label="Número de documento o NIT" maxLength={40} name="numeroDocumento" required />
              <Field defaultValue={selected?.operatorName} label="Nombre del operador" maxLength={180} name="nombre" required />
              <Field defaultValue={selected?.email ?? ""} label="Correo electrónico" maxLength={320} name="correo" type="email" />
              <Field defaultValue={selected?.phone ?? ""} label="Teléfono" maxLength={40} name="telefono" type="tel" />
              <Field defaultValue={selected?.agency ?? ""} label="Empresa o agencia" maxLength={180} name="empresaAgencia" />
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">{operation === "NUEVA" ? "Paso 2" : "Paso 3"}</p>
            <h2 className="mt-2 text-lg font-semibold">Autorización de gestión</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium"><span>Apartamento</span><select className={inputClass} defaultValue={selected?.unitId ?? ""} name="unidadId" required><option value="">Selecciona un apartamento</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unitLabel(unit.tower, unit.code)}</option>)}</select></label>
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-slate-50 px-4 text-sm font-medium"><input className="size-4 accent-[var(--primary)]" defaultChecked={selected?.authorizesManagement ?? true} name="autorizaGestion" type="checkbox" value="true" />Autorizo la gestión del apartamento</label>
              <label className="space-y-2 text-sm font-medium sm:col-span-2"><span>Observaciones (opcional)</span><textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)]" defaultValue={selected?.observations ?? ""} maxLength={2000} name="observaciones" /></label>
            </div>
          </section>
        </div>
      ) : null}

      {(operation === "NUEVA" || selected) ? (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <label className="space-y-2 text-sm font-medium"><span>{operation === "ELIMINACION" ? "Motivo de la inactivación (opcional)" : "Detalle adicional (opcional)"}</span><textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-white p-3 outline-none focus:border-[var(--primary)]" maxLength={3000} name="detalle" /></label>
          <div className="mt-5"><SubmitButton>Enviar solicitud completa</SubmitButton></div>
        </section>
      ) : null}
    </form>
  );
}

const inputClass = "h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100";
function Field({ label, name, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) { return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className={inputClass} name={name} {...props} /></label>; }
function unitLabel(tower: string, code: string) { return tower ? `${tower} · ${code}` : code; }
