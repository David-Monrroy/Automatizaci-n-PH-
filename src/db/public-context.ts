import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { conjuntos } from "@/db/schema";
import type { AppTransaction } from "@/db/context";

export type PublicTenant = {
  id: string;
  nombre: string;
  slug: string;
  correoAdministracion: string | null;
};

export class PublicTenantNotFoundError extends Error {
  constructor() {
    super("El conjunto no está disponible");
    this.name = "PublicTenantNotFoundError";
  }
}

export async function withPublicContext<T>(
  slug: string,
  operation: (transaction: AppTransaction, tenant: PublicTenant) => Promise<T>,
) {
  return db.transaction(async (transaction) => {
    await transaction.execute(sql`
      select
        set_config('app.current_user_id', '', true),
        set_config('app.current_tenant_id', '', true),
        set_config('app.current_role', 'PUBLICO', true),
        set_config('app.current_public_slug', ${slug}, true),
        set_config('app.current_request_id', '', true)
    `);
    await transaction.execute(sql.raw("set local role app_runtime"));

    const [tenant] = await transaction
      .select({
        id: conjuntos.id,
        nombre: conjuntos.nombre,
        slug: conjuntos.slug,
        correoAdministracion: conjuntos.correoAdministracion,
      })
      .from(conjuntos)
      .where(eq(conjuntos.slug, slug))
      .limit(1);
    if (!tenant) throw new PublicTenantNotFoundError();

    await transaction.execute(sql`select set_config('app.current_tenant_id', ${tenant.id}, true)`);
    return operation(transaction, tenant);
  });
}

export async function getPublicTenant(slug: string) {
  return withPublicContext(slug, async (_transaction, tenant) => tenant);
}
