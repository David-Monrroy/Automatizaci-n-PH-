"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withActorContext } from "@/db/context";
import { auditoria, evidenciasMantenimiento, mantenimientoEjecuciones } from "@/db/schema";
import { requireTenantAdmin } from "@/lib/tenant";

const uuidSchema = z.uuid("La evidencia no es válida");
const reasonSchema = z.string().trim().min(10, "Escribe un motivo de al menos 10 caracteres").max(2000);
function path(id: string) { return `/panel/evidencias/${id}`; }
function finish(target: string, type: "success" | "error", message: string): never { redirect(`${target}?${new URLSearchParams({ type, message }).toString()}`); }

async function metadata() { const values = await headers(); return { direccionIp: (values.get("x-forwarded-for")?.split(",")[0]?.trim() || values.get("x-real-ip") || "").slice(0, 64) || null, userAgent: values.get("user-agent")?.slice(0, 1000) || null }; }

export async function approveEvidenceAction(evidenceId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin(); const request = await metadata();
  try {
    const id = uuidSchema.parse(evidenceId); const note = String(formData.get("observaciones") ?? "").trim().slice(0, 2000);
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from evidencias_mantenimiento where id = ${id} for update`);
      const [evidence] = await transaction.select().from(evidenciasMantenimiento).where(eq(evidenciasMantenimiento.id, id)).limit(1);
      if (!evidence) throw new Error("La evidencia no existe");
      if (evidence.estado !== "PENDIENTE") throw new Error("La evidencia ya fue revisada");
      await transaction.execute(sql`select id from mantenimiento_ejecuciones where id = ${evidence.ejecucionId} for update`);
      const [execution] = await transaction.select().from(mantenimientoEjecuciones).where(eq(mantenimientoEjecuciones.id, evidence.ejecucionId)).limit(1);
      if (!execution || execution.estado === "CANCELADA") throw new Error("El mantenimiento no está disponible para finalizar");
      const reviewedAt = new Date();
      const [updatedEvidence] = await transaction.update(evidenciasMantenimiento).set({ estado: "APROBADA", revisadoPor: actor.userId, revisadoAt: reviewedAt, motivoRevision: note || null, updatedAt: reviewedAt }).where(eq(evidenciasMantenimiento.id, id)).returning();
      const [updatedExecution] = await transaction.update(mantenimientoEjecuciones).set({ estado: "FINALIZADA", estadoValidacion: "APROBADA", fechaEjecucion: evidence.fechaEjecucion, updatedAt: reviewedAt }).where(eq(mantenimientoEjecuciones.id, evidence.ejecucionId)).returning();
      await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "APROBAR_EVIDENCIA_MANTENIMIENTO", tipoRegistro: "EVIDENCIA", registroId: id, datosAnteriores: { evidencia: evidence, mantenimiento: execution }, datosNuevos: { evidencia: updatedEvidence, mantenimiento: updatedExecution }, ...request });
    });
  } catch (error) { finish(path(evidenceId), "error", errorMessage(error)); }
  revalidatePath("/panel/evidencias"); revalidatePath(path(evidenceId)); revalidatePath("/panel/mantenimientos"); revalidatePath("/panel");
  finish("/panel/evidencias", "success", "Evidencia aprobada y mantenimiento finalizado");
}

export async function rejectEvidenceAction(evidenceId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin(); const request = await metadata();
  try {
    const id = uuidSchema.parse(evidenceId); const reason = reasonSchema.parse(String(formData.get("motivo") ?? ""));
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from evidencias_mantenimiento where id = ${id} for update`);
      const [evidence] = await transaction.select().from(evidenciasMantenimiento).where(eq(evidenciasMantenimiento.id, id)).limit(1);
      if (!evidence) throw new Error("La evidencia no existe");
      if (evidence.estado !== "PENDIENTE") throw new Error("La evidencia ya fue revisada");
      const [execution] = await transaction.select().from(mantenimientoEjecuciones).where(eq(mantenimientoEjecuciones.id, evidence.ejecucionId)).limit(1);
      if (!execution || execution.estado === "CANCELADA" || execution.estado === "FINALIZADA") throw new Error("El mantenimiento no está disponible para revisión");
      const reviewedAt = new Date();
      const [updatedEvidence] = await transaction.update(evidenciasMantenimiento).set({ estado: "RECHAZADA", revisadoPor: actor.userId, revisadoAt: reviewedAt, motivoRevision: reason, updatedAt: reviewedAt }).where(eq(evidenciasMantenimiento.id, id)).returning();
      const [updatedExecution] = await transaction.update(mantenimientoEjecuciones).set({ estadoValidacion: "RECHAZADA", updatedAt: reviewedAt }).where(eq(mantenimientoEjecuciones.id, evidence.ejecucionId)).returning();
      await transaction.insert(auditoria).values({ conjuntoId: actor.conjuntoId, usuarioId: actor.userId, accion: "RECHAZAR_EVIDENCIA_MANTENIMIENTO", tipoRegistro: "EVIDENCIA", registroId: id, datosAnteriores: { evidencia: evidence, mantenimiento: execution }, datosNuevos: { evidencia: updatedEvidence, mantenimiento: updatedExecution }, ...request });
    });
  } catch (error) { finish(path(evidenceId), "error", errorMessage(error)); }
  revalidatePath("/panel/evidencias"); revalidatePath(path(evidenceId)); revalidatePath("/panel/mantenimientos");
  finish("/panel/evidencias", "success", "Evidencia rechazada; el mantenimiento continúa abierto");
}

function errorMessage(error: unknown) { if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la decisión"; const allowed = new Set(["La evidencia no existe", "La evidencia ya fue revisada", "El mantenimiento no está disponible para finalizar", "El mantenimiento no está disponible para revisión"]); if (error instanceof Error && allowed.has(error.message)) return error.message; return "No fue posible revisar la evidencia. Intenta nuevamente"; }
