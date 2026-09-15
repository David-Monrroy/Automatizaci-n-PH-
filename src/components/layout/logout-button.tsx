"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function logout() {
    setLoading(true);
    await authClient.signOut();
    router.push("/acceso");
    router.refresh();
  }

  return (
    <button
      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--muted)] transition hover:bg-slate-100 hover:text-[var(--foreground)] disabled:opacity-50"
      disabled={loading}
      onClick={logout}
      type="button"
    >
      <LogOut className="size-4" />
      {loading ? "Saliendo…" : "Cerrar sesión"}
    </button>
  );
}
