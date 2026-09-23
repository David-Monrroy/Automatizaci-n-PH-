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
      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[var(--muted)] transition hover:bg-white hover:text-[var(--foreground)] hover:shadow-sm disabled:opacity-50"
      disabled={loading}
      onClick={logout}
      type="button"
    >
      <LogOut className="size-4" />
      {loading ? "Saliendo…" : "Cerrar sesión"}
    </button>
  );
}
