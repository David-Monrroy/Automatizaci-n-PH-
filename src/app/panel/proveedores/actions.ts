"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withActorContext, type AppTransaction } from "@/db/context";
import { auditoria, proveedorContadores, proveedores } from "@/db/schema";
import type { Actor } from "@/lib/authorization";
import { providerFrequencies } from "@/lib/providers";
import { requireTenantAdmin } from "@/lib/tenant";

const uuidSchema = z.uuid("El proveedor no es válido");
const dateSchema = z.union([
  z.iso.date("La fecha no es válida"),
  z.literal(""),
]);

const providerSchema = z
  .object({
    nombre: z.string().trim().min(2, "Escribe el nombre de la empresa o proveedor").max(180),
    servicio: z.string().trim().min(2, "Escribe el servicio que presta").max(180),
    nombreContacto: z.string().trim().max(180),
    cargoContacto: z.string().trim().max(120),
    correo: z.union([z.email("El correo no es válido").max(320), z.literal("")]),
    telefono: z.string().trim().max(40),
    frecuencia: z.union([z.enum(providerFrequencies), z.literal("")]),
    requiereContrato: z.boolean(),
    fechaInicioContrato: dateSchema,
    fechaFinContrato: dateSchema,
    observaciones: z.string().trim().max(2000),
  })
  .superRefine((data, context) => {
    if (
      data.requiereContrato &&
      data.fechaInicioContrato &&
      data.fechaFinContrato &&
      data.fechaFinContrato < data.fechaInicioContrato
    ) {
      context.addIssue({
        code: "custom",
        message: "La fecha final del contrato debe ser posterior a la fecha inicial",
        path: ["fechaFinContrato"],
      });
    }
  });

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function optional(value: string) {
  return value || null;
}

function parseProvider(formData: FormData) {
  const parsed = providerSchema.parse({
    nombre: field(formData, "nombre"),
    servicio: field(formData, "servicio"),
    nombreContacto: field(formData, "nombreContacto"),
    cargoContacto: field(formData, "cargoContacto"),
    correo: field(formData, "correo"),
    telefono: field(formData, "telefono"),
    frecuencia: field(formData, "frecuencia"),
    requiereContrato: formData.get("requiereContrato") === "true",
    fechaInicioContrato: field(formData, "fechaInicioContrato"),
    fechaFinContrato: field(formData, "fechaFinContrato"),
    observaciones: field(formData, "observaciones"),
  });

  return {
    nombre: parsed.nombre,
    servicio: parsed.servicio,
    nombreContacto: optional(parsed.nombreContacto),
    cargoContacto: optional(parsed.cargoContacto),
    correo: optional(parsed.correo),
    telefono: optional(parsed.telefono),
    frecuencia: optional(parsed.frecuencia),
    requiereContrato: parsed.requiereContrato,
    fechaInicioContrato: parsed.requiereContrato ? optional(parsed.fechaInicioContrato) : null,
    fechaFinContrato: parsed.requiereContrato ? optional(parsed.fechaFinContrato) : null,
    observaciones: optional(parsed.observaciones),
  };
}

function detailPath(providerId: string) {
  return `/panel/proveedores/${providerId}`;
}

function finish(path: string, type: "success" | "error", message: string): never {
  redirect(`${path}?${new URLSearchParams({ type, message }).toString()}`);
}

function findDatabaseError(error: unknown) {
  let current: unknown = error;
  const visited = new Set<unknown>();

  while (typeof current === "object" && current && !visited.has(current)) {
    visited.add(current);
    const candidate = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof candidate.code === "string") {
      return {
        code: candidate.code,
        constraint: typeof candidate.constraint === "string" ? candidate.constraint : undefined,
      };
    }
    current = candidate.cause;
  }

  return null;
}

function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) {
    return error.issues[0]?.message ?? "Revisa la información del formulario";
  }
  const databaseError = findDatabaseError(error);
  if (databaseError?.code === "23505") return "Ya existe un proveedor con ese código";
  if (databaseError?.code === "23514") return "Revisa las fechas del contrato";
  if (databaseError?.code === "42501") return "No tienes permiso para realizar esta acción";
  if (error instanceof Error && error.message === "El proveedor no existe") return error.message;
  return "No fue posible guardar los cambios. Intenta nuevamente";
}

async function requestMetadata() {
  const requestHeaders = await headers();
  return {
    direccionIp:
      (requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        requestHeaders.get("x-real-ip") ||
        "").slice(0, 64) || null,
    userAgent: requestHeaders.get("user-agent"),
  };
}

