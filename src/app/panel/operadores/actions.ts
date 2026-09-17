"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withActorContext, type AppTransaction } from "@/db/context";
import {
  auditoria,
  operadorContadores,
  operadorGestiones,
  operadoresTuristicos,
  propietarios,
  propietarioUnidades,
  unidades,
} from "@/db/schema";
import type { Actor } from "@/lib/authorization";
import { operatorManagementSchema, touristOperatorSchema } from "@/lib/tourist-operators";
import { requireTenantAdmin } from "@/lib/tenant";

const uuidSchema = z.uuid("El registro no es válido");

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function optional(value: string) {
  return value || null;
}

function parseForm(formData: FormData) {
  const operador = touristOperatorSchema.parse({
    tipoPersona: field(formData, "tipoPersona"),
    tipoDocumento: field(formData, "tipoDocumento"),
    numeroDocumento: field(formData, "numeroDocumento").toUpperCase(),
    nombre: field(formData, "nombre"),
    correo: field(formData, "correo").toLowerCase(),
    telefono: field(formData, "telefono"),
    empresaAgencia: field(formData, "empresaAgencia"),
  });
  const gestion = operatorManagementSchema.parse({
    unidadId: field(formData, "unidadId"),
    autorizaGestion: formData.get("autorizaGestion") === "true",
    observaciones: field(formData, "observaciones"),
  });
  return { propietarioId: uuidSchema.parse(field(formData, "propietarioId")), operador, gestion };
}

async function ensureOwnerUnit(transaction: AppTransaction, ownerId: string, unitId: string) {
  const [relation] = await transaction
    .select({ ownerId: propietarios.id, unitId: unidades.id })
    .from(propietarioUnidades)
    .innerJoin(propietarios, eq(propietarios.id, propietarioUnidades.propietarioId))
    .innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId))
    .where(and(
      eq(propietarioUnidades.propietarioId, ownerId),
      eq(propietarioUnidades.unidadId, unitId),
      eq(propietarioUnidades.activo, true),
      eq(propietarios.activo, true),
      eq(unidades.activo, true),
    ))
    .limit(1);
  if (!relation) throw new Error("El apartamento no está vinculado al propietario seleccionado");
}

async function findOrCreateTouristOperator(
  transaction: AppTransaction,
  actor: Actor,
  values: z.infer<typeof touristOperatorSchema>,
) {
  const lockKey = `${actor.conjuntoId}:${values.tipoDocumento}:${values.numeroDocumento}`;
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
  const [existing] = await transaction
    .select()
    .from(operadoresTuristicos)
    .where(and(
      eq(operadoresTuristicos.tipoDocumento, values.tipoDocumento),
      eq(operadoresTuristicos.numeroDocumento, values.numeroDocumento),
    ))
    .limit(1);
  if (existing) {
    const [updated] = await transaction
      .update(operadoresTuristicos)
      .set({
        tipoPersona: values.tipoPersona,
        nombre: values.nombre,
        correo: optional(values.correo),
        telefono: optional(values.telefono),
        empresaAgencia: optional(values.empresaAgencia),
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
      numeroDocumento: values.numeroDocumento,
      nombre: values.nombre,
      correo: optional(values.correo),
      telefono: optional(values.telefono),
      empresaAgencia: optional(values.empresaAgencia),
    })
    .returning();
  if (!created) throw new Error("No fue posible registrar el operador");
  return created;
}

export async function createOperatorManagementAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  let managementId = "";
  try {
    const values = parseForm(formData);
    await withActorContext(actor, async (transaction) => {
      await ensureOwnerUnit(transaction, values.propietarioId, values.gestion.unidadId);
      const operator = await findOrCreateTouristOperator(transaction, actor, values.operador);
      const [existing] = await transaction
        .select()
        .from(operadorGestiones)
        .where(and(
          eq(operadorGestiones.operadorId, operator.id),
          eq(operadorGestiones.propietarioId, values.propietarioId),
          eq(operadorGestiones.unidadId, values.gestion.unidadId),
        ))
        .limit(1);
      if (existing) {
        const [updated] = await transaction
          .update(operadorGestiones)
          .set({
            autorizaGestion: values.gestion.autorizaGestion,
            observaciones: optional(values.gestion.observaciones),
            activo: true,
            updatedAt: new Date(),
          })
          .where(eq(operadorGestiones.id, existing.id))
          .returning();
        if (!updated) throw new Error("No fue posible reactivar la gestión");
        managementId = updated.id;
      } else {
        const [created] = await transaction
          .insert(operadorGestiones)
          .values({
            conjuntoId: actor.conjuntoId!,
            operadorId: operator.id,
            propietarioId: values.propietarioId,
            ...values.gestion,
            observaciones: optional(values.gestion.observaciones),
          })
          .returning();
        if (!created) throw new Error("No fue posible crear la gestión");
        managementId = created.id;
      }
      await writeAudit(transaction, actor, "CREAR_OPERADOR_TURISTICO", managementId, null, {
        operador: values.operador,
        gestion: values.gestion,
        propietarioId: values.propietarioId,
      }, request);
    });
  } catch (error) {
    finish("/panel/operadores", "error", errorMessage(error));
  }
  revalidateOperatorPaths(managementId);
  finish(`/panel/operadores/${managementId}`, "success", "Operador turístico registrado correctamente");
}

