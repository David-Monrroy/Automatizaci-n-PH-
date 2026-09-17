import "dotenv/config";

import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL es obligatoria");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const ids = {
  adminA: randomUUID(), adminB: randomUUID(), superadmin: randomUUID(),
  tenantA: randomUUID(), tenantB: randomUUID(),
  ownerA: randomUUID(), ownerAOther: randomUUID(), ownerB: randomUUID(),
  unitA: randomUUID(), unitA2: randomUUID(), unitAOther: randomUUID(), unitB: randomUUID(),
  employeeA: randomUUID(), employeeB: randomUUID(), authorizationA: randomUUID(), authorizationB: randomUUID(),
  requestA: randomUUID(),
};

async function beginAs(client: PoolClient, role: "ADMIN_CONJUNTO" | "SUPERADMIN", userId: string, tenantId = "") {
  await client.query("begin");
  await client.query("select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', $3, true)", [userId, tenantId, role]);
  await client.query("set local role app_runtime");
}

async function beginPublic(client: PoolClient, tenantId: string, requestId: string) {
  await client.query("begin");
  await client.query("select set_config('app.current_user_id', '', true), set_config('app.current_tenant_id', $1, true), set_config('app.current_role', 'PUBLICO', true), set_config('app.current_request_id', $2, true)", [tenantId, requestId]);
  await client.query("set local role app_runtime");
}

