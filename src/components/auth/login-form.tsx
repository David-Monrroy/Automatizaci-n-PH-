"use client";

import { LoaderCircle, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");

    const result = await authClient.signIn.email({ email, password });

    if (result.error) {
      setError("El correo o la contraseña no son correctos.");
      setLoading(false);
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="email">
          Correo electrónico
        </label>
        <input
          autoComplete="email"
          className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none transition focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
          id="email"
          name="email"
          placeholder="administracion@conjunto.com"
          required
          type="email"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="password">
          Contraseña
        </label>
        <input
          autoComplete="current-password"
          className="h-12 w-full rounded-xl border border-[var(--line)] bg-white px-4 outline-none transition focus:border-[var(--primary)] focus:ring-3 focus:ring-teal-100"
          id="password"
          minLength={12}
          name="password"
          required
          type="password"
        />
      </div>

      {error ? (
        <p aria-live="polite" className="notice-enter rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <button
        className="action-button flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 font-semibold text-white transition hover:bg-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={loading}
        type="submit"
      >
        {loading ? <LoaderCircle className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />}
        {loading ? "Ingresando…" : "Iniciar sesión"}
      </button>
    </form>
  );
}
