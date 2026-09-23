"use server";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withActorContext, type AppTransaction } from "@/db/context";
import {
  actividadContadores,
  actividadesInforme,
  auditoria,
  conjuntos,
  empleadoAutorizaciones,
  empleadoContadores,
  empleadosAutorizados,
  mascotas,
  mantenimientoContadores,
  mantenimientoEjecuciones,
  operadorContadores,
  operadorGestiones,
  operadoresTuristicos,
  propietarios,
  propietarioUnidades,
  proveedorContadores,
  proveedores,
  planesMantenimiento,
  solicitudNotificaciones,
  solicitudes,
  unidades,
  vehiculos,
} from "@/db/schema";
import { activitySchema } from "@/lib/activities";
import type { Actor } from "@/lib/authorization";
import { requestDecisionEmail } from "@/lib/email";
import { employeeRequestProposalSchema } from "@/lib/employees";
import { normalizeProviderValues, providerRequestProposalSchema } from "@/lib/providers";
import { maintenancePlanSchema, reminderDate } from "@/lib/maintenance";
import { insertRecurringExecutions } from "@/lib/maintenance-schedule";
import { requireTenantAdmin } from "@/lib/tenant";
import { operatorRequestProposalSchema } from "@/lib/tourist-operators";

const documentTypes = ["CC", "CE", "PASAPORTE", "NIT", "OTRO"] as const;
const vehicleTypes = ["AUTOMOVIL", "MOTO", "BICICLETA", "OTRO"] as const;
const requestIdSchema = z.uuid("La solicitud no es válida");
const adminNoteSchema = z.string().trim().max(2000, "La observación es demasiado larga");
const rejectionReasonSchema = z.string().trim().min(10, "Escribe un motivo de al menos 10 caracteres").max(2000, "El motivo es demasiado largo");

const apartmentSchema = z.object({
  torre: z.string().trim().max(80),
  codigo: z.string().trim().min(1, "La solicitud no contiene un apartamento válido").max(40),
});
const vehicleSchema = z.object({
  placa: z.string().trim().min(2, "La solicitud contiene una placa inválida").max(20),
  tipo: z.enum(vehicleTypes),
  marca: z.string().trim().max(80).optional(),
  modelo: z.string().trim().max(80).optional(),
  color: z.string().trim().max(60).optional(),
});
const petSchema = z.object({
  nombre: z.string().trim().min(1, "La solicitud contiene una mascota sin nombre").max(120),
  especie: z.string().trim().min(2, "La solicitud contiene una mascota sin tipo").max(80),
  raza: z.string().trim().max(120).optional(),
  color: z.string().trim().max(80).optional(),
});
const newOwnerSchema = z.object({
  tipoDocumento: z.enum(documentTypes),
  numeroDocumento: z.string().trim().min(3).max(40),
  nombre: z.string().trim().min(2).max(180),
  correo: z.email().max(320),
  telefono: z.string().trim().max(40).optional(),
  observaciones: z.string().trim().max(2000).optional(),
});
const ownerChangesSchema = z.object({
  nombre: z.string().trim().min(2).max(180).optional(),
  correo: z.email().max(320).optional(),
  telefono: z.string().trim().max(40).optional(),
  observaciones: z.string().trim().max(2000).optional(),
});
const newRequestSchema = z.object({
  propietario: newOwnerSchema,
  apartamentos: z.array(apartmentSchema).min(1, "La solicitud debe incluir al menos un apartamento").max(10),
  vehiculos: z.array(vehicleSchema).max(10).optional(),
  mascotas: z.array(petSchema).max(10).optional(),
});
const updateRequestSchema = z.object({
  propietario: ownerChangesSchema,
  apartamentos: z.array(apartmentSchema).max(10).optional(),
  vehiculos: z.array(vehicleSchema).max(10).optional(),
  mascotas: z.array(petSchema).max(10).optional(),
});

export async function approveOwnerRequestAction(requestId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const path = requestPath(requestId);
  const requestMetadataValue = await requestMetadata();

  try {
    const id = requestIdSchema.parse(requestId);
    const adminNote = adminNoteSchema.parse(String(formData.get("observaciones") ?? ""));

    const ownerId = await withActorContext(actor, async (transaction) => {
      await lockRequest(transaction, id);
      const [request] = await transaction.select().from(solicitudes).where(eq(solicitudes.id, id)).limit(1);
      if (!request) throw new Error("La solicitud no existe");
      if (!["PROPIETARIO", "EMPLEADO_AUTORIZADO", "OPERADOR_TURISTICO", "PROVEEDOR", "MANTENIMIENTO", "ACTIVIDAD_INFORME"].includes(request.tipoInformacion)) {
        throw new Error("Este tipo de solicitud todavía no se puede aprobar");
      }
      if (request.estado !== "PENDIENTE") throw new Error("La solicitud ya fue procesada o todavía no está verificada");
      if (!request.correoVerificadoAt) throw new Error("El correo de la solicitud todavía no está verificado");
      if (!request.enviadaAt) throw new Error("La solicitud todavía no fue enviada por el usuario");

      let ownerId: string;
      if (request.tipoInformacion === "MANTENIMIENTO") {
        ownerId = await applyMaintenanceRequest(transaction, actor, request.registroObjetivoId, request.operacion, request.datosPropuestos, id);
      } else if (request.tipoInformacion === "ACTIVIDAD_INFORME") {
        ownerId = await applyActivityRequest(transaction, actor, request.registroObjetivoId, request.operacion, request.datosPropuestos, request.solicitanteNombre, request.solicitanteCorreo, id);
      } else if (request.tipoInformacion === "PROVEEDOR") {
        ownerId = await applyProviderRequest(transaction, actor, request.registroObjetivoId, request.operacion, request.datosPropuestos, id);
      } else if (request.tipoInformacion === "EMPLEADO_AUTORIZADO") {
        if (!request.registroObjetivoId) throw new Error("La solicitud no tiene un propietario relacionado");
        ownerId = request.registroObjetivoId;
        await applyEmployeeRequest(transaction, actor, ownerId, request.operacion, request.datosPropuestos, id);
      } else if (request.tipoInformacion === "OPERADOR_TURISTICO") {
        if (!request.registroObjetivoId) throw new Error("La solicitud no tiene un propietario relacionado");
        ownerId = request.registroObjetivoId;
        await applyOperatorRequest(transaction, actor, ownerId, request.operacion, request.datosPropuestos, id);
      } else {
        if (request.operacion === "NUEVA") {
          ownerId = await applyNewOwner(transaction, actor, request.datosPropuestos, id);
        } else if (request.operacion === "ACTUALIZACION") {
          if (!request.registroObjetivoId) throw new Error("La solicitud no tiene un propietario relacionado");
          ownerId = request.registroObjetivoId;
          await applyOwnerUpdate(transaction, actor, ownerId, request.datosPropuestos);
        } else {
          if (!request.registroObjetivoId) throw new Error("La solicitud no tiene un propietario relacionado");
          ownerId = request.registroObjetivoId;
          await applyOwnerDeactivation(transaction, ownerId);
        }
      }

      const reviewedAt = new Date();
      await transaction
        .update(solicitudes)
        .set({
          estado: "APROBADA",
          registroObjetivoId: ownerId,
          revisadoPor: actor.userId,
          revisadoAt: reviewedAt,
          observacionesAdministrador: adminNote || null,
          updatedAt: reviewedAt,
        })
        .where(eq(solicitudes.id, id));
      await transaction.insert(auditoria).values({
        conjuntoId: actor.conjuntoId,
        usuarioId: actor.userId,
        accion: "APROBAR_SOLICITUD",
        tipoRegistro: "SOLICITUD",
        registroId: id,
        solicitudId: id,
        datosAnteriores: { estado: "PENDIENTE" },
        datosNuevos: { estado: "APROBADA", operacion: request.operacion, tipoInformacion: request.tipoInformacion, registroObjetivoId: ownerId },
        ...requestMetadataValue,
      });
      await transaction.insert(solicitudNotificaciones).values({ conjuntoId: request.conjuntoId, solicitudId: id, tipo: "APROBADA", destinatario: request.solicitanteCorreo }).onConflictDoNothing();
      return ownerId;
    });

    revalidateDecisionPaths(requestId, ownerId);
    await deliverDecisionNotification(actor, id);
  } catch (error) {
    finish(path, "error", decisionError(error));
  }

  finish("/panel/solicitudes", "success", "Solicitud aprobada y cambios aplicados correctamente");
}

