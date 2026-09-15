"use server";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { and, count, eq, gte, sql } from "drizzle-orm";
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

const operations = ["NUEVA", "ACTUALIZACION", "ELIMINACION"] as const;
const documentTypes = ["CC", "CE", "PASAPORTE", "NIT", "OTRO"] as const;
const vehicleTypes = ["AUTOMOVIL", "MOTO", "BICICLETA", "OTRO"] as const;

const requestSchema = z.object({
  operacion: z.enum(operations),
  solicitanteNombre: z.string().trim().min(2, "Escribe el nombre del solicitante").max(180),
  solicitanteCorreo: z.email("Escribe un correo válido").max(320),
  solicitanteTelefono: z.string().trim().max(40),
  tipoDocumento: z.enum(documentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento del propietario").max(40),
  nombrePropietario: z.string().trim().max(180),
  correoPropietario: z.union([z.email("El correo del propietario no es válido").max(320), z.literal("")]),
  telefonoPropietario: z.string().trim().max(40),
  observaciones: z.string().trim().max(2000),
  detalle: z.string().trim().min(10, "Explica la solicitud en al menos 10 caracteres").max(3000),
  consentimiento: z.literal("on", "Debes confirmar la autorización para continuar"),
});

const apartmentSchema = z.object({
  torre: z.string().trim().max(80),
  codigo: z.string().trim().min(1, "Escribe el apartamento").max(40),
});

const vehicleSchema = z.object({
  placa: z.string().trim().min(2, "Escribe la placa del vehículo").max(20),
  tipo: z.enum(vehicleTypes),
});

const petSchema = z.object({
  nombre: z.string().trim().min(1, "Escribe el nombre de la mascota").max(120),
  especie: z.string().trim().min(2, "Escribe el tipo de mascota").max(80),
});

const verificationSchema = z.object({
  solicitudId: z.uuid(),
  codigo: z.string().trim().regex(/^\d{6}$/, "Escribe el código de seis dígitos"),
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

function parseApartments(formData: FormData) {
  const towers = repeated(formData, "apartamentoTorre");
  const codes = repeated(formData, "apartamentoCodigo").map((value) => value.toUpperCase());
  if (!codes.length || towers.length !== codes.length) throw new Error("Escribe al menos un apartamento");
  if (codes.length > 10) throw new Error("Puedes registrar máximo 10 apartamentos por solicitud");
  return codes.map((codigo, index) => apartmentSchema.parse({ torre: towers[index], codigo }));
}

function parseVehicles(formData: FormData) {
  if (field(formData, "tieneVehiculos") !== "SI") return [];
  const plates = repeated(formData, "vehiculoPlaca").map((value) => value.toUpperCase());
  const types = repeated(formData, "vehiculoTipo");
  if (!plates.length || plates.length !== types.length) throw new Error("Completa la información de los vehículos");
  if (plates.length > 10) throw new Error("Puedes registrar máximo 10 vehículos por solicitud");
  return plates.map((placa, index) => vehicleSchema.parse({ placa, tipo: types[index] }));
}

function parsePets(formData: FormData) {
  if (field(formData, "tieneMascotas") !== "SI") return [];
  const names = repeated(formData, "mascotaNombre");
  const species = repeated(formData, "mascotaEspecie");
  if (!names.length || names.length !== species.length) throw new Error("Completa la información de las mascotas");
  if (names.length > 10) throw new Error("Puedes registrar máximo 10 mascotas por solicitud");
  return names.map((nombre, index) => petSchema.parse({ nombre, especie: species[index] }));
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

function publicError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información enviada";
  const allowed = new Set([
    "Escribe al menos un apartamento",
    "Completa la información de los vehículos",
    "Completa la información de las mascotas",
    "Puedes registrar máximo 10 apartamentos por solicitud",
    "Puedes registrar máximo 10 vehículos por solicitud",
    "Puedes registrar máximo 10 mascotas por solicitud",
    "Escribe el nombre del propietario",
    "El propietario ya está registrado. Selecciona actualización",
    "No encontramos un propietario con ese documento",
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
  let created: { requestId: string; requestCode: string; email: string; previewCode: string | null };

  try {
    const values = requestSchema.parse({
      operacion: field(formData, "operacion"),
      solicitanteNombre: field(formData, "solicitanteNombre"),
      solicitanteCorreo: field(formData, "solicitanteCorreo").toLowerCase(),
      solicitanteTelefono: field(formData, "solicitanteTelefono"),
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

    const apartments = parseApartments(formData);
    const vehicles = values.operacion === "ELIMINACION" ? [] : parseVehicles(formData);
    const pets = values.operacion === "ELIMINACION" ? [] : parsePets(formData);
    const code = String(randomInt(100_000, 1_000_000));

    created = await withPublicContext(slug, async (transaction, tenant) => {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const [recent] = await transaction
        .select({ total: count() })
        .from(solicitudVerificaciones)
        .where(and(eq(solicitudVerificaciones.direccionIp, metadata.ip), gte(solicitudVerificaciones.createdAt, oneHourAgo)));
      if ((recent?.total ?? 0) >= 5) throw new Error("Has enviado demasiadas solicitudes. Intenta nuevamente en una hora");

      const [existingOwner] = await transaction
        .select({ id: propietarios.id })
        .from(propietarios)
        .where(
          and(
            eq(propietarios.tipoDocumento, values.tipoDocumento),
            eq(propietarios.numeroDocumento, values.numeroDocumento),
          ),
        )
        .limit(1);
      if (values.operacion === "NUEVA" && existingOwner) {
        throw new Error("El propietario ya está registrado. Selecciona actualización");
      }
      if (values.operacion !== "NUEVA" && !existingOwner) {
        throw new Error("No encontramos un propietario con ese documento");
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
      const principalApartment = apartments[0]!;
      const ownerProposal = Object.fromEntries(Object.entries({
        tipoDocumento: values.tipoDocumento,
        numeroDocumento: values.numeroDocumento,
        nombre: values.nombrePropietario || undefined,
        correo: values.correoPropietario || undefined,
        telefono: values.telefonoPropietario || undefined,
        observaciones: values.observaciones || undefined,
      }).filter(([, value]) => value !== undefined));

      const [request] = await transaction
        .insert(solicitudes)
        .values({
          conjuntoId: tenant.id,
          codigo: requestCode,
          operacion: values.operacion,
          tipoInformacion: "PROPIETARIO",
          estado: "PENDIENTE_VERIFICACION",
          solicitanteNombre: values.solicitanteNombre,
          solicitanteCorreo: values.solicitanteCorreo,
          solicitanteTelefono: values.solicitanteTelefono || null,
          referencia: principalApartment.torre ? `${principalApartment.torre} · ${principalApartment.codigo}` : principalApartment.codigo,
          detalle: values.detalle,
          registroObjetivoId: existingOwner?.id ?? null,
          datosPropuestos: {
            propietario: ownerProposal,
            apartamentos: apartments,
            vehiculos: vehicles,
            mascotas: pets,
          },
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
        to: values.solicitanteCorreo,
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
        email: values.solicitanteCorreo,
        previewCode: delivery.mode === "local-preview" ? code : null,
      };
    });

  } catch (error) {
    finish(path, "error", publicError(error));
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
      .select({ id: solicitudes.id, codigo: solicitudes.codigo })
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
    await transaction
      .update(solicitudes)
      .set({ estado: "PENDIENTE", correoVerificadoAt: verifiedAt, updatedAt: verifiedAt })
      .where(eq(solicitudes.id, request.id));
    await transaction.insert(auditoria).values({
      conjuntoId: tenant.id,
      accion: "VERIFICAR_SOLICITUD_PUBLICA",
      tipoRegistro: "SOLICITUD",
      registroId: request.id,
      solicitudId: request.id,
      datosNuevos: { estado: "PENDIENTE", correoVerificado: true },
    });
    return { request, tenant } as const;
  });

  if ("error" in result && result.error) {
    const query = new URLSearchParams({ id: values.solicitudId, correo: email, solicitud: requestCode, type: "error", message: result.error });
    redirect(`${path}/verificar?${query.toString()}`);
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
