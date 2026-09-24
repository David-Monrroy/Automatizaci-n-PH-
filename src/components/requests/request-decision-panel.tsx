"use client";

import { CheckCircle2, LoaderCircle, ShieldCheck, X, XCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal, useFormStatus } from "react-dom";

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
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const appFrame = document.querySelector<HTMLElement>(".app-frame");
    const appScroll = document.querySelector<HTMLElement>(".app-scroll");
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyPaddingRight = document.body.style.paddingRight;
    const previousScrollOverflow = appScroll?.style.overflow ?? "";
    const previousScrollPaddingRight = appScroll?.style.paddingRight ?? "";
    const bodyScrollbar = window.innerWidth - document.documentElement.clientWidth;
    const panelScrollbar = appScroll ? appScroll.offsetWidth - appScroll.clientWidth : 0;

    document.body.style.overflow = "hidden";
    if (bodyScrollbar > 0) document.body.style.paddingRight = `${bodyScrollbar}px`;
    if (appScroll) {
      appScroll.style.overflow = "hidden";
      if (panelScrollbar > 0) appScroll.style.paddingRight = `${panelScrollbar}px`;
    }
    if (appFrame) appFrame.inert = true;

    const focusFrame = window.requestAnimationFrame(() => {
      const preferred = dialogRef.current?.querySelector<HTMLElement>("[autofocus]");
      const firstControl = dialogRef.current?.querySelector<HTMLElement>("button, textarea, input, select, [tabindex]:not([tabindex='-1'])");
      (preferred ?? firstControl ?? dialogRef.current)?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const controls = [...dialogRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), textarea:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex='-1'])")];
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.paddingRight = previousBodyPaddingRight;
      if (appScroll) {
        appScroll.style.overflow = previousScrollOverflow;
        appScroll.style.paddingRight = previousScrollPaddingRight;
      }
      if (appFrame) appFrame.inert = false;
      previousFocus?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div className="modal-backdrop fixed inset-0 z-[100] overflow-y-auto bg-slate-950/55" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <div className="flex min-h-full items-center justify-center p-4 sm:p-6" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <div aria-labelledby={titleId} aria-modal="true" className="modal-panel subtle-scrollbar max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/80 bg-white p-6 shadow-[0_28px_90px_rgba(2,12,27,0.35)] sm:max-h-[calc(100dvh-3rem)] sm:p-7" ref={dialogRef} role="dialog" tabIndex={-1}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold" id={titleId}>{title}</h2>
          <button aria-label="Cerrar" className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100" onClick={onClose} type="button"><X className="size-4" /></button>
        </div>
        {children}
      </div>
      </div>
    </div>,
    document.body,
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