export async function rejectOwnerRequestAction(requestId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const path = requestPath(requestId);
  const requestMetadataValue = await requestMetadata();

  try {
    const id = requestIdSchema.parse(requestId);
    const reason = rejectionReasonSchema.parse(String(formData.get("motivo") ?? ""));

    await withActorContext(actor, async (transaction) => {
      await lockRequest(transaction, id);
      const [request] = await transaction.select().from(solicitudes).where(eq(solicitudes.id, id)).limit(1);
      if (!request) throw new Error("La solicitud no existe");
      if (request.estado !== "PENDIENTE") throw new Error("La solicitud ya fue procesada o todavía no está verificada");
      if (!request.enviadaAt) throw new Error("La solicitud todavía no fue enviada por el usuario");

      const reviewedAt = new Date();
      await transaction
        .update(solicitudes)
        .set({
          estado: "RECHAZADA",
          revisadoPor: actor.userId,
          revisadoAt: reviewedAt,
          observacionesAdministrador: reason,
          updatedAt: reviewedAt,
        })
        .where(eq(solicitudes.id, id));
      await transaction.insert(auditoria).values({
        conjuntoId: actor.conjuntoId,
        usuarioId: actor.userId,
        accion: "RECHAZAR_SOLICITUD",
        tipoRegistro: "SOLICITUD",
        registroId: id,
        solicitudId: id,
        datosAnteriores: { estado: "PENDIENTE" },
        datosNuevos: { estado: "RECHAZADA", motivo: reason },
        ...requestMetadataValue,
      });
      await transaction.insert(solicitudNotificaciones).values({ conjuntoId: request.conjuntoId, solicitudId: id, tipo: "RECHAZADA", destinatario: request.solicitanteCorreo }).onConflictDoNothing();
    });
    await deliverDecisionNotification(actor, id);
  } catch (error) {
    finish(path, "error", decisionError(error));
  }

  revalidateDecisionPaths(requestId);
  finish("/panel/solicitudes", "success", "Solicitud rechazada correctamente");
}

