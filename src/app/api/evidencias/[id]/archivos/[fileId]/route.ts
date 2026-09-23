import { and, eq } from "drizzle-orm";

import { withActorContext } from "@/db/context";
import { evidenciaArchivos } from "@/db/schema";
import { getCurrentActor } from "@/lib/current-actor";
import { loadEvidence } from "@/lib/evidence-storage";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return new Response("No autenticado", { status: 401 });
  if (actor.role !== "ADMIN_CONJUNTO" || !actor.conjuntoId) return new Response("No autorizado", { status: 403 });
  const { id, fileId } = await params;
  const file = await withActorContext(actor, async (transaction) => {
    const [record] = await transaction.select().from(evidenciaArchivos).where(and(eq(evidenciaArchivos.id, fileId), eq(evidenciaArchivos.evidenciaId, id))).limit(1);
    return record;
  });
  if (!file) return new Response("Archivo no encontrado", { status: 404 });
  try {
    const bytes = await loadEvidence(file.storageKey);
    const fileName = file.nombreArchivo.replace(/["\\\r\n]/g, "_");
    return new Response(bytes, { headers: { "Content-Type": file.mimeType, "Content-Length": String(bytes.byteLength), "Content-Disposition": `inline; filename="${fileName}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("El archivo no está disponible", { status: 404 });
  }
}
