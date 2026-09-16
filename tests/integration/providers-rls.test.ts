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
  providerA: randomUUID(),
  providerB: randomUUID(),
};

async function beginAs(client: PoolClient, role: "ADMIN_CONJUNTO" | "SUPERADMIN", userId: string, tenantId = "") {
  await client.query("begin");
  await client.query(
    "select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', $3, true)",
    [userId, tenantId, role],
  );
  await client.query("set local role app_runtime");
}

describe("aislamiento de proveedores", () => {
  beforeAll(async () => {
    await pool.query(
      "insert into users (id, name, email) values ($1, 'Admin proveedor A', $2), ($3, 'Admin proveedor B', $4), ($5, 'Super proveedor', $6)",
      [ids.adminA, `${ids.adminA}@test.local`, ids.adminB, `${ids.adminB}@test.local`, ids.superadmin, `${ids.superadmin}@test.local`],
    );
    await pool.query(
      "insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO'), ($3, 'SUPERADMIN')",
      [ids.adminA, ids.adminB, ids.superadmin],
    );
    await pool.query(
      "insert into conjuntos (id, nombre, slug) values ($1, 'Proveedores A', $2), ($3, 'Proveedores B', $4)",
      [ids.tenantA, `providers-a-${ids.tenantA}`, ids.tenantB, `providers-b-${ids.tenantB}`],
    );
    await pool.query(
      "insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2), ($3, $4)",
      [ids.adminA, ids.tenantA, ids.adminB, ids.tenantB],
    );
    await pool.query(
      "insert into proveedores (id, conjunto_id, codigo, nombre, servicio) values ($1, $2, 'PROV-000001', 'Proveedor A', 'Ascensores'), ($3, $4, 'PROV-000001', 'Proveedor B', 'Piscina')",
      [ids.providerA, ids.tenantA, ids.providerB, ids.tenantB],
    );
  });

  afterAll(async () => {
    await pool.query("delete from proveedores where id = any($1::uuid[])", [[ids.providerA, ids.providerB]]);
    await pool.query("delete from proveedor_contadores where conjunto_id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.end();
  });

  it("solo muestra proveedores del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      const result = await client.query<{ id: string }>("select id from proveedores where id = any($1::uuid[])", [[ids.providerA, ids.providerB]]);
      expect(result.rows).toEqual([{ id: ids.providerA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("rechaza insertar un proveedor en otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      await expect(
        client.query("insert into proveedores (conjunto_id, codigo, nombre, servicio) values ($1, 'PROV-ILEGAL', 'Ilegal', 'Ilegal')", [ids.tenantB]),
      ).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("no modifica proveedores de otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      const result = await client.query("update proveedores set nombre = 'Cambio ilegal' where id = $1", [ids.providerB]);
      expect(result.rowCount).toBe(0);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("genera consecutivos independientes dentro del conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      const first = await client.query<{ ultimo_valor: string }>(
        `insert into proveedor_contadores (conjunto_id, ultimo_valor)
         values ($1, 1)
         on conflict (conjunto_id) do update
         set ultimo_valor = proveedor_contadores.ultimo_valor + 1, updated_at = now()
         returning ultimo_valor`,
        [ids.tenantA],
      );
      const second = await client.query<{ ultimo_valor: string }>(
        `insert into proveedor_contadores (conjunto_id, ultimo_valor)
         values ($1, 1)
         on conflict (conjunto_id) do update
         set ultimo_valor = proveedor_contadores.ultimo_valor + 1, updated_at = now()
         returning ultimo_valor`,
        [ids.tenantA],
      );
      expect(Number(first.rows[0]?.ultimo_valor)).toBe(1);
      expect(Number(second.rows[0]?.ultimo_valor)).toBe(2);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("permite al superadministrador consultar proveedores globalmente", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "SUPERADMIN", ids.superadmin);
      const result = await client.query<{ id: string }>("select id from proveedores where id = any($1::uuid[])", [[ids.providerA, ids.providerB]]);
      expect(result.rows.map((row) => row.id).sort()).toEqual([ids.providerA, ids.providerB].sort());
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide eliminar físicamente proveedores", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      await expect(client.query("delete from proveedores where id = $1", [ids.providerA])).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });
});
