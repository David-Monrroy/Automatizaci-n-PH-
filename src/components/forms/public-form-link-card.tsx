"use client";

import { BriefcaseBusiness, CalendarDays, Check, Copy, ExternalLink, FileCheck2, Link2, TriangleAlert, UserRound, UserRoundCheck, UserRoundCog, Wrench } from "lucide-react";
import { useState } from "react";

export function PublicFormLinkCard({
  url,
  kind = "owners",
  title = "Solicitudes de propietarios",
  description = "Comparte este formulario para registrar propietarios o solicitar actualizaciones y eliminaciones de información.",
}: {
  url: string;
  kind?: "owners" | "employees" | "operators" | "providers" | "maintenance" | "activities" | "evidence";
  title?: string;
  description?: string;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  async function copyUrl() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        fallbackCopy(url);
      }
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 2500);
    } catch {
      try {
        fallbackCopy(url);
        setCopyState("copied");
        window.setTimeout(() => setCopyState("idle"), 2500);
      } catch {
        setCopyState("error");
      }
    }
  }

  return (
    <article className="interactive-card overflow-hidden rounded-3xl border border-[var(--line)] bg-white shadow-[0_18px_50px_rgba(15,50,52,0.08)]">
      <div className="h-1.5 bg-gradient-to-r from-teal-600 via-emerald-500 to-amber-400" />
      <div className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-teal-50 text-[var(--primary)]">
              {kind === "employees" ? <UserRoundCheck className="size-6" /> : kind === "operators" ? <UserRoundCog className="size-6" /> : kind === "providers" ? <BriefcaseBusiness className="size-6" /> : kind === "maintenance" ? <Wrench className="size-6" /> : kind === "activities" ? <CalendarDays className="size-6" /> : kind === "evidence" ? <FileCheck2 className="size-6" /> : <UserRound className="size-6" />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{title}</h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Disponible</span>
              </div>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
                {description}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
            <Link2 className="size-3.5" /> Enlace público
          </span>
        </div>

        <div className="mt-7 rounded-2xl border border-[var(--line)] bg-slate-50 p-3 sm:flex sm:items-center sm:gap-3">
          <label className="sr-only" htmlFor={`${kind}-public-form-url`}>Enlace del formulario</label>
          <input
            className="h-11 min-w-0 w-full rounded-xl border border-[var(--line)] bg-white px-4 text-sm text-slate-700 outline-none focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
            id={`${kind}-public-form-url`}
            onFocus={(event) => event.currentTarget.select()}
            readOnly
            value={url}
          />
          <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
            <button
              className="action-button inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--primary-strong)] sm:flex-none"
              onClick={copyUrl}
              type="button"
            >
              {copyState === "copied" ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copyState === "copied" ? "Copiado" : "Copiar enlace"}
            </button>
            <a
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 sm:flex-none"
              href={url}
              rel="noreferrer"
              target="_blank"
            >
              Abrir <ExternalLink className="size-4" />
            </a>
          </div>
        </div>

        <div aria-live="polite" className="mt-3 min-h-5 text-xs">
          {copyState === "copied" ? <p className="font-medium text-emerald-700">Enlace copiado. Ya puedes compartirlo.</p> : null}
          {copyState === "error" ? <p className="flex items-center gap-1.5 font-medium text-red-700"><TriangleAlert className="size-3.5" /> No fue posible copiarlo. Selecciona el enlace manualmente.</p> : null}
        </div>
      </div>
    </article>
  );
}

function fallbackCopy(value: string) {
  const textArea = document.createElement("textarea");
  textArea.value = value;
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  document.body.appendChild(textArea);
  textArea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textArea);
  if (!copied) throw new Error("Copy failed");
}