export async function updateOperatorManagementAction(managementId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  try {
    const id = uuidSchema.parse(managementId);
    const values = parseForm(formData);
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from operador_gestiones where id = ${id} for update`);
      const [existing] = await transaction.select().from(operadorGestiones).where(eq(operadorGestiones.id, id)).limit(1);
      if (!existing) throw new Error("La gestión no existe");
      await ensureOwnerUnit(transaction, values.propietarioId, values.gestion.unidadId);
      const operator = await findOrCreateTouristOperator(transaction, actor, values.operador);
      const [updated] = await transaction
        .update(operadorGestiones)
        .set({
          operadorId: operator.id,
          propietarioId: values.propietarioId,
          ...values.gestion,
          observaciones: optional(values.gestion.observaciones),
          activo: true,
          updatedAt: new Date(),
        })
        .where(eq(operadorGestiones.id, id))
        .returning();
      if (!updated) throw new Error("La gestión no existe");
      await writeAudit(transaction, actor, "ACTUALIZAR_OPERADOR_TURISTICO", id, existing, updated, request);
    });
  } catch (error) {
    finish(`/panel/operadores/${managementId}`, "error", errorMessage(error));
  }
  revalidateOperatorPaths(managementId);
  finish(`/panel/operadores/${managementId}`, "success", "Operador turístico actualizado correctamente");
}

export async function toggleOperatorManagementAction(managementId: string): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  let active = false;
  try {
    const id = uuidSchema.parse(managementId);
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from operador_gestiones where id = ${id} for update`);
      const [existing] = await transaction.select().from(operadorGestiones).where(eq(operadorGestiones.id, id)).limit(1);
      if (!existing) throw new Error("La gestión no existe");
      active = !existing.activo;
      await transaction
        .update(operadorGestiones)
        .set({ activo: active, autorizaGestion: active, updatedAt: new Date() })
        .where(eq(operadorGestiones.id, id));
      await writeAudit(transaction, actor, active ? "ACTIVAR_OPERADOR_TURISTICO" : "INACTIVAR_OPERADOR_TURISTICO", id, { activo: existing.activo }, { activo: active }, request);
    });
  } catch (error) {
    finish(`/panel/operadores/${managementId}`, "error", errorMessage(error));
  }
  revalidateOperatorPaths(managementId);
  finish(`/panel/operadores/${managementId}`, "success", active ? "Gestión activada" : "Gestión inactivada");
}

async function metadata() {
  const values = await headers();
  return {
    direccionIp: (values.get("x-forwarded-for")?.split(",")[0]?.trim() || values.get("x-real-ip") || "").slice(0, 64) || null,
    userAgent: values.get("user-agent")?.slice(0, 1000) || null,
  };
}

async function writeAudit(transaction: AppTransaction, actor: Actor, action: string, id: string, previous: unknown, next: unknown, request: Awaited<ReturnType<typeof metadata>>) {
  await transaction.insert(auditoria).values({
    conjuntoId: actor.conjuntoId,
    usuarioId: actor.userId,
    accion: action,
    tipoRegistro: "OPERADOR_TURISTICO",
    registroId: id,
    datosAnteriores: previous as Record<string, unknown> | null,
    datosNuevos: next as Record<string, unknown> | null,
    ...request,
  });
}

function revalidateOperatorPaths(id: string) {
  revalidatePath("/panel/operadores");
  if (id) revalidatePath(`/panel/operadores/${id}`);
  revalidatePath("/panel/propietarios");
  revalidatePath("/panel");
}

function finish(path: string, type: "success" | "error", message: string): never {
  redirect(`${path}?${new URLSearchParams({ type, message }).toString()}`);
}

function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información del formulario";
  const databaseError = findDatabaseError(error);
  if (databaseError?.code === "23505") return "Ya existe esta gestión para el operador, propietario y apartamento";
  if (databaseError?.code === "23503") return "El propietario o apartamento no pertenece a este conjunto";
  if (databaseError?.code === "42501") return "No tienes permiso para realizar esta acción";
  const allowed = new Set([
    "El apartamento no está vinculado al propietario seleccionado",
    "La gestión no existe",
    "No fue posible reactivar la gestión",
  ]);
  if (error instanceof Error && allowed.has(error.message)) return error.message;
  return "No fue posible guardar los cambios. Intenta nuevamente";
}

function findDatabaseError(error: unknown) {
  let current: unknown = error;
  const visited = new Set<unknown>();
  while (typeof current === "object" && current && !visited.has(current)) {
    visited.add(current);
    const candidate = current as { code?: unknown; cause?: unknown };
    if (typeof candidate.code === "string") return { code: candidate.code };
    current = candidate.cause;
  }
  return null;
}
