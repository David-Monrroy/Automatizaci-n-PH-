"use server";

import { randomBytes } from "node:crypto";

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withActorContext, withSystemContext, type AppTransaction } from "@/db/context";
import { auditoria, conjuntos, evidenciaTokens, mantenimientoContadores, mantenimientoEjecuciones, notificaciones, planesMantenimiento, proveedores } from "@/db/schema";
import type { Actor } from "@/lib/authorization";
import { maintenanceReminderEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { evidenceTokenHash } from "@/lib/evidence-token";
import { dateInBogota, maintenancePlanDetailsSchema, maintenancePlanSchema, maintenanceStatuses, reminderDate, scheduleMaintenanceSchema } from "@/lib/maintenance";
import { insertRecurringExecutions } from "@/lib/maintenance-schedule";
import { requireTenantAdmin } from "@/lib/tenant";

const uuidSchema = z.uuid("El mantenimiento no es válido");
const statusSchema = z.enum(maintenanceStatuses);
const yearSchema = z.coerce.number().int().min(2020).max(2100);
function field(data: FormData, name: string) { return String(data.get(name) ?? ""); }
function optional(value: string) { return value || null; }
function finish(path: string, type: "success" | "error", message: string): never { const separator = path.includes("?") ? "&" : "?"; redirect(`${path}${separator}${new URLSearchParams({ type, message }).toString()}`); }
function detailPath(id: string) { return `/panel/mantenimientos/${id}`; }

function planInput(data: FormData) {
  return {
    elementoServicio: field(data, "elementoServicio"),
    ubicacion: field(data, "ubicacion"),
    actividad: field(data, "actividad"),
    proveedorId: field(data, "proveedorId"),
    frecuencia: field(data, "frecuencia"),
    responsableInterno: field(data, "responsableInterno"),
    requiereEvidencia: data.get("requiereEvidencia") === "true",
    diasAnticipacion: Number(field(data, "diasAnticipacion")),
    observaciones: field(data, "observaciones"),
  };
}

async function requestMetadata() {
  const values = await headers();
  return { direccionIp: (values.get("x-forwarded-for")?.split(",")[0]?.trim() || values.get("x-real-ip") || "").slice(0, 64) || null, userAgent: values.get("user-agent")?.slice(0, 1000) || null };
}

async function audit(transaction: AppTransaction, actor: Actor, values: { accion: string; registroId: string; anteriores?: Record<string, unknown> | null; nuevos?: Record<string, unknown> | null; metadata: Awaited<ReturnType<typeof requestMetadata>> }) {
  await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: values.accion, tipoRegistro: "MANTENIMIENTO", registroId: values.registroId, datosAnteriores: values.anteriores ?? null, datosNuevos: values.nuevos ?? null, ...values.metadata });
}

async function validateProvider(transaction: AppTransaction, providerId: string) {
  if (!providerId) return null;
  const [provider] = await transaction.select({ id: proveedores.id, activo: proveedores.activo }).from(proveedores).where(eq(proveedores.id, providerId)).limit(1);
  if (!provider?.activo) throw new Error("Selecciona un proveedor activo del conjunto");
  return provider.id;
}

