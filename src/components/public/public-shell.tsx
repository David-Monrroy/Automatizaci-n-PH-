import { Building2, LockKeyhole } from "lucide-react";

export function PublicShell({ tenantName, children }: { tenantName: string; children: React.ReactNode }) {
  return (
    <main className="public-portal min-h-screen px-4 py-8 sm:px-6 sm:py-12">
      <div className="relative z-10 mx-auto w-full max-w-4xl">
        <header className="public-header mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="brand-mark grid size-12 place-items-center rounded-2xl text-white"><Building2 className="size-5" /></span>
            <div><p className="font-semibold">{tenantName}</p><p className="text-xs text-[var(--muted)]">Portal de solicitudes</p></div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/80 px-3.5 py-2 text-xs font-semibold text-[var(--muted)] shadow-sm backdrop-blur"><LockKeyhole className="size-3.5 text-emerald-600" /> Formulario protegido</span>
        </header>
        <div className="public-content">{children}</div>
        <footer className="mt-7 text-center text-xs text-[var(--muted)]">Gestión PH · La información se usa únicamente para gestionar esta solicitud.</footer>
      </div>
    </main>
  );
}
