"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import { ApartmentFields } from "@/components/owners/apartment-fields";

export function OwnerUpdateFields() {
  const [hasVehicles, setHasVehicles] = useState(false);
  const [hasPets, setHasPets] = useState(false);
  const [vehicleRows, setVehicleRows] = useState([0]);
  const [petRows, setPetRows] = useState([0]);
  const [nextVehicleId, setNextVehicleId] = useState(1);
  const [nextPetId, setNextPetId] = useState(1);

  return (
    <>
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold">1. Nueva información</h2>
        <p className="mt-1 text-sm leading-6 text-[var(--muted)]">Tu correo ya fue verificado. Completa únicamente los datos que deseas cambiar.</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label="Nuevo nombre completo (opcional)" name="nombrePropietario" />
          <Field label="Nuevo correo electrónico (opcional)" name="correoPropietario" type="email" />
          <Field label="Nuevo teléfono (opcional)" name="telefonoPropietario" type="tel" />
          <TextArea label="Nuevas observaciones (opcional)" name="observaciones" />
          <ApartmentFields required={false} />
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold">2. Vehículos y mascotas</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Incluye esta información solamente cuando forme parte de la actualización.</p>
        <div className="mt-5 space-y-6">
          <RepeatChoice label="¿Deseas actualizar información de vehículos?" name="tieneVehiculos" value={hasVehicles} onChange={setHasVehicles} />
          {hasVehicles ? (
            <RepeatRows
              addLabel="Agregar vehículo"
              ids={vehicleRows}
              onAdd={() => { setVehicleRows((rows) => [...rows, nextVehicleId]); setNextVehicleId((value) => value + 1); }}
              render={(id, index) => (
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" key={id}>
                  <Field label={`Placa vehículo ${index + 1}`} name="vehiculoPlaca" required />
                  <Select label={`Tipo vehículo ${index + 1}`} name="vehiculoTipo" options={VEHICLE_OPTIONS} />
                  <RemoveButton hidden={index === 0} label="Quitar vehículo" onClick={() => setVehicleRows((rows) => rows.filter((row) => row !== id))} />
                </div>
              )}
            />
          ) : null}

          <div className="border-t border-[var(--line)] pt-6">
            <RepeatChoice label="¿Deseas actualizar información de mascotas?" name="tieneMascotas" value={hasPets} onChange={setHasPets} />
          </div>
          {hasPets ? (
            <RepeatRows
              addLabel="Agregar mascota"
              ids={petRows}
              onAdd={() => { setPetRows((rows) => [...rows, nextPetId]); setNextPetId((value) => value + 1); }}
              render={(id, index) => (
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" key={id}>
                  <Field label={`Nombre mascota ${index + 1}`} name="mascotaNombre" required />
                  <Field label={`Tipo mascota ${index + 1}`} name="mascotaEspecie" placeholder="Perro, gato…" required />
                  <RemoveButton hidden={index === 0} label="Quitar mascota" onClick={() => setPetRows((rows) => rows.filter((row) => row !== id))} />
                </div>
              )}
            />
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold">3. Detalle de la actualización</h2>
        <label className="mt-4 block space-y-2 text-sm font-medium"><span>Explica brevemente los cambios solicitados</span><textarea className="min-h-32 w-full rounded-xl border border-[var(--line)] p-3 outline-none invalid:border-red-300 focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={3000} minLength={10} name="detalle" required /></label>
        <div className="mt-6"><SubmitButton>Enviar actualización a la administración</SubmitButton></div>
      </section>
    </>
  );
}

const VEHICLE_OPTIONS: Array<[string, string]> = [
  ["AUTOMOVIL", "Automóvil"],
  ["MOTO", "Moto"],
  ["BICICLETA", "Bicicleta"],
  ["OTRO", "Otro"],
];

function Field({ label, name, type = "text", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none invalid:border-red-300 focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={320} name={name} type={type} {...props} /></label>;
}

function TextArea({ label, name }: { label: string; name: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] p-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={2000} name={name} /></label>;
}

function Select({ label, name, options }: { label: string; name: string; options: Array<[string, string]> }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><select className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none focus:border-[var(--primary)]" name={name}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>;
}

function RepeatChoice({ label, name, value, onChange }: { label: string; name: string; value: boolean; onChange: (value: boolean) => void }) {
  return <fieldset><legend className="text-sm font-semibold">{label}</legend><div className="mt-3 flex gap-3"><label className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${!value ? "border-teal-500 bg-teal-50 font-semibold text-[var(--primary)]" : "border-[var(--line)]"}`}><input checked={!value} className="sr-only" name={name} onChange={() => onChange(false)} type="radio" value="NO" />No</label><label className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${value ? "border-teal-500 bg-teal-50 font-semibold text-[var(--primary)]" : "border-[var(--line)]"}`}><input checked={value} className="sr-only" name={name} onChange={() => onChange(true)} type="radio" value="SI" />Sí</label></div></fieldset>;
}

function RepeatRows({ addLabel, ids, onAdd, render }: { addLabel: string; ids: number[]; onAdd: () => void; render: (id: number, index: number) => React.ReactNode }) {
  return <div className="space-y-4 rounded-xl bg-slate-50 p-4">{ids.map(render)}<button className="inline-flex items-center gap-2 rounded-lg border border-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary)]" onClick={onAdd} type="button"><Plus className="size-3.5" /> {addLabel}</button></div>;
}

function RemoveButton({ hidden, label, onClick }: { hidden: boolean; label: string; onClick: () => void }) {
  return <div className="flex items-end">{!hidden ? <button aria-label={label} className="inline-grid size-12 place-items-center rounded-xl border border-red-200 text-red-700 hover:bg-red-50" onClick={onClick} type="button"><Minus className="size-4" /></button> : null}</div>;
}
