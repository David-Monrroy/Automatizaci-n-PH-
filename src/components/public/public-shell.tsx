import { Building2, LockKeyhole } from "lucide-react";

export function PublicShell({ tenantName, children }: { tenantName: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#e8f4f2_0%,#f4f7f8_34%,#f4f7f8_100%)] px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-4xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-[var(--primary)] text-white"><Building2 className="size-5" /></span>
            <div><p className="font-semibold">{tenantName}</p><p className="text-xs text-[var(--muted)]">Portal de solicitudes</p></div>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[var(--muted)] shadow-sm"><LockKeyhole className="size-3.5" /> Formulario protegido</span>
        </header>
        {children}
        <footer className="mt-7 text-center text-xs text-[var(--muted)]">Gestión PH · La información se usa únicamente para gestionar esta solicitud.</footer>
      </div>
    </main>
  );
}
