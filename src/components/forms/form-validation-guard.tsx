"use client";

import { CircleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";

type Alert = { message: string; form: HTMLFormElement };

export function FormValidationGuard() {
  const [alert, setAlert] = useState<Alert | null>(null);

  useEffect(() => {
    function isManaged(form: HTMLFormElement) {
      return form.dataset.formValidation === "managed";
    }

    function prepareForm(form: HTMLFormElement) {
      if (!isManaged(form)) form.noValidate = true;
    }

    function prepareForms(root: ParentNode) {
      if (root instanceof HTMLFormElement) prepareForm(root);
      root.querySelectorAll?.("form").forEach(prepareForm);
    }

    function showMissingField(form: HTMLFormElement) {
      form.querySelectorAll("[aria-invalid='true']").forEach((field) => field.removeAttribute("aria-invalid"));
      const field = firstInvalidField(form);
      if (!field) return;
      field.setAttribute("aria-invalid", "true");
      setAlert({ form, message: validationMessage(field) });
      window.requestAnimationFrame(() => {
        field.scrollIntoView({ behavior: "smooth", block: "center" });
        const focusTarget = field instanceof HTMLFieldSetElement ? field.querySelector<HTMLElement>("input, select, textarea") : field;
        focusTarget?.focus({ preventScroll: true });
      });
    }

    function handleSubmit(event: SubmitEvent) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || isManaged(form)) return;
      if (!firstInvalidField(form)) return;
      event.preventDefault();
      event.stopPropagation();
      showMissingField(form);
    }

    function handleInput(event: Event) {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const form = target.closest("form");
      if (!form || isManaged(form)) return;
      target.removeAttribute("aria-invalid");
      if (alert?.form === form) setAlert(null);
    }

    prepareForms(document);
    const observer = new MutationObserver((changes) => {
      for (const change of changes) for (const node of change.addedNodes) if (node instanceof Element) prepareForms(node);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("submit", handleSubmit, true);
    document.addEventListener("input", handleInput, true);
    document.addEventListener("change", handleInput, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("submit", handleSubmit, true);
      document.removeEventListener("input", handleInput, true);
      document.removeEventListener("change", handleInput, true);
    };
  }, [alert]);

  if (!alert) return null;
  return <div className="pointer-events-none fixed inset-x-4 top-4 z-[200] flex justify-center sm:top-6"><div className="notice-enter pointer-events-auto flex w-full max-w-xl items-start gap-3 rounded-2xl border border-red-200 bg-white px-4 py-3.5 text-sm text-red-900 shadow-[0_18px_55px_rgba(127,29,29,0.18)]" role="alert"><span className="grid size-8 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700"><CircleAlert className="size-4" /></span><div className="min-w-0 flex-1"><p className="font-bold">Falta información obligatoria</p><p className="mt-1 leading-5 text-red-800">{alert.message}</p></div><button aria-label="Cerrar alerta" className="grid size-8 shrink-0 place-items-center rounded-lg text-red-700 transition hover:bg-red-50" onClick={() => setAlert(null)} type="button"><X className="size-4" /></button></div></div>;
}

function firstInvalidField(form: HTMLFormElement) {
  const invalidControl = [...form.elements].find((element): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
    element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement
      ? !element.disabled && !element.validity.valid
      : false,
  );
  if (invalidControl) return invalidControl;
  return [...form.querySelectorAll<HTMLFieldSetElement>("fieldset[data-required-group]")].find((group) => !group.querySelector("input[type='checkbox']:checked, input[type='radio']:checked"));
}

function validationMessage(field: HTMLElement) {
  if (field instanceof HTMLFieldSetElement) return field.dataset.requiredGroup || `Completa el campo “${field.querySelector("legend")?.textContent?.trim() || "este campo"}”.`;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return "Revisa la información obligatoria.";
  const label = field.closest("label")?.querySelector("span")?.textContent?.trim()
    || field.labels?.[0]?.textContent?.trim()
    || field.closest("fieldset")?.querySelector("legend")?.textContent?.trim()
    || "este campo";
  const name = label.replace(/\s+/g, " ");
  if (field.validity.valueMissing) return `Completa el campo “${name}”.`;
  if (field.validity.tooShort) return `El campo “${name}” necesita más información.`;
  if (field.validity.typeMismatch || field.validity.patternMismatch) return `Escribe un valor válido en “${name}”.`;
  if (field.validity.rangeUnderflow || field.validity.rangeOverflow) return `Revisa el valor indicado en “${name}”.`;
  return `Revisa el campo “${name}”.`;
}
