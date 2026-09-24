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
    const firstInvalid = formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(":invalid");
    const label = firstInvalid?.closest("label")?.querySelector("span")?.textContent?.trim();
    let message = "Completa los campos obligatorios para continuar.";

    if (firstInvalid?.name === "consentimiento") {
      message = "Debes confirmar la autorización para continuar.";
    } else if (firstInvalid?.validity.valueMissing) {
      message = label ? `Completa el campo “${label}”.` : message;
    } else if (firstInvalid?.validity.typeMismatch || firstInvalid?.validity.patternMismatch) {
      message = label ? `Escribe un valor válido en “${label}”.` : "Escribe un valor válido para continuar.";
    } else if (firstInvalid?.validity.tooShort) {
      message = label ? `El campo “${label}” necesita más información.` : "Uno de los campos necesita más información.";
    }

    setValidationMessage(message);
    window.requestAnimationFrame(() => firstInvalid?.focus());
  }

  return (
    <form
      action={action}
      className="space-y-5"
      data-form-validation="managed"
      onChange={() => setValidationMessage(null)}
      onInvalid={(event) => {
        event.preventDefault();
        showValidationAlert();
      }}
      onSubmit={(event) => {
        if (!event.currentTarget.checkValidity()) {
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
