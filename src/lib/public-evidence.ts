import { sql } from "drizzle-orm";

import { withPublicContext } from "@/db/public-context";
import { evidenceTokenHash } from "@/lib/evidence-token";

export type PublicEvidenceTarget = {
  ejecucion_id: string;
  conjunto_id: string;
  conjunto_nombre: string;
  plan_codigo: string;
  elemento_servicio: string;
  actividad: string;
  proveedor_nombre: string;
  fecha_programada: string;
};

export async function getPublicEvidenceTarget(slug: string, token: string) {
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) return null;
  return withPublicContext(slug, async (transaction) => {
    const result = await transaction.execute(sql`select * from validar_token_evidencia(${evidenceTokenHash(token)}::varchar)`);
    return (result.rows[0] as PublicEvidenceTarget | undefined) ?? null;
  });
}
