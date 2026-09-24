"use client";

import { BellRing, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type PendingRequest = { id: string; codigo: string };

export function PendingRequestAlert({ requests }: { requests: PendingRequest[] }) {
  const router = useRouter();
  const [dismissedRequests, setDismissedRequests] = useState<string[]>([]);
  const visibleRequests = requests.filter((request) => !dismissedRequests.includes(request.id) && (typeof window === "undefined" || sessionStorage.getItem(dismissedKey(request.id)) !== "1"));

  useEffect(() => {
    const refreshTimer = window.setInterval(() => router.refresh(), 30_000);
    return () => window.clearInterval(refreshTimer);
  }, [router]);

  if (!visibleRequests.length) return null;

  const request = visibleRequests[0];
  if (!request) return null;
  const requestId = request.id;
  const message = visibleRequests.length === 1
    ? "Tienes una solicitud pendiente de revisión."
    : `Tienes ${visibleRequests.length} solicitudes pendientes de revisión.`;

  function dismiss(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    sessionStorage.setItem(dismissedKey(requestId), "1");
    setDismissedRequests((current) => [...current, requestId]);
  }

  return (
    <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-amber-950 shadow-sm" role="status">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700"><BellRing className="size-4" /></span>
      <Link className="min-w-0 flex-1 rounded-lg outline-none transition hover:text-amber-800 focus-visible:ring-2 focus-visible:ring-amber-500" href={`/panel/solicitudes/${request.id}`}>
        <p className="text-sm font-semibold">Nueva solicitud pendiente</p>
        <p className="mt-0.5 text-sm leading-5 text-amber-800">{message} Abre {request.codigo} para revisarla.</p>
      </Link>
      <button aria-label="Descartar notificación" className="grid size-8 shrink-0 place-items-center rounded-lg text-amber-700 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500" onClick={dismiss} type="button"><X className="size-4" /></button>
    </div>
  );
}

function dismissedKey(id: string) {
  return `gestion-ph:solicitud-descartada:${id}`;
}
