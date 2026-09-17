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
  operatorA: randomUUID(), operatorAOther: randomUUID(), operatorB: randomUUID(),
  managementA: randomUUID(), managementAOther: randomUUID(), managementB: randomUUID(),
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

describe("aislamiento de operadores turísticos", () => {
  beforeAll(async () => {
    await pool.query("insert into users (id, name, email) values ($1, 'Admin operadores A', $2), ($3, 'Admin operadores B', $4), ($5, 'Super operadores', $6)", [ids.adminA, `${ids.adminA}@test.local`, ids.adminB, `${ids.adminB}@test.local`, ids.superadmin, `${ids.superadmin}@test.local`]);
    await pool.query("insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO'), ($3, 'SUPERADMIN')", [ids.adminA, ids.adminB, ids.superadmin]);
    await pool.query("insert into conjuntos (id, nombre, slug) values ($1, 'Operadores A', $2), ($3, 'Operadores B', $4)", [ids.tenantA, `operators-a-${ids.tenantA}`, ids.tenantB, `operators-b-${ids.tenantB}`]);
    await pool.query("insert into usuario_conjuntos (user_id, conjunto_id) values ($1, $2), ($3, $4)", [ids.adminA, ids.tenantA, ids.adminB, ids.tenantB]);
    await pool.query("insert into unidades (id, conjunto_id, codigo) values ($1, $2, 'A-101'), ($3, $2, 'A-102'), ($4, $2, 'A-OTRA'), ($5, $6, 'B-201')", [ids.unitA, ids.tenantA, ids.unitA2, ids.unitAOther, ids.unitB, ids.tenantB]);
    await pool.query("insert into propietarios (id, conjunto_id, tipo_documento, numero_documento, nombre, correo) values ($1, $2, 'CC', 'OWNER-OPT-A', 'Owner Operator A', 'owner-opt-a@test.local'), ($3, $2, 'CC', 'OWNER-OPT-OTHER', 'Owner Operator Other', 'owner-opt-other@test.local'), ($4, $5, 'CC', 'OWNER-OPT-B', 'Owner Operator B', 'owner-opt-b@test.local')", [ids.ownerA, ids.tenantA, ids.ownerAOther, ids.ownerB, ids.tenantB]);
    await pool.query("insert into propietario_unidades (propietario_id, unidad_id, conjunto_id) values ($1, $2, $3), ($1, $4, $3), ($5, $6, $3), ($7, $8, $9)", [ids.ownerA, ids.unitA, ids.tenantA, ids.unitA2, ids.ownerAOther, ids.unitAOther, ids.ownerB, ids.unitB, ids.tenantB]);
    await pool.query("insert into operadores_turisticos (id, conjunto_id, codigo, tipo_persona, tipo_documento, numero_documento, nombre) values ($1, $2, 'OPT-000001', 'NATURAL', 'CC', 'OPT-A', 'Operator A'), ($3, $2, 'OPT-000002', 'JURIDICA', 'NIT', 'OPT-A-OTHER', 'Operator A Other'), ($4, $5, 'OPT-000001', 'NATURAL', 'CC', 'OPT-B', 'Operator B')", [ids.operatorA, ids.tenantA, ids.operatorAOther, ids.operatorB, ids.tenantB]);
    await pool.query("insert into operador_gestiones (id, conjunto_id, operador_id, propietario_id, unidad_id) values ($1, $2, $3, $4, $5), ($6, $2, $7, $8, $9), ($10, $11, $12, $13, $14)", [ids.managementA, ids.tenantA, ids.operatorA, ids.ownerA, ids.unitA, ids.managementAOther, ids.operatorAOther, ids.ownerAOther, ids.unitAOther, ids.managementB, ids.tenantB, ids.operatorB, ids.ownerB, ids.unitB]);
    await pool.query("insert into solicitudes (id, conjunto_id, codigo, operacion, tipo_informacion, estado, solicitante_nombre, solicitante_correo, registro_objetivo_id, correo_verificado_at) values ($1, $2, 'SOL-OPT-1', 'ACTUALIZACION', 'OPERADOR_TURISTICO', 'PENDIENTE_VERIFICACION', 'Owner Operator A', 'owner-opt-a@test.local', $3, now())", [ids.requestA, ids.tenantA, ids.ownerA]);
  });

  afterAll(async () => {
    await pool.query("delete from solicitudes where id = $1", [ids.requestA]);
    await pool.query("delete from operador_gestiones where id = any($1::uuid[])", [[ids.managementA, ids.managementAOther, ids.managementB]]);
    await pool.query("delete from operadores_turisticos where id = any($1::uuid[])", [[ids.operatorA, ids.operatorAOther, ids.operatorB]]);
    await pool.query("delete from operador_contadores where conjunto_id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from propietario_unidades where propietario_id = any($1::uuid[])", [[ids.ownerA, ids.ownerAOther, ids.ownerB]]);
    await pool.query("delete from propietarios where id = any($1::uuid[])", [[ids.ownerA, ids.ownerAOther, ids.ownerB]]);
    await pool.query("delete from unidades where id = any($1::uuid[])", [[ids.unitA, ids.unitA2, ids.unitAOther, ids.unitB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.end();
  });

  it("solo muestra gestiones del conjunto autenticado", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); const result = await client.query<{ id: string }>("select id from operador_gestiones where id = any($1::uuid[]) order by id", [[ids.managementA, ids.managementB]]); expect(result.rows).toEqual([{ id: ids.managementA }]); await client.query("rollback"); } finally { client.release(); }
  });

  it("rechaza crear operadores en otro conjunto", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("insert into operadores_turisticos (conjunto_id, codigo, tipo_persona, tipo_documento, numero_documento, nombre) values ($1, 'OPT-ILEGAL', 'NATURAL', 'CC', 'ILEGAL', 'Ilegal')", [ids.tenantB])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); }
  });

  it("impide relacionar apartamento de otro conjunto", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("insert into operador_gestiones (conjunto_id, operador_id, propietario_id, unidad_id) values ($1, $2, $3, $4)", [ids.tenantA, ids.operatorA, ids.ownerA, ids.unitB])).rejects.toMatchObject({ code: "23503" }); await client.query("rollback"); } finally { client.release(); }
  });

  it("el público verificado solo consulta gestiones del propietario de su solicitud", async () => {
    const client = await pool.connect();
    try { await beginPublic(client, ids.tenantA, ids.requestA); const managements = await client.query<{ id: string }>("select id from operador_gestiones"); const operators = await client.query<{ id: string }>("select id from operadores_turisticos"); expect(managements.rows).toEqual([{ id: ids.managementA }]); expect(operators.rows).toEqual([{ id: ids.operatorA }]); await client.query("rollback"); } finally { client.release(); }
  });

  it("muestra al público solo apartamentos del propietario verificado", async () => {
    const client = await pool.connect();
    try { await beginPublic(client, ids.tenantA, ids.requestA); const result = await client.query<{ id: string }>("select id from unidades order by codigo"); expect(result.rows.map((row) => row.id).sort()).toEqual([ids.unitA, ids.unitA2].sort()); await client.query("rollback"); } finally { client.release(); }
  });

  it("permite enviar la solicitud de operador verificada en contexto", async () => {
    const client = await pool.connect();
    try { await beginPublic(client, ids.tenantA, ids.requestA); const result = await client.query("update solicitudes set estado = 'PENDIENTE', enviada_at = now(), updated_at = now() where id = $1", [ids.requestA]); expect(result.rowCount).toBe(1); await client.query("rollback"); } finally { client.release(); }
  });

  it("permite al superadministrador consultar operadores globalmente", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "SUPERADMIN", ids.superadmin); const result = await client.query<{ id: string }>("select id from operadores_turisticos where id = any($1::uuid[])", [[ids.operatorA, ids.operatorB]]); expect(result.rows.map((row) => row.id).sort()).toEqual([ids.operatorA, ids.operatorB].sort()); await client.query("rollback"); } finally { client.release(); }
  });

  it("impide eliminar físicamente gestiones", async () => {
    const client = await pool.connect();
    try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("delete from operador_gestiones where id = $1", [ids.managementA])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); }
  });
});