export async function createMaintenanceAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const metadata = await requestMetadata();
  let executionId = "";
  try {
    const values = maintenancePlanSchema.parse({ ...planInput(formData), fechaProgramada: field(formData, "fechaProgramada") });
    await withActorContext(actor, async (transaction) => {
      const providerId = await validateProvider(transaction, values.proveedorId);
      const [counter] = await transaction.insert(mantenimientoContadores).values({ conjuntoId: actor.conjuntoId!, ultimoValor: 1 }).onConflictDoUpdate({ target: mantenimientoContadores.conjuntoId, set: { ultimoValor: sql`${mantenimientoContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: mantenimientoContadores.ultimoValor });
      if (!counter) throw new Error("No fue posible generar el código del mantenimiento");
      const [plan] = await transaction.insert(planesMantenimiento).values({ conjuntoId: actor.conjuntoId!, codigo: `MANT-${String(counter.value).padStart(6, "0")}`, elementoServicio: values.elementoServicio, ubicacion: optional(values.ubicacion), actividad: values.actividad, proveedorId: providerId, frecuencia: optional(values.frecuencia), responsableInterno: values.responsableInterno, requiereEvidencia: values.requiereEvidencia, diasAnticipacion: values.diasAnticipacion, observaciones: optional(values.observaciones) }).returning();
      if (!plan) throw new Error("No fue posible crear el mantenimiento");
      const firstYear = Number(values.fechaProgramada.slice(0, 4));
      const executions = await insertRecurringExecutions(transaction, { tenantId: actor.conjuntoId!, planId: plan.id, firstDate: values.fechaProgramada, frequency: values.frecuencia || null, daysBefore: values.diasAnticipacion, requiresEvidence: values.requiereEvidencia, throughYear: firstYear + 1 });
      const execution = executions.find((item) => item.fechaProgramada === values.fechaProgramada);
      if (!execution) throw new Error("No fue posible programar el mantenimiento");
      executionId = execution.id;
      await audit(transaction, actor, { accion: "CREAR_MANTENIMIENTO", registroId: execution.id, nuevos: { plan, ejecucion: execution }, metadata });
    });
  } catch (error) { finish("/panel/mantenimientos", "error", errorMessage(error)); }
  revalidatePath("/panel/mantenimientos"); revalidatePath("/panel");
  finish(detailPath(executionId), "success", "Mantenimiento creado y cronograma generado automáticamente");
}

export async function syncMaintenanceYearAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const metadata = await requestMetadata();
  let year = new Date().getFullYear();
  let created = 0;
  try {
    year = yearSchema.parse(field(formData, "year"));
    await withActorContext(actor, async (transaction) => {
      const plans = await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.activo, true)).orderBy(asc(planesMantenimiento.createdAt));
      const executions = await transaction.select({ planId: mantenimientoEjecuciones.planId, date: mantenimientoEjecuciones.fechaProgramada }).from(mantenimientoEjecuciones).orderBy(asc(mantenimientoEjecuciones.fechaProgramada));
      const firstDateByPlan = new Map<string, string>();
      for (const execution of executions) if (!firstDateByPlan.has(execution.planId)) firstDateByPlan.set(execution.planId, execution.date);

      for (const plan of plans) {
        const firstDate = firstDateByPlan.get(plan.id);
        if (!firstDate || Number(firstDate.slice(0, 4)) > year) continue;
        const inserted = await insertRecurringExecutions(transaction, { tenantId: actor.conjuntoId!, planId: plan.id, firstDate, frequency: plan.frecuencia, daysBefore: plan.diasAnticipacion, requiresEvidence: plan.requiereEvidencia, throughYear: year, fromYear: year });
        created += inserted.length;
      }
      await audit(transaction, actor, { accion: "GENERAR_CRONOGRAMA_MANTENIMIENTO", registroId: String(year), nuevos: { year, ejecucionesCreadas: created }, metadata });
    });
  } catch (error) {
    finish(`/panel/mantenimientos/cronograma?year=${year}`, "error", errorMessage(error));
  }
  revalidatePath("/panel/mantenimientos");
  revalidatePath("/panel/mantenimientos/cronograma");
  revalidatePath("/panel");
  finish(`/panel/mantenimientos/cronograma?year=${year}`, "success", created ? `Se generaron ${created} fechas nuevas para ${year}` : `El cronograma de ${year} ya estaba actualizado`);
}

export async function updateMaintenancePlanAction(planId: string, executionId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin(); const metadata = await requestMetadata();
  try {
    const id = uuidSchema.parse(planId);
    const values = maintenancePlanDetailsSchema.parse(planInput(formData));
    await withActorContext(actor, async (transaction) => {
      const [existing] = await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, id)).limit(1);
      if (!existing) throw new Error("El plan de mantenimiento no existe");
      const providerId = await validateProvider(transaction, values.proveedorId);
      const [updated] = await transaction.update(planesMantenimiento).set({ elementoServicio: values.elementoServicio, ubicacion: optional(values.ubicacion), actividad: values.actividad, proveedorId: providerId, frecuencia: optional(values.frecuencia), responsableInterno: values.responsableInterno, requiereEvidencia: values.requiereEvidencia, diasAnticipacion: values.diasAnticipacion, observaciones: optional(values.observaciones), updatedAt: new Date() }).where(eq(planesMantenimiento.id, id)).returning();
      if (!updated) throw new Error("El plan de mantenimiento no existe");
      await audit(transaction, actor, { accion: "ACTUALIZAR_PLAN_MANTENIMIENTO", registroId: id, anteriores: existing, nuevos: updated, metadata });
    });
  } catch (error) { finish(detailPath(executionId), "error", errorMessage(error)); }
  revalidatePath("/panel/mantenimientos"); revalidatePath(detailPath(executionId));
  finish(detailPath(executionId), "success", "Plan de mantenimiento actualizado");
}

export async function scheduleMaintenanceAction(planId: string, executionId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin(); const metadata = await requestMetadata();
  try {
    const id = uuidSchema.parse(planId);
    const values = scheduleMaintenanceSchema.parse({ fechaProgramada: field(formData, "fechaProgramada"), observaciones: field(formData, "observaciones") });
    await withActorContext(actor, async (transaction) => {
      const [plan] = await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, id)).limit(1);
      if (!plan?.activo) throw new Error("El plan de mantenimiento está inactivo");
      const [created] = await transaction.insert(mantenimientoEjecuciones).values({ conjuntoId: actor.conjuntoId!, planId: plan.id, fechaProgramada: values.fechaProgramada, fechaRecordatorio: reminderDate(values.fechaProgramada, plan.diasAnticipacion), estadoValidacion: plan.requiereEvidencia ? "PENDIENTE" : "NO_REQUERIDA", observaciones: optional(values.observaciones) }).returning();
      if (!created) throw new Error("No fue posible programar la ejecución");
      await audit(transaction, actor, { accion: "PROGRAMAR_MANTENIMIENTO", registroId: created.id, nuevos: created, metadata });
    });
  } catch (error) { finish(detailPath(executionId), "error", errorMessage(error)); }
  revalidatePath("/panel/mantenimientos"); revalidatePath(detailPath(executionId)); revalidatePath("/panel");
  finish(detailPath(executionId), "success", "Nueva ejecución programada correctamente");
}

export async function rescheduleMaintenanceAction(executionId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const metadata = await requestMetadata();
  const path = detailPath(executionId);
  try {
    const id = uuidSchema.parse(executionId);
    const values = scheduleMaintenanceSchema.parse({ fechaProgramada: field(formData, "fechaProgramada"), observaciones: field(formData, "observaciones") });
    await withActorContext(actor, async (transaction) => {
      const [existing] = await transaction.select({ execution: mantenimientoEjecuciones, plan: planesMantenimiento }).from(mantenimientoEjecuciones).innerJoin(planesMantenimiento, eq(planesMantenimiento.id, mantenimientoEjecuciones.planId)).where(eq(mantenimientoEjecuciones.id, id)).limit(1);
      if (!existing) throw new Error("La ejecución de mantenimiento no existe");
      if (!["PENDIENTE", "VENCIDA"].includes(existing.execution.estado)) throw new Error("Solo puedes reprogramar una ejecución pendiente o vencida");
      const [updated] = await transaction.update(mantenimientoEjecuciones).set({ fechaProgramada: values.fechaProgramada, fechaRecordatorio: reminderDate(values.fechaProgramada, existing.plan.diasAnticipacion), estado: "PENDIENTE", observaciones: optional(values.observaciones) ?? existing.execution.observaciones, updatedAt: new Date() }).where(eq(mantenimientoEjecuciones.id, id)).returning();
      if (!updated) throw new Error("No fue posible actualizar el mantenimiento");
      await audit(transaction, actor, { accion: "REPROGRAMAR_MANTENIMIENTO", registroId: id, anteriores: existing.execution, nuevos: updated, metadata });
    });
  } catch (error) { finish(path, "error", errorMessage(error)); }
  revalidatePath("/panel/mantenimientos"); revalidatePath("/panel/mantenimientos/cronograma"); revalidatePath(path); revalidatePath("/panel");
  finish(path, "success", "Fecha reprogramada correctamente");
}

export async function changeMaintenanceStatusAction(executionId: string, targetStatus: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin(); const metadata = await requestMetadata(); const path = detailPath(executionId);
  try {
    const id = uuidSchema.parse(executionId); const status = statusSchema.parse(targetStatus);
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from mantenimiento_ejecuciones where id = ${id} for update`);
      const [existing] = await transaction.select({ execution: mantenimientoEjecuciones, plan: planesMantenimiento }).from(mantenimientoEjecuciones).innerJoin(planesMantenimiento, eq(planesMantenimiento.id, mantenimientoEjecuciones.planId)).where(eq(mantenimientoEjecuciones.id, id)).limit(1);
      if (!existing) throw new Error("La ejecución de mantenimiento no existe");
      if (["FINALIZADA", "CANCELADA"].includes(existing.execution.estado)) throw new Error("La ejecución ya está cerrada");
      if (status === "FINALIZADA" && existing.plan.requiereEvidencia) throw new Error("Este mantenimiento solo finaliza al aprobar su evidencia");
      if (!["PENDIENTE", "EN_CURSO", "FINALIZADA", "CANCELADA"].includes(status)) throw new Error("Selecciona un estado válido");
      const executionDate = status === "FINALIZADA" ? (field(formData, "fechaEjecucion") || dateInBogota()) : existing.execution.fechaEjecucion;
      const [updated] = await transaction.update(mantenimientoEjecuciones).set({ estado: status, estadoValidacion: status === "FINALIZADA" ? "NO_REQUERIDA" : existing.execution.estadoValidacion, fechaEjecucion: executionDate, observaciones: optional(field(formData, "observaciones")) ?? existing.execution.observaciones, updatedAt: new Date() }).where(eq(mantenimientoEjecuciones.id, id)).returning();
      if (!updated) throw new Error("No fue posible actualizar el mantenimiento");
      await audit(transaction, actor, { accion: `CAMBIAR_ESTADO_MANTENIMIENTO_${status}`, registroId: id, anteriores: existing.execution, nuevos: updated, metadata });
    });
  } catch (error) { finish(path, "error", errorMessage(error)); }
  revalidatePath("/panel/mantenimientos"); revalidatePath(path); revalidatePath("/panel");
  finish(path, "success", "Estado del mantenimiento actualizado");
}

export async function toggleMaintenancePlanAction(planId: string, executionId: string): Promise<void> {
  const actor = await requireTenantAdmin(); const metadata = await requestMetadata(); const path = detailPath(executionId); let active = false;
  try {
    const id = uuidSchema.parse(planId);
    await withActorContext(actor, async (transaction) => {
      const [existing] = await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, id)).limit(1);
      if (!existing) throw new Error("El plan de mantenimiento no existe");
      active = !existing.activo;
      await transaction.update(planesMantenimiento).set({ activo: active, updatedAt: new Date() }).where(eq(planesMantenimiento.id, id));
      await audit(transaction, actor, { accion: active ? "ACTIVAR_PLAN_MANTENIMIENTO" : "INACTIVAR_PLAN_MANTENIMIENTO", registroId: id, anteriores: { activo: existing.activo }, nuevos: { activo: active }, metadata });
    });
  } catch (error) { finish(path, "error", errorMessage(error)); }
  revalidatePath("/panel/mantenimientos"); revalidatePath(path);
  finish(path, "success", active ? "Plan activado" : "Plan inactivado");
}

