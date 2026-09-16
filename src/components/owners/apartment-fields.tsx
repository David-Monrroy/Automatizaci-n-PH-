"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";

export function ApartmentFields({ required = true }: { required?: boolean }) {
  const [rows, setRows] = useState([0]);
  const [nextId, setNextId] = useState(1);

  function addRow() {
    setRows((current) => [...current, nextId]);
    setNextId((current) => current + 1);
  }

  function removeRow(id: number) {
    setRows((current) => current.filter((rowId) => rowId !== id));
  }

  return (
    <fieldset className="space-y-3 rounded-xl border border-[var(--line)] bg-slate-50 p-4 md:col-span-2">
      <legend className="sr-only">Apartamentos del propietario</legend>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Apartamentos del propietario</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Escribe cada apartamento. Si ya existe en el conjunto, se reutilizará automáticamente.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-teal-50"
          onClick={addRow}
          type="button"
        >
          <Plus className="size-3.5" /> Agregar apartamento
        </button>
      </div>

      <div className="space-y-3">
        {rows.map((id, index) => (
          <div className="grid gap-3 rounded-xl border border-[var(--line)] bg-white p-3 sm:grid-cols-[1fr_1fr_auto]" key={id}>
            <label className="space-y-2 text-sm font-medium">
              <span>Torre o bloque</span>
              <input
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
                maxLength={80}
                name="apartamentoTorre"
                placeholder="Ej. Torre 1"
              />
            </label>
            <label className="space-y-2 text-sm font-medium">
              <span>Número o apartamento{required ? "" : " (opcional)"}</span>
              <input
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
                maxLength={40}
                name="apartamentoCodigo"
                placeholder="Ej. 101"
                required={required}
              />
            </label>
            <div className="flex items-end">
              {index > 0 ? (
                <button
                  aria-label={`Quitar apartamento ${index + 1}`}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                  onClick={() => removeRow(id)}
                  type="button"
                >
                  <Minus className="size-3.5" /> Quitar
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
