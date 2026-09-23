import { sql } from "drizzle-orm";

import { withPublicContext } from "@/db/public-context";
import { readEvidenceAccess } from "@/lib/evidence-access";
import { evidenceTokenHash } from "@/lib/evidence-token";

export type PublicEvidenceTarget = {
  ejecucion_id: string;
  conjunto_id: string;
  conjunto_nombre: string;
  proveedor_id: string;
  plan_codigo: string;
  elemento_servicio: string;
  ubicacion: string | null;
  actividad: string;
  proveedor_nombre: string;
  fecha_programada: string;
  estado: "PENDIENTE" | "EN_CURSO" | "VENCIDA";
};

export async function getPublicEvidenceTarget(slug: string, token: string) {
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) return null;
  return withPublicContext(slug, async (transaction) => {
    const result = await transaction.execute(sql`select * from validar_token_evidencia(${evidenceTokenHash(token)}::varchar)`);
    return (result.rows[0] as PublicEvidenceTarget | undefined) ?? null;
  });
}

export async function getPublicEvidenceOptions(slug: string, access: string) {
  const payload = readEvidenceAccess(access, slug);
  if (!payload) return null;
  const options = await withPublicContext(slug, async (transaction) => {
    const result = await transaction.execute(sql`select * from listar_ejecuciones_evidencia_publica(${payload.providerId}::uuid)`);
    return result.rows as unknown as PublicEvidenceTarget[];
  });
  return { providerId: payload.providerId, options };
}
