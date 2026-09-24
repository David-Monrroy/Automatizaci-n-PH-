"use server";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { and, count, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withPublicContext } from "@/db/public-context";
import {
  auditoria,
  propietarios,
  solicitudContadores,
  solicitudes,
  solicitudVerificaciones,
} from "@/db/schema";
import { notifyAdministration, verificationEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { completionToken, validCompletionToken } from "@/lib/public-request-security";

const operations = ["NUEVA", "ACTUALIZACION", "ELIMINACION"] as const;
const documentTypes = ["CC", "CE", "PASAPORTE", "NIT", "OTRO"] as const;
const vehicleTypes = ["AUTOMOVIL", "MOTO", "BICICLETA", "OTRO"] as const;

const requestSchema = z.object({
  operacion: z.enum(operations),
  tipoDocumento: z.enum(documentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento del propietario").max(40),
  nombrePropietario: z.string().trim().max(180),
  correoPropietario: z.union([z.email("El correo del propietario no es válido").max(320), z.literal("")]),
  telefonoPropietario: z.string().trim().max(40),
  observaciones: z.string().trim().max(2000),
  detalle: z.string().trim().max(3000),
  consentimiento: z.literal("on", "Debes confirmar la autorización para continuar"),
});

const apartmentSchema = z.object({
  torre: z.string().trim().max(80),
  codigo: z.string().trim().min(1, "Escribe el apartamento").max(40),
});

const vehicleSchema = z.object({
  placa: z.string().trim().min(2, "Escribe la placa del vehículo").max(20),
  tipo: z.enum(vehicleTypes),
  marca: z.string().trim().max(80),
  modelo: z.string().trim().max(80),
  color: z.string().trim().max(60),
});

const petSchema = z.object({
  nombre: z.string().trim().min(1, "Escribe el nombre de la mascota").max(120),
  especie: z.string().trim().min(2, "Escribe el tipo de mascota").max(80),
  raza: z.string().trim().max(120),
  color: z.string().trim().max(80),
});

const verificationSchema = z.object({
  solicitudId: z.uuid(),
  codigo: z.string().trim().regex(/^\d{6}$/, "Escribe el código de seis dígitos"),
});

const updateProposalSchema = z.object({
  nombrePropietario: z.string().trim().max(180),
  correoPropietario: z.union([z.email("El nuevo correo no es válido").max(320), z.literal("")]),
  telefonoPropietario: z.string().trim().max(40),
  observaciones: z.string().trim().max(2000),
  detalle: z.string().trim().max(3000),
});

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "");
}

