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
  requestA: randomUUID(),
  requestB: randomUUID(),
};

async function beginAs(client: PoolClient, role: "ADMIN_CONJUNTO" | "SUPERADMIN", userId: string, tenantId = "") {
  await client.query("begin");
  await client.query(
    "select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', $3, true)",
    [userId, tenantId, role],
  );
  await client.query("set local role app_runtime");
}

describe("aislamiento de solicitudes", () => {
  beforeAll(async () => {
    await pool.query(
      "insert into users (id, name, email) values ($1, 'Solicitudes A', $2), ($3, 'Solicitudes B', $4), ($5, 'Super solicitudes', $6)",
      [ids.adminA, `${ids.adminA}@test.local`, ids.adminB, `${ids.adminB}@test.local`, ids.superadmin, `${ids.superadmin}@test.local`],
    );
    await pool.query(
      "insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO'), ($3, 'SUPERADMIN')",
      [ids.adminA, ids.adminB, ids.superadmin],
    );
    await pool.query(
      "insert into conjuntos (id, nombre, slug) values ($1, 'Solicitudes A', $2), ($3, 'Solicitudes B', $4)",
      [ids.tenantA, `requests-a-${ids.tenantA}`, ids.tenantB, `requests-b-${ids.tenantB}`],
    );
    await pool.query(
      "insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2), ($3, $4)",
      [ids.adminA, ids.tenantA, ids.adminB, ids.tenantB],
    );
    await pool.query(
      `insert into solicitudes
        (id, conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo)
       values
        ($1, $2, 'SOL-TEST-A', 'NUEVA', 'PROPIETARIO', 'PENDIENTE', 'Persona A', 'a@test.local'),
        ($3, $4, 'SOL-TEST-B', 'ACTUALIZACION', 'PROPIETARIO', 'PENDIENTE', 'Persona B', 'b@test.local')`,
      [ids.requestA, ids.tenantA, ids.requestB, ids.tenantB],
    );
  });

  afterAll(async () => {
    await pool.query("delete from solicitudes where id = any($1::uuid[])", [[ids.requestA, ids.requestB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.end();
  });

  it("solo muestra solicitudes del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      const result = await client.query<{ id: string }>("select id from solicitudes where id = any($1::uuid[])", [[ids.requestA, ids.requestB]]);
      expect(result.rows).toEqual([{ id: ids.requestA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("permite crear solicitudes dentro del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      const result = await client.query<{ id: string }>(
        `insert into solicitudes
          (conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo)
         values ($1, 'SOL-PROPIA', 'NUEVA', 'PROPIETARIO', 'PENDIENTE', 'Propia', 'propia@test.local')
         returning id`,
        [ids.tenantA],
      );
      expect(result.rowCount).toBe(1);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("rechaza crear solicitudes para otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      await expect(
        client.query(
          `insert into solicitudes
            (conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo)
           values ($1, 'SOL-ILEGAL', 'NUEVA', 'PROPIETARIO', 'PENDIENTE', 'Ilegal', 'ilegal@test.local')`,
          [ids.tenantB],
        ),
      ).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("actualiza únicamente solicitudes del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      const own = await client.query("update solicitudes set detalle = 'Revisada' where id = $1", [ids.requestA]);
      const foreign = await client.query("update solicitudes set detalle = 'Ilegal' where id = $1", [ids.requestB]);
      expect(own.rowCount).toBe(1);
      expect(foreign.rowCount).toBe(0);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide la eliminación física de solicitudes", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA);
      await expect(client.query("delete from solicitudes where id = $1", [ids.requestA])).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("mantiene las solicitudes operativas fuera del panel superadministrador", async () => {
    const client = await pool.connect();
    try {
      await beginAs(client, "SUPERADMIN", ids.superadmin);
      const result = await client.query("select id from solicitudes where id = any($1::uuid[])", [[ids.requestA, ids.requestB]]);
      expect(result.rows).toEqual([]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });
});
