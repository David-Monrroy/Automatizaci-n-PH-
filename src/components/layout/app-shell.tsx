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

import type { Actor } from "@/lib/authorization";
import { LogoutButton } from "./logout-button";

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
  { label: "Actividades", icon: CalendarDays, href: "/panel/actividades" },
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
  return (
    <div className="min-h-screen min-w-0 lg:fixed lg:inset-0 lg:grid lg:h-screen lg:grid-cols-[260px_minmax(0,1fr)] lg:overflow-hidden">
      <aside className="subtle-scrollbar hidden border-r border-[var(--line)] bg-white p-5 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto">
        <div className="flex items-center gap-3 px-2 py-2">
          <span className="grid size-10 place-items-center rounded-xl bg-[var(--primary)] text-white">
            <Building2 className="size-5" />
          </span>
          <div>
            <p className="font-semibold">Gestión PH</p>
            <p className="text-xs text-[var(--muted)]">Administración</p>
          </div>
        </div>

        <nav className="mt-9 space-y-1">
          {navigation.map(({ label, icon: Icon, href }) => {
            const className = `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
              active === label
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
                href={href}
                key={label}
              >
                {content}
              </Link>
            ) : (
              <div
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                active === label ? "bg-teal-50 font-semibold text-[var(--primary)]" : "text-[var(--muted)]"
              }`}
              key={label}
            >
                {content}
              </div>
            );
          })}
        </nav>

        <div className="mt-auto rounded-2xl bg-slate-50 p-4">
          <p className="truncate text-sm font-medium">{actor.nombre}</p>
          <p className="mt-1 truncate text-xs text-[var(--muted)]">{actor.correo}</p>
          <div className="mt-3 border-t border-[var(--line)] pt-2">
            <LogoutButton />
          </div>
        </div>
      </aside>

      <div className="subtle-scrollbar min-w-0 lg:h-screen lg:overflow-y-auto">
        <header className="flex min-h-20 items-center justify-between border-b border-[var(--line)] bg-white px-5 sm:px-8 lg:sticky lg:top-0 lg:z-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
              Panel del conjunto
            </p>
            <p className="mt-1 font-semibold">{actor.conjuntoNombre}</p>
          </div>
          <div className="lg:hidden">
            <LogoutButton />
          </div>
        </header>
        <main className="min-w-0 overflow-x-hidden p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
