import "dotenv/config";

import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL es obligatoria para las pruebas RLS");
}

const pool = new Pool({ connectionString: databaseUrl });
const ids = {
  userA: randomUUID(),
  userB: randomUUID(),
  tenantA: randomUUID(),
  tenantB: randomUUID(),
  unitA: randomUUID(),
  unitB: randomUUID(),
};

async function beginAsAdmin(client: PoolClient, userId: string, tenantId: string) {
  await client.query("begin");
  await client.query(
    "select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', 'ADMIN_CONJUNTO', true)",
    [userId, tenantId],
  );
  await client.query("set local role app_runtime");
}

describe("Row Level Security por conjunto", () => {
  beforeAll(async () => {
    await pool.query(
      "insert into users (id, name, email) values ($1, 'Prueba A', $2), ($3, 'Prueba B', $4)",
      [ids.userA, `a-${ids.userA}@test.local`, ids.userB, `b-${ids.userB}@test.local`],
    );
    await pool.query(
      "insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO')",
      [ids.userA, ids.userB],
    );
    await pool.query(
      "insert into conjuntos (id, nombre, slug) values ($1, 'Tenant prueba A', $2), ($3, 'Tenant prueba B', $4)",
      [ids.tenantA, `tenant-a-${ids.tenantA}`, ids.tenantB, `tenant-b-${ids.tenantB}`],
    );
    await pool.query(
      "insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2), ($3, $4)",
      [ids.userA, ids.tenantA, ids.userB, ids.tenantB],
    );
    await pool.query(
      "insert into unidades (id, conjunto_id, codigo) values ($1, $2, 'A-1'), ($3, $4, 'B-1')",
      [ids.unitA, ids.tenantA, ids.unitB, ids.tenantB],
    );
  });

  afterAll(async () => {
    await pool.query("delete from unidades where id = any($1::uuid[])", [[ids.unitA, ids.unitB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [
      [ids.userA, ids.userB],
    ]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [
      [ids.userA, ids.userB],
    ]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [
      [ids.tenantA, ids.tenantB],
    ]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.userA, ids.userB]]);
    await pool.end();
  });

  it("solo devuelve las unidades del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAsAdmin(client, ids.userA, ids.tenantA);
      const result = await client.query<{ id: string }>(
        "select id from unidades where id = any($1::uuid[]) order by id",
        [[ids.unitA, ids.unitB]],
      );
      expect(result.rows).toEqual([{ id: ids.unitA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("rechaza insertar una unidad para otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAsAdmin(client, ids.userA, ids.tenantA);
      await expect(
        client.query("insert into unidades (conjunto_id, codigo) values ($1, 'ILEGAL')", [
          ids.tenantB,
        ]),
      ).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("no permite actualizar filas de otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAsAdmin(client, ids.userA, ids.tenantA);
      const result = await client.query("update unidades set codigo = 'ALTERADO' where id = $1", [
        ids.unitB,
      ]);
      expect(result.rowCount).toBe(0);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide la eliminación física incluso dentro del propio conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAsAdmin(client, ids.userA, ids.tenantA);
      await expect(client.query("delete from unidades where id = $1", [ids.unitA])).rejects.toMatchObject({
        code: "42501",
      });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });
});
