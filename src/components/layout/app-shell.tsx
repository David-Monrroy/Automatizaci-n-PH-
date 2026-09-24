import {
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  History,
  Home,
  Link2,
  Settings,
  Users,
  UserRoundCheck,
  UserRoundCog,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { and, desc, eq, isNotNull } from "drizzle-orm";
import { withActorContext } from "@/db/context";
import { solicitudes } from "@/db/schema";
import type { Actor } from "@/lib/authorization";
import { LogoutButton } from "./logout-button";
import { PendingRequestAlert } from "./pending-request-alert";

const navigation = [
  { label: "Inicio", icon: Home, href: "/panel" },
  { label: "Solicitudes", icon: ClipboardList, href: "/panel/solicitudes" },
  { label: "Formularios", icon: Link2, href: "/panel/formularios" },
  { label: "Propietarios", icon: Users, href: "/panel/propietarios" },
  { label: "Empleados autorizados", icon: UserRoundCheck, href: "/panel/empleados" },
  { label: "Operadores turísticos", icon: UserRoundCog, href: "/panel/operadores" },
  { label: "Proveedores", icon: BriefcaseBusiness, href: "/panel/proveedores" },
  { label: "Mantenimientos", icon: Wrench, href: "/panel/mantenimientos" },
  { label: "Evidencias", icon: FileCheck2, href: "/panel/evidencias" },
  { label: "Novedades", icon: CalendarDays, href: "/panel/actividades" },
  { label: "Historial", icon: History, href: "/panel/historial" },
  { label: "Configuración", icon: Settings },
];

export function AppShell({
  actor,
  active = "Inicio",
  children,
}: {
  actor: Actor;
  active?: string;
  children: ReactNode;
}) {
  return <AppShellContent actor={actor} active={active}>{children}</AppShellContent>;
}

async function AppShellContent({ actor, active, children }: { actor: Actor; active: string; children: ReactNode }) {
  const pendingRequests = await withActorContext(actor, (transaction) => transaction
    .select({ id: solicitudes.id, codigo: solicitudes.codigo })
    .from(solicitudes)
    .where(and(eq(solicitudes.estado, "PENDIENTE"), isNotNull(solicitudes.enviadaAt)))
    .orderBy(desc(solicitudes.createdAt))
    .limit(20));

  return (
    <div className="app-frame min-h-screen min-w-0 lg:fixed lg:inset-0 lg:grid lg:h-screen lg:grid-cols-[276px_minmax(0,1fr)] lg:overflow-hidden">
      <aside className="app-sidebar subtle-scrollbar border-b border-[var(--line)] p-4 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-5">
        <div className="flex items-center justify-between gap-4 lg:block">
          <div className="flex items-center gap-3 px-1 py-1 lg:px-2 lg:py-2">
          <span className="brand-mark grid size-11 place-items-center rounded-2xl text-white">
            <Building2 className="size-5" />
          </span>
          <div>
            <p className="font-semibold">Gestión PH</p>
            <p className="text-xs text-[var(--muted)]">Administración</p>
          </div>
          </div>
          <div className="lg:hidden"><LogoutButton /></div>
        </div>

        <nav className="app-navigation subtle-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:mt-9 lg:block lg:space-y-1 lg:overflow-x-visible lg:pb-0">
          {navigation.map(({ label, icon: Icon, href }) => {
            const isActive = active === label;
            const className = `nav-link flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
              isActive
                ? "bg-teal-50 font-semibold text-[var(--primary)]"
                : "text-[var(--muted)]"
            }`;
            const content = (
              <>
                <Icon className="size-4" />
                {label}
              </>
            );

            return href ? (
              <Link
                className={`${className} hover:bg-slate-50`}
                data-active={isActive}
                href={href}
                key={label}
              >
                {content}
              </Link>
            ) : (
              <div
              className={`nav-link flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                isActive ? "bg-teal-50 font-semibold text-[var(--primary)]" : "text-[var(--muted)]"
              }`}
              data-active={isActive}
              key={label}
            >
                {content}
              </div>
            );
          })}
        </nav>

        <div className="user-card mt-auto hidden rounded-2xl bg-slate-50 p-4 lg:block">
          <p className="truncate text-sm font-medium">{actor.nombre}</p>
          <p className="mt-1 truncate text-xs text-[var(--muted)]">{actor.correo}</p>
          <div className="mt-3 border-t border-[var(--line)] pt-2">
            <LogoutButton />
          </div>
        </div>
      </aside>

      <div className="app-scroll subtle-scrollbar min-w-0 lg:h-screen lg:overflow-y-auto">
        <header className="app-topbar flex min-h-20 items-center justify-between border-b border-[var(--line)] bg-white px-5 sm:px-8 lg:sticky lg:top-0 lg:z-20">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              Panel del conjunto
            </p>
            <p className="mt-1 font-semibold">{actor.conjuntoNombre}</p>
          </div>
          <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:inline-flex">Sesión protegida</span>
        </header>
        <main className="app-content min-w-0 overflow-x-hidden p-5 sm:p-8 lg:p-9"><PendingRequestAlert requests={pendingRequests} />{children}</main>
      </div>
    </div>
  );
}
