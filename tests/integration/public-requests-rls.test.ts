import "dotenv/config";

import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL es obligatoria");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const ids = {
  adminA: randomUUID(),
  tenantA: randomUUID(),
  tenantB: randomUUID(),
  requestA: randomUUID(),
  requestAPending: randomUUID(),
  requestB: randomUUID(),
  verificationA: randomUUID(),
  verificationB: randomUUID(),
};
const slugA = `public-a-${ids.tenantA}`;

async function beginPublic(client: PoolClient, slug: string) {
  await client.query("begin");
  await client.query(
    "select set_config('app.current_user_id', '', true), set_config('app.current_tenant_id', '', true), set_config('app.current_role', 'PUBLICO', true), set_config('app.current_public_slug', $1, true)",
    [slug],
  );
  await client.query("set local role app_runtime");
  const tenant = await client.query<{ id: string }>("select id from conjuntos where slug = $1", [slug]);
  if (!tenant.rows[0]) throw new Error("Tenant público no disponible");
  await client.query("select set_config('app.current_tenant_id', $1, true)", [tenant.rows[0].id]);
}

async function beginAdmin(client: PoolClient) {
  await client.query("begin");
  await client.query(
    "select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', 'ADMIN_CONJUNTO', true)",
    [ids.adminA, ids.tenantA],
  );
  await client.query("set local role app_runtime");
}

describe("flujo público de solicitudes", () => {
  beforeAll(async () => {
    await pool.query("insert into users (id, name, email) values ($1, 'Admin público', $2)", [ids.adminA, `${ids.adminA}@test.local`]);
    await pool.query("insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO')", [ids.adminA]);
    await pool.query(
      "insert into conjuntos (id, nombre, slug) values ($1, 'Público A', $2), ($3, 'Público B', $4)",
      [ids.tenantA, slugA, ids.tenantB, `public-b-${ids.tenantB}`],
    );
    await pool.query("insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2)", [ids.adminA, ids.tenantA]);
    await pool.query(
      `insert into solicitudes
        (id, conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo, correo_verificado_at)
       values
        ($1, $2, 'SOL-PUBLIC-A', 'NUEVA', 'PROPIETARIO', 'PENDIENTE_VERIFICACION', 'A', 'a@test.local', null),
        ($3, $2, 'SOL-PENDING-A', 'NUEVA', 'PROPIETARIO', 'PENDIENTE', 'A2', 'a2@test.local', now()),
        ($4, $5, 'SOL-PUBLIC-B', 'NUEVA', 'PROPIETARIO', 'PENDIENTE_VERIFICACION', 'B', 'b@test.local', null)`,
      [ids.requestA, ids.tenantA, ids.requestAPending, ids.requestB, ids.tenantB],
    );
    await pool.query(
      `insert into solicitud_verificaciones
        (id, conjunto_id, solicitud_id, codigo_hash, expira_at)
       values ($1, $2, $3, repeat('a', 64), now() + interval '10 minutes'),
              ($4, $5, $6, repeat('b', 64), now() + interval '10 minutes')`,
      [ids.verificationA, ids.tenantA, ids.requestA, ids.verificationB, ids.tenantB, ids.requestB],
    );
  });

  afterAll(async () => {
    await pool.query("delete from auditoria where solicitud_id = any($1::uuid[])", [[ids.requestA, ids.requestAPending, ids.requestB]]);
    await pool.query("delete from solicitud_verificaciones where id = any($1::uuid[])", [[ids.verificationA, ids.verificationB]]);
    await pool.query("delete from solicitudes where id = any($1::uuid[])", [[ids.requestA, ids.requestAPending, ids.requestB]]);
    await pool.query("delete from solicitud_contadores where conjunto_id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from usuario_conjuntos where user_id = $1", [ids.adminA]);
    await pool.query("delete from perfiles where user_id = $1", [ids.adminA]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = $1", [ids.adminA]);
    await pool.end();
  });

  it("resuelve únicamente el conjunto activo indicado por el enlace", async () => {
    const client = await pool.connect();
    try {
      await beginPublic(client, slugA);
      const result = await client.query<{ id: string }>("select id from conjuntos");
      expect(result.rows).toEqual([{ id: ids.tenantA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("solo expone al flujo público su solicitud pendiente de verificación", async () => {
    const client = await pool.connect();
    try {
      await beginPublic(client, slugA);
      const result = await client.query<{ id: string }>("select id from solicitudes where id = any($1::uuid[])", [[ids.requestA, ids.requestAPending, ids.requestB]]);
      expect(result.rows).toEqual([{ id: ids.requestA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("permite crear únicamente solicitudes sin verificar del conjunto público", async () => {
    const client = await pool.connect();
    try {
      await beginPublic(client, slugA);
      const inserted = await client.query(
        `insert into solicitudes
          (conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo)
         values ($1, 'SOL-PUBLIC-NEW', 'NUEVA', 'PROPIETARIO', 'PENDIENTE_VERIFICACION', 'Nueva', 'nueva@test.local')`,
        [ids.tenantA],
      );
      expect(inserted.rowCount).toBe(1);
      await expect(
        client.query(
          `insert into solicitudes
            (conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo, correo_verificado_at)
           values ($1, 'SOL-PUBLIC-ILLEGAL', 'NUEVA', 'PROPIETARIO', 'PENDIENTE', 'Ilegal', 'ilegal@test.local', now())`,
          [ids.tenantA],
        ),
      ).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("permite confirmar y completar únicamente la solicitud pública autorizada", async () => {
    const client = await pool.connect();
    try {
      await beginPublic(client, slugA);
      await client.query("select set_config('app.current_request_id', $1, true)", [ids.requestA]);
      const updated = await client.query(
        "update solicitudes set estado = 'PENDIENTE', correo_verificado_at = now() where id = $1",
        [ids.requestA],
      );
      expect(updated.rowCount).toBe(1);
      const completed = await client.query(
        "update solicitudes set detalle = 'Actualización completada' where id = $1",
        [ids.requestA],
      );
      expect(completed.rowCount).toBe(1);
      const inaccessible = await client.query(
        "update solicitudes set detalle = 'Ilegal' where id = $1",
        [ids.requestAPending],
      );
      expect(inaccessible.rowCount).toBe(0);
      await client.query("rollback");
    } finally {
      await client.query("rollback").catch(() => undefined);
      client.release();
    }
  });

  it("mantiene los códigos de verificación ocultos para el administrador", async () => {
    const client = await pool.connect();
    try {
      await beginAdmin(client);
      const result = await client.query("select id from solicitud_verificaciones");
      expect(result.rows).toEqual([]);
      await client.query("rollback");
    } finally {
      await client.query("rollback").catch(() => undefined);
      client.release();
    }
  });
});
