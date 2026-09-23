alter table planes_mantenimiento
  add column ubicacion varchar(240);

alter table evidencias_mantenimiento
  add column tecnico_nombre varchar(180),
  add column tecnico_documento varchar(40),
  add column hora_inicio time(0),
  add column hora_fin time(0),
  add column resultado varchar(24),
  add column hallazgos text,
  add column materiales text,
  add column recomendaciones text,
  add constraint evidencias_mantenimiento_resultado_check
    check (resultado is null or resultado in ('COMPLETADO', 'PARCIAL', 'NO_REALIZADO')),
  add constraint evidencias_mantenimiento_horas_check
    check (hora_fin is null or hora_inicio is null or hora_fin > hora_inicio);

create table evidencia_archivos (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  evidencia_id uuid not null,
  categoria varchar(20) not null,
  storage_key text not null,
  nombre_archivo varchar(255) not null,
  mime_type varchar(120) not null,
  tamano_bytes bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evidencia_archivos_evidencia_fk
    foreign key (conjunto_id, evidencia_id)
    references evidencias_mantenimiento(conjunto_id, id) on delete restrict,
  constraint evidencia_archivos_categoria_check
    check (categoria in ('ANTES', 'DESPUES', 'SOPORTE')),
  constraint evidencia_archivos_tamano_check
    check (tamano_bytes > 0 and tamano_bytes <= 10485760)
);
create index evidencia_archivos_evidencia_idx on evidencia_archivos(evidencia_id, categoria);

grant select, insert on evidencia_archivos to app_runtime;
alter table evidencia_archivos enable row level security;
alter table evidencia_archivos force row level security;

create policy evidencia_archivos_select on evidencia_archivos for select to app_runtime using (
  current_setting('app.current_role', true) in ('SUPERADMIN', 'SISTEMA')
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
);

create policy evidencia_archivos_insert on evidencia_archivos for insert to app_runtime with check (
  (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and evidencia_id = nullif(current_setting('app.current_evidence_id', true), '')::uuid
  )
);

create or replace function buscar_proveedor_evidencias_publicas(
  p_tipo_documento document_type,
  p_numero_documento varchar
)
returns table (proveedor_id uuid, proveedor_nombre varchar)
language sql
security definer
set search_path = public, pg_temp
as $$
  select pr.id, pr.nombre
  from proveedores pr
  where current_setting('app.current_role', true) = 'PUBLICO'
    and pr.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and pr.activo = true
    and pr.tipo_documento = p_tipo_documento
    and upper(trim(pr.numero_documento)) = upper(trim(p_numero_documento))
    and exists (
      select 1
      from planes_mantenimiento pm
      join mantenimiento_ejecuciones me
        on me.plan_id = pm.id and me.conjunto_id = pm.conjunto_id
      where pm.conjunto_id = pr.conjunto_id
        and pm.proveedor_id = pr.id
        and pm.activo = true
        and pm.requiere_evidencia = true
        and me.estado in ('PENDIENTE', 'EN_CURSO', 'VENCIDA')
        and not exists (
          select 1 from evidencias_mantenimiento ev
          where ev.ejecucion_id = me.id and ev.estado in ('PENDIENTE', 'APROBADA')
        )
    )
  limit 1;
$$;

