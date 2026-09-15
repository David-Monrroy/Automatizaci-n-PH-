"use server";

import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { authDb } from "@/db";
import {
  accounts,
  auditoria,
  conjuntos,
  perfiles,
  sessions,
  unidades,
  users,
  usuarioConjuntos,
} from "@/db/schema";
import type { Actor } from "@/lib/authorization";
import { requireSuperadmin } from "@/lib/superadmin";

const idSchema = z.uuid("El identificador no es válido");
const emailSchema = z.email("El correo electrónico no es válido").max(320);

const conjuntoSchema = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del conjunto").max(160),
  slug: z
    .string()
    .trim()
    .min(2, "Escribe el identificador para la URL")
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones"),
  nit: z.string().trim().max(40).optional(),
  direccion: z.string().trim().max(500).optional(),
  correoAdministracion: z.union([emailSchema, z.literal("")]).optional(),
  zonaHoraria: z.string().trim().min(3).max(64).default("America/Bogota"),
});

const adminSchema = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del administrador").max(160),
  correo: emailSchema.transform((value) => value.toLowerCase()),
  conjuntoId: idSchema,
});

const unidadSchema = z.object({
  conjuntoId: idSchema,
  torre: z.string().trim().max(80).default(""),
  codigo: z.string().trim().min(1, "Escribe el número o código de la unidad").max(40),
});

type AuthTransaction = Parameters<Parameters<typeof authDb.transaction>[0]>[0];

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function optionalValue(value?: string) {
  return value || null;
}

function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) {
    return error.issues[0]?.message ?? "Revisa la información del formulario";
  }

  const databaseError = findDatabaseError(error);
  if (databaseError?.code === "23505") {
    const constraint = databaseError.constraint ?? "";
    if (constraint.includes("users_email")) return "Ya existe una cuenta con ese correo";
    if (constraint.includes("conjuntos_slug")) return "Ese identificador de URL ya está en uso";
    if (constraint.includes("unidades_conjunto")) return "La unidad ya existe en esa torre";
    return "Ya existe un registro con esos datos";
  }

  const publicMessages = new Set([
    "No fue posible crear el conjunto",
    "El conjunto no existe",
    "No fue posible actualizar el conjunto",
    "El conjunto seleccionado no existe",
    "Activa el conjunto antes de asignarle un administrador",
    "El administrador no existe",
    "No puedes asignar un administrador a un conjunto inactivo",
    "Activa el conjunto antes de habilitar este administrador",
    "La cuenta no tiene acceso mediante contraseña",
    "No fue posible crear la unidad",
    "La unidad no existe",
  ]);
  if (error instanceof Error && publicMessages.has(error.message)) return error.message;
  return "No fue posible guardar los cambios. Intenta nuevamente";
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

function finish(path: string, type: "success" | "error", message: string): never {
  const query = new URLSearchParams({ type, message });
  redirect(`${path}?${query.toString()}`);
}

async function requestMetadata() {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  return {
    direccionIp: (forwarded || requestHeaders.get("x-real-ip") || "").slice(0, 64) || null,
    userAgent: requestHeaders.get("user-agent"),
  };
}

async function audit(
  transaction: AuthTransaction,
  actor: Actor,
  input: {
    conjuntoId?: string | null;
    accion: string;
    tipoRegistro: string;
    registroId: string;
    anteriores?: Record<string, unknown> | null;
    nuevos?: Record<string, unknown> | null;
    metadata: Awaited<ReturnType<typeof requestMetadata>>;
  },
) {
  await transaction.insert(auditoria).values({
    conjuntoId: input.conjuntoId ?? null,
    usuarioId: actor.userId,
    accion: input.accion,
    tipoRegistro: input.tipoRegistro,
    registroId: input.registroId,
    datosAnteriores: input.anteriores ?? null,
    datosNuevos: input.nuevos ?? null,
    ...input.metadata,
  });
}

