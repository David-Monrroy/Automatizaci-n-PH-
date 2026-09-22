import { and, eq, sql } from "drizzle-orm";

import { withPublicContext } from "@/db/public-context";
import { proveedores, solicitudes } from "@/db/schema";
import { validProviderCompletionToken } from "@/lib/public-request-security";

export async function getPublicProviderCompletionData(slug: string, requestId: string, token: string) {
  if (!validProviderCompletionToken(requestId, token)) return null;
  return withPublicContext(slug, async (transaction, tenant) => {
    await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`);
    const [request] = await transaction
      .select()
      .from(solicitudes)
      .where(and(eq(solicitudes.id, requestId), eq(solicitudes.tipoInformacion, "PROVEEDOR"), eq(solicitudes.estado, "PENDIENTE_VERIFICACION")))
      .limit(1);
    if (!request?.correoVerificadoAt || request.enviadaAt) return null;

    const [provider] = request.registroObjetivoId
      ? await transaction.select().from(proveedores).where(eq(proveedores.id, request.registroObjetivoId)).limit(1)
      : [];
    if (request.operacion !== "NUEVA" && !provider?.activo) return null;
    return { tenant, request, provider: provider ?? null };
  });
}