create or replace function listar_ejecuciones_evidencia_publica(p_proveedor_id uuid)
returns table (
  ejecucion_id uuid,
  conjunto_id uuid,
  conjunto_nombre varchar,
  proveedor_id uuid,
  proveedor_nombre varchar,
  plan_codigo varchar,
  elemento_servicio varchar,
  ubicacion varchar,
  actividad text,
  fecha_programada date,
  estado maintenance_status
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select me.id, me.conjunto_id, c.nombre, pr.id, pr.nombre, pm.codigo,
    pm.elemento_servicio, pm.ubicacion, pm.actividad, me.fecha_programada, me.estado
  from proveedores pr
  join planes_mantenimiento pm
    on pm.proveedor_id = pr.id and pm.conjunto_id = pr.conjunto_id
  join mantenimiento_ejecuciones me
    on me.plan_id = pm.id and me.conjunto_id = pm.conjunto_id
  join conjuntos c on c.id = me.conjunto_id
  where current_setting('app.current_role', true) = 'PUBLICO'
    and pr.id = p_proveedor_id
    and pr.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and pr.activo = true and pm.activo = true and pm.requiere_evidencia = true
    and me.estado in ('PENDIENTE', 'EN_CURSO', 'VENCIDA')
    and not exists (
      select 1 from evidencias_mantenimiento ev
      where ev.ejecucion_id = me.id and ev.estado in ('PENDIENTE', 'APROBADA')
    )
  order by me.fecha_programada, pm.elemento_servicio;
$$;

create or replace function autorizar_ejecucion_evidencia_publica(
  p_proveedor_id uuid,
  p_ejecucion_id uuid
)
returns table (
  ejecucion_id uuid,
  conjunto_id uuid,
  conjunto_nombre varchar,
  proveedor_id uuid,
  proveedor_nombre varchar,
  plan_codigo varchar,
  elemento_servicio varchar,
  ubicacion varchar,
  actividad text,
  fecha_programada date,
  estado maintenance_status
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if current_setting('app.current_role', true) <> 'PUBLICO' then return; end if;

  perform 1
  from mantenimiento_ejecuciones me
  join planes_mantenimiento pm on pm.id = me.plan_id and pm.conjunto_id = me.conjunto_id
  join proveedores pr on pr.id = pm.proveedor_id and pr.conjunto_id = pm.conjunto_id
  where me.id = p_ejecucion_id
    and pr.id = p_proveedor_id
    and me.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and pr.activo = true and pm.activo = true and pm.requiere_evidencia = true
    and me.estado in ('PENDIENTE', 'EN_CURSO', 'VENCIDA')
    and not exists (
      select 1 from evidencias_mantenimiento ev
      where ev.ejecucion_id = me.id and ev.estado in ('PENDIENTE', 'APROBADA')
    )
  for update of me;

  if not found then return; end if;
  perform set_config('app.current_evidence_execution_id', p_ejecucion_id::text, true);

  return query
  select me.id, me.conjunto_id, c.nombre, pr.id, pr.nombre, pm.codigo,
    pm.elemento_servicio, pm.ubicacion, pm.actividad, me.fecha_programada, me.estado
  from mantenimiento_ejecuciones me
  join planes_mantenimiento pm on pm.id = me.plan_id and pm.conjunto_id = me.conjunto_id
  join proveedores pr on pr.id = pm.proveedor_id and pr.conjunto_id = pm.conjunto_id
  join conjuntos c on c.id = me.conjunto_id
  where me.id = p_ejecucion_id and pr.id = p_proveedor_id;
end;
$$;

drop function validar_token_evidencia(varchar);
create function validar_token_evidencia(p_token_hash varchar)
returns table (
  ejecucion_id uuid,
  conjunto_id uuid,
  conjunto_nombre varchar,
  proveedor_id uuid,
  proveedor_nombre varchar,
  plan_codigo varchar,
  elemento_servicio varchar,
  ubicacion varchar,
  actividad text,
  fecha_programada date,
  estado maintenance_status
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token_id uuid;
  v_ejecucion_id uuid;
begin
  if current_setting('app.current_role', true) <> 'PUBLICO' then return; end if;

  select t.id, t.ejecucion_id into v_token_id, v_ejecucion_id
  from evidencia_tokens t
  join mantenimiento_ejecuciones me on me.id = t.ejecucion_id and me.conjunto_id = t.conjunto_id
  where t.token_hash = p_token_hash
    and t.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and t.usado_at is null and t.revocado_at is null and t.expira_at > now()
    and me.estado in ('PENDIENTE', 'EN_CURSO', 'VENCIDA')
    and not exists (
      select 1 from evidencias_mantenimiento ev
      where ev.ejecucion_id = me.id and ev.estado in ('PENDIENTE', 'APROBADA')
    )
  limit 1;

  if v_token_id is null then return; end if;
  perform set_config('app.current_evidence_token_id', v_token_id::text, true);
  perform set_config('app.current_evidence_execution_id', v_ejecucion_id::text, true);

  return query
  select me.id, me.conjunto_id, c.nombre, pr.id, coalesce(pr.nombre, 'Sin proveedor asignado')::varchar,
    pm.codigo, pm.elemento_servicio, pm.ubicacion, pm.actividad, me.fecha_programada, me.estado
  from mantenimiento_ejecuciones me
  join planes_mantenimiento pm on pm.id = me.plan_id and pm.conjunto_id = me.conjunto_id
  join conjuntos c on c.id = me.conjunto_id
  left join proveedores pr on pr.id = pm.proveedor_id and pr.conjunto_id = pm.conjunto_id
  where me.id = v_ejecucion_id;
end;
$$;

create or replace function marcar_ejecucion_evidencia_pendiente()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ejecucion_id uuid := nullif(current_setting('app.current_evidence_execution_id', true), '')::uuid;
begin
  if current_setting('app.current_role', true) <> 'PUBLICO' or v_ejecucion_id is null then return false; end if;
  update mantenimiento_ejecuciones
  set estado = 'EN_CURSO', estado_validacion = 'PENDIENTE', updated_at = now()
  where id = v_ejecucion_id
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and estado in ('PENDIENTE', 'EN_CURSO', 'VENCIDA');
  return found;
end;
$$;

create or replace function registrar_envio_evidencia_publica(p_evidencia_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ejecucion_id uuid := nullif(current_setting('app.current_evidence_execution_id', true), '')::uuid;
begin
  if current_setting('app.current_role', true) <> 'PUBLICO' or v_ejecucion_id is null then return false; end if;
  if not exists (
    select 1 from evidencias_mantenimiento ev
    where ev.id = p_evidencia_id and ev.ejecucion_id = v_ejecucion_id
      and ev.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  ) then return false; end if;
  insert into auditoria(conjunto_id, accion, tipo_registro, registro_id, datos_nuevos)
  values (
    nullif(current_setting('app.current_tenant_id', true), '')::uuid,
    'ENVIAR_EVIDENCIA_MANTENIMIENTO', 'EVIDENCIA', p_evidencia_id,
    jsonb_build_object('ejecucionId', v_ejecucion_id, 'estado', 'PENDIENTE')
  );
  return true;
end;
$$;

revoke all on function buscar_proveedor_evidencias_publicas(document_type, varchar) from public;
revoke all on function listar_ejecuciones_evidencia_publica(uuid) from public;
revoke all on function autorizar_ejecucion_evidencia_publica(uuid, uuid) from public;
revoke all on function validar_token_evidencia(varchar) from public;
revoke all on function marcar_ejecucion_evidencia_pendiente() from public;
revoke all on function registrar_envio_evidencia_publica(uuid) from public;
grant execute on function buscar_proveedor_evidencias_publicas(document_type, varchar) to app_runtime;
grant execute on function listar_ejecuciones_evidencia_publica(uuid) to app_runtime;
grant execute on function autorizar_ejecucion_evidencia_publica(uuid, uuid) to app_runtime;
grant execute on function validar_token_evidencia(varchar) to app_runtime;
grant execute on function marcar_ejecucion_evidencia_pendiente() to app_runtime;
grant execute on function registrar_envio_evidencia_publica(uuid) to app_runtime;

comment on table evidencia_archivos is 'Archivos privados clasificados que integran cada version de evidencia de mantenimiento';
comment on function buscar_proveedor_evidencias_publicas(document_type, varchar) is 'Verifica exactamente un proveedor del conjunto sin exponer el directorio';
