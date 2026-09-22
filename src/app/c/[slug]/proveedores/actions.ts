"use server";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { and, count, eq, gte, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withPublicContext } from "@/db/public-context";
import { auditoria, proveedores, solicitudContadores, solicitudes, solicitudVerificaciones } from "@/db/schema";
import { notifyAdministration, verificationEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { providerDocumentTypes, providerSchema } from "@/lib/providers";
import { providerCompletionToken, validProviderCompletionToken } from "@/lib/public-request-security";

const operations = ["NUEVA", "ACTUALIZACION", "ELIMINACION"] as const;
const startSchema = z.object({
  operacion: z.enum(operations),
  tipoDocumento: z.enum(providerDocumentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento o NIT del proveedor").max(40),
  correo: z.string().trim(),
  consentimiento: z.literal("on", "Debes confirmar la autorización para continuar"),
}).superRefine((data, context) => {
  if (data.operacion === "NUEVA" && !z.email().safeParse(data.correo).success) {
    context.addIssue({ code: "custom", message: "Escribe un correo válido para verificar la solicitud", path: ["correo"] });
  }
});
const verificationSchema = z.object({ solicitudId: z.uuid(), codigo: z.string().trim().regex(/^\d{6}$/, "Escribe el código de seis dígitos") });

type ProviderLookup = { id: string; nombre: string; correo: string | null; telefono: string | null; activo: boolean };
function field(formData: FormData, name: string) { return String(formData.get(name) ?? ""); }
function path(slug: string) { return `/c/${slug}/proveedores`; }
function finish(target: string, type: "success" | "error", message: string): never { redirect(`${target}?${new URLSearchParams({ type, message }).toString()}`); }

async function metadata() {
  const values = await headers();
  return { ip: (values.get("x-forwarded-for")?.split(",")[0]?.trim() || values.get("x-real-ip") || "unknown").slice(0, 64), userAgent: values.get("user-agent")?.slice(0, 1000) || null };
}
function verificationHash(requestId: string, code: string) { return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`${requestId}:${code}`).digest("hex"); }
function safeMatch(expected: string, actual: string) { const a = Buffer.from(expected, "hex"); const b = Buffer.from(actual, "hex"); return a.length === b.length && timingSafeEqual(a, b); }
function maskEmail(email: string) { const [local = "", domain = ""] = email.split("@"); return `${local.slice(0, 2)}${"*".repeat(Math.max(2, local.length - 2))}@${domain}`; }

export async function startProviderRequestAction(slug: string, formData: FormData): Promise<void> {
  const target = path(slug);
  const requestInfo = await metadata();
  const requestedOperation = field(formData, "operacion");
  if (field(formData, "empresa")) finish(target, "success", "Revisa tu correo para continuar");
  let result: { id: string; code: string; email: string; previewCode: string | null };
  try {
    const values = startSchema.parse({ operacion: requestedOperation, tipoDocumento: field(formData, "tipoDocumento"), numeroDocumento: field(formData, "numeroDocumento").toUpperCase(), correo: field(formData, "correo").toLowerCase(), consentimiento: field(formData, "consentimiento") });
    const verificationCode = String(randomInt(100_000, 1_000_000));
    result = await withPublicContext(slug, async (transaction, tenant) => {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const [recent] = await transaction.select({ total: count() }).from(solicitudVerificaciones).where(and(eq(solicitudVerificaciones.direccionIp, requestInfo.ip), gte(solicitudVerificaciones.createdAt, oneHourAgo)));
      if ((recent?.total ?? 0) >= 5) throw new Error("Has enviado demasiadas solicitudes. Intenta nuevamente en una hora");

      const lookup = await transaction.execute(sql<ProviderLookup>`select * from buscar_proveedor_publico(${values.tipoDocumento}::document_type, ${values.numeroDocumento}::varchar)`);
      const existing = lookup.rows[0] as ProviderLookup | undefined;
      if (values.operacion === "NUEVA" && existing) throw new Error("Ya existe un proveedor con ese documento o NIT");
      if (values.operacion !== "NUEVA" && !existing) throw new Error("No encontramos un proveedor con ese documento o NIT");
      if (existing && !existing.activo) throw new Error("El proveedor está inactivo. Comunícate con la administración");
      const email = values.operacion === "NUEVA" ? values.correo : existing?.correo;
      if (!email || !z.email().safeParse(email).success) throw new Error("El proveedor no tiene un correo válido registrado. Comunícate con la administración");

      const [counter] = await transaction.insert(solicitudContadores).values({ conjuntoId: tenant.id, ultimoValor: 1 }).onConflictDoUpdate({ target: solicitudContadores.conjuntoId, set: { ultimoValor: sql`${solicitudContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: solicitudContadores.ultimoValor });
      if (!counter) throw new Error("No fue posible generar el código de solicitud");
      const [request] = await transaction.insert(solicitudes).values({
        conjuntoId: tenant.id,
        codigo: `SOL-${String(counter.value).padStart(6, "0")}`,
        operacion: values.operacion,
        tipoInformacion: "PROVEEDOR",
        estado: "PENDIENTE_VERIFICACION",
        solicitanteNombre: existing?.nombre ?? "Proveedor por registrar",
        solicitanteCorreo: email,
        solicitanteTelefono: existing?.telefono ?? null,
        referencia: `${values.tipoDocumento} ${values.numeroDocumento}`,
        registroObjetivoId: existing?.id ?? null,
        datosPropuestos: { identificacion: { tipoDocumento: values.tipoDocumento, numeroDocumento: values.numeroDocumento } },
      }).returning({ id: solicitudes.id, codigo: solicitudes.codigo });
      if (!request) throw new Error("No fue posible registrar la solicitud");
      const [verification] = await transaction.insert(solicitudVerificaciones).values({ conjuntoId: tenant.id, solicitudId: request.id, codigoHash: verificationHash(request.id, verificationCode), expiraAt: new Date(Date.now() + 10 * 60 * 1000), direccionIp: requestInfo.ip, userAgent: requestInfo.userAgent }).returning({ id: solicitudVerificaciones.id });
      if (!verification) throw new Error("No fue posible crear la verificación");
      const delivery = await verificationEmail({ to: email, code: verificationCode, tenantName: tenant.nombre, requestCode: request.codigo, requestId: request.id });
      if (delivery.id) await transaction.update(solicitudVerificaciones).set({ proveedorMensajeId: delivery.id, updatedAt: new Date() }).where(eq(solicitudVerificaciones.id, verification.id));
      return { id: request.id, code: request.codigo, email, previewCode: delivery.mode === "local-preview" ? verificationCode : null };
    });
  } catch (error) {
    redirect(`${target}?${new URLSearchParams({ type: "error", message: publicError(error), operacion: requestedOperation }).toString()}`);
  }
  const query = new URLSearchParams({ id: result.id, correo: maskEmail(result.email), solicitud: result.code });
  if (result.previewCode) query.set("codigoLocal", result.previewCode);
  redirect(`${target}/verificar?${query.toString()}`);
}

export async function verifyProviderRequestAction(slug: string, formData: FormData): Promise<void> {
  const basePath = path(slug);
  const email = field(formData, "correo");
  const requestCode = field(formData, "solicitud");
  let values: z.infer<typeof verificationSchema>;
  try { values = verificationSchema.parse({ solicitudId: field(formData, "solicitudId"), codigo: field(formData, "codigo") }); }
  catch (error) { const message = error instanceof z.ZodError ? error.issues[0]?.message ?? "Código inválido" : "Código inválido"; redirect(`${basePath}/verificar?${new URLSearchParams({ id: field(formData, "solicitudId"), correo: email, solicitud: requestCode, type: "error", message }).toString()}`); }

  const result = await withPublicContext(slug, async (transaction) => {
    const [request] = await transaction.select().from(solicitudes).where(and(eq(solicitudes.id, values.solicitudId), eq(solicitudes.tipoInformacion, "PROVEEDOR"), eq(solicitudes.estado, "PENDIENTE_VERIFICACION"))).limit(1);
    if (!request || request.enviadaAt) return { error: "La solicitud ya fue utilizada o no está disponible" } as const;
    const [verification] = await transaction.select().from(solicitudVerificaciones).where(eq(solicitudVerificaciones.solicitudId, request.id)).limit(1);
    if (!verification || verification.verificadoAt) return { error: "La verificación ya fue utilizada" } as const;
    if (verification.expiraAt.getTime() < Date.now()) return { error: "El código venció. Inicia una nueva solicitud" } as const;
    if (verification.intentos >= 5) return { error: "Superaste el número de intentos permitidos" } as const;
    if (!safeMatch(verification.codigoHash, verificationHash(request.id, values.codigo))) {
      await transaction.update(solicitudVerificaciones).set({ intentos: sql`least(${solicitudVerificaciones.intentos} + 1, 5)`, updatedAt: new Date() }).where(eq(solicitudVerificaciones.id, verification.id));
      return { error: "El código no es correcto" } as const;
    }
    const verifiedAt = new Date();
    await transaction.execute(sql`select set_config('app.current_request_id', ${request.id}, true)`);
    await transaction.update(solicitudVerificaciones).set({ verificadoAt: verifiedAt, updatedAt: verifiedAt }).where(eq(solicitudVerificaciones.id, verification.id));
    await transaction.update(solicitudes).set({ correoVerificadoAt: verifiedAt, updatedAt: verifiedAt }).where(eq(solicitudes.id, request.id));
    await transaction.insert(auditoria).values({ conjuntoId: request.conjuntoId, accion: "VERIFICAR_SOLICITUD_PROVEEDOR", tipoRegistro: "SOLICITUD", registroId: request.id, solicitudId: request.id, datosNuevos: { correoVerificado: true }, direccionIp: verification.direccionIp, userAgent: verification.userAgent });
    return { request } as const;
  });
  if ("error" in result) redirect(`${basePath}/verificar?${new URLSearchParams({ id: values.solicitudId, correo: email, solicitud: requestCode, type: "error", message: result.error ?? "No fue posible verificar la solicitud" }).toString()}`);
  redirect(`${basePath}/completar?${new URLSearchParams({ id: result.request.id, token: providerCompletionToken(result.request.id) }).toString()}`);
}

export async function completeProviderRequestAction(slug: string, formData: FormData): Promise<void> {
  const requestId = field(formData, "solicitudId");
  const token = field(formData, "token");
  const completePath = `${path(slug)}/completar?${new URLSearchParams({ id: requestId, token }).toString()}`;
  if (!z.uuid().safeParse(requestId).success || !validProviderCompletionToken(requestId, token)) finish(path(slug), "error", "La sesión de verificación no es válida");
  let completed: { code: string; adminEmail: string | null; tenantName: string };
  try {
    completed = await withPublicContext(slug, async (transaction, tenant) => {
      await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`);
      await transaction.execute(sql`select id from solicitudes where id = ${requestId} for update`);
      const [request] = await transaction.select().from(solicitudes).where(and(eq(solicitudes.id, requestId), eq(solicitudes.tipoInformacion, "PROVEEDOR"))).limit(1);
      if (!request?.correoVerificadoAt || request.enviadaAt || request.estado !== "PENDIENTE_VERIFICACION") throw new Error("La solicitud ya fue completada o no está disponible");

      let proposedData: Record<string, unknown>;
      let reference = request.referencia || "Proveedor";
      if (request.operacion === "ELIMINACION") {
        if (!request.registroObjetivoId) throw new Error("El proveedor relacionado ya no está disponible");
        const [provider] = await transaction.select().from(proveedores).where(eq(proveedores.id, request.registroObjetivoId)).limit(1);
        if (!provider?.activo) throw new Error("El proveedor relacionado ya no está disponible");
        proposedData = { proveedorId: provider.id };
        reference = provider.nombre;
      } else {
        const parsed = providerSchema.parse({
          tipoDocumento: field(formData, "tipoDocumento"), numeroDocumento: field(formData, "numeroDocumento").toUpperCase(), nombre: field(formData, "nombre"), servicio: field(formData, "servicio"), nombreContacto: field(formData, "nombreContacto"), cargoContacto: field(formData, "cargoContacto"), correo: field(formData, "correo").toLowerCase(), telefono: field(formData, "telefono"), frecuencia: field(formData, "frecuencia"), requiereContrato: formData.get("requiereContrato") === "true", fechaInicioContrato: field(formData, "fechaInicioContrato"), fechaFinContrato: field(formData, "fechaFinContrato"), observaciones: field(formData, "observaciones"),
        });
        if (request.operacion === "NUEVA" && parsed.correo.toLowerCase() !== request.solicitanteCorreo.toLowerCase()) throw new Error("El correo del proveedor debe ser el mismo que verificaste");
        if (request.operacion === "ACTUALIZACION") {
          if (!request.registroObjetivoId) throw new Error("El proveedor relacionado ya no está disponible");
          const [provider] = await transaction.select().from(proveedores).where(eq(proveedores.id, request.registroObjetivoId)).limit(1);
          if (!provider?.activo) throw new Error("El proveedor relacionado ya no está disponible");
        }
        proposedData = { proveedor: parsed, ...(request.registroObjetivoId ? { proveedorId: request.registroObjetivoId } : {}) };
        reference = `${parsed.nombre} · ${parsed.tipoDocumento} ${parsed.numeroDocumento}`;
      }
      const now = new Date();
      await transaction.update(solicitudes).set({ datosPropuestos: proposedData, referencia: reference, detalle: field(formData, "detalle") || null, estado: "PENDIENTE", enviadaAt: now, updatedAt: now }).where(eq(solicitudes.id, request.id));
      await transaction.insert(auditoria).values({ conjuntoId: tenant.id, accion: "ENVIAR_SOLICITUD_PROVEEDOR", tipoRegistro: "SOLICITUD", registroId: request.id, solicitudId: request.id, datosNuevos: { operacion: request.operacion, enviada: true } });
      return { code: request.codigo, adminEmail: tenant.correoAdministracion, tenantName: tenant.nombre };
    });
  } catch (error) { finish(completePath, "error", publicError(error)); }
  if (completed.adminEmail) await notifyAdministration({ to: completed.adminEmail, tenantName: completed.tenantName, requestCode: completed.code, requestId });
  redirect(`${path(slug)}/confirmacion?${new URLSearchParams({ codigo: completed.code }).toString()}`);
}

function publicError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información enviada";
  const allowed = new Set(["Ya existe un proveedor con ese documento o NIT", "No encontramos un proveedor con ese documento o NIT", "El proveedor está inactivo. Comunícate con la administración", "El proveedor no tiene un correo válido registrado. Comunícate con la administración", "Has enviado demasiadas solicitudes. Intenta nuevamente en una hora", "El servicio de correo no está configurado", "No fue posible enviar el correo de verificación", "La solicitud ya fue completada o no está disponible", "El proveedor relacionado ya no está disponible", "El correo del proveedor debe ser el mismo que verificaste"]);
  if (error instanceof Error && allowed.has(error.message)) return error.message;
  return "No fue posible registrar la solicitud. Intenta nuevamente";
}
