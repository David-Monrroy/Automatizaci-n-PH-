import "dotenv/config";

import { randomBytes } from "node:crypto";

import { and, eq, inArray, isNull, lt, lte } from "drizzle-orm";

import { withSystemContext } from "../src/db/context";
import { conjuntos, evidenciaTokens, mantenimientoEjecuciones, notificaciones, planesMantenimiento, proveedores } from "../src/db/schema";
import { maintenanceReminderEmail } from "../src/lib/email";
import { env } from "../src/lib/env";
import { dateInBogota } from "../src/lib/maintenance";
import { evidenceTokenHash } from "../src/lib/evidence-token";

const today = dateInBogota();

await withSystemContext(async (transaction) => {
  await transaction.update(mantenimientoEjecuciones).set({ estado: "VENCIDA", updatedAt: new Date() }).where(and(eq(mantenimientoEjecuciones.estado, "PENDIENTE"), lt(mantenimientoEjecuciones.fechaProgramada, today)));
});

const due = await withSystemContext((transaction) => transaction
  .select({ execution: mantenimientoEjecuciones, plan: planesMantenimiento, providerName: proveedores.nombre, providerEmail: proveedores.correo, tenantName: conjuntos.nombre, tenantSlug: conjuntos.slug })
  .from(mantenimientoEjecuciones)
  .innerJoin(planesMantenimiento, eq(planesMantenimiento.id, mantenimientoEjecuciones.planId))
  .innerJoin(conjuntos, eq(conjuntos.id, mantenimientoEjecuciones.conjuntoId))
  .leftJoin(proveedores, eq(proveedores.id, planesMantenimiento.proveedorId))
  .where(and(lte(mantenimientoEjecuciones.fechaRecordatorio, today), inArray(mantenimientoEjecuciones.estado, ["PENDIENTE", "EN_CURSO", "VENCIDA"]), eq(planesMantenimiento.activo, true))));

let sent = 0; let failed = 0; let skipped = 0;
for (const item of due) {
  const rawToken = item.plan.requiereEvidencia ? randomBytes(32).toString("base64url") : null;
  const prepared = await withSystemContext(async (transaction) => {
    await transaction.insert(notificaciones).values({ conjuntoId: item.execution.conjuntoId, ejecucionId: item.execution.id, tipo: "RECORDATORIO_MANTENIMIENTO", destinatario: item.providerEmail }).onConflictDoNothing();
    const [notification] = await transaction.select().from(notificaciones).where(and(eq(notificaciones.ejecucionId, item.execution.id), eq(notificaciones.tipo, "RECORDATORIO_MANTENIMIENTO"))).limit(1);
    if (!notification || notification.estado === "ENVIADA") return null;
    await transaction.update(notificaciones).set({ estado: "PENDIENTE", destinatario: item.providerEmail, intentos: notification.intentos + 1, ultimoIntentoAt: new Date(), error: null, updatedAt: new Date() }).where(eq(notificaciones.id, notification.id));
    if (!item.providerEmail) {
      await transaction.update(notificaciones).set({ estado: "ERROR", error: "El proveedor no tiene un correo registrado", updatedAt: new Date() }).where(eq(notificaciones.id, notification.id));
      return { notificationId: notification.id, missingEmail: true } as const;
    }
    if (rawToken) {
      await transaction.update(evidenciaTokens).set({ revocadoAt: new Date(), updatedAt: new Date() }).where(and(eq(evidenciaTokens.ejecucionId, item.execution.id), isNull(evidenciaTokens.usadoAt)));
      await transaction.insert(evidenciaTokens).values({ conjuntoId: item.execution.conjuntoId, ejecucionId: item.execution.id, tokenHash: evidenceTokenHash(rawToken), expiraAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) });
    }
    return { notificationId: notification.id, missingEmail: false } as const;
  });
  if (!prepared) { skipped += 1; continue; }
  if (prepared.missingEmail || !item.providerEmail) { failed += 1; continue; }

  const evidenceUrl = rawToken ? `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/c/${item.tenantSlug}/evidencias?token=${encodeURIComponent(rawToken)}` : undefined;
  try {
    const result = await maintenanceReminderEmail({ to: item.providerEmail, tenantName: item.tenantName, maintenanceCode: item.plan.codigo, element: item.plan.elementoServicio, activity: item.plan.actividad, scheduledDate: item.execution.fechaProgramada, executionId: item.execution.id, evidenceUrl });
    await withSystemContext(async (transaction) => { await transaction.update(notificaciones).set({ estado: "ENVIADA", enviadaAt: new Date(), proveedorMensajeId: result.id, error: null, updatedAt: new Date() }).where(eq(notificaciones.id, prepared.notificationId)); });
    sent += 1;
    if (result.mode === "local-preview") console.log(`Vista local ${item.plan.codigo}: ${evidenceUrl ?? "sin formulario de evidencia"}`);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1000) : "Error desconocido";
    await withSystemContext(async (transaction) => {
      await transaction.update(notificaciones).set({ estado: "ERROR", error: message, updatedAt: new Date() }).where(eq(notificaciones.id, prepared.notificationId));
      if (rawToken) await transaction.update(evidenciaTokens).set({ revocadoAt: new Date(), updatedAt: new Date() }).where(eq(evidenciaTokens.tokenHash, evidenceTokenHash(rawToken)));
    });
    failed += 1;
  }
}

console.log(`Recordatorios procesados: enviados=${sent}, errores=${failed}, omitidos=${skipped}`);
process.exit(failed ? 1 : 0);