async function applyMaintenanceRequest(
  transaction: AppTransaction,
  actor: Actor,
  targetId: string | null,
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION",
  rawData: Record<string, unknown>,
  requestId: string,
) {
  if (operation === "ELIMINACION") {
    if (!targetId) throw new Error("La solicitud no contiene un mantenimiento válido");
    const [existing] = await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, targetId)).limit(1);
    if (!existing) throw new Error("El mantenimiento relacionado ya no existe");
    if (!existing.activo) throw new Error("El mantenimiento ya se encuentra inactivo");
    await transaction.update(planesMantenimiento).set({ activo: false, updatedAt: new Date() }).where(eq(planesMantenimiento.id, targetId));
    await transaction.update(mantenimientoEjecuciones).set({ estado: "CANCELADA", updatedAt: new Date() }).where(and(eq(mantenimientoEjecuciones.planId, targetId), inArray(mantenimientoEjecuciones.estado, ["PENDIENTE", "EN_CURSO", "VENCIDA"])));
    await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "INACTIVAR_MANTENIMIENTO_DESDE_SOLICITUD", tipoRegistro: "MANTENIMIENTO", registroId: targetId, solicitudId: requestId, datosAnteriores: existing, datosNuevos: { activo: false } });
    return targetId;
  }
  const proposal = recordValue(rawData.plan);
  const values = maintenancePlanSchema.parse(proposal);
  const [provider] = await transaction.select({ id: proveedores.id, activo: proveedores.activo }).from(proveedores).where(eq(proveedores.id, values.proveedorId)).limit(1);
  if (!provider?.activo) throw new Error("El proveedor relacionado ya no está disponible");
  if (operation === "ACTUALIZACION") {
    if (!targetId) throw new Error("La solicitud no contiene un mantenimiento válido");
    const [existing] = await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, targetId)).limit(1);
    if (!existing?.activo) throw new Error("El mantenimiento relacionado ya no existe");
    const [updated] = await transaction.update(planesMantenimiento).set({ elementoServicio: values.elementoServicio, ubicacion: values.ubicacion || null, actividad: values.actividad, proveedorId: values.proveedorId, frecuencia: values.frecuencia || null, responsableInterno: values.responsableInterno, requiereEvidencia: values.requiereEvidencia, diasAnticipacion: values.diasAnticipacion, observaciones: values.observaciones || null, updatedAt: new Date() }).where(eq(planesMantenimiento.id, targetId)).returning();
    const [execution] = await transaction.select().from(mantenimientoEjecuciones).where(eq(mantenimientoEjecuciones.planId, targetId)).orderBy(desc(mantenimientoEjecuciones.fechaProgramada)).limit(1);
    if (execution && ["PENDIENTE", "VENCIDA"].includes(execution.estado)) await transaction.update(mantenimientoEjecuciones).set({ fechaProgramada: values.fechaProgramada, fechaRecordatorio: reminderDate(values.fechaProgramada, values.diasAnticipacion), estado: "PENDIENTE", estadoValidacion: values.requiereEvidencia ? "PENDIENTE" : "NO_REQUERIDA", updatedAt: new Date() }).where(eq(mantenimientoEjecuciones.id, execution.id));
    else await transaction.insert(mantenimientoEjecuciones).values({ conjuntoId: actor.conjuntoId!, planId: targetId, fechaProgramada: values.fechaProgramada, fechaRecordatorio: reminderDate(values.fechaProgramada, values.diasAnticipacion), estadoValidacion: values.requiereEvidencia ? "PENDIENTE" : "NO_REQUERIDA" });
    await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "ACTUALIZAR_MANTENIMIENTO_DESDE_SOLICITUD", tipoRegistro: "MANTENIMIENTO", registroId: targetId, solicitudId: requestId, datosAnteriores: existing, datosNuevos: updated });
    return targetId;
  }
  const [counter] = await transaction.insert(mantenimientoContadores).values({ conjuntoId: actor.conjuntoId!, ultimoValor: 1 }).onConflictDoUpdate({ target: mantenimientoContadores.conjuntoId, set: { ultimoValor: sql`${mantenimientoContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: mantenimientoContadores.ultimoValor });
  if (!counter) throw new Error("No fue posible generar el código del mantenimiento");
  const [plan] = await transaction.insert(planesMantenimiento).values({ conjuntoId: actor.conjuntoId!, codigo: `MANT-${String(counter.value).padStart(6, "0")}`, elementoServicio: values.elementoServicio, ubicacion: values.ubicacion || null, actividad: values.actividad, proveedorId: values.proveedorId, frecuencia: values.frecuencia || null, responsableInterno: values.responsableInterno, requiereEvidencia: values.requiereEvidencia, diasAnticipacion: values.diasAnticipacion, observaciones: values.observaciones || null }).returning();
  if (!plan) throw new Error("No fue posible crear el mantenimiento");
  const firstYear = Number(values.fechaProgramada.slice(0, 4));
  const executions = await insertRecurringExecutions(transaction, { tenantId: actor.conjuntoId!, planId: plan.id, firstDate: values.fechaProgramada, frequency: values.frecuencia || null, daysBefore: values.diasAnticipacion, requiresEvidence: values.requiereEvidencia, throughYear: firstYear + 1 });
  await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "CREAR_MANTENIMIENTO_DESDE_SOLICITUD", tipoRegistro: "MANTENIMIENTO", registroId: plan.id, solicitudId: requestId, datosNuevos: { plan, ejecuciones: executions } });
  return plan.id;
}

async function applyActivityRequest(transaction: AppTransaction, actor: Actor, targetId: string | null, operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION", rawData: Record<string, unknown>, requesterName: string, requesterEmail: string, requestId: string) {
  if (operation === "ELIMINACION") {
    if (!targetId) throw new Error("La solicitud no contiene una actividad válida");
    const [existing] = await transaction.select().from(actividadesInforme).where(eq(actividadesInforme.id, targetId)).limit(1);
    if (!existing) throw new Error("La actividad relacionada ya no existe");
    if (!existing.activo) throw new Error("La actividad ya se encuentra inactiva");
    await transaction.update(actividadesInforme).set({ activo: false, updatedAt: new Date() }).where(eq(actividadesInforme.id, targetId));
    await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "INACTIVAR_ACTIVIDAD_DESDE_SOLICITUD", tipoRegistro: "ACTIVIDAD", registroId: targetId, solicitudId: requestId, datosAnteriores: existing, datosNuevos: { activo: false } });
    return targetId;
  }
  const values = activitySchema.parse(recordValue(rawData.actividad));
  if (operation === "ACTUALIZACION") {
    if (!targetId) throw new Error("La solicitud no contiene una actividad válida");
    const [existing] = await transaction.select().from(actividadesInforme).where(eq(actividadesInforme.id, targetId)).limit(1);
    if (!existing?.activo) throw new Error("La actividad relacionada ya no existe");
    const [updated] = await transaction.update(actividadesInforme).set({ ...values, observaciones: values.observaciones || null, updatedAt: new Date() }).where(eq(actividadesInforme.id, targetId)).returning();
    await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "ACTUALIZAR_ACTIVIDAD_DESDE_SOLICITUD", tipoRegistro: "ACTIVIDAD", registroId: targetId, solicitudId: requestId, datosAnteriores: existing, datosNuevos: updated });
    return targetId;
  }
  const [counter] = await transaction.insert(actividadContadores).values({ conjuntoId: actor.conjuntoId!, ultimoValor: 1 }).onConflictDoUpdate({ target: actividadContadores.conjuntoId, set: { ultimoValor: sql`${actividadContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: actividadContadores.ultimoValor });
  if (!counter) throw new Error("No fue posible generar el código de la actividad");
  const [created] = await transaction.insert(actividadesInforme).values({ conjuntoId: actor.conjuntoId!, codigo: `ACT-${String(counter.value).padStart(6, "0")}`, ...values, observaciones: values.observaciones || null, solicitanteNombre: requesterName, solicitanteCorreo: requesterEmail }).returning();
  if (!created) throw new Error("No fue posible registrar la actividad");
  await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "CREAR_ACTIVIDAD_DESDE_SOLICITUD", tipoRegistro: "ACTIVIDAD", registroId: created.id, solicitudId: requestId, datosNuevos: created });
  return created.id;
}