export async function sendEvidenceLinkAction(executionId: string): Promise<void> {
  const actor = await requireTenantAdmin(); const targetPath = detailPath(executionId);
  const rawToken = randomBytes(32).toString("base64url");
  let notificationId = "";
  try {
    const id = uuidSchema.parse(executionId);
    const target = await withActorContext(actor, async (transaction) => {
      const [record] = await transaction.select({ execution: mantenimientoEjecuciones, plan: planesMantenimiento, providerEmail: proveedores.correo, tenantName: conjuntos.nombre, tenantSlug: conjuntos.slug }).from(mantenimientoEjecuciones).innerJoin(planesMantenimiento, eq(planesMantenimiento.id, mantenimientoEjecuciones.planId)).innerJoin(conjuntos, eq(conjuntos.id, mantenimientoEjecuciones.conjuntoId)).leftJoin(proveedores, eq(proveedores.id, planesMantenimiento.proveedorId)).where(eq(mantenimientoEjecuciones.id, id)).limit(1);
      if (!record || record.execution.conjuntoId !== actor.conjuntoId) throw new Error("La ejecución de mantenimiento no existe");
      if (!record.plan.requiereEvidencia) throw new Error("Este mantenimiento no requiere evidencia");
      if (["FINALIZADA", "CANCELADA"].includes(record.execution.estado)) throw new Error("La ejecución ya está cerrada");
      if (!record.providerEmail) throw new Error("El proveedor no tiene un correo registrado");
      return record;
    });
    const evidenceUrl = `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/c/${target.tenantSlug}/evidencias?token=${encodeURIComponent(rawToken)}`;
    notificationId = await withSystemContext(async (transaction) => {
      await transaction.update(evidenciaTokens).set({ revocadoAt: new Date(), updatedAt: new Date() }).where(and(eq(evidenciaTokens.ejecucionId, target.execution.id), isNull(evidenciaTokens.usadoAt), isNull(evidenciaTokens.revocadoAt)));
      await transaction.insert(evidenciaTokens).values({ conjuntoId: target.execution.conjuntoId, ejecucionId: target.execution.id, tokenHash: evidenceTokenHash(rawToken), expiraAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) });
      const [notification] = await transaction.insert(notificaciones).values({ conjuntoId: target.execution.conjuntoId, ejecucionId: target.execution.id, tipo: `REENVIO_EVIDENCIA_${randomBytes(8).toString("hex")}`, destinatario: target.providerEmail, intentos: 1, ultimoIntentoAt: new Date() }).returning({ id: notificaciones.id });
      if (!notification) throw new Error("No fue posible registrar el envío");
      return notification.id;
    });
    const delivery = await maintenanceReminderEmail({ to: target.providerEmail!, tenantName: target.tenantName, maintenanceCode: target.plan.codigo, element: target.plan.elementoServicio, activity: target.plan.actividad, scheduledDate: target.execution.fechaProgramada, executionId: target.execution.id, evidenceUrl, idempotencyKey: `evidence-link-${notificationId}` });
    await withSystemContext(async (transaction) => { await transaction.update(notificaciones).set({ estado: "ENVIADA", enviadaAt: new Date(), proveedorMensajeId: delivery.id, updatedAt: new Date() }).where(eq(notificaciones.id, notificationId)); });
    if (delivery.mode === "local-preview") console.log(`Enlace local ${target.plan.codigo}: ${evidenceUrl}`);
  } catch (error) {
    if (notificationId) await withSystemContext(async (transaction) => { await transaction.update(notificaciones).set({ estado: "ERROR", error: error instanceof Error ? error.message.slice(0, 1000) : "Error desconocido", updatedAt: new Date() }).where(eq(notificaciones.id, notificationId)); await transaction.update(evidenciaTokens).set({ revocadoAt: new Date(), updatedAt: new Date() }).where(eq(evidenciaTokens.tokenHash, evidenceTokenHash(rawToken))); });
    finish(targetPath, "error", errorMessage(error));
  }
  revalidatePath(targetPath);
  finish(targetPath, "success", "Enlace seguro de evidencia enviado al proveedor");
}

