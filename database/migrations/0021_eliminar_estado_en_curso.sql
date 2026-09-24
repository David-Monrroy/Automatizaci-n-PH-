update mantenimiento_ejecuciones
set estado = case
    when fecha_programada < (current_timestamp at time zone 'America/Bogota')::date then 'VENCIDA'::maintenance_status
    else 'PENDIENTE'::maintenance_status
  end,
  updated_at = now()
where estado = 'EN_CURSO';

alter table mantenimiento_ejecuciones
  add constraint mantenimiento_ejecuciones_sin_en_curso_check
  check (estado <> 'EN_CURSO');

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
        and me.estado in ('PENDIENTE', 'VENCIDA')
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
    and me.estado in ('PENDIENTE', 'VENCIDA')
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
    and me.estado in ('PENDIENTE', 'VENCIDA')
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

create or replace function validar_token_evidencia(p_token_hash varchar)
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
    and me.estado in ('PENDIENTE', 'VENCIDA')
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
  set estado_validacion = 'PENDIENTE', updated_at = now()
  where id = v_ejecucion_id
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and estado in ('PENDIENTE', 'VENCIDA');
  return found;
end;
$$;

comment on constraint mantenimiento_ejecuciones_sin_en_curso_check on mantenimiento_ejecuciones
  is 'Restringe las ejecuciones a pendiente, finalizada, cancelada o vencida';
