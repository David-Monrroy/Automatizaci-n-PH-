import "dotenv/config";

import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL es obligatoria");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const ids = {
  adminA: randomUUID(),
  adminB: randomUUID(),
  superadmin: randomUUID(),
  tenantA: randomUUID(),
  tenantB: randomUUID(),
  unitA: randomUUID(),
  unitB: randomUUID(),
  ownerA: randomUUID(),
  ownerB: randomUUID(),
};

async function beginAs(client: PoolClient, role: "ADMIN_CONJUNTO" | "SUPERADMIN", userId: string, tenantId = "") {
  await client.query("begin");
  await client.query(
    "select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', $3, true)",
    [userId, tenantId, role],
  );
  await client.query("set local role app_runtime");
}

describe("aislamiento de propietarios y relaciones", () => {
  beforeAll(async () => {
    await pool.query(
      "insert into users (id, name, email) values ($1, 'Admin A', $2), ($3, 'Admin B', $4), ($5, 'Super', $6)",
      [ids.adminA, `${ids.adminA}@test.local`, ids.adminB, `${ids.adminB}@test.local`, ids.superadmin, `${ids.superadmin}@test.local`],
    );
    await pool.query(
      "insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO'), ($3, 'SUPERADMIN')",
      [ids.adminA, ids.adminB, ids.superadmin],
    );
    await pool.query(
      "insert into conjuntos (id, nombre, slug) values ($1, 'Propietarios A', $2), ($3, 'Propietarios B', $4)",
      [ids.tenantA, `owners-a-${ids.tenantA}`, ids.tenantB, `owners-b-${ids.tenantB}`],
    );
    await pool.query(
      "insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2), ($3, $4)",
      [ids.adminA, ids.tenantA, ids.adminB, ids.tenantB],
    );
    await pool.query(
      "insert into unidades (id, conjunto_id, codigo) values ($1, $2, 'A-1'), ($3, $4, 'B-1')",
      [ids.unitA, ids.tenantA, ids.unitB, ids.tenantB],
    );
    await pool.query(
      "insert into propietarios (id, conjunto_id, tipo_documento, numero_documento, nombre) values ($1, $2, 'CC', 'A-1', 'Owner A'), ($3, $4, 'CC', 'B-1', 'Owner B')",
      [ids.ownerA, ids.tenantA, ids.ownerB, ids.tenantB],
    );
  });

  afterAll(async () => {
    await pool.query("delete from propietario_unidades where propietario_id = any($1::uuid[])", [[ids.ownerA, ids.ownerB]]);
    await pool.query("delete from vehiculos where propietario_id = any($1::uuid[])", [[ids.ownerA, ids.ownerB]]);
    await pool.query("delete from mascotas where propietario_id = any($1::uuid[])", [[ids.ownerA, ids.ownerB]]);
    await pool.query("delete from propietarios where id = any($1::uuid[])", [[ids.ownerA, ids.ownerB]]);
    await pool.query("delete from unidades where id = any($1::uuid[])", [[ids.unitA, ids.unitB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.end();
  });

  it("solo muestra propietarios del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      const result = await client.query<{ id: string }>("select id from propietarios where id = any($1::uuid[])", [[ids.ownerA, ids.ownerB]]);
      expect(result.rows).toEqual([{ id: ids.ownerA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("rechaza insertar un propietario en otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      await expect(
        client.query("insert into propietarios (conjunto_id, tipo_documento, numero_documento, nombre) values ($1, 'CC', 'ILEGAL', 'Ilegal')", [ids.tenantB]),
      ).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("rechaza vincular registros de conjuntos diferentes", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      await expect(
        client.query("insert into propietario_unidades (propietario_id, unidad_id, conjunto_id) values ($1, $2, $3)", [ids.ownerA, ids.unitB, ids.tenantA]),
      ).rejects.toMatchObject({ code: "23503" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("permite al superadministrador consultar propietarios globalmente", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "SUPERADMIN", ids.superadmin);
      const result = await client.query<{ id: string }>("select id from propietarios where id = any($1::uuid[])", [[ids.ownerA, ids.ownerB]]);
      expect(result.rows.map((row) => row.id).sort()).toEqual([ids.ownerA, ids.ownerB].sort());
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide eliminar físicamente propietarios", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      await expect(client.query("delete from propietarios where id = $1", [ids.ownerA])).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });
});
