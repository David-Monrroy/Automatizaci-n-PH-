import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Actor } from "@/lib/authorization";

export type AppTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function withActorContext<T>(
  actor: Actor,
  operation: (transaction: AppTransaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (transaction) => {
    await transaction.execute(sql`
      select
        set_config('app.current_user_id', ${actor.userId}, true),
        set_config('app.current_tenant_id', ${actor.conjuntoId ?? ""}, true),
        set_config('app.current_role', ${actor.role}, true)
    `);
    await transaction.execute(sql.raw("set local role app_runtime"));

    return operation(transaction);
  });
}

export async function withSystemContext<T>(
  operation: (transaction: AppTransaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (transaction) => {
    await transaction.execute(sql`
      select
        set_config('app.current_user_id', '', true),
        set_config('app.current_tenant_id', '', true),
        set_config('app.current_role', 'SISTEMA', true)
    `);
    await transaction.execute(sql.raw("set local role app_runtime"));
    return operation(transaction);
  });
}