async function audit(
  transaction: AppTransaction,
  actor: Actor,
  values: {
    accion: string;
    registroId: string;
    anteriores?: Record<string, unknown> | null;
    nuevos?: Record<string, unknown> | null;
    request: Awaited<ReturnType<typeof requestMetadata>>;
  },
) {
  await transaction.insert(auditoria).values({
    conjuntoId: actor.conjuntoId,
    usuarioId: actor.userId,
    accion: values.accion,
    tipoRegistro: "PROVEEDOR",
    registroId: values.registroId,
    datosAnteriores: values.anteriores ?? null,
    datosNuevos: values.nuevos ?? null,
    ...values.request,
  });
}

export async function createProveedorAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await requestMetadata();
  let providerId = "";

  try {
    const values = parseProvider(formData);
    await withActorContext(actor, async (transaction) => {
      const [counter] = await transaction
        .insert(proveedorContadores)
        .values({ conjuntoId: actor.conjuntoId!, ultimoValor: 1 })
        .onConflictDoUpdate({
          target: proveedorContadores.conjuntoId,
          set: {
            ultimoValor: sql`${proveedorContadores.ultimoValor} + 1`,
            updatedAt: new Date(),
          },
        })
        .returning({ value: proveedorContadores.ultimoValor });

      if (!counter) throw new Error("No fue posible generar el código del proveedor");
      const codigo = `PROV-${String(counter.value).padStart(6, "0")}`;
      const [created] = await transaction
        .insert(proveedores)
        .values({ conjuntoId: actor.conjuntoId!, codigo, ...values })
        .returning();
      if (!created) throw new Error("No fue posible crear el proveedor");
      providerId = created.id;
      await audit(transaction, actor, {
        accion: "CREAR_PROVEEDOR",
        registroId: created.id,
        nuevos: { ...values, codigo, activo: true },
        request,
      });
    });
  } catch (error) {
    finish("/panel/proveedores", "error", errorMessage(error));
  }

  revalidatePath("/panel/proveedores");
  finish(detailPath(providerId), "success", "Proveedor creado correctamente");
}

export async function updateProveedorAction(providerId: string, formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await requestMetadata();

  try {
    const id = uuidSchema.parse(providerId);
    const values = parseProvider(formData);
    await withActorContext(actor, async (transaction) => {
      const [existing] = await transaction.select().from(proveedores).where(eq(proveedores.id, id)).limit(1);
      if (!existing) throw new Error("El proveedor no existe");

      const [updated] = await transaction
        .update(proveedores)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(proveedores.id, id))
        .returning();
      if (!updated) throw new Error("El proveedor no existe");

      await audit(transaction, actor, {
        accion: "ACTUALIZAR_PROVEEDOR",
        registroId: id,
        anteriores: existing,
        nuevos: updated,
        request,
      });
    });
  } catch (error) {
    finish(detailPath(providerId), "error", errorMessage(error));
  }

  revalidatePath("/panel/proveedores");
  revalidatePath(detailPath(providerId));
  finish(detailPath(providerId), "success", "Información del proveedor actualizada");
}

export async function toggleProveedorAction(providerId: string): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await requestMetadata();
  let nowActive = false;

  try {
    const id = uuidSchema.parse(providerId);
    await withActorContext(actor, async (transaction) => {
      await transaction.execute(sql`select id from proveedores where id = ${id} for update`);
      const [existing] = await transaction.select().from(proveedores).where(eq(proveedores.id, id)).limit(1);
      if (!existing) throw new Error("El proveedor no existe");
      nowActive = !existing.activo;

      const [updated] = await transaction
        .update(proveedores)
        .set({ activo: nowActive, updatedAt: new Date() })
        .where(eq(proveedores.id, id))
        .returning();
      if (!updated) throw new Error("El proveedor no existe");

      await audit(transaction, actor, {
        accion: nowActive ? "ACTIVAR_PROVEEDOR" : "INACTIVAR_PROVEEDOR",
        registroId: id,
        anteriores: { activo: existing.activo },
        nuevos: { activo: nowActive },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(providerId), "error", errorMessage(error));
  }

  revalidatePath("/panel/proveedores");
  revalidatePath(detailPath(providerId));
  finish(detailPath(providerId), "success", nowActive ? "Proveedor activado" : "Proveedor inactivado");
}
