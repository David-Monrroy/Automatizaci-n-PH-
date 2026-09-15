import { SuperadminShell } from "@/components/superadmin/superadmin-shell";
import { requireSuperadmin } from "@/lib/superadmin";

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireSuperadmin();

  return (
    <SuperadminShell correo={actor.correo} nombre={actor.nombre}>
      <div className="mx-auto max-w-7xl">{children}</div>
    </SuperadminShell>
  );
}