describe("aislamiento de empleados autorizados", () => {
  beforeAll(async () => {
    await pool.query("insert into users (id, name, email) values ($1, 'Admin empleados A', $2), ($3, 'Admin empleados B', $4), ($5, 'Super empleados', $6)", [ids.adminA, `${ids.adminA}@test.local`, ids.adminB, `${ids.adminB}@test.local`, ids.superadmin, `${ids.superadmin}@test.local`]);
    await pool.query("insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO'), ($3, 'SUPERADMIN')", [ids.adminA, ids.adminB, ids.superadmin]);
    await pool.query("insert into conjuntos (id, nombre, slug) values ($1, 'Empleados A', $2), ($3, 'Empleados B', $4)", [ids.tenantA, `employees-a-${ids.tenantA}`, ids.tenantB, `employees-b-${ids.tenantB}`]);
    await pool.query("insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2), ($3, $4)", [ids.adminA, ids.tenantA, ids.adminB, ids.tenantB]);
    await pool.query("insert into unidades (id, conjunto_id, codigo) values ($1, $2, 'A-101'), ($3, $2, 'A-102'), ($4, $2, 'A-OTRA'), ($5, $6, 'B-201')", [ids.unitA, ids.tenantA, ids.unitA2, ids.unitAOther, ids.unitB, ids.tenantB]);
    await pool.query("insert into propietarios (id, conjunto_id, tipo_documento, numero_documento, nombre, correo) values ($1, $2, 'CC', 'OWNER-A', 'Owner A', 'owner-a@test.local'), ($3, $2, 'CC', 'OWNER-A-OTHER', 'Owner A Other', 'owner-a-other@test.local'), ($4, $5, 'CC', 'OWNER-B', 'Owner B', 'owner-b@test.local')", [ids.ownerA, ids.tenantA, ids.ownerAOther, ids.ownerB, ids.tenantB]);
    await pool.query("insert into propietario_unidades (propietario_id, unidad_id, conjunto_id) values ($1, $2, $3), ($1, $4, $3), ($5, $6, $3), ($7, $8, $9)", [ids.ownerA, ids.unitA, ids.tenantA, ids.unitA2, ids.ownerAOther, ids.unitAOther, ids.ownerB, ids.unitB, ids.tenantB]);
    await pool.query("insert into empleados_autorizados (id, conjunto_id, codigo, tipo_documento, numero_documento, nombre) values ($1, $2, 'EMP-000001', 'CC', 'EMP-A', 'Employee A'), ($3, $4, 'EMP-000001', 'CC', 'EMP-B', 'Employee B')", [ids.employeeA, ids.tenantA, ids.employeeB, ids.tenantB]);
    await pool.query("insert into empleado_autorizaciones (id, conjunto_id, empleado_id, propietario_id, unidad_id, labor, dias_autorizados, hora_inicio, hora_fin, fecha_inicio, fecha_fin) values ($1, $2, $3, $4, $5, 'Labor A', '[\"LUNES\"]', '08:00', '17:00', current_date, current_date + 30), ($6, $7, $8, $9, $10, 'Labor B', '[\"MARTES\"]', '08:00', '17:00', current_date, current_date + 30)", [ids.authorizationA, ids.tenantA, ids.employeeA, ids.ownerA, ids.unitA, ids.authorizationB, ids.tenantB, ids.employeeB, ids.ownerB, ids.unitB]);
    await pool.query("insert into solicitudes (id, conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo, registro_objetivo_id, correo_verificado_at) values ($1, $2, 'SOL-EMP-1', 'ACTUALIZACION', 'EMPLEADO_AUTORIZADO', 'PENDIENTE_VERIFICACION', 'Owner A', 'owner-a@test.local', $3, now())", [ids.requestA, ids.tenantA, ids.ownerA]);
  });

  afterAll(async () => {
    await pool.query("delete from solicitudes where id = $1", [ids.requestA]);
    await pool.query("delete from empleado_autorizaciones where id = any($1::uuid[])", [[ids.authorizationA, ids.authorizationB]]);
    await pool.query("delete from empleados_autorizados where id = any($1::uuid[])", [[ids.employeeA, ids.employeeB]]);
    await pool.query("delete from empleado_contadores where conjunto_id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from propietario_unidades where propietario_id = any($1::uuid[])", [[ids.ownerA, ids.ownerAOther, ids.ownerB]]);
    await pool.query("delete from propietarios where id = any($1::uuid[])", [[ids.ownerA, ids.ownerAOther, ids.ownerB]]);
    await pool.query("delete from unidades where id = any($1::uuid[])", [[ids.unitA, ids.unitA2, ids.unitAOther, ids.unitB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.end();
  });

  it("solo muestra autorizaciones del conjunto autenticado", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); const result = await client.query<{ id: string }>("select id from empleado_autorizaciones where id = any($1::uuid[])", [[ids.authorizationA, ids.authorizationB]]); expect(result.rows).toEqual([{ id: ids.authorizationA }]); await client.query("rollback"); } finally { client.release(); }
  });

  it("rechaza crear empleados en otro conjunto", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("insert into empleados_autorizados (conjunto_id, codigo, tipo_documento, numero_documento, nombre) values ($1, 'EMP-ILEGAL', 'CC', 'ILEGAL', 'Ilegal')", [ids.tenantB])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); }
  });

  it("impide relacionar propietario y apartamento de conjuntos diferentes", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("insert into empleado_autorizaciones (conjunto_id, empleado_id, propietario_id, unidad_id, labor, dias_autorizados, hora_inicio, hora_fin, fecha_inicio, fecha_fin) values ($1, $2, $3, $4, 'Ilegal', '[\"LUNES\"]', '08:00', '17:00', current_date, current_date + 1)", [ids.tenantA, ids.employeeA, ids.ownerA, ids.unitB])).rejects.toMatchObject({ code: "23503" }); await client.query("rollback"); } finally { client.release(); }
  });

  it("el público verificado solo consulta autorizaciones del propietario de su solicitud", async () => {
    const client = await pool.connect();
    try { await beginPublic(client, ids.tenantA, ids.requestA); const authorizations = await client.query<{ id: string }>("select id from empleado_autorizaciones"); const employees = await client.query<{ id: string }>("select id from empleados_autorizados"); expect(authorizations.rows).toEqual([{ id: ids.authorizationA }]); expect(employees.rows).toEqual([{ id: ids.employeeA }]); await client.query("rollback"); } finally { client.release(); }
  });

  it("muestra al público todos los apartamentos del propietario verificado y ninguno ajeno", async () => {
    const client = await pool.connect();
    try {
      await beginPublic(client, ids.tenantA, ids.requestA);
      const result = await client.query<{ id: string }>("select id from unidades order by codigo");
      expect(result.rows.map((row) => row.id).sort()).toEqual([ids.unitA, ids.unitA2].sort());
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("permite enviar únicamente la solicitud de empleado verificada en contexto", async () => {
    const client = await pool.connect();
    try {
      await beginPublic(client, ids.tenantA, ids.requestA);
      const result = await client.query(
        "update solicitudes set estado = 'PENDIENTE', enviada_at = now(), updated_at = now() where id = $1",
        [ids.requestA],
      );
      expect(result.rowCount).toBe(1);
      await client.query("rollback");
    } finally {
      client.release();
    }
  });

  it("permite al superadministrador consultar empleados globalmente", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "SUPERADMIN", ids.superadmin); const result = await client.query<{ id: string }>("select id from empleados_autorizados where id = any($1::uuid[])", [[ids.employeeA, ids.employeeB]]); expect(result.rows.map((row) => row.id).sort()).toEqual([ids.employeeA, ids.employeeB].sort()); await client.query("rollback"); } finally { client.release(); }
  });

  it("impide eliminar físicamente autorizaciones", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("delete from empleado_autorizaciones where id = $1", [ids.authorizationA])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); }
  });
});
