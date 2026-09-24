"use client";

import { TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";

export function PublicRequestForm({
  action,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  children: React.ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  function showValidationAlert() {
    const firstInvalid = firstInvalidField(formRef.current);
    if (!firstInvalid) return;

    firstInvalid.setAttribute("aria-invalid", "true");
    const label = firstInvalid instanceof HTMLFieldSetElement
      ? firstInvalid.dataset.requiredFileGroup
      : firstInvalid.closest("label")?.querySelector("span")?.textContent?.trim();
    let message = "Completa los campos obligatorios para continuar.";

    if (firstInvalid instanceof HTMLInputElement && firstInvalid.name === "consentimiento") {
      message = "Debes confirmar la autorización para continuar.";
    } else if (firstInvalid instanceof HTMLFieldSetElement) {
      message = firstInvalid.dataset.requiredFileGroup || message;
    } else if (firstInvalid.validity.valueMissing) {
      message = label ? `Completa el campo “${label}”.` : message;
    } else if (firstInvalid.validity.typeMismatch || firstInvalid.validity.patternMismatch) {
      message = label ? `Escribe un valor válido en “${label}”.` : "Escribe un valor válido para continuar.";
    } else if (firstInvalid.validity.tooShort) {
      message = label ? `El campo “${label}” necesita más información.` : "Uno de los campos necesita más información.";
    }

    setValidationMessage(message);
    window.requestAnimationFrame(() => {
      firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
      const focusTarget = firstInvalid instanceof HTMLFieldSetElement
        ? firstInvalid.querySelector<HTMLElement>("input[type='file']")
        : firstInvalid;
      focusTarget?.focus({ preventScroll: true });
    });
  }

  return (
    <form
      action={action}
      className="space-y-5"
      data-form-validation="managed"
      noValidate
      onChange={(event) => {
        event.target.removeAttribute("aria-invalid");
        setValidationMessage(null);
      }}
      onSubmit={(event) => {
        if (firstInvalidField(event.currentTarget)) {
          event.preventDefault();
          showValidationAlert();
        }
      }}
      ref={formRef}
    >
      {validationMessage ? (
        <div className="notice-enter flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Revisa la información del formulario</p>
            <p className="mt-1">{validationMessage}</p>
          </div>
        </div>
      ) : null}
      {children}
    </form>
  );
}

function firstInvalidField(form: HTMLFormElement | null) {
  if (!form) return null;
  const invalidControl = [...form.elements].find((element): element is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
    (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement)
    && !element.disabled
    && !element.validity.valid,
  );
  if (invalidControl) return invalidControl;
  return [...form.querySelectorAll<HTMLFieldSetElement>("fieldset[data-required-file-group]")]
    .find((group) => ![...group.querySelectorAll<HTMLInputElement>("input[type='file']")].some((input) => input.files?.length));
}
