"use client";

import { CheckCircle2, LoaderCircle, ShieldCheck, X, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

type Operation = "NUEVA" | "ACTUALIZACION" | "ELIMINACION";

export function RequestDecisionPanel({
  operation,
  approveAction,
  rejectAction,
  kind = "request",
}: {
  operation?: Operation;
  approveAction: (formData: FormData) => void | Promise<void>;
  rejectAction: (formData: FormData) => void | Promise<void>;
  kind?: "request" | "evidence";
}) {
  const [modal, setModal] = useState<"approve" | "reject" | null>(null);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setModal(null);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  const consequence = kind === "evidence"
    ? "La evidencia quedará aprobada y el mantenimiento se marcará como finalizado con la fecha informada."
    : operation === "NUEVA"
    ? "Se creará el propietario con sus apartamentos y demás información relacionada."
    : operation === "ACTUALIZACION"
      ? "Los cambios mostrados se aplicarán al registro actual del propietario."
      : "El propietario y sus relaciones quedarán inactivos, conservando el historial.";

  return (
    <>
      <section className="interactive-card overflow-hidden rounded-2xl border border-teal-200 bg-white shadow-[0_16px_50px_rgba(15,118,110,0.10)]">
        <div className="border-b border-teal-100 bg-teal-50 p-5">
          <div className="flex items-center gap-2 text-[var(--primary)]"><ShieldCheck className="size-5" /><h2 className="font-semibold">Tomar una decisión</h2></div>
          <p className="mt-2 text-xs leading-5 text-teal-800">Revisa la información antes de continuar. Esta acción quedará registrada.</p>
        </div>
        <div className="grid gap-3 p-4">
          <button className="action-button inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700" onClick={() => setModal("approve")} type="button">
            <CheckCircle2 className="size-4" /> Aprobar {kind === "evidence" ? "evidencia" : "solicitud"}
          </button>
          <button className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50" onClick={() => setModal("reject")} type="button">
            <XCircle className="size-4" /> Rechazar {kind === "evidence" ? "evidencia" : "solicitud"}
          </button>
        </div>
      </section>

      {modal === "approve" ? (
        <DecisionModal onClose={() => setModal(null)} title={`Aprobar ${kind === "evidence" ? "evidencia" : "solicitud"}`}>
          <form action={approveAction}>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-900">{consequence}</div>
            <label className="mt-5 block space-y-2 text-sm font-medium">
              <span>Observación administrativa (opcional)</span>
              <textarea className="min-h-24 w-full rounded-xl border border-[var(--line)] p-3 outline-none focus:border-emerald-500 focus:ring-3 focus:ring-emerald-100" maxLength={2000} name="observaciones" placeholder="Agrega una nota si es necesario" />
            </label>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <CancelButton onClick={() => setModal(null)} />
              <DecisionSubmitButton variant="approve">Sí, aprobar y aplicar</DecisionSubmitButton>
            </div>
          </form>
        </DecisionModal>
      ) : null}

      {modal === "reject" ? (
        <DecisionModal onClose={() => setModal(null)} title={`Rechazar ${kind === "evidence" ? "evidencia" : "solicitud"}`}>
          <form action={rejectAction}>
            <p className="text-sm leading-6 text-[var(--muted)]">{kind === "evidence" ? "El mantenimiento continuará abierto y el motivo quedará en el historial." : "La información no será aplicada. El motivo quedará visible en el seguimiento de la solicitud."}</p>
            <label className="mt-5 block space-y-2 text-sm font-medium">
              <span>Motivo del rechazo</span>
              <textarea autoFocus className="min-h-28 w-full rounded-xl border border-[var(--line)] p-3 outline-none invalid:border-red-300 focus:border-red-400 focus:ring-3 focus:ring-red-100" maxLength={2000} minLength={10} name="motivo" placeholder="Explica claramente por qué se rechaza" required />
              <span className="block text-xs font-normal text-[var(--muted)]">Mínimo 10 caracteres.</span>
            </label>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <CancelButton onClick={() => setModal(null)} />
              <DecisionSubmitButton variant="reject">Confirmar rechazo</DecisionSubmitButton>
            </div>
          </form>
        </DecisionModal>
      ) : null}
    </>
  );
}

function DecisionModal({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <div aria-labelledby="decision-title" aria-modal="true" className="modal-backdrop fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }} role="dialog">
      <div className="modal-panel w-full max-w-lg rounded-3xl border border-white/80 bg-white p-6 shadow-2xl sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold" id="decision-title">{title}</h2>
          <button aria-label="Cerrar" className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100" onClick={onClose} type="button"><X className="size-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CancelButton({ onClick }: { onClick: () => void }) {
  return <button className="h-10 rounded-xl border border-[var(--line)] px-4 text-sm font-semibold hover:bg-slate-50" onClick={onClick} type="button">Cancelar</button>;
}

function DecisionSubmitButton({ children, variant }: { children: React.ReactNode; variant: "approve" | "reject" }) {
  const { pending } = useFormStatus();
  return (
    <button className={`action-button inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${variant === "approve" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700"}`} disabled={pending} type="submit">
      {pending ? <LoaderCircle className="size-4 animate-spin" /> : variant === "approve" ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
      {pending ? "Procesando…" : children}
    </button>
  );
}