function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información enviada";
  const database = findDatabaseError(error);
  if (database?.code === "23505") return "Ya existe una ejecución para esa fecha";
  if (database?.code === "42501") return "No tienes permiso para realizar esta acción";
  const allowed = new Set(["Selecciona un proveedor activo del conjunto", "No fue posible generar el código del mantenimiento", "No fue posible crear el mantenimiento", "No fue posible programar el mantenimiento", "El plan de mantenimiento no existe", "El plan de mantenimiento está inactivo", "No fue posible programar la ejecución", "La ejecución de mantenimiento no existe", "La ejecución ya está cerrada", "Solo puedes reprogramar una ejecución pendiente o vencida", "Este mantenimiento solo finaliza al aprobar su evidencia", "Este mantenimiento no requiere evidencia", "El proveedor no tiene un correo registrado", "Selecciona un estado válido", "No fue posible actualizar el mantenimiento", "No fue posible registrar el envío", "El servicio de correo no está configurado", "No fue posible enviar el correo de verificación"]);
  if (error instanceof Error && allowed.has(error.message)) return error.message;
  return "No fue posible guardar el mantenimiento. Intenta nuevamente";
}
function findDatabaseError(error: unknown) { let current: unknown = error; const seen = new Set<unknown>(); while (current && typeof current === "object" && !seen.has(current)) { seen.add(current); const value = current as { code?: unknown; cause?: unknown }; if (typeof value.code === "string") return { code: value.code }; current = value.cause; } return null; }
