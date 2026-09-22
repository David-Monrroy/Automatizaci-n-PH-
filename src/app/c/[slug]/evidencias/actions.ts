"use server";

import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withPublicContext } from "@/db/public-context";
import { evidenciaContadores, evidenciasMantenimiento } from "@/db/schema";
import { validateEvidenceBytes, validateEvidenceFile } from "@/lib/evidence-file";
import { deleteEvidence, storeEvidence } from "@/lib/evidence-storage";
import { evidenceTokenHash } from "@/lib/evidence-token";
import { publicEvidenceSchema } from "@/lib/maintenance";
import type { PublicEvidenceTarget } from "@/lib/public-evidence";

function field(data: FormData, name: string) { return String(data.get(name) ?? ""); }
function basePath(slug: string) { return `/c/${slug}/evidencias`; }
function finish(path: string, type: "success" | "error", message: string, token?: string): never { const query = new URLSearchParams({ type, message }); if (token) query.set("token", token); redirect(`${path}?${query.toString()}`); }

export async function submitEvidenceAction(slug: string, formData: FormData): Promise<void> {
  const token = field(formData, "token"); const path = basePath(slug); let storageKey = "";
  try {
    if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) throw new Error("El enlace de evidencia no es válido");
    const values = publicEvidenceSchema.parse({ actividadRealizada: field(formData, "actividadRealizada"), fechaEjecucion: field(formData, "fechaEjecucion"), tipoEvidencia: field(formData, "tipoEvidencia"), observaciones: field(formData, "observaciones") });
    const fileValue = formData.get("archivo");
    if (!(fileValue instanceof File)) throw new Error("Selecciona un archivo");
    validateEvidenceFile(fileValue);

    const target = await withPublicContext(slug, async (transaction) => {
      const result = await transaction.execute(sql`select * from validar_token_evidencia(${evidenceTokenHash(token)}::varchar)`);
      return result.rows[0] as PublicEvidenceTarget | undefined;
    });
    if (!target) throw new Error("El enlace venció, ya fue utilizado o el mantenimiento está cerrado");

    const evidenceId = randomUUID();
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" } as Record<string, string>)[fileValue.type];
    storageKey = `${target.conjunto_id}/${target.ejecucion_id}/${evidenceId}.${extension}`;
    const bytes = new Uint8Array(await fileValue.arrayBuffer());
    validateEvidenceBytes(bytes, fileValue.type);
    await storeEvidence(storageKey, bytes, fileValue.type);

    await withPublicContext(slug, async (transaction, tenant) => {
      const validation = await transaction.execute(sql`select * from validar_token_evidencia(${evidenceTokenHash(token)}::varchar)`);
      const current = validation.rows[0] as PublicEvidenceTarget | undefined;
      if (!current || current.ejecucion_id !== target.ejecucion_id) throw new Error("El enlace venció, ya fue utilizado o el mantenimiento está cerrado");
      const [counter] = await transaction.insert(evidenciaContadores).values({ conjuntoId: tenant.id, ultimoValor: 1 }).onConflictDoUpdate({ target: evidenciaContadores.conjuntoId, set: { ultimoValor: sql`${evidenciaContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: evidenciaContadores.ultimoValor });
      if (!counter) throw new Error("No fue posible generar el código de evidencia");
      await transaction.insert(evidenciasMantenimiento).values({ id: evidenceId, conjuntoId: tenant.id, ejecucionId: current.ejecucion_id, codigo: `EVID-${String(counter.value).padStart(6, "0")}`, actividadRealizada: values.actividadRealizada, fechaEjecucion: values.fechaEjecucion, tipoEvidencia: values.tipoEvidencia, storageKey, nombreArchivo: safeFileName(fileValue.name), mimeType: fileValue.type, tamanoBytes: fileValue.size, observaciones: values.observaciones || null });
      const consumed = await transaction.execute(sql`select consumir_token_evidencia() as consumed`);
      if (!(consumed.rows[0] as { consumed?: boolean } | undefined)?.consumed) throw new Error("El enlace ya fue utilizado");
    });
  } catch (error) {
    if (storageKey) await deleteEvidence(storageKey).catch(() => undefined);
    finish(path, "error", publicError(error), token);
  }
  redirect(`${path}/confirmacion`);
}

function safeFileName(value: string) { return value.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 255) || "evidencia"; }
function publicError(error: unknown) { if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información"; const allowed = new Set(["El enlace de evidencia no es válido", "Selecciona un archivo", "El archivo no puede superar 10 MB", "El archivo debe ser PDF, JPG, PNG o WebP", "El contenido del archivo no coincide con su formato", "El enlace venció, ya fue utilizado o el mantenimiento está cerrado", "No fue posible generar el código de evidencia", "El enlace ya fue utilizado", "La configuración S3 está incompleta", "El almacenamiento privado no está configurado"]); if (error instanceof Error && allowed.has(error.message)) return error.message; return "No fue posible registrar la evidencia. Intenta nuevamente"; }
