import { Building2, CheckCircle2 } from "lucide-react";

import { LoginForm } from "@/components/auth/login-form";

export default function AccesoPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <section className="hidden bg-[var(--primary-strong)] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3 text-lg font-semibold">
          <span className="grid size-11 place-items-center rounded-xl bg-white/10">
            <Building2 className="size-6" />
          </span>
          Gestión PH
        </div>

        <div className="max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-200">
            Administración centralizada
          </p>
          <h1 className="mt-4 text-5xl font-semibold leading-tight">
            Información clara para gestionar cada conjunto.
          </h1>
          <div className="mt-9 space-y-4 text-teal-50">
            {[
              "Información aislada y protegida por conjunto",
              "Procesos trazables desde la solicitud hasta su cierre",
              "Mantenimientos y evidencias en un solo lugar",
            ].map((item) => (
              <p className="flex items-center gap-3" key={item}>
                <CheckCircle2 className="size-5 text-[var(--accent)]" />
                {item}
              </p>
            ))}
          </div>
        </div>

        <p className="text-sm text-teal-200">Acceso exclusivo para personal autorizado.</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md rounded-3xl border border-[var(--line)] bg-white p-7 shadow-[0_24px_80px_rgba(17,66,70,0.10)] sm:p-10">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-[var(--primary)]">
              <Building2 className="size-5" />
            </span>
            <span className="font-semibold">Gestión PH</span>
          </div>
          <p className="text-sm font-semibold text-[var(--primary)]">Bienvenido</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Inicia sesión</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            El sistema abrirá automáticamente el panel del conjunto que tienes asignado.
          </p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