export async function createConjuntoAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const values = conjuntoSchema.parse({
      nombre: field(formData, "nombre"),
      slug: field(formData, "slug"),
      nit: field(formData, "nit"),
      direccion: field(formData, "direccion"),
      correoAdministracion: field(formData, "correoAdministracion"),
      zonaHoraria: field(formData, "zonaHoraria") || "America/Bogota",
    });

    await authDb.transaction(async (transaction) => {
      const [created] = await transaction
        .insert(conjuntos)
        .values({
          ...values,
          nit: optionalValue(values.nit),
          direccion: optionalValue(values.direccion),
          correoAdministracion: optionalValue(values.correoAdministracion),
        })
        .returning();

      if (!created) throw new Error("No fue posible crear el conjunto");
      await audit(transaction, actor, {
        conjuntoId: created.id,
        accion: "CREAR_CONJUNTO",
        tipoRegistro: "CONJUNTO",
        registroId: created.id,
        nuevos: { nombre: created.nombre, slug: created.slug, activo: created.activo },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/conjuntos", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish("/superadmin/conjuntos", "success", "Conjunto creado correctamente");
}

export async function updateConjuntoAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const id = idSchema.parse(field(formData, "id"));
    const values = conjuntoSchema.parse({
      nombre: field(formData, "nombre"),
      slug: field(formData, "slug"),
      nit: field(formData, "nit"),
      direccion: field(formData, "direccion"),
      correoAdministracion: field(formData, "correoAdministracion"),
      zonaHoraria: field(formData, "zonaHoraria") || "America/Bogota",
    });

    await authDb.transaction(async (transaction) => {
      const [previous] = await transaction.select().from(conjuntos).where(eq(conjuntos.id, id)).limit(1);
      if (!previous) throw new Error("El conjunto no existe");

      const [updated] = await transaction
        .update(conjuntos)
        .set({
          ...values,
          nit: optionalValue(values.nit),
          direccion: optionalValue(values.direccion),
          correoAdministracion: optionalValue(values.correoAdministracion),
          updatedAt: new Date(),
        })
        .where(eq(conjuntos.id, id))
        .returning();

      if (!updated) throw new Error("No fue posible actualizar el conjunto");
      await audit(transaction, actor, {
        conjuntoId: id,
        accion: "ACTUALIZAR_CONJUNTO",
        tipoRegistro: "CONJUNTO",
        registroId: id,
        anteriores: { nombre: previous.nombre, slug: previous.slug, nit: previous.nit },
        nuevos: { nombre: updated.nombre, slug: updated.slug, nit: updated.nit },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/conjuntos", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish("/superadmin/conjuntos", "success", "Conjunto actualizado");
}

export async function toggleConjuntoAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const id = idSchema.parse(field(formData, "id"));
    const activo = field(formData, "activo") === "true";
    await authDb.transaction(async (transaction) => {
      const [previous] = await transaction.select().from(conjuntos).where(eq(conjuntos.id, id)).limit(1);
      if (!previous) throw new Error("El conjunto no existe");

      await transaction.update(conjuntos).set({ activo, updatedAt: new Date() }).where(eq(conjuntos.id, id));
      if (!activo) {
        const assigned = transaction
          .select({ userId: usuarioConjuntos.userId })
          .from(usuarioConjuntos)
          .where(eq(usuarioConjuntos.conjuntoId, id));
        await transaction.delete(sessions).where(inArray(sessions.userId, assigned));
      }
      await audit(transaction, actor, {
        conjuntoId: id,
        accion: activo ? "ACTIVAR_CONJUNTO" : "DESACTIVAR_CONJUNTO",
        tipoRegistro: "CONJUNTO",
        registroId: id,
        anteriores: { activo: previous.activo },
        nuevos: { activo },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/conjuntos", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish("/superadmin/conjuntos", "success", activoLabel(formData));
}

function activoLabel(formData: FormData) {
  return field(formData, "activo") === "true" ? "Conjunto activado" : "Conjunto desactivado";
}

export async function createAdminAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const values = adminSchema.parse({
      nombre: field(formData, "nombre"),
      correo: field(formData, "correo"),
      conjuntoId: field(formData, "conjuntoId"),
    });
    const password = z
      .string()
      .min(12, "La contraseña debe tener al menos 12 caracteres")
      .max(128)
      .parse(field(formData, "password"));
    const passwordHash = await hashPassword(password);
    const userId = randomUUID();

    await authDb.transaction(async (transaction) => {
      const [tenant] = await transaction
        .select({ id: conjuntos.id, activo: conjuntos.activo })
        .from(conjuntos)
        .where(eq(conjuntos.id, values.conjuntoId))
        .limit(1);
      if (!tenant) throw new Error("El conjunto seleccionado no existe");
      if (!tenant.activo) throw new Error("Activa el conjunto antes de asignarle un administrador");

      await transaction.insert(users).values({ id: userId, name: values.nombre, email: values.correo });
      await transaction.insert(accounts).values({
        id: randomUUID(),
        userId,
        accountId: userId,
        providerId: "credential",
        password: passwordHash,
      });
      await transaction.insert(perfiles).values({ userId, role: "ADMIN_CONJUNTO" });
      await transaction.insert(usuarioConjuntos).values({ userId, conjuntoId: values.conjuntoId });
      await audit(transaction, actor, {
        conjuntoId: values.conjuntoId,
        accion: "CREAR_ADMINISTRADOR",
        tipoRegistro: "USUARIO",
        registroId: userId,
        nuevos: { nombre: values.nombre, correo: values.correo, activo: true },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/administradores", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish("/superadmin/administradores", "success", "Administrador creado correctamente");
}

export async function updateAdminAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const userId = idSchema.parse(field(formData, "userId"));
    const values = adminSchema.parse({
      nombre: field(formData, "nombre"),
      correo: field(formData, "correo"),
      conjuntoId: field(formData, "conjuntoId"),
    });

    await authDb.transaction(async (transaction) => {
      const [previous] = await transaction
        .select({
          nombre: users.name,
          correo: users.email,
          role: perfiles.role,
          conjuntoId: usuarioConjuntos.conjuntoId,
        })
        .from(users)
        .innerJoin(perfiles, eq(perfiles.userId, users.id))
        .leftJoin(usuarioConjuntos, eq(usuarioConjuntos.userId, users.id))
        .where(eq(users.id, userId))
        .limit(1);
      if (!previous || previous.role !== "ADMIN_CONJUNTO") throw new Error("El administrador no existe");

      const [tenant] = await transaction
        .select({ activo: conjuntos.activo })
        .from(conjuntos)
        .where(eq(conjuntos.id, values.conjuntoId))
        .limit(1);
      if (!tenant) throw new Error("El conjunto seleccionado no existe");
      if (!tenant.activo) throw new Error("No puedes asignar un administrador a un conjunto inactivo");

      await transaction
        .update(users)
        .set({ name: values.nombre, email: values.correo, updatedAt: new Date() })
        .where(eq(users.id, userId));
      await transaction
        .insert(usuarioConjuntos)
        .values({ userId, conjuntoId: values.conjuntoId })
        .onConflictDoUpdate({
          target: usuarioConjuntos.userId,
          set: { conjuntoId: values.conjuntoId, activo: true, updatedAt: new Date() },
        });
      if (previous.conjuntoId !== values.conjuntoId) {
        await transaction.delete(sessions).where(eq(sessions.userId, userId));
      }
      await audit(transaction, actor, {
        conjuntoId: values.conjuntoId,
        accion: "ACTUALIZAR_ADMINISTRADOR",
        tipoRegistro: "USUARIO",
        registroId: userId,
        anteriores: previous,
        nuevos: values,
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/administradores", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish("/superadmin/administradores", "success", "Administrador actualizado");
}

export async function toggleAdminAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const userId = idSchema.parse(field(formData, "userId"));
    const activo = field(formData, "activo") === "true";
    await authDb.transaction(async (transaction) => {
      const [previous] = await transaction
        .select({
          role: perfiles.role,
          activo: perfiles.activo,
          conjuntoId: usuarioConjuntos.conjuntoId,
          conjuntoActivo: conjuntos.activo,
        })
        .from(perfiles)
        .leftJoin(usuarioConjuntos, eq(usuarioConjuntos.userId, perfiles.userId))
        .leftJoin(conjuntos, eq(conjuntos.id, usuarioConjuntos.conjuntoId))
        .where(eq(perfiles.userId, userId))
        .limit(1);
      if (!previous || previous.role !== "ADMIN_CONJUNTO") throw new Error("El administrador no existe");
      if (activo && !previous.conjuntoActivo) {
        throw new Error("Activa el conjunto antes de habilitar este administrador");
      }

      await transaction.update(perfiles).set({ activo, updatedAt: new Date() }).where(eq(perfiles.userId, userId));
      if (!activo) await transaction.delete(sessions).where(eq(sessions.userId, userId));
      await audit(transaction, actor, {
        conjuntoId: previous.conjuntoId,
        accion: activo ? "ACTIVAR_ADMINISTRADOR" : "DESACTIVAR_ADMINISTRADOR",
        tipoRegistro: "USUARIO",
        registroId: userId,
        anteriores: { activo: previous.activo },
        nuevos: { activo },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/administradores", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish(
    "/superadmin/administradores",
    "success",
    field(formData, "activo") === "true" ? "Administrador activado" : "Administrador desactivado",
  );
}

export async function resetAdminPasswordAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const userId = idSchema.parse(field(formData, "userId"));
    const password = z
      .string()
      .min(12, "La contraseña debe tener al menos 12 caracteres")
      .max(128)
      .parse(field(formData, "password"));
    const passwordHash = await hashPassword(password);

    await authDb.transaction(async (transaction) => {
      const [admin] = await transaction
        .select({ role: perfiles.role, conjuntoId: usuarioConjuntos.conjuntoId })
        .from(perfiles)
        .leftJoin(usuarioConjuntos, eq(usuarioConjuntos.userId, perfiles.userId))
        .where(eq(perfiles.userId, userId))
        .limit(1);
      if (!admin || admin.role !== "ADMIN_CONJUNTO") throw new Error("El administrador no existe");

      const updated = await transaction
        .update(accounts)
        .set({ password: passwordHash, updatedAt: new Date() })
        .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
        .returning({ id: accounts.id });
      if (!updated.length) throw new Error("La cuenta no tiene acceso mediante contraseña");

      await transaction.delete(sessions).where(eq(sessions.userId, userId));
      await audit(transaction, actor, {
        conjuntoId: admin.conjuntoId,
        accion: "RESTABLECER_CLAVE_ADMINISTRADOR",
        tipoRegistro: "USUARIO",
        registroId: userId,
        nuevos: { sesionesRevocadas: true },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/administradores", "error", errorMessage(error));
  }

  finish("/superadmin/administradores", "success", "Contraseña actualizada y sesiones cerradas");
}

export async function createUnidadAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const values = unidadSchema.parse({
      conjuntoId: field(formData, "conjuntoId"),
      torre: field(formData, "torre"),
      codigo: field(formData, "codigo"),
    });
    await authDb.transaction(async (transaction) => {
      const [tenant] = await transaction.select({ id: conjuntos.id }).from(conjuntos).where(eq(conjuntos.id, values.conjuntoId)).limit(1);
      if (!tenant) throw new Error("El conjunto seleccionado no existe");
      const [created] = await transaction.insert(unidades).values(values).returning();
      if (!created) throw new Error("No fue posible crear la unidad");
      await audit(transaction, actor, {
        conjuntoId: values.conjuntoId,
        accion: "CREAR_UNIDAD",
        tipoRegistro: "UNIDAD",
        registroId: created.id,
        nuevos: { torre: created.torre, codigo: created.codigo, activo: created.activo },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/unidades", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish("/superadmin/unidades", "success", "Unidad creada correctamente");
}

export async function updateUnidadAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const id = idSchema.parse(field(formData, "id"));
    const values = unidadSchema.parse({
      conjuntoId: field(formData, "conjuntoId"),
      torre: field(formData, "torre"),
      codigo: field(formData, "codigo"),
    });
    await authDb.transaction(async (transaction) => {
      const [previous] = await transaction.select().from(unidades).where(eq(unidades.id, id)).limit(1);
      if (!previous) throw new Error("La unidad no existe");
      const [tenant] = await transaction.select({ id: conjuntos.id }).from(conjuntos).where(eq(conjuntos.id, values.conjuntoId)).limit(1);
      if (!tenant) throw new Error("El conjunto seleccionado no existe");

      await transaction.update(unidades).set({ ...values, updatedAt: new Date() }).where(eq(unidades.id, id));
      await audit(transaction, actor, {
        conjuntoId: values.conjuntoId,
        accion: "ACTUALIZAR_UNIDAD",
        tipoRegistro: "UNIDAD",
        registroId: id,
        anteriores: { conjuntoId: previous.conjuntoId, torre: previous.torre, codigo: previous.codigo },
        nuevos: values,
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/unidades", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish("/superadmin/unidades", "success", "Unidad actualizada");
}

export async function toggleUnidadAction(formData: FormData): Promise<void> {
  const actor = await requireSuperadmin();
  const metadata = await requestMetadata();

  try {
    const id = idSchema.parse(field(formData, "id"));
    const activo = field(formData, "activo") === "true";
    await authDb.transaction(async (transaction) => {
      const [previous] = await transaction.select().from(unidades).where(eq(unidades.id, id)).limit(1);
      if (!previous) throw new Error("La unidad no existe");
      await transaction.update(unidades).set({ activo, updatedAt: new Date() }).where(eq(unidades.id, id));
      await audit(transaction, actor, {
        conjuntoId: previous.conjuntoId,
        accion: activo ? "ACTIVAR_UNIDAD" : "DESACTIVAR_UNIDAD",
        tipoRegistro: "UNIDAD",
        registroId: id,
        anteriores: { activo: previous.activo },
        nuevos: { activo },
        metadata,
      });
    });
  } catch (error) {
    finish("/superadmin/unidades", "error", errorMessage(error));
  }

  revalidatePath("/superadmin");
  finish(
    "/superadmin/unidades",
    "success",
    field(formData, "activo") === "true" ? "Unidad activada" : "Unidad desactivada",
  );
}