async function deliverDecisionNotification(actor: Actor, requestId: string) {
  const pending = await withActorContext(actor, async (transaction) => {
    const [record] = await transaction.select({ notification: solicitudNotificaciones, request: solicitudes, tenantName: conjuntos.nombre }).from(solicitudNotificaciones).innerJoin(solicitudes, eq(solicitudes.id, solicitudNotificaciones.solicitudId)).innerJoin(conjuntos, eq(conjuntos.id, solicitudes.conjuntoId)).where(and(eq(solicitudNotificaciones.solicitudId, requestId), eq(solicitudNotificaciones.estado, "PENDIENTE"))).limit(1);
    if (!record) return null;
    await transaction.update(solicitudNotificaciones).set({ intentos: record.notification.intentos + 1, ultimoIntentoAt: new Date(), updatedAt: new Date() }).where(eq(solicitudNotificaciones.id, record.notification.id));
    return record;
  });
  if (!pending) return;
  try {
    const result = await requestDecisionEmail({ to: pending.notification.destinatario, tenantName: pending.tenantName, requestCode: pending.request.codigo, approved: pending.notification.tipo === "APROBADA", note: pending.request.observacionesAdministrador, notificationId: pending.notification.id });
    await withActorContext(actor, async (transaction) => transaction.update(solicitudNotificaciones).set({ estado: "ENVIADA", enviadaAt: new Date(), proveedorMensajeId: result.id, error: null, updatedAt: new Date() }).where(eq(solicitudNotificaciones.id, pending.notification.id)));
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1000) : "Error desconocido";
    await withActorContext(actor, async (transaction) => transaction.update(solicitudNotificaciones).set({ estado: "ERROR", error: message, updatedAt: new Date() }).where(eq(solicitudNotificaciones.id, pending.notification.id)));
  }
}

function recordValue(value: unknown): Record<string, unknown> { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }

async function applyEmployeeRequest(
  transaction: AppTransaction,
  actor: Actor,
  ownerId: string,
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION",
  rawData: Record<string, unknown>,
  requestId: string,
) {
  const values = employeeRequestProposalSchema.parse(rawData);
  const [owner] = await transaction
    .select({ id: propietarios.id, activo: propietarios.activo })
    .from(propietarios)
    .where(eq(propietarios.id, ownerId))
    .limit(1);
  if (!owner) throw new Error("El propietario relacionado ya no existe");
  if (!owner.activo) throw new Error("El propietario relacionado está inactivo");

  if (operation === "ELIMINACION") {
    if (!values.autorizacionId) throw new Error("La solicitud no contiene una autorización válida");
    const existing = await findOwnerAuthorization(transaction, ownerId, values.autorizacionId);
    if (!existing.activo) throw new Error("La autorización ya se encuentra inactiva");
    await transaction
      .update(empleadoAutorizaciones)
      .set({ activo: false, autorizaIngreso: false, updatedAt: new Date() })
      .where(eq(empleadoAutorizaciones.id, existing.id));
    await transaction.insert(auditoria).values({
      conjuntoId: actor.conjuntoId,
      usuarioId: actor.userId,
      accion: "INACTIVAR_EMPLEADO_DESDE_SOLICITUD",
      tipoRegistro: "EMPLEADO_AUTORIZADO",
      registroId: existing.id,
      solicitudId: requestId,
      datosAnteriores: { activo: existing.activo, autorizaIngreso: existing.autorizaIngreso },
      datosNuevos: { activo: false, autorizaIngreso: false },
    });
    return;
  }

  if (!values.empleado || !values.autorizacion) throw new Error("La solicitud no contiene la información completa del empleado");
  await ensureOwnerUnit(transaction, ownerId, values.autorizacion.unidadId);
  const employee = await findOrCreateEmployee(transaction, actor, values.empleado);

  if (operation === "NUEVA") {
    const [created] = await transaction
      .insert(empleadoAutorizaciones)
      .values({
        conjuntoId: actor.conjuntoId!,
        empleadoId: employee.id,
        propietarioId: ownerId,
        ...values.autorizacion,
        observaciones: values.autorizacion.observaciones || null,
      })
      .returning();
    if (!created) throw new Error("No fue posible crear la autorización del empleado");
    await transaction.insert(auditoria).values({
      conjuntoId: actor.conjuntoId,
      usuarioId: actor.userId,
      accion: "CREAR_EMPLEADO_DESDE_SOLICITUD",
      tipoRegistro: "EMPLEADO_AUTORIZADO",
      registroId: created.id,
      solicitudId: requestId,
      datosNuevos: { empleado: values.empleado, autorizacion: values.autorizacion, propietarioId: ownerId },
    });
    return;
  }

  if (!values.autorizacionId) throw new Error("La solicitud no contiene una autorización válida");
  const existing = await findOwnerAuthorization(transaction, ownerId, values.autorizacionId);
  const [updated] = await transaction
    .update(empleadoAutorizaciones)
    .set({
      empleadoId: employee.id,
      unidadId: values.autorizacion.unidadId,
      labor: values.autorizacion.labor,
      diasAutorizados: values.autorizacion.diasAutorizados,
      horaInicio: values.autorizacion.horaInicio,
      horaFin: values.autorizacion.horaFin,
      fechaInicio: values.autorizacion.fechaInicio,
      fechaFin: values.autorizacion.fechaFin,
      autorizaIngreso: values.autorizacion.autorizaIngreso,
      observaciones: values.autorizacion.observaciones || null,
      activo: true,
      updatedAt: new Date(),
    })
    .where(eq(empleadoAutorizaciones.id, existing.id))
    .returning();
  if (!updated) throw new Error("No fue posible actualizar la autorización del empleado");
  await transaction.insert(auditoria).values({
    conjuntoId: actor.conjuntoId,
    usuarioId: actor.userId,
    accion: "ACTUALIZAR_EMPLEADO_DESDE_SOLICITUD",
    tipoRegistro: "EMPLEADO_AUTORIZADO",
    registroId: existing.id,
    solicitudId: requestId,
    datosAnteriores: existing,
    datosNuevos: updated,
  });
}

async function findOwnerAuthorization(transaction: AppTransaction, ownerId: string, authorizationId: string) {
  const [existing] = await transaction
    .select()
    .from(empleadoAutorizaciones)
    .where(and(eq(empleadoAutorizaciones.id, authorizationId), eq(empleadoAutorizaciones.propietarioId, ownerId)))
    .limit(1);
  if (!existing) throw new Error("La autorización no pertenece al propietario relacionado");
  return existing;
}

async function ensureOwnerUnit(transaction: AppTransaction, ownerId: string, unitId: string) {
  const [relation] = await transaction
    .select({ ownerId: propietarioUnidades.propietarioId })
    .from(propietarioUnidades)
    .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
    .where(and(
      eq(propietarioUnidades.propietarioId, ownerId),
      eq(propietarioUnidades.unidadId, unitId),
      eq(propietarioUnidades.activo, true),
      eq(unidades.activo, true),
    ))
    .limit(1);
  if (!relation) throw new Error("El apartamento no pertenece al propietario relacionado");
}

