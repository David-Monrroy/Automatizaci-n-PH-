import { and, desc, eq, sql } from "drizzle-orm";

import { withPublicContext } from "@/db/public-context";
import { actividadesInforme, mantenimientoEjecuciones, planesMantenimiento, proveedores, solicitudes } from "@/db/schema";
import { validOperationalCompletionToken } from "@/lib/public-request-security";

type OperationalRequestKind = "MANTENIMIENTO" | "ACTIVIDAD_INFORME";

export async function getPublicOperationalCompletionData(slug: string, requestId: string, token: string, kind: OperationalRequestKind) {
  if (!validOperationalCompletionToken(requestId, kind, token)) return null;
  return withPublicContext(slug, async (transaction, tenant) => {
    await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`);
    const [request] = await transaction.select().from(solicitudes).where(and(eq(solicitudes.id, requestId), eq(solicitudes.tipoInformacion, kind), eq(solicitudes.estado, "PENDIENTE_VERIFICACION"))).limit(1);
    if (!request?.correoVerificadoAt || request.enviadaAt) return null;
    if (kind === "MANTENIMIENTO") {
      const providerId = typeof request.datosPropuestos.proveedorId === "string" ? request.datosPropuestos.proveedorId : "";
      const [provider] = providerId ? await transaction.select().from(proveedores).where(eq(proveedores.id, providerId)).limit(1) : [];
      const [plan] = request.registroObjetivoId ? await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, request.registroObjetivoId)).limit(1) : [];
      const [execution] = plan ? await transaction.select().from(mantenimientoEjecuciones).where(eq(mantenimientoEjecuciones.planId, plan.id)).orderBy(desc(mantenimientoEjecuciones.fechaProgramada)).limit(1) : [];
      return { tenant, request, provider: provider ?? null, plan: plan ?? null, execution: execution ?? null, activity: null };
    }
    const [activity] = request.registroObjetivoId ? await transaction.select().from(actividadesInforme).where(eq(actividadesInforme.id, request.registroObjetivoId)).limit(1) : [];
    return { tenant, request, provider: null, plan: null, execution: null, activity: activity ?? null };
  });
}
