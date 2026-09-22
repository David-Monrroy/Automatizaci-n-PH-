import "dotenv/config";

import { createHash, randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL es obligatoria");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const ids = { adminA: randomUUID(), adminB: randomUUID(), superadmin: randomUUID(), tenantA: randomUUID(), tenantB: randomUUID(), providerA: randomUUID(), providerB: randomUUID(), planA: randomUUID(), planB: randomUUID(), executionA: randomUUID(), executionA2: randomUUID(), executionB: randomUUID(), tokenA: randomUUID(), evidenceA: randomUUID() };
const rawToken = "maintenance_secure_token_abcdefghijklmnopqrstuvwxyz123456";
const tokenHash = createHash("sha256").update(rawToken).digest("hex");

async function beginAs(client: PoolClient, role: "ADMIN_CONJUNTO" | "SUPERADMIN", userId: string, tenantId = "") { await client.query("begin"); await client.query("select set_config('app.current_user_id', $1, true), set_config('app.current_tenant_id', $2, true), set_config('app.current_role', $3, true)", [userId, tenantId, role]); await client.query("set local role app_runtime"); }
async function beginPublic(client: PoolClient, tenantId: string) { await client.query("begin"); await client.query("select set_config('app.current_user_id', '', true), set_config('app.current_tenant_id', $1, true), set_config('app.current_role', 'PUBLICO', true)", [tenantId]); await client.query("set local role app_runtime"); }
async function beginSystem(client: PoolClient) { await client.query("begin"); await client.query("select set_config('app.current_user_id', '', true), set_config('app.current_tenant_id', '', true), set_config('app.current_role', 'SISTEMA', true)"); await client.query("set local role app_runtime"); }

describe("aislamiento de mantenimientos y evidencias", () => {
  beforeAll(async () => {
    await pool.query("insert into users (id, name, email) values ($1, 'Admin mant A', $2), ($3, 'Admin mant B', $4), ($5, 'Super mant', $6)", [ids.adminA, `${ids.adminA}@test.local`, ids.adminB, `${ids.adminB}@test.local`, ids.superadmin, `${ids.superadmin}@test.local`]);
    await pool.query("insert into perfiles (user_id, role) values ($1, 'ADMIN_CONJUNTO'), ($2, 'ADMIN_CONJUNTO'), ($3, 'SUPERADMIN')", [ids.adminA, ids.adminB, ids.superadmin]);
    await pool.query("insert into conjuntos (id, nombre, slug) values ($1, 'Mant A', $2), ($3, 'Mant B', $4)", [ids.tenantA, `mant-a-${ids.tenantA}`, ids.tenantB, `mant-b-${ids.tenantB}`]);
    await pool.query("insert into usuario_conjuntos (user_id, conjunto_id) values ($1,$2),($3,$4)", [ids.adminA, ids.tenantA, ids.adminB, ids.tenantB]);
    await pool.query("insert into proveedores (id, conjunto_id, codigo, nombre, servicio, correo) values ($1,$2,'PROV-MA','Proveedor A','Ascensor','a@test.local'),($3,$4,'PROV-MB','Proveedor B','Piscina','b@test.local')", [ids.providerA, ids.tenantA, ids.providerB, ids.tenantB]);
    await pool.query("insert into planes_mantenimiento (id, conjunto_id, codigo, elemento_servicio, actividad, proveedor_id, responsable_interno) values ($1,$2,'MANT-000001','Ascensor','Revisión ascensor',$3,'Admin A'),($4,$5,'MANT-000001','Piscina','Revisión piscina',$6,'Admin B')", [ids.planA, ids.tenantA, ids.providerA, ids.planB, ids.tenantB, ids.providerB]);
    await pool.query("insert into mantenimiento_ejecuciones (id, conjunto_id, plan_id, fecha_programada, fecha_recordatorio) values ($1,$2,$3,current_date + 3,current_date),($4,$2,$3,current_date + 10,current_date + 7),($5,$6,$7,current_date + 3,current_date)", [ids.executionA, ids.tenantA, ids.planA, ids.executionA2, ids.executionB, ids.tenantB, ids.planB]);
    await pool.query("insert into evidencia_tokens (id, conjunto_id, ejecucion_id, token_hash, expira_at) values ($1,$2,$3,$4,now()+interval '1 day')", [ids.tokenA, ids.tenantA, ids.executionA2, tokenHash]);
    await pool.query("insert into evidencias_mantenimiento (id, conjunto_id, ejecucion_id, codigo, actividad_realizada, fecha_ejecucion, tipo_evidencia, storage_key, nombre_archivo, mime_type, tamano_bytes) values ($1,$2,$3,'EVID-000001','Trabajo realizado',current_date,'INFORME','test/a.pdf','a.pdf','application/pdf',100)", [ids.evidenceA, ids.tenantA, ids.executionA]);
  });
  afterAll(async () => {
    await pool.query("delete from notificaciones where ejecucion_id = any($1::uuid[])", [[ids.executionA, ids.executionA2, ids.executionB]]);
    await pool.query("delete from evidencias_mantenimiento where ejecucion_id = any($1::uuid[])", [[ids.executionA, ids.executionA2, ids.executionB]]);
    await pool.query("delete from evidencia_tokens where ejecucion_id = any($1::uuid[])", [[ids.executionA, ids.executionA2, ids.executionB]]);
    await pool.query("delete from evidencia_contadores where conjunto_id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from mantenimiento_ejecuciones where id = any($1::uuid[])", [[ids.executionA, ids.executionA2, ids.executionB]]);
    await pool.query("delete from planes_mantenimiento where id = any($1::uuid[])", [[ids.planA, ids.planB]]);
    await pool.query("delete from mantenimiento_contadores where conjunto_id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from proveedores where id = any($1::uuid[])", [[ids.providerA, ids.providerB]]);
    await pool.query("delete from usuario_conjuntos where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB]]);
    await pool.query("delete from perfiles where user_id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.query("delete from conjuntos where id = any($1::uuid[])", [[ids.tenantA, ids.tenantB]]);
    await pool.query("delete from users where id = any($1::uuid[])", [[ids.adminA, ids.adminB, ids.superadmin]]);
    await pool.end();
  });

  it("solo muestra mantenimientos y evidencias del conjunto autenticado", async () => { const client = await pool.connect(); try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); const plans = await client.query<{ id: string }>("select id from planes_mantenimiento where id = any($1::uuid[])", [[ids.planA, ids.planB]]); const evidence = await client.query<{ id: string }>("select id from evidencias_mantenimiento"); expect(plans.rows).toEqual([{ id: ids.planA }]); expect(evidence.rows).toEqual([{ id: ids.evidenceA }]); await client.query("rollback"); } finally { client.release(); } });
  it("rechaza crear un plan en otro conjunto", async () => { const client = await pool.connect(); try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("insert into planes_mantenimiento (conjunto_id,codigo,elemento_servicio,actividad,responsable_interno) values ($1,'ILEGAL','X','Actividad ilegal','X')", [ids.tenantB])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); } });
  it("impide relacionar un proveedor de otro conjunto", async () => { const client = await pool.connect(); try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("insert into planes_mantenimiento (conjunto_id,codigo,elemento_servicio,actividad,proveedor_id,responsable_interno) values ($1,'ILEGAL-FK','X','Actividad ilegal',$2,'X')", [ids.tenantA, ids.providerB])).rejects.toMatchObject({ code: "23503" }); await client.query("rollback"); } finally { client.release(); } });
  it("el token público exacto habilita solo su ejecución", async () => { const client = await pool.connect(); try { await beginPublic(client, ids.tenantA); const target = await client.query<{ ejecucion_id: string }>("select ejecucion_id from validar_token_evidencia($1)", [tokenHash]); expect(target.rows).toEqual([{ ejecucion_id: ids.executionA2 }]); const inserted = await client.query("insert into evidencias_mantenimiento (conjunto_id,ejecucion_id,codigo,actividad_realizada,fecha_ejecucion,tipo_evidencia,storage_key,nombre_archivo,mime_type,tamano_bytes) values ($1,$2,'EVID-PUBLIC','Trabajo público',current_date,'INFORME','test/public.pdf','public.pdf','application/pdf',100)", [ids.tenantA, ids.executionA2]); expect(inserted.rowCount).toBe(1); const consumed = await client.query<{ consumed: boolean }>("select consumir_token_evidencia() as consumed"); expect(consumed.rows[0]?.consumed).toBe(true); await client.query("rollback"); } finally { client.release(); } });
  it("rechaza evidencia pública sin validar un token", async () => { const client = await pool.connect(); try { await beginPublic(client, ids.tenantA); await expect(client.query("insert into evidencias_mantenimiento (conjunto_id,ejecucion_id,codigo,actividad_realizada,fecha_ejecucion,tipo_evidencia,storage_key,nombre_archivo,mime_type,tamano_bytes) values ($1,$2,'EVID-ILLEGAL','Trabajo ilegal',current_date,'INFORME','x','x.pdf','application/pdf',100)", [ids.tenantA, ids.executionA2])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); } });
  it("el trabajo del sistema consulta vencimientos y registra notificaciones", async () => { const client = await pool.connect(); try { await beginSystem(client); const result = await client.query<{ id: string }>("select id from mantenimiento_ejecuciones where id = any($1::uuid[])", [[ids.executionA, ids.executionB]]); expect(result.rows.map((row) => row.id).sort()).toEqual([ids.executionA, ids.executionB].sort()); const inserted = await client.query("insert into notificaciones (conjunto_id,ejecucion_id,tipo,destinatario) values ($1,$2,'TEST','a@test.local')", [ids.tenantA, ids.executionA]); expect(inserted.rowCount).toBe(1); await client.query("rollback"); } finally { client.release(); } });
  it("impide eliminar físicamente evidencias", async () => { const client = await pool.connect(); try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("delete from evidencias_mantenimiento where id=$1", [ids.evidenceA])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); } });
  it("impide eliminar físicamente planes de mantenimiento", async () => { const client = await pool.connect(); try { await beginAs(client, "ADMIN_CONJUNTO", ids.adminA, ids.tenantA); await expect(client.query("delete from planes_mantenimiento where id=$1", [ids.planA])).rejects.toMatchObject({ code: "42501" }); await client.query("rollback"); } finally { client.release(); } });
});
