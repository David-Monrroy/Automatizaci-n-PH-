"use server";

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";

import { withPublicContext } from "@/db/public-context";
import type { AppTransaction } from "@/db/context";
import { evidenciaArchivos, evidenciaContadores, evidenciasMantenimiento } from "@/db/schema";
import { createEvidenceAccess, readEvidenceAccess } from "@/lib/evidence-access";
import { validateEvidenceBytes, validateEvidenceFile } from "@/lib/evidence-file";
import { deleteEvidence, storeEvidence } from "@/lib/evidence-storage";
import { evidenceTokenHash } from "@/lib/evidence-token";
import { publicEvidenceSchema } from "@/lib/maintenance";
import { providerDocumentTypes } from "@/lib/providers";
import type { PublicEvidenceTarget } from "@/lib/public-evidence";

type EvidenceFileCategory = "ANTES" | "DESPUES" | "SOPORTE";
type ProviderLookup = { proveedor_id: string; proveedor_nombre: string };
type PreparedFile = { id: string; category: EvidenceFileCategory; file: File; storageKey: string; bytes: Uint8Array };
type EvidenceSource = { kind: "token"; token: string } | { kind: "provider"; providerId: string; executionId: string };

const identifySchema = z.object({
  tipoDocumento: z.enum(providerDocumentTypes),
  numeroDocumento: z.string().trim().min(3, "Escribe el documento o NIT del proveedor").max(40),
});
const MAX_FILES = 8;
const MAX_TOTAL_BYTES = 25 * 1024 * 1024;

function field(data: FormData, name: string) { return String(data.get(name) ?? ""); }
function optional(value: string) { return value || null; }
function basePath(slug: string) { return `/c/${slug}/evidencias`; }
function finish(path: string, type: "success" | "error", message: string, retained: Record<string, string> = {}): never {
  redirect(`${path}?${new URLSearchParams({ ...retained, type, message }).toString()}`);
}

export async function identifyEvidenceProviderAction(slug: string, formData: FormData): Promise<void> {
  const path = basePath(slug);
  let providerId = "";
  try {
    const values = identifySchema.parse({ tipoDocumento: field(formData, "tipoDocumento"), numeroDocumento: field(formData, "numeroDocumento") });
    const provider = await withPublicContext(slug, async (transaction) => {
      const result = await transaction.execute(sql`select * from buscar_proveedor_evidencias_publicas(${values.tipoDocumento}::document_type, ${values.numeroDocumento.toUpperCase()}::varchar)`);
      return result.rows[0] as ProviderLookup | undefined;
    });
    if (!provider) throw new Error("No encontramos mantenimientos abiertos para esos datos");
    providerId = provider.proveedor_id;
  } catch (error) {
    finish(path, "error", publicError(error));
  }
  redirect(`${path}?${new URLSearchParams({ acceso: createEvidenceAccess(providerId, slug) }).toString()}`);
}

export async function submitEvidenceAction(slug: string, formData: FormData): Promise<void> {
  const path = basePath(slug);
  const token = field(formData, "token");
  const access = field(formData, "acceso");
  const executionId = field(formData, "ejecucionId");
  const retained: Record<string, string> = token ? { token } : access ? { acceso: access } : {};
  const storedKeys: string[] = [];

  try {
    const values = publicEvidenceSchema.parse({
      actividadRealizada: field(formData, "actividadRealizada"), fechaEjecucion: field(formData, "fechaEjecucion"),
      tecnicoNombre: field(formData, "tecnicoNombre"), tecnicoDocumento: field(formData, "tecnicoDocumento"),
      horaInicio: field(formData, "horaInicio"), horaFin: field(formData, "horaFin"), resultado: field(formData, "resultado"),
      hallazgos: field(formData, "hallazgos"), materiales: field(formData, "materiales"),
      recomendaciones: field(formData, "recomendaciones"), observaciones: field(formData, "observaciones"),
    });
    const source = evidenceSource(slug, token, access, executionId);
    const target = await authorizeTarget(slug, source);
    if (!target) throw new Error("El mantenimiento ya no está disponible para recibir evidencia");

    const files = collectFiles(formData);
    const evidenceId = randomUUID();
    const prepared: PreparedFile[] = [];
    for (const item of files) {
      const bytes = new Uint8Array(await item.file.arrayBuffer());
      validateEvidenceBytes(bytes, item.file.type);
      prepared.push({ id: randomUUID(), category: item.category, file: item.file, bytes, storageKey: `${target.conjunto_id}/${target.ejecucion_id}/${evidenceId}/${randomUUID()}.${extensionFor(item.file.type)}` });
    }
    for (const item of prepared) {
      await storeEvidence(item.storageKey, item.bytes, item.file.type);
      storedKeys.push(item.storageKey);
    }

    await withPublicContext(slug, async (transaction, tenant) => {
      const current = await authorizeTargetInTransaction(transaction, source);
      if (!current || current.ejecucion_id !== target.ejecucion_id) throw new Error("El mantenimiento ya no está disponible para recibir evidencia");
      const [counter] = await transaction.insert(evidenciaContadores).values({ conjuntoId: tenant.id, ultimoValor: 1 }).onConflictDoUpdate({ target: evidenciaContadores.conjuntoId, set: { ultimoValor: sql`${evidenciaContadores.ultimoValor} + 1`, updatedAt: new Date() } }).returning({ value: evidenciaContadores.ultimoValor });
      if (!counter) throw new Error("No fue posible generar el código de evidencia");
      const primary = prepared[0];
      if (!primary) throw new Error("Adjunta al menos un archivo de evidencia");
      await transaction.insert(evidenciasMantenimiento).values({
        id: evidenceId, conjuntoId: tenant.id, ejecucionId: current.ejecucion_id,
        codigo: `EVID-${String(counter.value).padStart(6, "0")}`, actividadRealizada: values.actividadRealizada,
        fechaEjecucion: values.fechaEjecucion, tecnicoNombre: values.tecnicoNombre, tecnicoDocumento: optional(values.tecnicoDocumento),
        horaInicio: optional(values.horaInicio), horaFin: optional(values.horaFin), resultado: values.resultado,
        hallazgos: optional(values.hallazgos), materiales: optional(values.materiales), recomendaciones: optional(values.recomendaciones),
        tipoEvidencia: primary.file.type.startsWith("image/") ? "FOTOGRAFIA" : "INFORME", storageKey: primary.storageKey,
        nombreArchivo: safeFileName(primary.file.name), mimeType: primary.file.type, tamanoBytes: primary.file.size,
        observaciones: optional(values.observaciones),
      });
      await transaction.execute(sql`select set_config('app.current_evidence_id', ${evidenceId}, true)`);
      await transaction.insert(evidenciaArchivos).values(prepared.map((item) => ({
        id: item.id, conjuntoId: tenant.id, evidenciaId: evidenceId, categoria: item.category, storageKey: item.storageKey,
        nombreArchivo: safeFileName(item.file.name), mimeType: item.file.type, tamanoBytes: item.file.size,
      })));
      const marked = await transaction.execute(sql`select marcar_ejecucion_evidencia_pendiente() as marked`);
      if (!(marked.rows[0] as { marked?: boolean } | undefined)?.marked) throw new Error("No fue posible actualizar el mantenimiento");
      if (source.kind === "token") {
        const consumed = await transaction.execute(sql`select consumir_token_evidencia() as consumed`);
        if (!(consumed.rows[0] as { consumed?: boolean } | undefined)?.consumed) throw new Error("El enlace ya fue utilizado");
      }
      await transaction.execute(sql`select registrar_envio_evidencia_publica(${evidenceId}::uuid)`);
    });
  } catch (error) {
    await Promise.allSettled(storedKeys.map((key) => deleteEvidence(key)));
    finish(path, "error", publicError(error), retained);
  }
  redirect(`${path}/confirmacion`);
}

