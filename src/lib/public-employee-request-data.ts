import { and, asc, eq, sql } from "drizzle-orm";

import { withPublicContext } from "@/db/public-context";
import { empleadoAutorizaciones, empleadosAutorizados, propietarios, propietarioUnidades, solicitudes, unidades } from "@/db/schema";
import { validEmployeeCompletionToken } from "@/lib/public-request-security";

export async function getPublicEmployeeCompletionData(slug: string, requestId: string, token: string) {
  if (!validEmployeeCompletionToken(requestId, token)) return null;
  return withPublicContext(slug, async (transaction, tenant) => {
    await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`);
    const [request] = await transaction
      .select()
      .from(solicitudes)
      .where(and(
        eq(solicitudes.id, requestId),
        eq(solicitudes.tipoInformacion, "EMPLEADO_AUTORIZADO"),
        eq(solicitudes.estado, "PENDIENTE_VERIFICACION"),
      ))
      .limit(1);
    if (!request?.correoVerificadoAt || request.enviadaAt || !request.registroObjetivoId) return null;

    const [owner] = await transaction.select().from(propietarios).where(eq(propietarios.id, request.registroObjetivoId)).limit(1);
    if (!owner?.activo) return null;
    const ownerUnits = await transaction
      .select({ id: unidades.id, tower: unidades.torre, code: unidades.codigo })
      .from(propietarioUnidades)
      .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
      .where(and(
        eq(propietarioUnidades.propietarioId, owner.id),
        eq(propietarioUnidades.activo, true),
        eq(unidades.activo, true),
      ))
      .orderBy(asc(unidades.torre), asc(unidades.codigo));
    const authorizations = await transaction
      .select({
        id: empleadoAutorizaciones.id,
        unitId: empleadoAutorizaciones.unidadId,
        employeeName: empleadosAutorizados.nombre,
        documentType: empleadosAutorizados.tipoDocumento,
        documentNumber: empleadosAutorizados.numeroDocumento,
        phone: empleadosAutorizados.telefono,
        labor: empleadoAutorizaciones.labor,
        days: empleadoAutorizaciones.diasAutorizados,
        startTime: empleadoAutorizaciones.horaInicio,
        endTime: empleadoAutorizaciones.horaFin,
        startDate: empleadoAutorizaciones.fechaInicio,
        endDate: empleadoAutorizaciones.fechaFin,
        entryAllowed: empleadoAutorizaciones.autorizaIngreso,
        active: empleadoAutorizaciones.activo,
        tower: unidades.torre,
        unitCode: unidades.codigo,
      })
      .from(empleadoAutorizaciones)
      .innerJoin(empleadosAutorizados, eq(empleadosAutorizados.id, empleadoAutorizaciones.empleadoId))
      .innerJoin(unidades, eq(unidades.id, empleadoAutorizaciones.unidadId))
      .where(eq(empleadoAutorizaciones.propietarioId, owner.id))
      .orderBy(asc(empleadosAutorizados.nombre));

    return { tenant, request, owner, units: ownerUnits, authorizations };
  });
}
