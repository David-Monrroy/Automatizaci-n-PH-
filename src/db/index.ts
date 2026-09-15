import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { env } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  authPool?: Pool;
  runtimePool?: Pool;
};

export const authPool =
  globalForDb.authPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: env.NODE_ENV === "production" ? 5 : 3,
  });

export const runtimePool =
  globalForDb.runtimePool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: env.NODE_ENV === "production" ? 10 : 5,
    options: "-c role=app_runtime",
  });

if (env.NODE_ENV !== "production") {
  globalForDb.authPool = authPool;
  globalForDb.runtimePool = runtimePool;
}

// Better Auth requiere acceso a sus propias tablas antes de conocer al usuario.
// No se debe usar authDb para consultar tablas operativas.
export const authDb = drizzle(authPool, { schema });

// Todas las consultas de negocio parten con el rol RLS restringido.
export const db = drizzle(runtimePool, { schema });