function normalized(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function repeated(formData: FormData, name: string) {
  return formData.getAll(name).map((value) => normalized(String(value)));
}

function parseApartments(formData: FormData, required: boolean) {
  const towers = repeated(formData, "apartamentoTorre");
  const codes = repeated(formData, "apartamentoCodigo").map((value) => value.toUpperCase());
  if (towers.length !== codes.length) throw new Error("Completa la información de los apartamentos");
  const apartments = codes
    .map((codigo, index) => ({ torre: towers[index] ?? "", codigo }))
    .filter(({ torre, codigo }) => torre.length > 0 || codigo.length > 0)
    .map((apartment) => apartmentSchema.parse(apartment));
  if (required && !apartments.length) throw new Error("Escribe al menos un apartamento");
  if (apartments.length > 10) throw new Error("Puedes registrar máximo 10 apartamentos por solicitud");
  return apartments;
}

function parseVehicles(formData: FormData, allowEmpty = false) {
  if (field(formData, "tieneVehiculos") !== "SI") return [];
  const plates = repeated(formData, "vehiculoPlaca").map((value) => value.toUpperCase());
  const types = repeated(formData, "vehiculoTipo");
  const brands = repeated(formData, "vehiculoMarca");
  const models = repeated(formData, "vehiculoModelo");
  const colors = repeated(formData, "vehiculoColor");
  if (allowEmpty && !plates.length && !types.length) return [];
  if (!plates.length || plates.length !== types.length || plates.length !== brands.length || plates.length !== models.length || plates.length !== colors.length) {
    throw new Error("Completa la información de los vehículos");
  }
  if (plates.length > 10) throw new Error("Puedes registrar máximo 10 vehículos por solicitud");
  return plates.map((placa, index) => vehicleSchema.parse({
    placa,
    tipo: types[index],
    marca: brands[index],
    modelo: models[index],
    color: colors[index],
  }));
}

function parsePets(formData: FormData, allowEmpty = false) {
  if (field(formData, "tieneMascotas") !== "SI") return [];
  const names = repeated(formData, "mascotaNombre");
  const species = repeated(formData, "mascotaEspecie");
  const breeds = repeated(formData, "mascotaRaza");
  const colors = repeated(formData, "mascotaColor");
  if (allowEmpty && !names.length && !species.length) return [];
  if (!names.length || names.length !== species.length || names.length !== breeds.length || names.length !== colors.length) {
    throw new Error("Completa la información de las mascotas");
  }
  if (names.length > 10) throw new Error("Puedes registrar máximo 10 mascotas por solicitud");
  return names.map((nombre, index) => petSchema.parse({
    nombre,
    especie: species[index],
    raza: breeds[index],
    color: colors[index],
  }));
}

async function requestMetadata() {
  const requestHeaders = await headers();
  return {
    ip: (requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "unknown").slice(0, 64),
    userAgent: requestHeaders.get("user-agent")?.slice(0, 1000) || null,
  };
}

function requestPath(slug: string) {
  return `/c/${slug}/solicitud`;
}

function finish(path: string, type: "success" | "error", message: string): never {
  redirect(`${path}?${new URLSearchParams({ type, message }).toString()}`);
}

function finishRequest(path: string, operation: string, type: "success" | "error", message: string): never {
  redirect(`${path}?${new URLSearchParams({ type, message, operacion: operation }).toString()}`);
}

function publicError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información enviada";
  const allowed = new Set([
    "Escribe al menos un apartamento",
    "Completa la información de los apartamentos",
    "Completa la información de los vehículos",
    "Completa la información de las mascotas",
    "Puedes registrar máximo 10 apartamentos por solicitud",
    "Puedes registrar máximo 10 vehículos por solicitud",
    "Puedes registrar máximo 10 mascotas por solicitud",
    "Escribe el nombre del propietario",
    "Escribe el nombre completo del propietario",
    "Escribe un correo válido para el propietario",
    "El nuevo correo no es válido",
    "Indica al menos un dato que deseas actualizar",
    "El propietario ya está registrado. Selecciona actualización",
    "Ya existe una solicitud pendiente para ese documento",
    "No encontramos un propietario con ese documento",
    "El propietario está inactivo. Comunícate con la administración",
    "El propietario no tiene un correo registrado. Comunícate con la administración",
    "El correo registrado del propietario no es válido. Comunícate con la administración",
    "La actualización ya fue completada o no está disponible",
    "Primero debes verificar el correo del propietario",
    "Has enviado demasiadas solicitudes. Intenta nuevamente en una hora",
    "El servicio de correo no está configurado",
    "No fue posible enviar el correo de verificación",
  ]);
  if (error instanceof Error && allowed.has(error.message)) return error.message;
  return "No fue posible registrar la solicitud. Intenta nuevamente";
}

function verificationHash(requestId: string, code: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`${requestId}:${code}`).digest("hex");
}

