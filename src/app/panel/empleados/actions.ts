"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withActorContext, type AppTransaction } from "@/db/context";
import {
  auditoria,
  empleadoAutorizaciones,
  empleadoContadores,
  empleadosAutorizados,
  propietarios,
  propietarioUnidades,
  unidades,
} from "@/db/schema";
import type { Actor } from "@/lib/authorization";
import { authorizationSchema, employeeSchema } from "@/lib/employees";
import { requireTenantAdmin } from "@/lib/tenant";

const uuidSchema = z.uuid("El registro no es válido");

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function optional(value: string) {
  return value || null;
}

function parseForm(formData: FormData) {
  const empleado = employeeSchema.parse({
    tipoDocumento: field(formData, "tipoDocumento"),
    numeroDocumento: field(formData, "numeroDocumento").toUpperCase(),
    nombre: field(formData, "nombre"),
    telefono: field(formData, "telefono"),
  });
  const autorizacion = authorizationSchema.parse({
    unidadId: field(formData, "unidadId"),
    labor: field(formData, "labor"),
    diasAutorizados: formData.getAll("diasAutorizados").map(String),
    horaInicio: field(formData, "horaInicio"),
    horaFin: field(formData, "horaFin"),
    fechaInicio: field(formData, "fechaInicio"),
    fechaFin: field(formData, "fechaFin"),
    autorizaIngreso: formData.get("autorizaIngreso") === "true",
    observaciones: field(formData, "observaciones"),
  });
  return { propietarioId: uuidSchema.parse(field(formData, "propietarioId")), empleado, autorizacion };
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

async function findOrCreateEmployee(
  transaction: AppTransaction,
  actor: Actor,
  values: z.infer<typeof employeeSchema>,
) {
  const lockKey = `${actor.conjuntoId}:${values.tipoDocumento}:${values.numeroDocumento}`;
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
  const [existing] = await transaction
    .select()
    .from(empleadosAutorizados)
    .where(and(
      eq(empleadosAutorizados.tipoDocumento, values.tipoDocumento),
      eq(empleadosAutorizados.numeroDocumento, values.numeroDocumento),
    ))
    .limit(1);
  if (existing) {
    const [updated] = await transaction
      .update(empleadosAutorizados)
      .set({ nombre: values.nombre, telefono: optional(values.telefono), activo: true, updatedAt: new Date() })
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
      numeroDocumento: values.numeroDocumento,
      nombre: values.nombre,
      telefono: optional(values.telefono),
    })
    .returning();
  if (!created) throw new Error("No fue posible registrar el empleado");
  return created;
}

export async function createEmployeeAuthorizationAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  let authorizationId = "";
  try {
    const values = parseForm(formData);
    await withActorContext(actor, async (transaction) => {
      await ensureOwnerUnit(transaction, values.propietarioId, values.autorizacion.unidadId);
      const employee = await findOrCreateEmployee(transaction, actor, values.empleado);
      const [created] = await transaction
        .insert(empleadoAutorizaciones)
        .values({
          conjuntoId: actor.conjuntoId!,
          empleadoId: employee.id,
          propietarioId: values.propietarioId,
          ...values.autorizacion,
          observaciones: optional(values.autorizacion.observaciones),
        })
        .returning();
      if (!created) throw new Error("No fue posible crear la autorización");
      authorizationId = created.id;
      await writeAudit(transaction, actor, "CREAR_EMPLEADO_AUTORIZADO", created.id, null, {
        empleado: values.empleado,
        autorizacion: values.autorizacion,
        propietarioId: values.propietarioId,
      }, request);
    });
  } catch (error) {
    finish("/panel/empleados", "error", errorMessage(error));
  }
  revalidateEmployeePaths(authorizationId);
  finish(`/panel/empleados/${authorizationId}`, "success", "Empleado autorizado correctamente");
}

export async function updateEmployeeAuthorizationAction(authorizationId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  try {
    const id = uuidSchema.parse(authorizationId);
    const values = parseForm(formData);
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from empleado_autorizaciones where id = ${id} for update`);
      const [existing] = await transaction.select().from(empleadoAutorizaciones).where(eq(empleadoAutorizaciones.id, id)).limit(1);
      if (!existing) throw new Error("La autorización no existe");
      await ensureOwnerUnit(transaction, values.propietarioId, values.autorizacion.unidadId);
      const employee = await findOrCreateEmployee(transaction, actor, values.empleado);
      const [updated] = await transaction
        .update(empleadoAutorizaciones)
        .set({
          empleadoId: employee.id,
          propietarioId: values.propietarioId,
          ...values.autorizacion,
          observaciones: optional(values.autorizacion.observaciones),
          updatedAt: new Date(),
        })
        .where(eq(empleadoAutorizaciones.id, id))
        .returning();
      if (!updated) throw new Error("La autorización no existe");
      await writeAudit(transaction, actor, "ACTUALIZAR_EMPLEADO_AUTORIZADO", id, existing, updated, request);
    });
  } catch (error) {
    finish(`/panel/empleados/${authorizationId}`, "error", errorMessage(error));
  }
  revalidateEmployeePaths(authorizationId);
  finish(`/panel/empleados/${authorizationId}`, "success", "Autorización actualizada correctamente");
}

export async function toggleEmployeeAuthorizationAction(authorizationId: string): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  let active = false;
  try {
    const id = uuidSchema.parse(authorizationId);
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from empleado_autorizaciones where id = ${id} for update`);
      const [existing] = await transaction.select().from(empleadoAutorizaciones).where(eq(empleadoAutorizaciones.id, id)).limit(1);
      if (!existing) throw new Error("La autorización no existe");
      active = !existing.activo;
      await transaction
        .update(empleadoAutorizaciones)
        .set({ activo: active, autorizaIngreso: active, updatedAt: new Date() })
        .where(eq(empleadoAutorizaciones.id, id));
      await writeAudit(transaction, actor, active ? "ACTIVAR_EMPLEADO_AUTORIZADO" : "INACTIVAR_EMPLEADO_AUTORIZADO", id, { activo: existing.activo }, { activo: active }, request);
    });
  } catch (error) {
    finish(`/panel/empleados/${authorizationId}`, "error", errorMessage(error));
  }
  revalidateEmployeePaths(authorizationId);
  finish(`/panel/empleados/${authorizationId}`, "success", active ? "Autorización activada" : "Autorización inactivada");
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
    tipoRegistro: "EMPLEADO_AUTORIZADO",
    registroId: id,
    datosAnteriores: previous as Record<string, unknown> | null,
    datosNuevos: next as Record<string, unknown> | null,
    ...request,
  });
}

function revalidateEmployeePaths(id: string) {
  revalidatePath("/panel/empleados");
  if (id) revalidatePath(`/panel/empleados/${id}`);
  revalidatePath("/panel/propietarios");
  revalidatePath("/panel");
}

function finish(path: string, type: "success" | "error", message: string): never {
  redirect(`${path}?${new URLSearchParams({ type, message }).toString()}`);
}

function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información del formulario";
  const databaseError = findDatabaseError(error);
  if (databaseError?.code === "23505") return "Ya existe un empleado con ese documento";
  if (databaseError?.code === "23514") return "Revisa las fechas, horas y días autorizados";
  if (databaseError?.code === "23503") return "El propietario o apartamento no pertenece a este conjunto";
  if (databaseError?.code === "42501") return "No tienes permiso para realizar esta acción";
  const allowed = new Set(["El apartamento no está vinculado al propietario seleccionado", "La autorización no existe"]);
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
