import { and, asc, eq, sql } from "drizzle-orm";

import { withPublicContext } from "@/db/public-context";
import { operadorGestiones, operadoresTuristicos, propietarios, propietarioUnidades, solicitudes, unidades } from "@/db/schema";
import { validOperatorCompletionToken } from "@/lib/public-request-security";

export async function getPublicOperatorCompletionData(slug: string, requestId: string, token: string) {
  if (!validOperatorCompletionToken(requestId, token)) return null;
  return withPublicContext(slug, async (transaction, tenant) => {
    await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`);
    const [request] = await transaction
      .select()
      .from(solicitudes)
      .where(and(
        eq(solicitudes.id, requestId),
        eq(solicitudes.tipoInformacion, "OPERADOR_TURISTICO"),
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
    const managements = await transaction
      .select({
        id: operadorGestiones.id,
        unitId: operadorGestiones.unidadId,
        operatorName: operadoresTuristicos.nombre,
        personType: operadoresTuristicos.tipoPersona,
        documentType: operadoresTuristicos.tipoDocumento,
        documentNumber: operadoresTuristicos.numeroDocumento,
        email: operadoresTuristicos.correo,
        phone: operadoresTuristicos.telefono,
        agency: operadoresTuristicos.empresaAgencia,
        authorizesManagement: operadorGestiones.autorizaGestion,
        observations: operadorGestiones.observaciones,
        active: operadorGestiones.activo,
        tower: unidades.torre,
        unitCode: unidades.codigo,
      })
      .from(operadorGestiones)
      .innerJoin(operadoresTuristicos, eq(operadoresTuristicos.id, operadorGestiones.operadorId))
      .innerJoin(unidades, eq(unidades.id, operadorGestiones.unidadId))
      .where(eq(operadorGestiones.propietarioId, owner.id))
      .orderBy(asc(operadoresTuristicos.nombre));

    return { tenant, request, owner, units: ownerUnits, managements };
  });
}