function safeMatch(expected: string, actual: string) {
  const expectedBuffer = Buffer.from(expected, "hex");
  const actualBuffer = Buffer.from(actual, "hex");
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

function maskEmail(email: string) {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 2)}${"*".repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export async function createPublicRequestAction(slug: string, formData: FormData): Promise<void> {
  const path = requestPath(slug);
  const metadata = await requestMetadata();
  if (field(formData, "empresa")) finish(path, "success", "Revisa tu correo para continuar");
  const requestedOperation = field(formData, "operacion");
  let created: { requestId: string; requestCode: string; email: string; previewCode: string | null };

  try {
    const values = requestSchema.parse({
      operacion: requestedOperation,
      tipoDocumento: field(formData, "tipoDocumento"),
      numeroDocumento: field(formData, "numeroDocumento").toUpperCase(),
      nombrePropietario: field(formData, "nombrePropietario"),
      correoPropietario: field(formData, "correoPropietario").toLowerCase(),
      telefonoPropietario: field(formData, "telefonoPropietario"),
      observaciones: field(formData, "observaciones"),
      detalle: field(formData, "detalle"),
      consentimiento: field(formData, "consentimiento"),
    });
    if (values.operacion === "NUEVA" && values.nombrePropietario.length < 2) {
      throw new Error("Escribe el nombre del propietario");
    }
    if (values.operacion === "NUEVA" && !values.correoPropietario) {
      throw new Error("Escribe un correo válido para el propietario");
    }
    const apartments = values.operacion === "NUEVA" ? parseApartments(formData, true) : [];
    const vehicles = values.operacion === "NUEVA" ? parseVehicles(formData) : [];
    const pets = values.operacion === "NUEVA" ? parsePets(formData) : [];
    const code = String(randomInt(100_000, 1_000_000));

    created = await withPublicContext(slug, async (transaction, tenant) => {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const [recent] = await transaction
        .select({ total: count() })
        .from(solicitudVerificaciones)
        .where(and(eq(solicitudVerificaciones.direccionIp, metadata.ip), gte(solicitudVerificaciones.createdAt, oneHourAgo)));
      if ((recent?.total ?? 0) >= 5) throw new Error("Has enviado demasiadas solicitudes. Intenta nuevamente en una hora");

      if (values.operacion === "NUEVA") {
        await transaction.execute(sql`select pg_advisory_xact_lock(hashtext(${`${tenant.id}:${values.numeroDocumento}`}))`);
      }

      const [existingOwner] = await transaction
        .select({
          id: propietarios.id,
          nombre: propietarios.nombre,
          correo: propietarios.correo,
          telefono: propietarios.telefono,
          activo: propietarios.activo,
        })
        .from(propietarios)
        .where(eq(propietarios.numeroDocumento, values.numeroDocumento))
        .limit(1);
      if (values.operacion === "NUEVA" && existingOwner) {
        throw new Error("El propietario ya está registrado. Selecciona actualización");
      }
      if (values.operacion === "NUEVA") {
        const [pendingRequest] = await transaction
          .select({ id: solicitudes.id })
          .from(solicitudes)
          .where(and(
            eq(solicitudes.operacion, "NUEVA"),
            eq(solicitudes.tipoInformacion, "PROPIETARIO"),
            inArray(solicitudes.estado, ["PENDIENTE_VERIFICACION", "PENDIENTE"]),
            sql`${solicitudes.datosPropuestos}->'propietario'->>'numeroDocumento' = ${values.numeroDocumento}`,
          ))
          .limit(1);
        if (pendingRequest) throw new Error("Ya existe una solicitud pendiente para ese documento");
      }
      if (values.operacion !== "NUEVA" && !existingOwner) {
        throw new Error("No encontramos un propietario con ese documento");
      }
      if (values.operacion !== "NUEVA" && existingOwner && !existingOwner.activo) {
        throw new Error("El propietario está inactivo. Comunícate con la administración");
      }
      if (values.operacion !== "NUEVA" && existingOwner && !existingOwner.correo) {
        throw new Error("El propietario no tiene un correo registrado. Comunícate con la administración");
      }

      const verificationEmailAddress = values.operacion === "NUEVA"
        ? values.correoPropietario
        : existingOwner?.correo ?? "";
      if (!z.email().safeParse(verificationEmailAddress).success) {
        throw new Error(values.operacion === "NUEVA"
          ? "Escribe un correo válido para el propietario"
          : "El correo registrado del propietario no es válido. Comunícate con la administración");
      }

      const [counter] = await transaction
        .insert(solicitudContadores)
        .values({ conjuntoId: tenant.id, ultimoValor: 1 })
        .onConflictDoUpdate({
          target: solicitudContadores.conjuntoId,
          set: {
            ultimoValor: sql`${solicitudContadores.ultimoValor} + 1`,
            updatedAt: new Date(),
          },
        })
        .returning({ value: solicitudContadores.ultimoValor });
      if (!counter) throw new Error("No fue posible generar el código de solicitud");
      const requestCode = `SOL-${String(counter.value).padStart(6, "0")}`;
      const principalApartment = apartments[0];
      const ownerProposal = Object.fromEntries(Object.entries({
        tipoDocumento: values.tipoDocumento,
        numeroDocumento: values.numeroDocumento,
        nombre: values.nombrePropietario || undefined,
        correo: values.correoPropietario || undefined,
        telefono: values.telefonoPropietario || undefined,
        observaciones: values.observaciones || undefined,
      }).filter(([, value]) => value !== undefined));
      const proposedData = Object.fromEntries(Object.entries({
        propietario: ownerProposal,
        apartamentos: apartments.length ? apartments : undefined,
        vehiculos: vehicles.length ? vehicles : undefined,
        mascotas: pets.length ? pets : undefined,
      }).filter(([, value]) => value !== undefined));
      const requesterName = values.operacion === "NUEVA" ? values.nombrePropietario : existingOwner!.nombre;
      const requesterPhone = values.operacion === "NUEVA" ? values.telefonoPropietario : existingOwner!.telefono;

      const [request] = await transaction
        .insert(solicitudes)
        .values({
          conjuntoId: tenant.id,
          codigo: requestCode,
          operacion: values.operacion,
          tipoInformacion: "PROPIETARIO",
          estado: "PENDIENTE_VERIFICACION",
          solicitanteNombre: requesterName,
          solicitanteCorreo: verificationEmailAddress,
          solicitanteTelefono: requesterPhone || null,
          referencia: principalApartment
            ? (principalApartment.torre ? `${principalApartment.torre} · ${principalApartment.codigo}` : principalApartment.codigo)
            : `${values.tipoDocumento} ${values.numeroDocumento}`,
          detalle: values.operacion === "ACTUALIZACION" ? null : values.detalle || null,
          registroObjetivoId: existingOwner?.id ?? null,
          datosPropuestos: proposedData,
        })
        .returning({ id: solicitudes.id, codigo: solicitudes.codigo });
      if (!request) throw new Error("No fue posible registrar la solicitud");

      const [verification] = await transaction
        .insert(solicitudVerificaciones)
        .values({
          conjuntoId: tenant.id,
          solicitudId: request.id,
          codigoHash: verificationHash(request.id, code),
          expiraAt: new Date(Date.now() + 10 * 60 * 1000),
          direccionIp: metadata.ip,
          userAgent: metadata.userAgent,
        })
        .returning({ id: solicitudVerificaciones.id });
      if (!verification) throw new Error("No fue posible crear la verificación");

      const delivery = await verificationEmail({
        to: verificationEmailAddress,
        code,
        tenantName: tenant.nombre,
        requestCode: request.codigo,
        requestId: request.id,
      });
      if (delivery.id) {
        await transaction
          .update(solicitudVerificaciones)
          .set({ proveedorMensajeId: delivery.id, updatedAt: new Date() })
          .where(eq(solicitudVerificaciones.id, verification.id));
      }
      return {
        requestId: request.id,
        requestCode: request.codigo,
        email: verificationEmailAddress,
        previewCode: delivery.mode === "local-preview" ? code : null,
      };
    });

  } catch (error) {
    finishRequest(path, requestedOperation, "error", publicError(error));
  }

  const query = new URLSearchParams({
    id: created.requestId,
    correo: maskEmail(created.email),
    solicitud: created.requestCode,
  });
  if (created.previewCode) query.set("codigoLocal", created.previewCode);
  redirect(`${path}/verificar?${query.toString()}`);
}

export async function verifyPublicRequestAction(slug: string, formData: FormData): Promise<void> {
  const path = requestPath(slug);
  const email = field(formData, "correo");
  const requestCode = field(formData, "solicitud");

  let values: z.infer<typeof verificationSchema>;
  try {
    values = verificationSchema.parse({
      solicitudId: field(formData, "solicitudId"),
      codigo: field(formData, "codigo"),
    });
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message ?? "Código inválido" : "Código inválido";
    const query = new URLSearchParams({ id: field(formData, "solicitudId"), correo: email, solicitud: requestCode, type: "error", message });
    redirect(`${path}/verificar?${query.toString()}`);
  }

  const result = await withPublicContext(slug, async (transaction, tenant) => {
    const [request] = await transaction
      .select({ id: solicitudes.id, codigo: solicitudes.codigo, operacion: solicitudes.operacion })
      .from(solicitudes)
      .where(and(eq(solicitudes.id, values.solicitudId), eq(solicitudes.estado, "PENDIENTE_VERIFICACION")))
      .limit(1);
    if (!request) return { error: "La solicitud ya fue verificada o no está disponible" } as const;

    const [verification] = await transaction
      .select()
      .from(solicitudVerificaciones)
      .where(eq(solicitudVerificaciones.solicitudId, request.id))
      .limit(1);
    if (!verification || verification.verificadoAt) return { error: "La verificación ya fue utilizada" } as const;
    if (verification.expiraAt.getTime() < Date.now()) return { error: "El código venció. Envía una nueva solicitud" } as const;
    if (verification.intentos >= 5) return { error: "Superaste el número de intentos permitidos" } as const;

    const matches = safeMatch(verification.codigoHash, verificationHash(request.id, values.codigo));
    if (!matches) {
      await transaction
        .update(solicitudVerificaciones)
        .set({ intentos: sql`least(${solicitudVerificaciones.intentos} + 1, 5)`, updatedAt: new Date() })
        .where(eq(solicitudVerificaciones.id, verification.id));
      return { error: "El código no es correcto" } as const;
    }

    const verifiedAt = new Date();
    await transaction.execute(sql`select set_config('app.current_request_id', ${request.id}, true)`);
    await transaction
      .update(solicitudVerificaciones)
      .set({ verificadoAt: verifiedAt, updatedAt: verifiedAt })
      .where(eq(solicitudVerificaciones.id, verification.id));
    const readyStatus = request.operacion === "ACTUALIZACION" ? "PENDIENTE_VERIFICACION" : "PENDIENTE";
    await transaction
      .update(solicitudes)
      .set({
        estado: readyStatus,
        correoVerificadoAt: verifiedAt,
        enviadaAt: request.operacion === "ACTUALIZACION" ? null : verifiedAt,
        updatedAt: verifiedAt,
      })
      .where(eq(solicitudes.id, request.id));
    await transaction.insert(auditoria).values({
      conjuntoId: tenant.id,
      accion: "VERIFICAR_SOLICITUD_PUBLICA",
      tipoRegistro: "SOLICITUD",
      registroId: request.id,
      solicitudId: request.id,
      datosNuevos: { estado: readyStatus, correoVerificado: true },
    });
    return { request, tenant } as const;
  });

  if ("error" in result && result.error) {
    const query = new URLSearchParams({ id: values.solicitudId, correo: email, solicitud: requestCode, type: "error", message: result.error });
    redirect(`${path}/verificar?${query.toString()}`);
  }

  if (result.request.operacion === "ACTUALIZACION") {
    const query = new URLSearchParams({
      id: result.request.id,
      token: completionToken(result.request.id),
      solicitud: result.request.codigo,
    });
    redirect(`${path}/completar?${query.toString()}`);
  }

  if (result.tenant.correoAdministracion) {
    try {
      await notifyAdministration({
        to: result.tenant.correoAdministracion,
        tenantName: result.tenant.nombre,
        requestCode: result.request.codigo,
        requestId: result.request.id,
      });
    } catch (error) {
      console.error("No fue posible notificar la nueva solicitud", error);
    }
  }

  revalidatePath("/panel/solicitudes");
  revalidatePath("/panel");
  redirect(`${path}/confirmacion?${new URLSearchParams({ codigo: result.request.codigo }).toString()}`);
}

export async function completePublicUpdateAction(
  slug: string,
  requestId: string,
  token: string,
  formData: FormData,
): Promise<void> {
  const path = `${requestPath(slug)}/completar`;
  const requestCode = field(formData, "solicitud");
  const returnQuery = (type: "error", message: string) => new URLSearchParams({
    id: requestId,
    token,
    solicitud: requestCode,
    type,
    message,
  });

  if (!z.uuid().safeParse(requestId).success || !validCompletionToken(requestId, token)) {
    redirect(`${requestPath(slug)}?${new URLSearchParams({ type: "error", message: "El enlace para completar la actualización no es válido", operacion: "ACTUALIZACION" }).toString()}`);
  }

  let result;
  try {
    const values = updateProposalSchema.parse({
      nombrePropietario: field(formData, "nombrePropietario"),
      correoPropietario: field(formData, "correoPropietario").toLowerCase(),
      telefonoPropietario: field(formData, "telefonoPropietario"),
      observaciones: field(formData, "observaciones"),
      detalle: field(formData, "detalle"),
    });
    if (values.nombrePropietario && values.nombrePropietario.length < 2) {
      throw new Error("Escribe el nombre completo del propietario");
    }

    const apartments = parseApartments(formData, false);
    const updatesVehicles = field(formData, "tieneVehiculos") === "SI";
    const updatesPets = field(formData, "tieneMascotas") === "SI";
    const vehicles = parseVehicles(formData, true);
    const pets = parsePets(formData, true);
    if (
      !values.nombrePropietario
      && !values.correoPropietario
      && !values.telefonoPropietario
      && !values.observaciones
      && !apartments.length
      && !updatesVehicles
      && !updatesPets
    ) {
      throw new Error("Indica al menos un dato que deseas actualizar");
    }
    const metadata = await requestMetadata();

    result = await withPublicContext(slug, async (transaction, tenant) => {
      await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`);
      const [request] = await transaction
        .select({
          id: solicitudes.id,
          codigo: solicitudes.codigo,
          operacion: solicitudes.operacion,
          estado: solicitudes.estado,
          datosPropuestos: solicitudes.datosPropuestos,
        })
        .from(solicitudes)
        .where(and(
          eq(solicitudes.id, requestId),
          eq(solicitudes.operacion, "ACTUALIZACION"),
          inArray(solicitudes.estado, ["PENDIENTE_VERIFICACION", "PENDIENTE"]),
          isNull(solicitudes.enviadaAt),
        ))
        .limit(1);
      if (!request) throw new Error("La actualización ya fue completada o no está disponible");

      const [verification] = await transaction
        .select({ verificadoAt: solicitudVerificaciones.verificadoAt })
        .from(solicitudVerificaciones)
        .where(eq(solicitudVerificaciones.solicitudId, request.id))
        .limit(1);
      if (!verification?.verificadoAt) throw new Error("Primero debes verificar el correo del propietario");

      const currentOwnerProposal = request.datosPropuestos.propietario;
      const ownerProposal = {
        ...(currentOwnerProposal && typeof currentOwnerProposal === "object" && !Array.isArray(currentOwnerProposal)
          ? currentOwnerProposal
          : {}),
        ...Object.fromEntries(Object.entries({
          nombre: values.nombrePropietario || undefined,
          correo: values.correoPropietario || undefined,
          telefono: values.telefonoPropietario || undefined,
          observaciones: values.observaciones || undefined,
        }).filter(([, value]) => value !== undefined)),
      };
      const proposedData = Object.fromEntries(Object.entries({
        propietario: ownerProposal,
        apartamentos: apartments.length ? apartments : undefined,
        vehiculos: updatesVehicles ? vehicles : undefined,
        mascotas: updatesPets ? pets : undefined,
      }).filter(([, value]) => value !== undefined));
      const completedAt = new Date();

      const [updated] = await transaction
        .update(solicitudes)
        .set({
          estado: "PENDIENTE",
          datosPropuestos: proposedData,
          detalle: values.detalle || null,
          enviadaAt: completedAt,
          updatedAt: completedAt,
        })
        .where(and(
          eq(solicitudes.id, request.id),
          inArray(solicitudes.estado, ["PENDIENTE_VERIFICACION", "PENDIENTE"]),
          isNull(solicitudes.enviadaAt),
        ))
        .returning({ id: solicitudes.id, codigo: solicitudes.codigo });
      if (!updated) throw new Error("La actualización ya fue completada o no está disponible");

      await transaction.insert(auditoria).values({
        conjuntoId: tenant.id,
        accion: "COMPLETAR_ACTUALIZACION_PUBLICA",
        tipoRegistro: "SOLICITUD",
        registroId: request.id,
        solicitudId: request.id,
        datosNuevos: proposedData,
        direccionIp: metadata.ip,
        userAgent: metadata.userAgent,
      });
      return { request: updated, tenant };
    });
  } catch (error) {
    redirect(`${path}?${returnQuery("error", publicError(error)).toString()}`);
  }

  if (result.tenant.correoAdministracion) {
    try {
      await notifyAdministration({
        to: result.tenant.correoAdministracion,
        tenantName: result.tenant.nombre,
        requestCode: result.request.codigo,
        requestId: result.request.id,
      });
    } catch (error) {
      console.error("No fue posible notificar la actualización completada", error);
    }
  }

  revalidatePath("/panel/solicitudes");
  revalidatePath("/panel");
  redirect(`${requestPath(slug)}/confirmacion?${new URLSearchParams({ codigo: result.request.codigo }).toString()}`);
}
