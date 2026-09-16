"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { SubmitButton } from "@/components/forms/submit-button";
import { ApartmentFields } from "@/components/owners/apartment-fields";

export type PublicVehicle = {
  placa: string;
  tipo: "AUTOMOVIL" | "MOTO" | "BICICLETA" | "OTRO";
  marca: string;
  modelo: string;
  color: string;
};

export type PublicPet = {
  nombre: string;
  especie: string;
  raza: string;
  color: string;
};

type VehicleRow = PublicVehicle & { id: number };
type PetRow = PublicPet & { id: number };

export function OwnerUpdateFields({
  initialVehicles = [],
  initialPets = [],
}: {
  initialVehicles?: PublicVehicle[];
  initialPets?: PublicPet[];
}) {
  const [hasVehicles, setHasVehicles] = useState(false);
  const [hasPets, setHasPets] = useState(false);
  const [vehicleRows, setVehicleRows] = useState<VehicleRow[]>(() =>
    initialVehicles.length
      ? initialVehicles.map((vehicle, id) => ({ ...vehicle, id }))
      : [{ id: 0, placa: "", tipo: "AUTOMOVIL", marca: "", modelo: "", color: "" }],
  );
  const [petRows, setPetRows] = useState<PetRow[]>(() =>
    initialPets.length
      ? initialPets.map((pet, id) => ({ ...pet, id }))
      : [{ id: 0, nombre: "", especie: "", raza: "", color: "" }],
  );
  const [nextVehicleId, setNextVehicleId] = useState(Math.max(1, initialVehicles.length));
  const [nextPetId, setNextPetId] = useState(Math.max(1, initialPets.length));

  function addVehicle() {
    setVehicleRows((rows) => [...rows, { id: nextVehicleId, placa: "", tipo: "AUTOMOVIL", marca: "", modelo: "", color: "" }]);
    setNextVehicleId((value) => value + 1);
  }

  function addPet() {
    setPetRows((rows) => [...rows, { id: nextPetId, nombre: "", especie: "", raza: "", color: "" }]);
    setNextPetId((value) => value + 1);
  }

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
        <p className="mt-1 text-sm leading-6 text-[var(--muted)]">Selecciona “Sí” para editar la lista actual. La administración verá claramente los datos anteriores y los solicitados.</p>
        <div className="mt-5 space-y-7">
          <div>
            <RepeatChoice label="¿Deseas cambiar los vehículos?" name="tieneVehiculos" value={hasVehicles} onChange={setHasVehicles} />
            {hasVehicles ? (
              <div className="mt-4 space-y-4 rounded-xl bg-slate-50 p-4">
                <p className="text-xs leading-5 text-[var(--muted)]">Esta lista reemplazará los vehículos actuales. Quita todos los registros si deseas dejar al propietario sin vehículos.</p>
                {vehicleRows.map((vehicle, index) => (
                  <div className="rounded-xl border border-[var(--line)] bg-white p-4" key={vehicle.id}>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold">Vehículo {index + 1}</p>
                      <RemoveButton label={`Quitar vehículo ${index + 1}`} onClick={() => setVehicleRows((rows) => rows.filter((row) => row.id !== vehicle.id))} />
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      <Field defaultValue={vehicle.placa} label="Placa" name="vehiculoPlaca" required />
                      <Select defaultValue={vehicle.tipo} label="Tipo" name="vehiculoTipo" options={VEHICLE_OPTIONS} />
                      <Field defaultValue={vehicle.marca} label="Marca (opcional)" name="vehiculoMarca" />
                      <Field defaultValue={vehicle.modelo} label="Modelo (opcional)" name="vehiculoModelo" />
                      <Field defaultValue={vehicle.color} label="Color (opcional)" name="vehiculoColor" />
                    </div>
                  </div>
                ))}
                {!vehicleRows.length ? <EmptyList text="Se solicitará eliminar todos los vehículos del propietario." /> : null}
                <AddButton label="Agregar vehículo" onClick={addVehicle} />
              </div>
            ) : null}
          </div>

          <div className="border-t border-[var(--line)] pt-7">
            <RepeatChoice label="¿Deseas cambiar las mascotas?" name="tieneMascotas" value={hasPets} onChange={setHasPets} />
            {hasPets ? (
              <div className="mt-4 space-y-4 rounded-xl bg-slate-50 p-4">
                <p className="text-xs leading-5 text-[var(--muted)]">Esta lista reemplazará las mascotas actuales. Quita todos los registros si deseas dejar al propietario sin mascotas.</p>
                {petRows.map((pet, index) => (
                  <div className="rounded-xl border border-[var(--line)] bg-white p-4" key={pet.id}>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold">Mascota {index + 1}</p>
                      <RemoveButton label={`Quitar mascota ${index + 1}`} onClick={() => setPetRows((rows) => rows.filter((row) => row.id !== pet.id))} />
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Field defaultValue={pet.nombre} label="Nombre" name="mascotaNombre" required />
                      <Field defaultValue={pet.especie} label="Tipo" name="mascotaEspecie" placeholder="Perro, gato…" required />
                      <Field defaultValue={pet.raza} label="Raza (opcional)" name="mascotaRaza" />
                      <Field defaultValue={pet.color} label="Color (opcional)" name="mascotaColor" />
                    </div>
                  </div>
                ))}
                {!petRows.length ? <EmptyList text="Se solicitará eliminar todas las mascotas del propietario." /> : null}
                <AddButton label="Agregar mascota" onClick={addPet} />
              </div>
            ) : null}
          </div>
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

const VEHICLE_OPTIONS: Array<[PublicVehicle["tipo"], string]> = [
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

function Select({ label, name, options, defaultValue }: { label: string; name: string; options: Array<[string, string]>; defaultValue?: string }) {
  return <label className="space-y-2 text-sm font-medium"><span>{label}</span><select className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none focus:border-[var(--primary)]" defaultValue={defaultValue} name={name}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>;
}

function RepeatChoice({ label, name, value, onChange }: { label: string; name: string; value: boolean; onChange: (value: boolean) => void }) {
  return <fieldset><legend className="text-sm font-semibold">{label}</legend><div className="mt-3 flex gap-3"><label className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${!value ? "border-teal-500 bg-teal-50 font-semibold text-[var(--primary)]" : "border-[var(--line)]"}`}><input checked={!value} className="sr-only" name={name} onChange={() => onChange(false)} type="radio" value="NO" />No, conservar</label><label className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${value ? "border-teal-500 bg-teal-50 font-semibold text-[var(--primary)]" : "border-[var(--line)]"}`}><input checked={value} className="sr-only" name={name} onChange={() => onChange(true)} type="radio" value="SI" />Sí, cambiar</label></div></fieldset>;
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="inline-flex items-center gap-2 rounded-lg border border-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50" onClick={onClick} type="button"><Plus className="size-3.5" /> {label}</button>;
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button aria-label={label} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50" onClick={onClick} type="button"><Minus className="size-3.5" /> Quitar</button>;
}

function EmptyList({ text }: { text: string }) {
  return <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{text}</p>;
}
