"use server";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { and, count, eq, gte, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withPublicContext } from "@/db/public-context";
import {
  auditoria,
  empleadoAutorizaciones,
  empleadosAutorizados,
  propietarios,
  propietarioUnidades,
  solicitudContadores,
  solicitudes,
  solicitudVerificaciones,
  unidades,
} from "@/db/schema";
import { authorizationSchema, employeeDocumentTypes, employeeSchema } from "@/lib/employees";
import { notifyAdministration, verificationEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { employeeCompletionToken, validEmployeeCompletionToken } from "@/lib/public-request-security";

const operations = ["NUEVA", "ACTUALIZACION", "ELIMINACION"] as const;
const startSchema = z.object({
  operacion: z.enum(operations),
  tipoDocumento: z.enum(employeeDocumentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento del propietario").max(40),
  consentimiento: z.literal("on", "Debes confirmar la autorización para continuar"),
});
const verificationSchema = z.object({ solicitudId: z.uuid(), codigo: z.string().trim().regex(/^\d{6}$/, "Escribe el código de seis dígitos") });

function field(formData: FormData, name: string) { return String(formData.get(name) ?? ""); }
function path(slug: string) { return `/c/${slug}/empleados`; }
function finish(target: string, type: "success" | "error", message: string): never { redirect(`${target}?${new URLSearchParams({ type, message }).toString()}`); }
function optional(value: string) { return value || null; }

async function metadata() {
  const values = await headers();
  return {
    ip: (values.get("x-forwarded-for")?.split(",")[0]?.trim() || values.get("x-real-ip") || "unknown").slice(0, 64),
    userAgent: values.get("user-agent")?.slice(0, 1000) || null,
  };
}
function verificationHash(requestId: string, code: string) { return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`${requestId}:${code}`).digest("hex"); }
function safeMatch(expected: string, actual: string) { const a = Buffer.from(expected, "hex"); const b = Buffer.from(actual, "hex"); return a.length === b.length && timingSafeEqual(a, b); }
function maskEmail(email: string) { const [local = "", domain = ""] = email.split("@"); return `${local.slice(0, 2)}${"*".repeat(Math.max(2, local.length - 2))}@${domain}`; }

export async function startEmployeeRequestAction(slug: string, formData: FormData): Promise<void> {
  const target = path(slug);
  const requestInfo = await metadata();
  const requestedOperation = field(formData, "operacion");
  if (field(formData, "empresa")) finish(target, "success", "Revisa tu correo para continuar");
  let result: { id: string; code: string; email: string; previewCode: string | null };
  try {
    const values = startSchema.parse({ operacion: requestedOperation, tipoDocumento: field(formData, "tipoDocumento"), numeroDocumento: field(formData, "numeroDocumento").toUpperCase(), consentimiento: field(formData, "consentimiento") });
    const verificationCode = String(randomInt(100_000, 1_000_000));
    result = await withPublicContext(slug, async (transaction, tenant) => {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const [recent] = await transaction.select({ total: count() }).from(solicitudVerificaciones).where(and(eq(solicitudVerificaciones.direccionIp, requestInfo.ip), gte(solicitudVerificaciones.createdAt, oneHourAgo)));
      if ((recent?.total ?? 0) >= 5) throw new Error("Has enviado demasiadas solicitudes. Intenta nuevamente en una hora");
      const [owner] = await transaction
        .select()
        .from(propietarios)
        .where(and(eq(propietarios.tipoDocumento, values.tipoDocumento), eq(propietarios.numeroDocumento, values.numeroDocumento)))
        .limit(1);
      if (!owner) throw new Error("No encontramos un propietario con ese documento");
      if (!owner.activo) throw new Error("El propietario está inactivo. Comunícate con la administración");
      if (!owner.correo || !z.email().safeParse(owner.correo).success) throw new Error("El propietario no tiene un correo válido registrado. Comunícate con la administración");

      const [counter] = await transaction.insert(solicitudContadores).values({ conjuntoId: tenant.id, ultimoValor: 1 }).onConflictDoUpdate({ target: solicitudContadores.conjuntoId, set: { ultimoValor: sql`${solicitudContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: solicitudContadores.ultimoValor });
      if (!counter) throw new Error("No fue posible generar el código de solicitud");
      const requestCode = `SOL-${String(counter.value).padStart(6, "0")}`;
      const [request] = await transaction.insert(solicitudes).values({
        conjuntoId: tenant.id,
        codigo: requestCode,
        operacion: values.operacion,
        tipoInformacion: "EMPLEADO_AUTORIZADO",
        estado: "PENDIENTE_VERIFICACION",
        solicitanteNombre: owner.nombre,
        solicitanteCorreo: owner.correo,
        solicitanteTelefono: owner.telefono,
        referencia: `${owner.tipoDocumento} ${owner.numeroDocumento}`,
        registroObjetivoId: owner.id,
        datosPropuestos: {},
      }).returning({ id: solicitudes.id, codigo: solicitudes.codigo });
      if (!request) throw new Error("No fue posible registrar la solicitud");
      const [verification] = await transaction.insert(solicitudVerificaciones).values({ conjuntoId: tenant.id, solicitudId: request.id, codigoHash: verificationHash(request.id, verificationCode), expiraAt: new Date(Date.now() + 10 * 60 * 1000), direccionIp: requestInfo.ip, userAgent: requestInfo.userAgent }).returning({ id: solicitudVerificaciones.id });
      if (!verification) throw new Error("No fue posible crear la verificación");
      const delivery = await verificationEmail({ to: owner.correo, code: verificationCode, tenantName: tenant.nombre, requestCode: request.codigo, requestId: request.id });
      if (delivery.id) await transaction.update(solicitudVerificaciones).set({ proveedorMensajeId: delivery.id, updatedAt: new Date() }).where(eq(solicitudVerificaciones.id, verification.id));
      return { id: request.id, code: request.codigo, email: owner.correo, previewCode: delivery.mode === "local-preview" ? verificationCode : null };
    });
  } catch (error) {
    const query = new URLSearchParams({ type: "error", message: publicError(error), operacion: requestedOperation });
    redirect(`${target}?${query.toString()}`);
  }
  const query = new URLSearchParams({ id: result.id, correo: maskEmail(result.email), solicitud: result.code });
  if (result.previewCode) query.set("codigoLocal", result.previewCode);
  redirect(`${target}/verificar?${query.toString()}`);
}

export async function verifyEmployeeRequestAction(slug: string, formData: FormData): Promise<void> {
  const basePath = path(slug);
  const email = field(formData, "correo");
  const requestCode = field(formData, "solicitud");
  let values: z.infer<typeof verificationSchema>;
  try { values = verificationSchema.parse({ solicitudId: field(formData, "solicitudId"), codigo: field(formData, "codigo") }); }
  catch (error) { const message = error instanceof z.ZodError ? error.issues[0]?.message ?? "Código inválido" : "Código inválido"; redirect(`${basePath}/verificar?${new URLSearchParams({ id: field(formData, "solicitudId"), correo: email, solicitud: requestCode, type: "error", message }).toString()}`); }

  const result = await withPublicContext(slug, async (transaction) => {
    const [request] = await transaction.select().from(solicitudes).where(and(eq(solicitudes.id, values.solicitudId), eq(solicitudes.tipoInformacion, "EMPLEADO_AUTORIZADO"), eq(solicitudes.estado, "PENDIENTE_VERIFICACION"))).limit(1);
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
    await transaction.insert(auditoria).values({ conjuntoId: request.conjuntoId, accion: "VERIFICAR_SOLICITUD_EMPLEADO", tipoRegistro: "SOLICITUD", registroId: request.id, solicitudId: request.id, datosNuevos: { correoVerificado: true }, direccionIp: verification.direccionIp, userAgent: verification.userAgent });
    return { request } as const;
  });
  if ("error" in result) redirect(`${basePath}/verificar?${new URLSearchParams({ id: values.solicitudId, correo: email, solicitud: requestCode, type: "error", message: result.error ?? "No fue posible verificar la solicitud" }).toString()}`);
  redirect(`${basePath}/completar?${new URLSearchParams({ id: result.request.id, token: employeeCompletionToken(result.request.id) }).toString()}`);
}

export async function completeEmployeeRequestAction(slug: string, formData: FormData): Promise<void> {
  const requestId = field(formData, "solicitudId");
  const token = field(formData, "token");
  const completePath = `${path(slug)}/completar?${new URLSearchParams({ id: requestId, token }).toString()}`;
  if (!z.uuid().safeParse(requestId).success || !validEmployeeCompletionToken(requestId, token)) finish(path(slug), "error", "La sesión de verificación no es válida");
  let completed: { code: string; adminEmail: string | null; tenantName: string };
  try {
    completed = await withPublicContext(slug, async (transaction, tenant) => {
      await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`);
      await transaction.execute(sql`select id from solicitudes where id = ${requestId} for update`);
      const [request] = await transaction.select().from(solicitudes).where(and(eq(solicitudes.id, requestId), eq(solicitudes.tipoInformacion, "EMPLEADO_AUTORIZADO"))).limit(1);
      if (!request?.correoVerificadoAt || request.enviadaAt || request.estado !== "PENDIENTE_VERIFICACION" || !request.registroObjetivoId) throw new Error("La solicitud ya fue completada o no está disponible");
      const [owner] = await transaction.select().from(propietarios).where(eq(propietarios.id, request.registroObjetivoId)).limit(1);
      if (!owner?.activo) throw new Error("El propietario relacionado ya no está disponible");

      const authorizationId = field(formData, "autorizacionId");
      let proposedData: Record<string, unknown>;
      let reference: string;
      if (request.operacion === "ELIMINACION") {
        const id = z.uuid("Selecciona una autorización válida").parse(authorizationId);
        const existing = await findOwnerAuthorization(transaction, owner.id, id);
        proposedData = { autorizacionId: id };
        reference = `${existing.employeeName} · ${unitLabel(existing.tower, existing.unitCode)}`;
      } else {
        const employee = employeeSchema.parse({ tipoDocumento: field(formData, "tipoDocumento"), numeroDocumento: field(formData, "numeroDocumento").toUpperCase(), nombre: field(formData, "nombre"), telefono: field(formData, "telefono") });
        const authorization = authorizationSchema.parse({ unidadId: field(formData, "unidadId"), labor: field(formData, "labor"), diasAutorizados: formData.getAll("diasAutorizados").map(String), horaInicio: field(formData, "horaInicio"), horaFin: field(formData, "horaFin"), fechaInicio: field(formData, "fechaInicio"), fechaFin: field(formData, "fechaFin"), autorizaIngreso: formData.get("autorizaIngreso") === "true", observaciones: field(formData, "observaciones") });
        const [ownerUnit] = await transaction.select({ id: unidades.id, tower: unidades.torre, code: unidades.codigo }).from(propietarioUnidades).innerJoin(unidades, eq(unidades.id, propietarioUnidades.unidadId)).where(and(eq(propietarioUnidades.propietarioId, owner.id), eq(propietarioUnidades.unidadId, authorization.unidadId), eq(propietarioUnidades.activo, true), eq(unidades.activo, true))).limit(1);
        if (!ownerUnit) throw new Error("El apartamento seleccionado no pertenece al propietario");
        if (request.operacion === "ACTUALIZACION") await findOwnerAuthorization(transaction, owner.id, z.uuid("Selecciona una autorización válida").parse(authorizationId));
        proposedData = { empleado: employee, autorizacion: authorization, ...(request.operacion === "ACTUALIZACION" ? { autorizacionId: authorizationId } : {}) };
        reference = `${employee.nombre} · ${unitLabel(ownerUnit.tower, ownerUnit.code)}`;
      }
      const now = new Date();
      await transaction.update(solicitudes).set({ datosPropuestos: proposedData, referencia: reference, detalle: optional(field(formData, "detalle")), estado: "PENDIENTE", enviadaAt: now, updatedAt: now }).where(eq(solicitudes.id, request.id));
      await transaction.insert(auditoria).values({ conjuntoId: tenant.id, accion: "ENVIAR_SOLICITUD_EMPLEADO", tipoRegistro: "SOLICITUD", registroId: request.id, solicitudId: request.id, datosNuevos: { operacion: request.operacion, enviada: true } });
      return { code: request.codigo, adminEmail: tenant.correoAdministracion, tenantName: tenant.nombre };
    });
  } catch (error) { finish(completePath, "error", publicError(error)); }
  if (completed.adminEmail) await notifyAdministration({ to: completed.adminEmail, tenantName: completed.tenantName, requestCode: completed.code, requestId });
  redirect(`${path(slug)}/confirmacion?${new URLSearchParams({ codigo: completed.code }).toString()}`);
}

async function findOwnerAuthorization(transaction: Parameters<Parameters<typeof withPublicContext>[1]>[0], ownerId: string, authorizationId: string) {
  const [existing] = await transaction.select({ id: empleadoAutorizaciones.id, employeeName: empleadosAutorizados.nombre, tower: unidades.torre, unitCode: unidades.codigo }).from(empleadoAutorizaciones).innerJoin(empleadosAutorizados, eq(empleadosAutorizados.id, empleadoAutorizaciones.empleadoId)).innerJoin(unidades, eq(unidades.id, empleadoAutorizaciones.unidadId)).where(and(eq(empleadoAutorizaciones.id, authorizationId), eq(empleadoAutorizaciones.propietarioId, ownerId))).limit(1);
  if (!existing) throw new Error("La autorización seleccionada no pertenece al propietario");
  return existing;
}
function unitLabel(tower: string, code: string) { return tower ? `${tower} · ${code}` : code; }
function publicError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información enviada";
  const allowed = new Set(["No encontramos un propietario con ese documento", "El propietario está inactivo. Comunícate con la administración", "El propietario no tiene un correo válido registrado. Comunícate con la administración", "Has enviado demasiadas solicitudes. Intenta nuevamente en una hora", "El servicio de correo no está configurado", "No fue posible enviar el correo de verificación", "La solicitud ya fue completada o no está disponible", "El propietario relacionado ya no está disponible", "El apartamento seleccionado no pertenece al propietario", "La autorización seleccionada no pertenece al propietario"]);
  if (error instanceof Error && allowed.has(error.message)) return error.message;
  return "No fue posible registrar la solicitud. Intenta nuevamente";
}
