import { Building2, CheckCircle2 } from "lucide-react";

import { LoginForm } from "@/components/auth/login-form";

export default function AccesoPage() {
  return (
    <main className="login-shell grid min-h-screen lg:grid-cols-[1.08fr_0.92fr]">
      <section className="login-visual hidden p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div className="flex items-center gap-3 text-lg font-semibold">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur">
            <Building2 className="size-6" />
          </span>
          Gestión PH
        </div>

        <div className="max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-200">
            Administración centralizada
          </p>
          <h1 className="mt-5 max-w-2xl text-5xl font-semibold leading-[1.08] tracking-[-0.04em] xl:text-6xl">
            Información clara para gestionar cada conjunto.
          </h1>
          <div className="mt-9 space-y-4 text-teal-50">
            {[
              "Información aislada y protegida por conjunto",
              "Procesos trazables desde la solicitud hasta su cierre",
              "Mantenimientos y evidencias en un solo lugar",
            ].map((item) => (
              <p className="login-feature flex items-center gap-3" key={item}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/10"><CheckCircle2 className="size-4 text-amber-300" /></span>
                {item}
              </p>
            ))}
          </div>
        </div>

        <p className="text-sm text-teal-200">Acceso exclusivo para personal autorizado.</p>
      </section>

      <section className="login-form-side flex items-center justify-center p-6 sm:p-10 xl:p-14">
        <div className="login-card w-full max-w-md rounded-[2rem] border border-[var(--line)] bg-white/95 p-7 sm:p-10">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="brand-mark grid size-11 place-items-center rounded-2xl text-white">
              <Building2 className="size-5" />
            </span>
            <span className="font-semibold">Gestión PH</span>
          </div>
          <span className="inline-flex rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">Bienvenido</span>
          <h2 className="mt-4 text-3xl font-semibold tracking-[-0.035em]">Inicia sesión</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            El sistema abrirá automáticamente el panel del conjunto que tienes asignado.
          </p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
