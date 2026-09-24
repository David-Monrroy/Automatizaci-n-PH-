"use client";

import { CalendarDays, CheckCircle2, ChevronDown, MapPin, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { maintenanceStatusLabels, maintenanceStatusStyles } from "@/lib/maintenance";
import type { PublicEvidenceTarget } from "@/lib/public-evidence";

const INITIAL_VISIBLE = 3;

export function EvidenceMaintenanceSelector({ direct, options }: { direct: boolean; options: PublicEvidenceTarget[] }) {
  const orderedOptions = useMemo(() => [...options].sort(compareOptions), [options]);
  const [selectedId, setSelectedId] = useState<string | null>(direct ? orderedOptions[0]?.ejecucion_id ?? null : null);
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");
  const selected = orderedOptions.find((option) => option.ejecucion_id === selectedId) ?? null;
  const filtered = useMemo(() => {
    const term = normalize(search);
    if (!term) return orderedOptions;
    return orderedOptions.filter((option) => normalize([option.plan_codigo, option.elemento_servicio, option.actividad, option.ubicacion, option.fecha_programada].filter(Boolean).join(" ")).includes(term));
  }, [orderedOptions, search]);
  const visible = showAll ? filtered : orderedOptions.slice(0, INITIAL_VISIBLE);

  if (selected) {
    return <div className="mt-4">
      <input name="ejecucionId" type="hidden" value={selected.ejecucion_id} />
      <article className="rounded-2xl border-2 border-teal-500 bg-teal-50/70 p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-[var(--primary)] text-white"><CheckCircle2 className="size-4" /></span>
            <MaintenanceSummary option={selected} />
          </div>
          {!direct ? <button className="rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-bold text-[var(--primary)] shadow-sm transition hover:bg-teal-100" onClick={() => { setSelectedId(null); setShowAll(orderedOptions.length > INITIAL_VISIBLE); setSearch(""); }} type="button">Cambiar mantenimiento</button> : null}
        </div>
      </article>
    </div>;
  }

  return <div className="mt-4">
    {showAll ? <label className="mb-3 flex h-11 items-center gap-3 rounded-xl border border-[var(--line)] bg-white px-3 focus-within:border-teal-500 focus-within:ring-3 focus-within:ring-teal-100"><Search className="size-4 shrink-0 text-[var(--muted)]" /><span className="sr-only">Buscar mantenimiento</span><input className="min-w-0 flex-1 bg-transparent text-sm outline-none" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por código, servicio, ubicación o fecha" type="search" value={search} /></label> : null}
    <div className="grid gap-3">
      {visible.map((option) => <label className="group cursor-pointer rounded-2xl border border-[var(--line)] p-4 transition hover:border-teal-300 hover:bg-teal-50/40 has-[:checked]:border-teal-500 has-[:checked]:bg-teal-50/70 has-[:checked]:ring-2 has-[:checked]:ring-teal-100" key={option.ejecucion_id}>
        <div className="flex items-start gap-3">
          <input className="mt-1 size-4 shrink-0 accent-[var(--primary)]" name="ejecucionId" onChange={() => setSelectedId(option.ejecucion_id)} required type="radio" value={option.ejecucion_id} />
          <MaintenanceSummary option={option} />
        </div>
      </label>)}
      {showAll && !visible.length ? <div className="rounded-2xl border border-dashed border-[var(--line)] px-5 py-8 text-center"><Search className="mx-auto size-6 text-slate-300" /><p className="mt-2 text-sm font-semibold">No encontramos coincidencias</p><p className="mt-1 text-xs text-[var(--muted)]">Prueba con el código, el servicio, la ubicación o la fecha.</p></div> : null}
    </div>
    {orderedOptions.length > INITIAL_VISIBLE ? <button className="mt-4 inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-bold text-[var(--primary)] transition hover:border-teal-300 hover:bg-teal-100" onClick={() => { setShowAll((current) => !current); setSearch(""); }} type="button"><ChevronDown className={`size-4 transition-transform ${showAll ? "rotate-180" : ""}`} />{showAll ? "Ver menos" : `Ver todos los mantenimientos (${orderedOptions.length})`}</button> : null}
  </div>;
}

function MaintenanceSummary({ option }: { option: PublicEvidenceTarget }) {
  return <div className="min-w-0 flex-1">
    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-950">{option.elemento_servicio}</p><span className={`rounded-full border px-2.5 py-1 text-xs font-bold shadow-sm ${maintenanceStatusStyles[option.estado]}`}>{maintenanceStatusLabels[option.estado]}</span></div>
    <p className="mt-1 text-xs font-bold text-[var(--primary)]">{option.plan_codigo}</p>
    <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-700">{option.actividad}</p>
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--muted)]"><span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" /> {displayDate(option.fecha_programada)}</span><span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" /> {option.ubicacion || "Ubicación no registrada"}</span></div>
  </div>;
}

function compareOptions(left: PublicEvidenceTarget, right: PublicEvidenceTarget) {
  const statusDifference = Number(left.estado !== "VENCIDA") - Number(right.estado !== "VENCIDA");
  return statusDifference || left.fecha_programada.localeCompare(right.fecha_programada) || left.elemento_servicio.localeCompare(right.elemento_servicio);
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-CO").trim();
}

function displayDate(value: string) {
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}
