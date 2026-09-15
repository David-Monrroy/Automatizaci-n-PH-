"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { ApartmentFields } from "@/components/owners/apartment-fields";

type Operation = "NUEVA" | "ACTUALIZACION" | "ELIMINACION";

export function OwnerRequestFields() {
  const [operation, setOperation] = useState<Operation>("NUEVA");
  const [hasVehicles, setHasVehicles] = useState(false);
  const [hasPets, setHasPets] = useState(false);
  const [vehicleRows, setVehicleRows] = useState([0]);
  const [petRows, setPetRows] = useState([0]);
  const [nextVehicleId, setNextVehicleId] = useState(1);
  const [nextPetId, setNextPetId] = useState(1);

  return (
    <>
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold">1. Tipo de solicitud</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Indica qué necesitas realizar con la información del propietario.</p>
        <label className="mt-5 block space-y-2 text-sm font-medium">
          <span>Operación</span>
          <select className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none focus:border-[var(--primary)]" name="operacion" onChange={(event) => setOperation(event.target.value as Operation)} value={operation}>
            <option value="NUEVA">Registrar nueva información</option>
            <option value="ACTUALIZACION">Actualizar información existente</option>
            <option value="ELIMINACION">Solicitar eliminación o inactivación</option>
          </select>
        </label>
      </section>

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold">2. Propietario y apartamentos</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">El documento permite identificar el registro correcto dentro del conjunto.</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Select label="Tipo de documento" name="tipoDocumento" options={[['CC', 'Cédula de ciudadanía'], ['CE', 'Cédula de extranjería'], ['PASAPORTE', 'Pasaporte'], ['NIT', 'NIT'], ['OTRO', 'Otro']]} />
          <Field label="Número de documento" name="numeroDocumento" required />
          {operation !== "ELIMINACION" ? (
            <>
              <Field label="Nombre completo del propietario" name="nombrePropietario" required={operation === "NUEVA"} />
              <Field label="Correo del propietario" name="correoPropietario" type="email" />
              <Field label="Teléfono del propietario" name="telefonoPropietario" type="tel" />
              <label className="space-y-2 text-sm font-medium"><span>Observaciones del propietario</span><textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] p-3 outline-none focus:border-[var(--primary)]" maxLength={2000} name="observaciones" /></label>
            </>
          ) : null}
          <ApartmentFields />
        </div>
      </section>

      {operation !== "ELIMINACION" ? (
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">3. Vehículos y mascotas</h2>
          <div className="mt-5 space-y-6">
            <RepeatChoice label="¿Deseas registrar información de vehículos?" name="tieneVehiculos" value={hasVehicles} onChange={setHasVehicles} />
            {hasVehicles ? (
              <RepeatRows
                addLabel="Agregar vehículo"
                ids={vehicleRows}
                onAdd={() => { setVehicleRows((rows) => [...rows, nextVehicleId]); setNextVehicleId((value) => value + 1); }}
                render={(id, index) => (
                  <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" key={id}>
                    <Field label={`Placa vehículo ${index + 1}`} name="vehiculoPlaca" required />
                    <Select label={`Tipo vehículo ${index + 1}`} name="vehiculoTipo" options={[['AUTOMOVIL', 'Automóvil'], ['MOTO', 'Moto'], ['BICICLETA', 'Bicicleta'], ['OTRO', 'Otro']]} />
                    <RemoveButton hidden={index === 0} label="Quitar vehículo" onClick={() => setVehicleRows((rows) => rows.filter((row) => row !== id))} />
                  </div>
                )}
              />
            ) : null}

            <div className="border-t border-[var(--line)] pt-6">
              <RepeatChoice label="¿Deseas registrar información de mascotas?" name="tieneMascotas" value={hasPets} onChange={setHasPets} />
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
      ) : null}
    </>
  );
}

function Field({ label, name, type = "text", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><input className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100" maxLength={320} name={name} type={type} {...props} /></label>;
}

function Select({ label, name, options }: { label: string; name: string; options: Array<[string, string]> }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><select className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none focus:border-[var(--primary)]" name={name}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>;
}

function RepeatChoice({ label, name, value, onChange }: { label: string; name: string; value: boolean; onChange: (value: boolean) => void }) {
  return <fieldset><legend className="text-sm font-semibold">{label}</legend><div className="mt-3 flex gap-3"><label className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${!value ? 'border-teal-500 bg-teal-50 font-semibold text-[var(--primary)]' : 'border-[var(--line)]'}`}><input checked={!value} className="sr-only" name={name} onChange={() => onChange(false)} type="radio" value="NO" />No</label><label className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${value ? 'border-teal-500 bg-teal-50 font-semibold text-[var(--primary)]' : 'border-[var(--line)]'}`}><input checked={value} className="sr-only" name={name} onChange={() => onChange(true)} type="radio" value="SI" />Sí</label></div></fieldset>;
}

function RepeatRows({ addLabel, ids, onAdd, render }: { addLabel: string; ids: number[]; onAdd: () => void; render: (id: number, index: number) => React.ReactNode }) {
  return <div className="space-y-4 rounded-xl bg-slate-50 p-4">{ids.map(render)}<button className="inline-flex items-center gap-2 rounded-lg border border-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary)]" onClick={onAdd} type="button"><Plus className="size-3.5" /> {addLabel}</button></div>;
}

function RemoveButton({ hidden, label, onClick }: { hidden: boolean; label: string; onClick: () => void }) {
  return <div className="flex items-end">{!hidden ? <button aria-label={label} className="inline-grid size-12 place-items-center rounded-xl border border-red-200 text-red-700 hover:bg-red-50" onClick={onClick} type="button"><Minus className="size-4" /></button> : null}</div>;
}
