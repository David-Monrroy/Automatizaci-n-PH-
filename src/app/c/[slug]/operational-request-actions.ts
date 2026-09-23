"use server";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { and, count, eq, gte, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withPublicContext } from "@/db/public-context";
import { actividadesInforme, auditoria, planesMantenimiento, proveedores, solicitudContadores, solicitudes, solicitudVerificaciones } from "@/db/schema";
import { activitySchema } from "@/lib/activities";
import { notifyAdministration, verificationEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { maintenancePlanSchema } from "@/lib/maintenance";
import { providerDocumentTypes } from "@/lib/providers";
import { operationalCompletionToken, validOperationalCompletionToken } from "@/lib/public-request-security";

export type OperationalRequestKind = "MANTENIMIENTO" | "ACTIVIDAD_INFORME";
const operations = ["NUEVA", "ACTUALIZACION", "ELIMINACION"] as const;
const verifySchema = z.object({ solicitudId: z.uuid(), codigo: z.string().trim().regex(/^\d{6}$/, "Escribe el código de seis dígitos") });
const startSchema = z.object({ operacion: z.enum(operations), nombre: z.string().trim(), correo: z.string().trim().toLowerCase(), telefono: z.string().trim(), codigoRegistro: z.string().trim().toUpperCase(), tipoDocumento: z.string().trim(), numeroDocumento: z.string().trim().toUpperCase(), consentimiento: z.literal("on") });
type ProviderLookup = { id: string; nombre: string; correo: string | null; telefono: string | null; activo: boolean };
type MaintenanceLookup = { id: string; codigo: string; elemento_servicio: string; activo: boolean };
type ActivityLookup = { id: string; codigo: string; titulo: string; solicitante_nombre: string; solicitante_correo: string; activo: boolean };

function field(data: FormData, name: string) { return String(data.get(name) ?? ""); }
function basePath(slug: string, kind: OperationalRequestKind) { return `/c/${slug}/${kind === "MANTENIMIENTO" ? "mantenimientos" : "actividades"}`; }
function finish(path: string, type: "success" | "error", message: string): never { redirect(`${path}?${new URLSearchParams({ type, message }).toString()}`); }
function finishWithParams(path: string, params: Record<string, string>, type: "success" | "error", message: string): never {
  const query = new URLSearchParams(params);
  query.set("type", type);
  query.set("message", message);
  redirect(`${path}?${query.toString()}`);
}
function hash(requestId: string, code: string) { return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`${requestId}:${code}`).digest("hex"); }
function safeMatch(expected: string, actual: string) { const a = Buffer.from(expected, "hex"); const b = Buffer.from(actual, "hex"); return a.length === b.length && timingSafeEqual(a, b); }
function maskEmail(email: string) { const [local = "", domain = ""] = email.split("@"); return `${local.slice(0, 2)}${"*".repeat(Math.max(2, local.length - 2))}@${domain}`; }
async function metadata() { const values = await headers(); return { ip: (values.get("x-forwarded-for")?.split(",")[0]?.trim() || values.get("x-real-ip") || "unknown").slice(0, 64), userAgent: values.get("user-agent")?.slice(0, 1000) || null }; }

