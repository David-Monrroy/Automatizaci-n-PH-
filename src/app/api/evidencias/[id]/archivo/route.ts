import { eq } from "drizzle-orm";

import { withActorContext } from "@/db/context";
import { evidenciasMantenimiento } from "@/db/schema";
import { getCurrentActor } from "@/lib/current-actor";
import { loadEvidence } from "@/lib/evidence-storage";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return new Response("No autenticado", { status: 401 });
  if (actor.role !== "ADMIN_CONJUNTO" || !actor.conjuntoId) return new Response("No autorizado", { status: 403 });
  const { id } = await params;
  const evidence = await withActorContext(actor, async (transaction) => { const [record] = await transaction.select().from(evidenciasMantenimiento).where(eq(evidenciasMantenimiento.id, id)).limit(1); return record; });
  if (!evidence) return new Response("Archivo no encontrado", { status: 404 });
  try {
    const bytes = await loadEvidence(evidence.storageKey);
    const fileName = evidence.nombreArchivo.replace(/["\\\r\n]/g, "_");
    return new Response(bytes, { headers: { "Content-Type": evidence.mimeType, "Content-Length": String(bytes.byteLength), "Content-Disposition": `inline; filename="${fileName}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response("El archivo no está disponible", { status: 404 }); }
}
