"use client";

import { Building2, Home, Shield, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { LogoutButton } from "@/components/layout/logout-button";

const navigation = [
  { href: "/superadmin", label: "Resumen", icon: Home },
  { href: "/superadmin/conjuntos", label: "Conjuntos", icon: Building2 },
  { href: "/superadmin/administradores", label: "Administradores", icon: UsersRound },
];

export function SuperadminShell({
  nombre,
  correo,
  children,
}: {
  nombre: string;
  correo: string;
  children: ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="app-frame min-h-screen min-w-0 lg:fixed lg:inset-0 lg:grid lg:h-screen lg:grid-cols-[276px_minmax(0,1fr)] lg:overflow-hidden">
      <aside className="app-sidebar subtle-scrollbar border-b border-[var(--line)] p-4 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-5">
        <div className="flex items-center justify-between gap-4 lg:block">
          <div className="flex items-center gap-3 px-1 py-1 lg:px-2 lg:py-2">
            <span className="brand-mark grid size-11 place-items-center rounded-2xl text-white">
              <Shield className="size-5" />
            </span>
            <div>
              <p className="font-semibold">Gestión PH</p>
              <p className="text-xs text-[var(--muted)]">Superadministración</p>
            </div>
          </div>
          <div className="lg:hidden">
            <LogoutButton />
          </div>
        </div>

        <nav className="app-navigation subtle-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1 lg:mt-9 lg:block lg:space-y-1 lg:overflow-x-visible lg:pb-0">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = href === "/superadmin" ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                className={`nav-link flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
                  active
                    ? "bg-teal-50 font-semibold text-[var(--primary)]"
                    : "text-[var(--muted)] hover:bg-slate-50"
                }`}
                data-active={active}
                href={href}
                key={href}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="user-card mt-auto hidden rounded-2xl bg-slate-50 p-4 lg:block">
          <p className="truncate text-sm font-medium">{nombre}</p>
          <p className="mt-1 truncate text-xs text-[var(--muted)]">{correo}</p>
          <div className="mt-3 border-t border-[var(--line)] pt-2">
            <LogoutButton />
          </div>
        </div>
      </aside>

      <main className="app-content app-scroll subtle-scrollbar min-w-0 p-5 sm:p-8 lg:h-screen lg:overflow-y-auto lg:p-9">{children}</main>
    </div>
  );
}