async function findOrCreateEmployee(
  transaction: AppTransaction,
  actor: Actor,
  values: NonNullable<z.infer<typeof employeeRequestProposalSchema>["empleado"]>,
) {
  const documentNumber = values.numeroDocumento.toUpperCase();
  const lockKey = `${actor.conjuntoId}:${values.tipoDocumento}:${documentNumber}`;
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
  const [existing] = await transaction
    .select()
    .from(empleadosAutorizados)
    .where(and(eq(empleadosAutorizados.tipoDocumento, values.tipoDocumento), eq(empleadosAutorizados.numeroDocumento, documentNumber)))
    .limit(1);
  if (existing) {
    const [updated] = await transaction
      .update(empleadosAutorizados)
      .set({ nombre: values.nombre, telefono: values.telefono || null, activo: true, updatedAt: new Date() })
      .where(eq(empleadosAutorizados.id, existing.id))
      .returning();
    return updated!;
  }
  const [counter] = await transaction
    .insert(empleadoContadores)
    .values({ conjuntoId: actor.conjuntoId!, ultimoValor: 1 })
    .onConflictDoUpdate({
      target: empleadoContadores.conjuntoId,
      set: { ultimoValor: sql`${empleadoContadores.ultimoValor} + 1`, updatedAt: new Date() },
    })
    .returning({ value: empleadoContadores.ultimoValor });
  if (!counter) throw new Error("No fue posible generar el código del empleado");
  const [created] = await transaction
    .insert(empleadosAutorizados)
    .values({
      conjuntoId: actor.conjuntoId!,
      codigo: `EMP-${String(counter.value).padStart(6, "0")}`,
      tipoDocumento: values.tipoDocumento,
      numeroDocumento: documentNumber,
      nombre: values.nombre,
      telefono: values.telefono || null,
    })
    .returning();
  if (!created) throw new Error("No fue posible registrar el empleado");
  return created;
}

async function applyOperatorRequest(
  transaction: AppTransaction,
  actor: Actor,
  ownerId: string,
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION",
  rawData: Record<string, unknown>,
  requestId: string,
) {
  const values = operatorRequestProposalSchema.parse(rawData);
  const [owner] = await transaction
    .select({ id: propietarios.id, activo: propietarios.activo })
    .from(propietarios)
    .where(eq(propietarios.id, ownerId))
    .limit(1);
  if (!owner) throw new Error("El propietario relacionado ya no existe");
  if (!owner.activo) throw new Error("El propietario relacionado está inactivo");

  if (operation === "ELIMINACION") {
    if (!values.gestionId) throw new Error("La solicitud no contiene una gestión válida");
    const existing = await findOwnerManagement(transaction, ownerId, values.gestionId);
    if (!existing.activo) throw new Error("La gestión ya se encuentra inactiva");
    await transaction
      .update(operadorGestiones)
      .set({ activo: false, autorizaGestion: false, updatedAt: new Date() })
      .where(eq(operadorGestiones.id, existing.id));
    await transaction.insert(auditoria).values({
      conjuntoId: actor.conjuntoId,
      usuarioId: actor.userId,
      accion: "INACTIVAR_OPERADOR_DESDE_SOLICITUD",
      tipoRegistro: "OPERADOR_TURISTICO",
      registroId: existing.id,
      solicitudId: requestId,
      datosAnteriores: { activo: existing.activo, autorizaGestion: existing.autorizaGestion },
      datosNuevos: { activo: false, autorizaGestion: false },
    });
    return;
  }

  if (!values.operador || !values.gestion) throw new Error("La solicitud no contiene la información completa del operador");
  await ensureOwnerUnit(transaction, ownerId, values.gestion.unidadId);
  const operator = await findOrCreateOperator(transaction, actor, values.operador);

  if (operation === "NUEVA") {
    const [existing] = await transaction
      .select()
      .from(operadorGestiones)
      .where(and(
        eq(operadorGestiones.operadorId, operator.id),
        eq(operadorGestiones.propietarioId, ownerId),
        eq(operadorGestiones.unidadId, values.gestion.unidadId),
      ))
      .limit(1);
    const [saved] = existing
      ? await transaction
          .update(operadorGestiones)
          .set({ autorizaGestion: values.gestion.autorizaGestion, observaciones: values.gestion.observaciones || null, activo: true, updatedAt: new Date() })
          .where(eq(operadorGestiones.id, existing.id))
          .returning()
      : await transaction
          .insert(operadorGestiones)
          .values({ conjuntoId: actor.conjuntoId!, operadorId: operator.id, propietarioId: ownerId, ...values.gestion, observaciones: values.gestion.observaciones || null })
          .returning();
    if (!saved) throw new Error("No fue posible crear la gestión del operador");
    await transaction.insert(auditoria).values({
      conjuntoId: actor.conjuntoId,
      usuarioId: actor.userId,
      accion: "CREAR_OPERADOR_DESDE_SOLICITUD",
      tipoRegistro: "OPERADOR_TURISTICO",
      registroId: saved.id,
      solicitudId: requestId,
      datosNuevos: { operador: values.operador, gestion: values.gestion, propietarioId: ownerId },
    });
    return;
  }

  if (!values.gestionId) throw new Error("La solicitud no contiene una gestión válida");
  const existing = await findOwnerManagement(transaction, ownerId, values.gestionId);
  const [updated] = await transaction
    .update(operadorGestiones)
    .set({
      operadorId: operator.id,
      unidadId: values.gestion.unidadId,
      autorizaGestion: values.gestion.autorizaGestion,
      observaciones: values.gestion.observaciones || null,
      activo: true,
      updatedAt: new Date(),
    })
    .where(eq(operadorGestiones.id, existing.id))
    .returning();
  if (!updated) throw new Error("No fue posible actualizar la gestión del operador");
  await transaction.insert(auditoria).values({
    conjuntoId: actor.conjuntoId,
    usuarioId: actor.userId,
    accion: "ACTUALIZAR_OPERADOR_DESDE_SOLICITUD",
    tipoRegistro: "OPERADOR_TURISTICO",
    registroId: existing.id,
    solicitudId: requestId,
    datosAnteriores: existing,
    datosNuevos: updated,
  });
}