function evidenceSource(slug: string, token: string, access: string, executionId: string): EvidenceSource {
  if (token) {
    if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) throw new Error("El enlace de evidencia no es válido");
    return { kind: "token", token };
  }
  const payload = readEvidenceAccess(access, slug);
  if (!payload || !z.uuid().safeParse(executionId).success) throw new Error("Vuelve a identificar al proveedor y selecciona un mantenimiento");
  return { kind: "provider", providerId: payload.providerId, executionId };
}

async function authorizeTarget(slug: string, source: EvidenceSource) {
  return withPublicContext(slug, (transaction) => authorizeTargetInTransaction(transaction, source));
}

async function authorizeTargetInTransaction(transaction: AppTransaction, source: EvidenceSource) {
  const result = source.kind === "token"
    ? await transaction.execute(sql`select * from validar_token_evidencia(${evidenceTokenHash(source.token)}::varchar)`)
    : await transaction.execute(sql`select * from autorizar_ejecucion_evidencia_publica(${source.providerId}::uuid, ${source.executionId}::uuid)`);
  return result.rows[0] as PublicEvidenceTarget | undefined;
}

function collectFiles(formData: FormData) {
  const groups: Array<{ name: string; category: EvidenceFileCategory }> = [
    { name: "fotosAntes", category: "ANTES" }, { name: "fotosDespues", category: "DESPUES" }, { name: "soportes", category: "SOPORTE" },
  ];
  const result: Array<{ file: File; category: EvidenceFileCategory }> = [];
  for (const group of groups) for (const value of formData.getAll(group.name)) {
    if (value instanceof File && value.size > 0) { validateEvidenceFile(value); result.push({ file: value, category: group.category }); }
  }
  if (!result.length) throw new Error("Adjunta al menos un archivo de evidencia");
  if (result.length > MAX_FILES) throw new Error(`Puedes adjuntar máximo ${MAX_FILES} archivos`);
  if (result.reduce((total, item) => total + item.file.size, 0) > MAX_TOTAL_BYTES) throw new Error("Los archivos no pueden superar 25 MB en total");
  return result;
}

function extensionFor(mimeType: string) { return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" } as Record<string, string>)[mimeType] ?? "bin"; }
function safeFileName(value: string) { return value.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 255) || "evidencia"; }
function publicError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Revisa la información";
  const allowed = new Set([
    "Escribe el documento o NIT del proveedor", "No encontramos mantenimientos abiertos para esos datos", "El enlace de evidencia no es válido",
    "Vuelve a identificar al proveedor y selecciona un mantenimiento", "El mantenimiento ya no está disponible para recibir evidencia",
    "Adjunta al menos un archivo de evidencia", `Puedes adjuntar máximo ${MAX_FILES} archivos`, "Los archivos no pueden superar 25 MB en total",
    "El archivo no puede superar 10 MB", "El archivo debe ser PDF, JPG, PNG o WebP", "El contenido del archivo no coincide con su formato",
    "No fue posible generar el código de evidencia", "No fue posible actualizar el mantenimiento", "El enlace ya fue utilizado",
    "La configuración S3 está incompleta", "El almacenamiento privado no está configurado",
  ]);
  if (error instanceof Error && allowed.has(error.message)) return error.message;
  return "No fue posible registrar la evidencia. Intenta nuevamente";
}
