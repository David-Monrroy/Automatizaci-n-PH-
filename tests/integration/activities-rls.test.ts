import "dotenv/config";

import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL es obligatoria");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const ids = {
  adminA: randomUUID(),
  adminB: randomUUID(),
  tenantA: randomUUID(),
  tenantB: randomUUID(),
  activityA: randomUUID(),
  activityB: randomUUID(),
  requestA: randomUUID(),
  requestB: randomUUID(),
  notificationA: randomUUID(),
  notificationB: randomUUID(),
};

async function beginAdmin(client: PoolClient, userId: string, tenantId: string) {
  await client.query("begin");
  await client.query(
    "select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', 'ADMIN_CONJUNTO', true)",
    [userId, tenantId],
  );
  await client.query("set local role app_runtime");
}

describe("aislamiento de actividades y notificaciones de solicitudes", () => {
  beforeAll(async () => {
    await pool.query(
      "insert into users (id, name, email) values ($1, 'Admin actividad A', $2), ($3, 'Admin actividad B', $4)",
      [ids.adminA, `${ids.adminA}@test.local`, ids.adminB, `${ids.adminB}@test.local`],
    );
    await pool.query(
      "insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO')",
      [ids.adminA, ids.adminB],
    );
    await pool.query(
      "insert into conjuntos (id, nombre, slug) values ($1, 'Actividad A', $2), ($3, 'Actividad B', $4)",
      [ids.tenantA, `activity-a-${ids.tenantA}`, ids.tenantB, `activity-b-${ids.tenantB}`],
    );
    await pool.query(
      "insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2), ($3, $4)",
      [ids.adminA, ids.tenantA, ids.adminB, ids.tenantB],
    );
    await pool.query(
      "insert into actividades_informe (id, conjunto_id, codigo, fecha, categoria, titulo, descripcion, responsable, solicitante_nombre, solicitante_correo) values ($1, $2, 'ACT-000001', current_date, 'General', 'Actividad A', 'Descripcion A', 'Admin A', 'Persona A', 'a@test.local'), ($3, $4, 'ACT-000001', current_date, 'General', 'Actividad B', 'Descripcion B', 'Admin B', 'Persona B', 'b@test.local')",
      [ids.activityA, ids.tenantA, ids.activityB, ids.tenantB],
    );
    await pool.query(
      "insert into solicitudes (id, conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo, referencia, correo_verificado_at, enviada_at) values ($1, $2, 'SOL-ACT-A', 'NUEVA', 'ACTIVIDAD_INFORME', 'PENDIENTE', 'Persona A', 'a@test.local', 'Actividad A', now(), now()), ($3, $4, 'SOL-ACT-B', 'NUEVA', 'ACTIVIDAD_INFORME', 'PENDIENTE', 'Persona B', 'b@test.local', 'Actividad B', now(), now())",
      [ids.requestA, ids.tenantA, ids.requestB, ids.tenantB],
    );
    await pool.query(
      "insert into solicitud_notificaciones (id, conjunto_id, solicitud_id, tipo, destinatario) values ($1, $2, $3, 'APROBADA', 'a@test.local'), ($4, $5, $6, 'RECHAZADA', 'b@test.local')",
      [ids.notificationA, ids.tenantA, ids.requestA, ids.notificationB, ids.tenantB, ids.requestB],
    );
  });

  afterAll(async () => {
    await pool.query("delete from solicitud_notificaciones where id = any($1::uuid[])", [[ids.notificationA, ids.notificationB]]);
    await pool.query("delete from solicitudes where id = any($1::uuid[])", [[ids.requestA, ids.requestB]]);
    await pool.query("delete from actividades_informe where id = any($1::uuid[])", [[ids.activityA, ids.activityB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.end();
  });

  it("muestra solamente las actividades del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAdmin(client, ids.adminA, ids.tenantA);
      const result = await client.query<{ id: string }>("select id from actividades_informe where id = any($1::uuid[])", [[ids.activityA, ids.activityB]]);
      expect(result.rows).toEqual([{ id: ids.activityA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide crear una actividad en otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAdmin(client, ids.adminA, ids.tenantA);
      await expect(client.query(
        "insert into actividades_informe (conjunto_id, codigo, fecha, categoria, titulo, descripcion, responsable, solicitante_nombre, solicitante_correo) values ($1, 'ILEGAL', current_date, 'X', 'X', 'Descripcion', 'X', 'X', 'x@test.local')",
        [ids.tenantB],
      )).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide eliminar fisicamente una actividad", async () => {
    const client = await pool.connect();
    try {
      await beginAdmin(client, ids.adminA, ids.tenantA);
      await expect(client.query("delete from actividades_informe where id = $1", [ids.activityA])).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("muestra solamente notificaciones de solicitud del conjunto autenticado", async () => {
    const client = await pool.connect();
    try {
      await beginAdmin(client, ids.adminA, ids.tenantA);
      const result = await client.query<{ id: string }>("select id from solicitud_notificaciones where id = any($1::uuid[])", [[ids.notificationA, ids.notificationB]]);
      expect(result.rows).toEqual([{ id: ids.notificationA }]);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide crear notificaciones de solicitud en otro conjunto", async () => {
    const client = await pool.connect();
    try {
      await beginAdmin(client, ids.adminA, ids.tenantA);
      await expect(client.query(
        "insert into solicitud_notificaciones (conjunto_id, solicitud_id, tipo, destinatario) values ($1, $2, 'APROBADA', 'x@test.local')",
        [ids.tenantB, ids.requestB],
      )).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("impide eliminar fisicamente notificaciones de solicitud", async () => {
    const client = await pool.connect();
    try {
      await beginAdmin(client, ids.adminA, ids.tenantA);
      await expect(client.query("delete from solicitud_notificaciones where id = $1", [ids.notificationA])).rejects.toMatchObject({ code: "42501" });
      await client.query("rollback");
    } finally {
      client.release();
    }
  });
});