async function applyProviderRequest(
  transaction: AppTransaction,
  actor: Actor,
  targetId: string | null,
  operation: "NUEVA" | "ACTUALIZACION" | "ELIMINACION",
  rawData: Record<string, unknown>,
  requestId: string,
) {
  const values = providerRequestProposalSchema.parse(rawData);

  if (operation === "ELIMINACION") {
    const providerId = values.proveedorId ?? targetId;
    if (!providerId || providerId !== targetId) throw new Error("La solicitud no contiene un proveedor válido");
    const [existing] = await transaction.select().from(proveedores).where(eq(proveedores.id, providerId)).limit(1);
    if (!existing) throw new Error("El proveedor relacionado ya no existe");
    if (!existing.activo) throw new Error("El proveedor ya se encuentra inactivo");
    const [updated] = await transaction.update(proveedores).set({ activo: false, updatedAt: new Date() }).where(eq(proveedores.id, providerId)).returning();
    if (!updated) throw new Error("No fue posible inactivar el proveedor");
    await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "INACTIVAR_PROVEEDOR_DESDE_SOLICITUD", tipoRegistro: "PROVEEDOR", registroId: providerId, solicitudId: requestId, datosAnteriores: existing, datosNuevos: updated });
    return providerId;
  }

  if (!values.proveedor) throw new Error("La solicitud no contiene la información completa del proveedor");
  const normalized = normalizeProviderValues(values.proveedor);

  if (operation === "ACTUALIZACION") {
    const providerId = values.proveedorId ?? targetId;
    if (!providerId || providerId !== targetId) throw new Error("La solicitud no contiene un proveedor válido");
    await transaction.execute(sql`select id from proveedores where id = ${providerId} for update`);
    const [existing] = await transaction.select().from(proveedores).where(eq(proveedores.id, providerId)).limit(1);
    if (!existing) throw new Error("El proveedor relacionado ya no existe");
    const [updated] = await transaction.update(proveedores).set({ ...normalized, activo: true, updatedAt: new Date() }).where(eq(proveedores.id, providerId)).returning();
    if (!updated) throw new Error("No fue posible actualizar el proveedor");
    await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "ACTUALIZAR_PROVEEDOR_DESDE_SOLICITUD", tipoRegistro: "PROVEEDOR", registroId: providerId, solicitudId: requestId, datosAnteriores: existing, datosNuevos: updated });
    return providerId;
  }

  const lockKey = `${actor.conjuntoId}:${normalized.tipoDocumento}:${normalized.numeroDocumento}`;
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
  const [existing] = await transaction.select({ id: proveedores.id }).from(proveedores).where(and(eq(proveedores.tipoDocumento, normalized.tipoDocumento), eq(proveedores.numeroDocumento, normalized.numeroDocumento))).limit(1);
  if (existing) throw new Error("Ya existe un proveedor con ese documento o NIT");
  const [counter] = await transaction.insert(proveedorContadores).values({ conjuntoId: actor.conjuntoId!, ultimoValor: 1 }).onConflictDoUpdate({ target: proveedorContadores.conjuntoId, set: { ultimoValor: sql`${proveedorContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: proveedorContadores.ultimoValor });
  if (!counter) throw new Error("No fue posible generar el código del proveedor");
  const [created] = await transaction.insert(proveedores).values({ conjuntoId: actor.conjuntoId!, codigo: `PROV-${String(counter.value).padStart(6, "0")}`, ...normalized }).returning();
  if (!created) throw new Error("No fue posible registrar el proveedor");
  await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "CREAR_PROVEEDOR_DESDE_SOLICITUD", tipoRegistro: "PROVEEDOR", registroId: created.id, solicitudId: requestId, datosNuevos: created });
  return created.id;
}

async function findOwnerManagement(transaction: AppTransaction, ownerId: string, managementId: string) {
  const [existing] = await transaction
    .select()
    .from(operadorGestiones)
    .where(and(eq(operadorGestiones.id, managementId), eq(operadorGestiones.propietarioId, ownerId)))
    .limit(1);
  if (!existing) throw new Error("La gestión no pertenece al propietario relacionado");
  return existing;
}

async function findOrCreateOperator(
  transaction: AppTransaction,
  actor: Actor,
  values: NonNullable<z.infer<typeof operatorRequestProposalSchema>["operador"]>,
) {
  const documentNumber = values.numeroDocumento.toUpperCase();
  const lockKey = `${actor.conjuntoId}:${values.tipoDocumento}:${documentNumber}`;
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
  const [existing] = await transaction
    .select()
    .from(operadoresTuristicos)
    .where(and(eq(operadoresTuristicos.tipoDocumento, values.tipoDocumento), eq(operadoresTuristicos.numeroDocumento, documentNumber)))
    .limit(1);
  if (existing) {
    const [updated] = await transaction
      .update(operadoresTuristicos)
      .set({
        tipoPersona: values.tipoPersona,
        nombre: values.nombre,
        correo: values.correo || null,
        telefono: values.telefono || null,
        empresaAgencia: values.empresaAgencia || null,
        activo: true,
        updatedAt: new Date(),
      })
      .where(eq(operadoresTuristicos.id, existing.id))
      .returning();
    return updated!;
  }
  const [counter] = await transaction
    .insert(operadorContadores)
    .values({ conjuntoId: actor.conjuntoId!, ultimoValor: 1 })
    .onConflictDoUpdate({
      target: operadorContadores.conjuntoId,
      set: { ultimoValor: sql`${operadorContadores.ultimoValor} + 1`, updatedAt: new Date() },
    })
    .returning({ value: operadorContadores.ultimoValor });
  if (!counter) throw new Error("No fue posible generar el código del operador");
  const [created] = await transaction
    .insert(operadoresTuristicos)
    .values({
      conjuntoId: actor.conjuntoId!,
      codigo: `OPT-${String(counter.value).padStart(6, "0")}`,
      tipoPersona: values.tipoPersona,
      tipoDocumento: values.tipoDocumento,
      numeroDocumento: documentNumber,
      nombre: values.nombre,
      correo: values.correo || null,
      telefono: values.telefono || null,
      empresaAgencia: values.empresaAgencia || null,
    })
    .returning();
  if (!created) throw new Error("No fue posible registrar el operador");
  return created;
}

async function applyNewOwner(transaction: AppTransaction, actor: Actor, rawData: Record<string, unknown>, requestId: string) {
  const values = newRequestSchema.parse(rawData);
  const [created] = await transaction
    .insert(propietarios)
    .values({
      conjuntoId: actor.conjuntoId!,
      tipoDocumento: values.propietario.tipoDocumento,
      numeroDocumento: values.propietario.numeroDocumento.toUpperCase(),
      nombre: values.propietario.nombre,
      correo: values.propietario.correo.toLowerCase(),
      telefono: values.propietario.telefono || null,
      observaciones: values.propietario.observaciones || null,
    })
    .returning({ id: propietarios.id });
  if (!created) throw new Error("No fue posible crear el propietario");

  await syncApartments(transaction, actor, created.id, values.apartamentos);
  await syncVehicles(transaction, actor, created.id, values.vehiculos ?? []);
  await replacePets(transaction, actor, created.id, values.mascotas ?? []);
  await transaction.insert(auditoria).values({
    conjuntoId: actor.conjuntoId,
    usuarioId: actor.userId,
    accion: "CREAR_PROPIETARIO_DESDE_SOLICITUD",
    tipoRegistro: "PROPIETARIO",
    registroId: created.id,
    solicitudId: requestId,
    datosNuevos: values,
  });
  return created.id;
}

async function applyOwnerUpdate(transaction: AppTransaction, actor: Actor, ownerId: string, rawData: Record<string, unknown>) {
  const values = updateRequestSchema.parse(rawData);
  const [previous] = await transaction.select().from(propietarios).where(eq(propietarios.id, ownerId)).limit(1);
  if (!previous) throw new Error("El propietario relacionado ya no existe");
  if (!previous.activo) throw new Error("El propietario relacionado está inactivo");

  const ownerChanges = values.propietario;
  if (Object.keys(ownerChanges).length) {
    await transaction
      .update(propietarios)
      .set({
        ...(ownerChanges.nombre !== undefined ? { nombre: ownerChanges.nombre } : {}),
        ...(ownerChanges.correo !== undefined ? { correo: ownerChanges.correo.toLowerCase() } : {}),
        ...(ownerChanges.telefono !== undefined ? { telefono: ownerChanges.telefono || null } : {}),
        ...(ownerChanges.observaciones !== undefined ? { observaciones: ownerChanges.observaciones || null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(propietarios.id, ownerId));
  }
  if (values.apartamentos !== undefined) await syncApartments(transaction, actor, ownerId, values.apartamentos);
  if (values.vehiculos !== undefined) await syncVehicles(transaction, actor, ownerId, values.vehiculos);
  if (values.mascotas !== undefined) await replacePets(transaction, actor, ownerId, values.mascotas);

  await transaction.insert(auditoria).values({
    conjuntoId: actor.conjuntoId,
    usuarioId: actor.userId,
    accion: "ACTUALIZAR_PROPIETARIO_DESDE_SOLICITUD",
    tipoRegistro: "PROPIETARIO",
    registroId: ownerId,
    datosAnteriores: {
      nombre: previous.nombre,
      correo: previous.correo,
      telefono: previous.telefono,
      observaciones: previous.observaciones,
    },
    datosNuevos: values,
  });
}

async function applyOwnerDeactivation(transaction: AppTransaction, ownerId: string) {
  const [owner] = await transaction.select({ id: propietarios.id, activo: propietarios.activo }).from(propietarios).where(eq(propietarios.id, ownerId)).limit(1);
  if (!owner) throw new Error("El propietario relacionado ya no existe");
  if (!owner.activo) throw new Error("El propietario ya se encuentra inactivo");
  const now = new Date();
  await transaction.update(propietarios).set({ activo: false, updatedAt: now }).where(eq(propietarios.id, ownerId));
  await transaction.update(propietarioUnidades).set({ activo: false, principal: false, updatedAt: now }).where(eq(propietarioUnidades.propietarioId, ownerId));
  await transaction.update(vehiculos).set({ activo: false, updatedAt: now }).where(eq(vehiculos.propietarioId, ownerId));
  await transaction.update(mascotas).set({ activo: false, updatedAt: now }).where(eq(mascotas.propietarioId, ownerId));
}

async function syncApartments(transaction: AppTransaction, actor: Actor, ownerId: string, apartments: z.infer<typeof apartmentSchema>[]) {
  const now = new Date();
  await transaction.update(propietarioUnidades).set({ activo: false, principal: false, updatedAt: now }).where(eq(propietarioUnidades.propietarioId, ownerId));
  for (const [index, apartment] of uniqueApartments(apartments).entries()) {
    const unit = await findOrCreateUnit(transaction, actor, apartment);
    await transaction
      .insert(propietarioUnidades)
      .values({ conjuntoId: actor.conjuntoId!, propietarioId: ownerId, unidadId: unit.id, activo: true, principal: index === 0 })
      .onConflictDoUpdate({
        target: [propietarioUnidades.propietarioId, propietarioUnidades.unidadId],
        set: { activo: true, principal: index === 0, updatedAt: now },
      });
  }
}

async function findOrCreateUnit(transaction: AppTransaction, actor: Actor, apartment: z.infer<typeof apartmentSchema>) {
  const torre = apartment.torre.trim();
  const codigo = apartment.codigo.trim().toUpperCase();
  const lockKey = [actor.conjuntoId, torre.toLocaleLowerCase("es"), codigo.toLocaleLowerCase("es")].join(":");
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);

  const findExisting = async () => {
    const [existing] = await transaction
      .select()
      .from(unidades)
      .where(and(
        eq(unidades.conjuntoId, actor.conjuntoId!),
        sql`lower(${unidades.torre}) = lower(${torre})`,
        sql`lower(${unidades.codigo}) = lower(${codigo})`,
      ))
      .limit(1);
    return existing;
  };
  const existing = await findExisting();
  if (existing) {
    if (!existing.activo) await transaction.update(unidades).set({ activo: true, updatedAt: new Date() }).where(eq(unidades.id, existing.id));
    return existing;
  }
  const [created] = await transaction
    .insert(unidades)
    .values({ conjuntoId: actor.conjuntoId!, torre, codigo })
    .onConflictDoNothing()
    .returning();
  const unit = created ?? await findExisting();
  if (!unit) throw new Error("No fue posible registrar el apartamento");
  return unit;
}

async function syncVehicles(transaction: AppTransaction, actor: Actor, ownerId: string, requestedVehicles: z.infer<typeof vehicleSchema>[]) {
  const now = new Date();
  await transaction.update(vehiculos).set({ activo: false, updatedAt: now }).where(eq(vehiculos.propietarioId, ownerId));
  const unique = uniqueBy(requestedVehicles, (vehicle) => vehicle.placa.toUpperCase());
  for (const vehicle of unique) {
    const placa = vehicle.placa.toUpperCase();
    const [existing] = await transaction
      .select({ id: vehiculos.id, propietarioId: vehiculos.propietarioId })
      .from(vehiculos)
      .where(and(eq(vehiculos.conjuntoId, actor.conjuntoId!), sql`upper(${vehiculos.placa}) = ${placa}`))
      .limit(1);
    if (existing && existing.propietarioId !== ownerId) throw new Error(`La placa ${placa} ya pertenece a otro propietario`);
    if (existing) {
      await transaction.update(vehiculos).set({
        tipo: vehicle.tipo,
        placa,
        marca: vehicle.marca || null,
        modelo: vehicle.modelo || null,
        color: vehicle.color || null,
        activo: true,
        updatedAt: now,
      }).where(eq(vehiculos.id, existing.id));
    } else {
      await transaction.insert(vehiculos).values({
        conjuntoId: actor.conjuntoId!,
        propietarioId: ownerId,
        tipo: vehicle.tipo,
        placa,
        marca: vehicle.marca || null,
        modelo: vehicle.modelo || null,
        color: vehicle.color || null,
      });
    }
  }
}

async function replacePets(transaction: AppTransaction, actor: Actor, ownerId: string, requestedPets: z.infer<typeof petSchema>[]) {
  const now = new Date();
  await transaction.update(mascotas).set({ activo: false, updatedAt: now }).where(eq(mascotas.propietarioId, ownerId));
  const unique = uniqueBy(requestedPets, (pet) => `${pet.nombre.toLocaleLowerCase("es")}:${pet.especie.toLocaleLowerCase("es")}`);
  if (unique.length) {
    await transaction.insert(mascotas).values(unique.map((pet) => ({
      conjuntoId: actor.conjuntoId!,
      propietarioId: ownerId,
      nombre: pet.nombre,
      especie: pet.especie,
      raza: pet.raza || null,
      color: pet.color || null,
    })));
  }
}

function uniqueApartments(apartments: z.infer<typeof apartmentSchema>[]) {
  return uniqueBy(apartments, (apartment) => `${apartment.torre.toLocaleLowerCase("es")}:${apartment.codigo.toLocaleLowerCase("es")}`);
}

function uniqueBy<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = key(item);
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

async function lockRequest(transaction: AppTransaction, requestId: string) {
  await transaction.execute(sql`select id from solicitudes where id = ${requestId} for update`);
}

async function requestMetadata() {
  const requestHeaders = await headers();
  return {
    direccionIp: (requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "").slice(0, 64) || null,
    userAgent: requestHeaders.get("user-agent")?.slice(0, 1000) || null,
  };
}

function requestPath(requestId: string) {
  return `/panel/solicitudes/${requestId}`;
}

function revalidateDecisionPaths(requestId: string, ownerId?: string) {
  revalidatePath(requestPath(requestId));
  revalidatePath("/panel/solicitudes");
  revalidatePath("/panel/propietarios");
  revalidatePath("/panel/empleados");
  revalidatePath("/panel/operadores");
  revalidatePath("/panel/proveedores");
  revalidatePath("/panel/mantenimientos");
  revalidatePath("/panel/actividades");
  revalidatePath("/panel/historial");
  if (ownerId) revalidatePath(`/panel/propietarios/${ownerId}`);
  if (ownerId) revalidatePath(`/panel/proveedores/${ownerId}`);
  revalidatePath("/panel");
}

function finish(path: string, type: "success" | "error", message: string): never {
  redirect(`${path}?${new URLSearchParams({ type, message }).toString()}`);
}

function decisionError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "La información de la solicitud no es válida";
  const databaseError = findDatabaseError(error);
  if (databaseError?.code === "23505") {
    if (databaseError.constraint?.includes("propietarios_documento")) return "Ya existe un propietario con ese documento";
    if (databaseError.constraint?.includes("proveedores_documento")) return "Ya existe un proveedor con ese documento o NIT";
    if (databaseError.constraint?.includes("vehiculos_placa")) return "Una de las placas ya está registrada en el conjunto";
    return "Ya existe un registro con esos datos";
  }
  if (databaseError?.code === "42501") return "No tienes permiso para procesar esta solicitud";
  const allowed = new Set([
    "La solicitud no existe",
    "Este tipo de solicitud todavía no se puede aprobar",
    "La solicitud ya fue procesada o todavía no está verificada",
    "El correo de la solicitud todavía no está verificado",
    "La solicitud todavía no fue enviada por el usuario",
    "La solicitud no tiene un propietario relacionado",
    "No fue posible crear el propietario",
    "No fue posible registrar el apartamento",
    "El propietario relacionado ya no existe",
    "El propietario relacionado está inactivo",
    "El propietario ya se encuentra inactivo",
    "La solicitud no contiene una autorización válida",
    "La autorización ya se encuentra inactiva",
    "La solicitud no contiene la información completa del empleado",
    "No fue posible crear la autorización del empleado",
    "No fue posible actualizar la autorización del empleado",
    "La autorización no pertenece al propietario relacionado",
    "El apartamento no pertenece al propietario relacionado",
    "No fue posible generar el código del empleado",
    "No fue posible registrar el empleado",
    "La solicitud no contiene una gestión válida",
    "La gestión ya se encuentra inactiva",
    "La solicitud no contiene la información completa del operador",
    "No fue posible crear la gestión del operador",
    "No fue posible actualizar la gestión del operador",
    "La gestión no pertenece al propietario relacionado",
    "No fue posible generar el código del operador",
    "No fue posible registrar el operador",
    "La solicitud no contiene un proveedor válido",
    "La solicitud no contiene la información completa del proveedor",
    "El proveedor relacionado ya no existe",
    "El proveedor ya se encuentra inactivo",
    "No fue posible inactivar el proveedor",
    "No fue posible actualizar el proveedor",
    "Ya existe un proveedor con ese documento o NIT",
    "No fue posible generar el código del proveedor",
    "No fue posible registrar el proveedor",
    "La solicitud no contiene un mantenimiento válido",
    "El mantenimiento relacionado ya no existe",
    "El mantenimiento ya se encuentra inactivo",
    "El proveedor relacionado ya no está disponible",
    "No fue posible generar el código del mantenimiento",
    "No fue posible crear el mantenimiento",
    "La solicitud no contiene una actividad válida",
    "La actividad relacionada ya no existe",
    "La actividad ya se encuentra inactiva",
    "No fue posible generar el código de la actividad",
    "No fue posible registrar la actividad",
  ]);
  if (error instanceof Error && (allowed.has(error.message) || error.message.startsWith("La placa "))) return error.message;
  return "No fue posible procesar la solicitud. Intenta nuevamente";
}

function findDatabaseError(error: unknown) {
  let current: unknown = error;
  const visited = new Set<unknown>();
  while (typeof current === "object" && current && !visited.has(current)) {
    visited.add(current);
    const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof candidate.code === "string") return { code: candidate.code, constraint: typeof candidate.constraint === "string" ? candidate.constraint : undefined };
    current = candidate.cause;
  }
  return null;
}
