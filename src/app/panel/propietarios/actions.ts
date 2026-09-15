"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withActorContext, type AppTransaction } from "@/db/context";
import {
  auditoria,
  mascotas,
  propietarios,
  propietarioUnidades,
  unidades,
  vehiculos,
} from "@/db/schema";
import type { Actor } from "@/lib/authorization";
import { requireTenantAdmin } from "@/lib/tenant";

const uuidSchema = z.uuid("El identificador no es válido");
const documentTypes = ["CC", "CE", "PASAPORTE", "NIT", "OTRO"] as const;
const vehicleTypes = ["AUTOMOVIL", "MOTO", "BICICLETA", "OTRO"] as const;

const ownerSchema = z.object({
  tipoDocumento: z.enum(documentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento").max(40),
  nombre: z.string().trim().min(2, "Escribe el nombre completo").max(180),
  correo: z.union([z.email("El correo no es válido").max(320), z.literal("")]),
  telefono: z.string().trim().max(40),
  observaciones: z.string().trim().max(2000),
});

const apartmentSchema = z.object({
  torre: z.string().trim().max(80, "La torre no puede superar 80 caracteres"),
  codigo: z.string().trim().min(1, "Escribe el número del apartamento").max(40),
});

const vehicleSchema = z.object({
  propietarioId: uuidSchema,
  tipo: z.enum(vehicleTypes),
  placa: z.string().trim().min(2, "Escribe la placa o identificación").max(20),
  marca: z.string().trim().max(80),
  modelo: z.string().trim().max(80),
  color: z.string().trim().max(60),
});

const petSchema = z.object({
  propietarioId: uuidSchema,
  nombre: z.string().trim().min(1, "Escribe el nombre de la mascota").max(120),
  especie: z.string().trim().min(2, "Escribe la especie").max(80),
  raza: z.string().trim().max(120),
  color: z.string().trim().max(80),
});

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function optional(value: string) {
  return value || null;
}

function normalizeSpaces(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function apartmentsFromFormData(formData: FormData) {
  const towers = formData.getAll("apartamentoTorre").map((value) => normalizeSpaces(String(value)));
  const codes = formData
    .getAll("apartamentoCodigo")
    .map((value) => normalizeSpaces(String(value)).toUpperCase());

  if (!codes.length || codes.length !== towers.length) {
    throw new Error("Escribe al menos un apartamento");
  }

  const parsed = codes.map((codigo, index) => apartmentSchema.parse({ torre: towers[index], codigo }));
  return parsed.filter(
    (apartment, index, items) =>
      items.findIndex(
        (candidate) =>
          candidate.torre.toLocaleLowerCase("es") === apartment.torre.toLocaleLowerCase("es") &&
          candidate.codigo.toLocaleLowerCase("es") === apartment.codigo.toLocaleLowerCase("es"),
      ) === index,
  );
}

function detailPath(ownerId: string) {
  return `/panel/propietarios/${ownerId}`;
}

function finish(path: string, type: "success" | "error", message: string): never {
  redirect(`${path}?${new URLSearchParams({ type, message }).toString()}`);
}

function errorMessage(error: unknown) {
  if (error instanceof z.ZodError) {
    return error.issues[0]?.message ?? "Revisa la información del formulario";
  }
  const databaseError = findDatabaseError(error);
  if (databaseError?.code === "23505") {
    const constraint = databaseError.constraint ?? "";
    if (constraint.includes("propietarios_documento")) return "Ya existe un propietario con ese documento";
    if (constraint.includes("vehiculos_placa")) return "La placa ya está registrada en el conjunto";
    if (constraint.includes("propietario_unidades_pkey")) return "La unidad ya está vinculada";
    return "Ya existe un registro con esos datos";
  }
  if (databaseError?.code === "23503") return "No se pueden relacionar registros de conjuntos diferentes";
  if (databaseError?.code === "42501") return "No tienes permiso para realizar esta acción";

  const publicMessages = new Set([
    "No fue posible crear el propietario",
    "No fue posible registrar el apartamento",
    "El propietario no existe",
    "El propietario o la unidad no pertenece a este conjunto",
    "La relación con la unidad no existe",
    "El propietario no pertenece a este conjunto",
    "Escribe al menos un apartamento",
    "No fue posible crear el vehículo",
    "No fue posible crear la mascota",
    "El registro no existe",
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

async function metadata() {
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
    tipoRegistro: string;
    registroId: string;
    anteriores?: Record<string, unknown> | null;
    nuevos?: Record<string, unknown> | null;
    request: Awaited<ReturnType<typeof metadata>>;
  },
) {
  await transaction.insert(auditoria).values({
    conjuntoId: actor.conjuntoId,
    usuarioId: actor.userId,
    accion: values.accion,
    tipoRegistro: values.tipoRegistro,
    registroId: values.registroId,
    datosAnteriores: values.anteriores ?? null,
    datosNuevos: values.nuevos ?? null,
    ...values.request,
  });
}

async function findOrCreateUnidad(
  transaction: AppTransaction,
  actor: Actor,
  apartment: z.infer<typeof apartmentSchema>,
  request: Awaited<ReturnType<typeof metadata>>,
) {
  const lockKey = [actor.conjuntoId, apartment.torre.toLocaleLowerCase("es"), apartment.codigo.toLocaleLowerCase("es")].join(":");
  await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);

  const findUnit = async () => {
    const [existing] = await transaction
      .select()
      .from(unidades)
      .where(
        and(
          eq(unidades.conjuntoId, actor.conjuntoId!),
          sql`lower(${unidades.torre}) = lower(${apartment.torre})`,
          sql`lower(${unidades.codigo}) = lower(${apartment.codigo})`,
        ),
      )
      .limit(1);
    return existing;
  };

  const existing = await findUnit();
  if (existing) {
    if (!existing.activo) {
      await transaction
        .update(unidades)
        .set({ activo: true, updatedAt: new Date() })
        .where(eq(unidades.id, existing.id));
      await audit(transaction, actor, {
        accion: "REACTIVAR_UNIDAD_DESDE_PROPIETARIO",
        tipoRegistro: "UNIDAD",
        registroId: existing.id,
        anteriores: { activo: false },
        nuevos: { activo: true },
        request,
      });
    }
    return existing;
  }

  const [created] = await transaction
    .insert(unidades)
    .values({
      conjuntoId: actor.conjuntoId!,
      torre: apartment.torre,
      codigo: apartment.codigo,
    })
    .onConflictDoNothing()
    .returning();
  const unit = created ?? (await findUnit());
  if (!unit) throw new Error("No fue posible registrar el apartamento");

  if (created) {
    await audit(transaction, actor, {
      accion: "CREAR_UNIDAD_DESDE_PROPIETARIO",
      tipoRegistro: "UNIDAD",
      registroId: created.id,
      nuevos: { torre: created.torre, codigo: created.codigo, activo: created.activo },
      request,
    });
  }
  return unit;
}

export async function createPropietarioAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  let ownerId = "";

  try {
    const values = ownerSchema.parse({
      tipoDocumento: field(formData, "tipoDocumento"),
      numeroDocumento: field(formData, "numeroDocumento").toUpperCase(),
      nombre: field(formData, "nombre"),
      correo: field(formData, "correo").toLowerCase(),
      telefono: field(formData, "telefono"),
      observaciones: field(formData, "observaciones"),
    });
    const apartments = apartmentsFromFormData(formData);
    ownerId = await withActorContext(actor, async (transaction) => {
      const [created] = await transaction
        .insert(propietarios)
        .values({
          conjuntoId: actor.conjuntoId!,
          ...values,
          correo: optional(values.correo),
          telefono: optional(values.telefono),
          observaciones: optional(values.observaciones),
        })
        .returning();
      if (!created) throw new Error("No fue posible crear el propietario");
      await audit(transaction, actor, {
        accion: "CREAR_PROPIETARIO",
        tipoRegistro: "PROPIETARIO",
        registroId: created.id,
        nuevos: {
          tipoDocumento: created.tipoDocumento,
          numeroDocumento: created.numeroDocumento,
          nombre: created.nombre,
        },
        request,
      });
      for (const [index, apartment] of apartments.entries()) {
        const unit = await findOrCreateUnidad(transaction, actor, apartment, request);
        await transaction
          .insert(propietarioUnidades)
          .values({
            propietarioId: created.id,
            unidadId: unit.id,
            conjuntoId: actor.conjuntoId!,
            principal: index === 0,
          })
          .onConflictDoUpdate({
            target: [propietarioUnidades.propietarioId, propietarioUnidades.unidadId],
            set: { activo: true, principal: index === 0, updatedAt: new Date() },
          });
        await audit(transaction, actor, {
          accion: "VINCULAR_UNIDAD_PROPIETARIO",
          tipoRegistro: "PROPIETARIO_UNIDAD",
          registroId: created.id,
          nuevos: { unidadId: unit.id, principal: index === 0, activo: true },
          request,
        });
      }
      return created.id;
    });
  } catch (error) {
    finish("/panel/propietarios", "error", errorMessage(error));
  }

  revalidatePath("/panel/propietarios");
  finish(detailPath(ownerId), "success", "Propietario creado correctamente");
}

export async function updatePropietarioAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");

  try {
    uuidSchema.parse(ownerId);
    const values = ownerSchema.parse({
      tipoDocumento: field(formData, "tipoDocumento"),
      numeroDocumento: field(formData, "numeroDocumento").toUpperCase(),
      nombre: field(formData, "nombre"),
      correo: field(formData, "correo").toLowerCase(),
      telefono: field(formData, "telefono"),
      observaciones: field(formData, "observaciones"),
    });
    await withActorContext(actor, async (transaction) => {
      const [previous] = await transaction
        .select()
        .from(propietarios)
        .where(eq(propietarios.id, ownerId))
        .limit(1);
      if (!previous) throw new Error("El propietario no existe");
      await transaction
        .update(propietarios)
        .set({
          ...values,
          correo: optional(values.correo),
          telefono: optional(values.telefono),
          observaciones: optional(values.observaciones),
          updatedAt: new Date(),
        })
        .where(eq(propietarios.id, ownerId));
      await audit(transaction, actor, {
        accion: "ACTUALIZAR_PROPIETARIO",
        tipoRegistro: "PROPIETARIO",
        registroId: ownerId,
        anteriores: {
          tipoDocumento: previous.tipoDocumento,
          numeroDocumento: previous.numeroDocumento,
          nombre: previous.nombre,
          correo: previous.correo,
          telefono: previous.telefono,
        },
        nuevos: values,
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath("/panel/propietarios");
  finish(detailPath(ownerId), "success", "Datos del propietario actualizados");
}

export async function togglePropietarioAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");
  const activo = field(formData, "activo") === "true";

  try {
    uuidSchema.parse(ownerId);
    await withActorContext(actor, async (transaction) => {
      const [previous] = await transaction
        .select({ activo: propietarios.activo })
        .from(propietarios)
        .where(eq(propietarios.id, ownerId))
        .limit(1);
      if (!previous) throw new Error("El propietario no existe");
      await transaction
        .update(propietarios)
        .set({ activo, updatedAt: new Date() })
        .where(eq(propietarios.id, ownerId));
      await audit(transaction, actor, {
        accion: activo ? "ACTIVAR_PROPIETARIO" : "DESACTIVAR_PROPIETARIO",
        tipoRegistro: "PROPIETARIO",
        registroId: ownerId,
        anteriores: { activo: previous.activo },
        nuevos: { activo },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath("/panel/propietarios");
  finish(detailPath(ownerId), "success", activo ? "Propietario activado" : "Propietario desactivado");
}

export async function assignUnidadAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");

  try {
    const propietarioId = uuidSchema.parse(ownerId);
    const apartment = apartmentsFromFormData(formData)[0]!;
    const principal = field(formData, "principal") === "on";
    await withActorContext(actor, async (transaction) => {
      const [owner] = await transaction
        .select({ id: propietarios.id })
        .from(propietarios)
        .where(eq(propietarios.id, propietarioId))
        .limit(1);
      if (!owner) throw new Error("El propietario no pertenece a este conjunto");
      const unit = await findOrCreateUnidad(transaction, actor, apartment, request);

      if (principal) {
        await transaction
          .update(propietarioUnidades)
          .set({ principal: false, updatedAt: new Date() })
          .where(eq(propietarioUnidades.propietarioId, propietarioId));
      }

      await transaction
        .insert(propietarioUnidades)
        .values({ propietarioId, unidadId: unit.id, conjuntoId: actor.conjuntoId!, principal })
        .onConflictDoUpdate({
          target: [propietarioUnidades.propietarioId, propietarioUnidades.unidadId],
          set: { activo: true, principal, updatedAt: new Date() },
        });
      await audit(transaction, actor, {
        accion: "VINCULAR_UNIDAD_PROPIETARIO",
        tipoRegistro: "PROPIETARIO_UNIDAD",
        registroId: propietarioId,
        nuevos: { unidadId: unit.id, principal, activo: true },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", "Unidad vinculada correctamente");
}

export async function toggleUnidadPropietarioAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");
  const activo = field(formData, "activo") === "true";

  try {
    const propietarioId = uuidSchema.parse(ownerId);
    const unidadId = uuidSchema.parse(field(formData, "unidadId"));
    await withActorContext(actor, async (transaction) => {
      const [previous] = await transaction
        .select({ activo: propietarioUnidades.activo })
        .from(propietarioUnidades)
        .where(
          and(
            eq(propietarioUnidades.propietarioId, propietarioId),
            eq(propietarioUnidades.unidadId, unidadId),
          ),
        )
        .limit(1);
      if (!previous) throw new Error("La relación con la unidad no existe");
      await transaction
        .update(propietarioUnidades)
        .set({ activo, updatedAt: new Date() })
        .where(
          and(
            eq(propietarioUnidades.propietarioId, propietarioId),
            eq(propietarioUnidades.unidadId, unidadId),
          ),
        );
      await audit(transaction, actor, {
        accion: activo ? "ACTIVAR_VINCULO_UNIDAD" : "DESACTIVAR_VINCULO_UNIDAD",
        tipoRegistro: "PROPIETARIO_UNIDAD",
        registroId: propietarioId,
        anteriores: { unidadId, activo: previous.activo },
        nuevos: { unidadId, activo },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", activo ? "Vínculo activado" : "Vínculo desactivado");
}

export async function setPrincipalUnidadAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");
  const principal = field(formData, "principal") === "true";

  try {
    const propietarioId = uuidSchema.parse(ownerId);
    const unidadId = uuidSchema.parse(field(formData, "unidadId"));
    await withActorContext(actor, async (transaction) => {
      const [relation] = await transaction
        .select({ activo: propietarioUnidades.activo, principal: propietarioUnidades.principal })
        .from(propietarioUnidades)
        .where(
          and(
            eq(propietarioUnidades.propietarioId, propietarioId),
            eq(propietarioUnidades.unidadId, unidadId),
          ),
        )
        .limit(1);
      if (!relation?.activo) throw new Error("La relación con la unidad no existe");

      if (principal) {
        await transaction
          .update(propietarioUnidades)
          .set({ principal: false, updatedAt: new Date() })
          .where(eq(propietarioUnidades.propietarioId, propietarioId));
      }
      await transaction
        .update(propietarioUnidades)
        .set({ principal, updatedAt: new Date() })
        .where(
          and(
            eq(propietarioUnidades.propietarioId, propietarioId),
            eq(propietarioUnidades.unidadId, unidadId),
          ),
        );
      await audit(transaction, actor, {
        accion: principal ? "MARCAR_UNIDAD_PRINCIPAL" : "QUITAR_UNIDAD_PRINCIPAL",
        tipoRegistro: "PROPIETARIO_UNIDAD",
        registroId: propietarioId,
        anteriores: { unidadId, principal: relation.principal },
        nuevos: { unidadId, principal },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", principal ? "Unidad principal actualizada" : "Unidad principal removida");
}

export async function createVehiculoAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");

  try {
    const values = vehicleSchema.parse({
      propietarioId: ownerId,
      tipo: field(formData, "tipo"),
      placa: field(formData, "placa").toUpperCase(),
      marca: field(formData, "marca"),
      modelo: field(formData, "modelo"),
      color: field(formData, "color"),
    });
    await withActorContext(actor, async (transaction) => {
      const [owner] = await transaction.select({ id: propietarios.id }).from(propietarios).where(eq(propietarios.id, values.propietarioId)).limit(1);
      if (!owner) throw new Error("El propietario no pertenece a este conjunto");
      const [created] = await transaction
        .insert(vehiculos)
        .values({
          conjuntoId: actor.conjuntoId!,
          ...values,
          marca: optional(values.marca),
          modelo: optional(values.modelo),
          color: optional(values.color),
        })
        .returning();
      if (!created) throw new Error("No fue posible crear el vehículo");
      await audit(transaction, actor, {
        accion: "CREAR_VEHICULO",
        tipoRegistro: "VEHICULO",
        registroId: created.id,
        nuevos: { propietarioId: values.propietarioId, tipo: values.tipo, placa: values.placa },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", "Vehículo registrado");
}

export async function updateVehiculoAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");

  try {
    const recordId = uuidSchema.parse(field(formData, "id"));
    const values = vehicleSchema.parse({
      propietarioId: ownerId,
      tipo: field(formData, "tipo"),
      placa: field(formData, "placa").toUpperCase(),
      marca: field(formData, "marca"),
      modelo: field(formData, "modelo"),
      color: field(formData, "color"),
    });
    await withActorContext(actor, async (transaction) => {
      const [previous] = await transaction
        .select()
        .from(vehiculos)
        .where(eq(vehiculos.id, recordId))
        .limit(1);
      if (!previous || previous.propietarioId !== values.propietarioId) {
        throw new Error("El registro no existe");
      }
      await transaction
        .update(vehiculos)
        .set({
          tipo: values.tipo,
          placa: values.placa,
          marca: optional(values.marca),
          modelo: optional(values.modelo),
          color: optional(values.color),
          updatedAt: new Date(),
        })
        .where(eq(vehiculos.id, recordId));
      await audit(transaction, actor, {
        accion: "ACTUALIZAR_VEHICULO",
        tipoRegistro: "VEHICULO",
        registroId: recordId,
        anteriores: {
          tipo: previous.tipo,
          placa: previous.placa,
          marca: previous.marca,
          modelo: previous.modelo,
          color: previous.color,
        },
        nuevos: values,
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", "Vehículo actualizado");
}

export async function toggleVehiculoAction(formData: FormData): Promise<void> {
  await toggleChildRecord(formData, "VEHICULO");
}

export async function createMascotaAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");

  try {
    const values = petSchema.parse({
      propietarioId: ownerId,
      nombre: field(formData, "nombre"),
      especie: field(formData, "especie"),
      raza: field(formData, "raza"),
      color: field(formData, "color"),
    });
    await withActorContext(actor, async (transaction) => {
      const [owner] = await transaction.select({ id: propietarios.id }).from(propietarios).where(eq(propietarios.id, values.propietarioId)).limit(1);
      if (!owner) throw new Error("El propietario no pertenece a este conjunto");
      const [created] = await transaction
        .insert(mascotas)
        .values({
          conjuntoId: actor.conjuntoId!,
          ...values,
          raza: optional(values.raza),
          color: optional(values.color),
        })
        .returning();
      if (!created) throw new Error("No fue posible crear la mascota");
      await audit(transaction, actor, {
        accion: "CREAR_MASCOTA",
        tipoRegistro: "MASCOTA",
        registroId: created.id,
        nuevos: { propietarioId: values.propietarioId, nombre: values.nombre, especie: values.especie },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", "Mascota registrada");
}

export async function updateMascotaAction(formData: FormData): Promise<void> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");

  try {
    const recordId = uuidSchema.parse(field(formData, "id"));
    const values = petSchema.parse({
      propietarioId: ownerId,
      nombre: field(formData, "nombre"),
      especie: field(formData, "especie"),
      raza: field(formData, "raza"),
      color: field(formData, "color"),
    });
    await withActorContext(actor, async (transaction) => {
      const [previous] = await transaction
        .select()
        .from(mascotas)
        .where(eq(mascotas.id, recordId))
        .limit(1);
      if (!previous || previous.propietarioId !== values.propietarioId) {
        throw new Error("El registro no existe");
      }
      await transaction
        .update(mascotas)
        .set({
          nombre: values.nombre,
          especie: values.especie,
          raza: optional(values.raza),
          color: optional(values.color),
          updatedAt: new Date(),
        })
        .where(eq(mascotas.id, recordId));
      await audit(transaction, actor, {
        accion: "ACTUALIZAR_MASCOTA",
        tipoRegistro: "MASCOTA",
        registroId: recordId,
        anteriores: {
          nombre: previous.nombre,
          especie: previous.especie,
          raza: previous.raza,
          color: previous.color,
        },
        nuevos: values,
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", "Mascota actualizada");
}

export async function toggleMascotaAction(formData: FormData): Promise<void> {
  await toggleChildRecord(formData, "MASCOTA");
}

async function toggleChildRecord(formData: FormData, kind: "VEHICULO" | "MASCOTA"): Promise<never> {
  const actor = await requireTenantAdmin();
  const request = await metadata();
  const ownerId = field(formData, "propietarioId");
  const recordId = field(formData, "id");
  const activo = field(formData, "activo") === "true";
  const table = kind === "VEHICULO" ? vehiculos : mascotas;

  try {
    uuidSchema.parse(ownerId);
    uuidSchema.parse(recordId);
    await withActorContext(actor, async (transaction) => {
      const [previous] = await transaction
        .select({ activo: table.activo, propietarioId: table.propietarioId })
        .from(table)
        .where(eq(table.id, recordId))
        .limit(1);
      if (!previous || previous.propietarioId !== ownerId) throw new Error("El registro no existe");
      await transaction.update(table).set({ activo, updatedAt: new Date() }).where(eq(table.id, recordId));
      await audit(transaction, actor, {
        accion: `${activo ? "ACTIVAR" : "DESACTIVAR"}_${kind}`,
        tipoRegistro: kind,
        registroId: recordId,
        anteriores: { activo: previous.activo },
        nuevos: { activo },
        request,
      });
    });
  } catch (error) {
    finish(detailPath(ownerId), "error", errorMessage(error));
  }

  revalidatePath(detailPath(ownerId));
  finish(detailPath(ownerId), "success", activo ? "Registro activado" : "Registro desactivado");
}