export async function startOperationalRequestAction(kind: OperationalRequestKind, slug: string, formData: FormData): Promise<void> {
  const path = basePath(slug, kind); const info = await metadata(); const rawOperation = field(formData, "operacion");
  if (field(formData, "empresa")) finish(path, "success", "Revisa tu correo para continuar");
  let result: { id: string; code: string; email: string; previewCode: string | null };
  try {
    const values = startSchema.parse({ operacion: rawOperation, nombre: field(formData, "nombre"), correo: field(formData, "correo"), telefono: field(formData, "telefono"), codigoRegistro: field(formData, "codigoRegistro"), tipoDocumento: field(formData, "tipoDocumento"), numeroDocumento: field(formData, "numeroDocumento"), consentimiento: field(formData, "consentimiento") });
    const verificationCode = String(randomInt(100_000, 1_000_000));
    result = await withPublicContext(slug, async (transaction, tenant) => {
      const [recent] = await transaction.select({ total: count() }).from(solicitudVerificaciones).where(and(eq(solicitudVerificaciones.direccionIp, info.ip), gte(solicitudVerificaciones.createdAt, new Date(Date.now() - 60 * 60 * 1000))));
      if ((recent?.total ?? 0) >= 5) throw new Error("Has enviado demasiadas solicitudes. Intenta nuevamente en una hora");
      let email = values.correo; let name = values.nombre; let phone = values.telefono || null; let targetId: string | null = null; let reference = ""; let initialData: Record<string, unknown> = {};
      if (kind === "MANTENIMIENTO") {
        const documentType = z.enum(providerDocumentTypes).parse(values.tipoDocumento);
        if (values.numeroDocumento.length < 3) throw new Error("Escribe el documento o NIT del proveedor");
        const providerResult = await transaction.execute(sql<ProviderLookup>`select * from buscar_proveedor_publico(${documentType}::document_type, ${values.numeroDocumento}::varchar)`);
        const provider = providerResult.rows[0] as ProviderLookup | undefined;
        if (!provider?.activo || !provider.correo) throw new Error("No encontramos un proveedor activo con correo para esos datos");
        email = provider.correo; name = provider.nombre; phone = provider.telefono; initialData = { proveedorId: provider.id };
        if (values.operacion !== "NUEVA") {
          if (!values.codigoRegistro) throw new Error("Escribe el código del mantenimiento");
          const lookup = await transaction.execute(sql<MaintenanceLookup>`select * from buscar_mantenimiento_publico(${values.codigoRegistro}::varchar, ${provider.id}::uuid)`);
          const maintenance = lookup.rows[0] as MaintenanceLookup | undefined;
          if (!maintenance?.activo) throw new Error("No encontramos un mantenimiento activo asociado con ese proveedor");
          targetId = maintenance.id; reference = `${maintenance.codigo} · ${maintenance.elemento_servicio}`;
        } else reference = `Nuevo mantenimiento · ${provider.nombre}`;
      } else if (values.operacion === "NUEVA") {
        if (values.nombre.length < 2) throw new Error("Escribe el nombre del solicitante");
        if (!z.email().safeParse(email).success) throw new Error("Escribe un correo válido");
        reference = "Nueva actividad";
      } else {
        if (!values.codigoRegistro || !z.email().safeParse(email).success) throw new Error("Escribe el código de la actividad y el correo registrado");
        const lookup = await transaction.execute(sql<ActivityLookup>`select * from buscar_actividad_publica(${values.codigoRegistro}::varchar, ${email}::varchar)`);
        const activity = lookup.rows[0] as ActivityLookup | undefined;
        if (!activity?.activo) throw new Error("No encontramos una actividad activa con esos datos");
        targetId = activity.id; name = activity.solicitante_nombre; email = activity.solicitante_correo; reference = `${activity.codigo} · ${activity.titulo}`;
      }
      const [counter] = await transaction.insert(solicitudContadores).values({ conjuntoId: tenant.id, ultimoValor: 1 }).onConflictDoUpdate({ target: solicitudContadores.conjuntoId, set: { ultimoValor: sql`${solicitudContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: solicitudContadores.ultimoValor });
      if (!counter) throw new Error("No fue posible generar el código de solicitud");
      const [request] = await transaction.insert(solicitudes).values({ conjuntoId: tenant.id, codigo: `SOL-${String(counter.value).padStart(6, "0")}`, operacion: values.operacion, tipoInformacion: kind, solicitanteNombre: name, solicitanteCorreo: email, solicitanteTelefono: phone, referencia: reference, registroObjetivoId: targetId, datosPropuestos: initialData }).returning({ id: solicitudes.id, codigo: solicitudes.codigo });
      if (!request) throw new Error("No fue posible registrar la solicitud");
      const [verification] = await transaction.insert(solicitudVerificaciones).values({ conjuntoId: tenant.id, solicitudId: request.id, codigoHash: hash(request.id, verificationCode), expiraAt: new Date(Date.now() + 10 * 60 * 1000), direccionIp: info.ip, userAgent: info.userAgent }).returning({ id: solicitudVerificaciones.id });
      const delivery = await verificationEmail({ to: email, code: verificationCode, tenantName: tenant.nombre, requestCode: request.codigo, requestId: request.id });
      if (delivery.id && verification) await transaction.update(solicitudVerificaciones).set({ proveedorMensajeId: delivery.id, updatedAt: new Date() }).where(eq(solicitudVerificaciones.id, verification.id));
      return { id: request.id, code: request.codigo, email, previewCode: delivery.mode === "local-preview" ? verificationCode : null };
    });
  } catch (error) { finish(path, "error", publicError(error)); }
  const query = new URLSearchParams({ id: result.id, correo: maskEmail(result.email), solicitud: result.code }); if (result.previewCode) query.set("codigoLocal", result.previewCode);
  redirect(`${path}/verificar?${query.toString()}`);
}

export async function verifyOperationalRequestAction(kind: OperationalRequestKind, slug: string, formData: FormData): Promise<void> {
  const path = basePath(slug, kind); const email = field(formData, "correo"); const requestCode = field(formData, "solicitud"); const requestId = field(formData, "solicitudId"); let values: z.infer<typeof verifySchema>;
  try { values = verifySchema.parse({ solicitudId: requestId, codigo: field(formData, "codigo") }); }
  catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message ?? "Código inválido" : "Código inválido";
    if (!requestId || !requestCode) finish(path, "error", message);
    finishWithParams(`${path}/verificar`, { id: requestId, correo: email, solicitud: requestCode }, "error", message);
  }
  const result = await withPublicContext(slug, async (transaction) => {
    const [request] = await transaction.select().from(solicitudes).where(and(eq(solicitudes.id, values.solicitudId), eq(solicitudes.tipoInformacion, kind), eq(solicitudes.estado, "PENDIENTE_VERIFICACION"))).limit(1);
    if (!request || request.enviadaAt) return { error: "La solicitud ya fue utilizada o no está disponible" } as const;
    const [verification] = await transaction.select().from(solicitudVerificaciones).where(eq(solicitudVerificaciones.solicitudId, request.id)).limit(1);
    if (!verification || verification.verificadoAt) return { error: "La verificación ya fue utilizada" } as const;
    if (verification.expiraAt.getTime() < Date.now()) return { error: "El código venció. Inicia una nueva solicitud" } as const;
    if (verification.intentos >= 5) return { error: "Superaste el número de intentos permitidos" } as const;
    if (!safeMatch(verification.codigoHash, hash(request.id, values.codigo))) { await transaction.update(solicitudVerificaciones).set({ intentos: sql`least(${solicitudVerificaciones.intentos} + 1, 5)`, updatedAt: new Date() }).where(eq(solicitudVerificaciones.id, verification.id)); return { error: "El código no es correcto" } as const; }
    const now = new Date(); await transaction.execute(sql`select set_config('app.current_request_id', ${request.id}, true)`);
    await transaction.update(solicitudVerificaciones).set({ verificadoAt: now, updatedAt: now }).where(eq(solicitudVerificaciones.id, verification.id));
    await transaction.update(solicitudes).set({ correoVerificadoAt: now, updatedAt: now }).where(eq(solicitudes.id, request.id));
    await transaction.insert(auditoria).values({ conjuntoId: request.conjuntoId, accion: `VERIFICAR_SOLICITUD_${kind}`, tipoRegistro: "SOLICITUD", registroId: request.id, solicitudId: request.id, datosNuevos: { correoVerificado: true }, direccionIp: verification.direccionIp, userAgent: verification.userAgent });
    return { request } as const;
  });
  if ("error" in result) redirect(`${path}/verificar?${new URLSearchParams({ id: values.solicitudId, correo: email, solicitud: requestCode, type: "error", message: result.error ?? "No fue posible verificar" }).toString()}`);
  redirect(`${path}/completar?${new URLSearchParams({ id: result.request.id, token: operationalCompletionToken(result.request.id, kind) }).toString()}`);
}

export async function completeOperationalRequestAction(kind: OperationalRequestKind, slug: string, formData: FormData): Promise<void> {
  const path = basePath(slug, kind); const requestId = field(formData, "solicitudId"); const token = field(formData, "token"); const completionPath = `${path}/completar`;
  if (!z.uuid().safeParse(requestId).success || !validOperationalCompletionToken(requestId, kind, token)) finish(path, "error", "La sesión de verificación no es válida");
  let completed: { code: string; adminEmail: string | null; tenantName: string };
  try {
    completed = await withPublicContext(slug, async (transaction, tenant) => {
      await transaction.execute(sql`select set_config('app.current_request_id', ${requestId}, true)`); await transaction.execute(sql`select id from solicitudes where id = ${requestId} for update`);
      const [request] = await transaction.select().from(solicitudes).where(and(eq(solicitudes.id, requestId), eq(solicitudes.tipoInformacion, kind))).limit(1);
      if (!request?.correoVerificadoAt || request.enviadaAt || request.estado !== "PENDIENTE_VERIFICACION") throw new Error("La solicitud ya fue completada o no está disponible");
      let proposed: Record<string, unknown>; let reference = request.referencia || "Solicitud";
      if (request.operacion === "ELIMINACION") proposed = kind === "MANTENIMIENTO" ? { planId: request.registroObjetivoId } : { actividadId: request.registroObjetivoId };
      else if (kind === "MANTENIMIENTO") {
        const providerId = typeof request.datosPropuestos.proveedorId === "string" ? request.datosPropuestos.proveedorId : "";
        const values = maintenancePlanSchema.parse({ elementoServicio: field(formData, "elementoServicio"), ubicacion: field(formData, "ubicacion"), actividad: field(formData, "actividad"), proveedorId: providerId, frecuencia: field(formData, "frecuencia"), responsableInterno: field(formData, "responsableInterno"), requiereEvidencia: formData.get("requiereEvidencia") === "true", diasAnticipacion: Number(field(formData, "diasAnticipacion")), observaciones: field(formData, "observaciones"), fechaProgramada: field(formData, "fechaProgramada") });
        const [provider] = await transaction.select({ id: proveedores.id, nombre: proveedores.nombre }).from(proveedores).where(eq(proveedores.id, providerId)).limit(1); if (!provider) throw new Error("El proveedor ya no está disponible");
        const [plan] = request.registroObjetivoId ? await transaction.select().from(planesMantenimiento).where(eq(planesMantenimiento.id, request.registroObjetivoId)).limit(1) : [];
        if (request.operacion === "ACTUALIZACION" && !plan?.activo) throw new Error("El mantenimiento ya no está disponible");
        proposed = { plan: values, planId: request.registroObjetivoId, proveedorId: providerId }; reference = `${values.elementoServicio} · ${provider.nombre}`;
      } else {
        const values = activitySchema.parse({ fecha: field(formData, "fecha"), categoria: field(formData, "categoria"), titulo: field(formData, "titulo"), descripcion: field(formData, "descripcion"), responsable: field(formData, "responsable"), estado: field(formData, "estado"), observaciones: field(formData, "observaciones") });
        const [activity] = request.registroObjetivoId ? await transaction.select().from(actividadesInforme).where(eq(actividadesInforme.id, request.registroObjetivoId)).limit(1) : [];
        if (request.operacion === "ACTUALIZACION" && !activity?.activo) throw new Error("La actividad ya no está disponible");
        proposed = { actividad: values, actividadId: request.registroObjetivoId }; reference = values.titulo;
      }
      const now = new Date(); await transaction.update(solicitudes).set({ datosPropuestos: proposed, referencia: reference, detalle: field(formData, "detalle") || null, estado: "PENDIENTE", enviadaAt: now, updatedAt: now }).where(eq(solicitudes.id, request.id));
      await transaction.insert(auditoria).values({ conjuntoId: tenant.id, accion: `ENVIAR_SOLICITUD_${kind}`, tipoRegistro: "SOLICITUD", registroId: request.id, solicitudId: request.id, datosNuevos: { operacion: request.operacion, enviada: true } });
      return { code: request.codigo, adminEmail: tenant.correoAdministracion, tenantName: tenant.nombre };
    });
  } catch (error) { finishWithParams(completionPath, { id: requestId, token }, "error", publicError(error)); }
  if (completed.adminEmail) await notifyAdministration({ to: completed.adminEmail, tenantName: completed.tenantName, requestCode: completed.code, requestId });
  redirect(`${path}/confirmacion?${new URLSearchParams({ codigo: completed.code }).toString()}`);
}

function publicError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información enviada";
  const allowed = ["Has enviado demasiadas solicitudes. Intenta nuevamente en una hora", "Escribe el documento o NIT del proveedor", "No encontramos un proveedor activo con correo para esos datos", "Escribe el código del mantenimiento", "No encontramos un mantenimiento activo asociado con ese proveedor", "Escribe el nombre del solicitante", "Escribe un correo válido", "Escribe el código de la actividad y el correo registrado", "No encontramos una actividad activa con esos datos", "La solicitud ya fue completada o no está disponible", "El proveedor ya no está disponible", "El mantenimiento ya no está disponible", "La actividad ya no está disponible", "El servicio de correo no está configurado", "No fue posible enviar el correo de verificación"];
  return error instanceof Error && allowed.includes(error.message) ? error.message : "No fue posible registrar la solicitud. Intenta nuevamente";
}
