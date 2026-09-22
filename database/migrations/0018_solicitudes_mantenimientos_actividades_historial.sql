create type activity_report_status as enum ('PROGRAMADA', 'REALIZADA', 'CANCELADA');

create table actividades_informe (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  codigo varchar(24) not null,
  fecha date not null,
  categoria varchar(100) not null,
  titulo varchar(180) not null,
  descripcion text not null,
  responsable varchar(180) not null,
  estado activity_report_status not null default 'PROGRAMADA',
  solicitante_nombre varchar(180) not null,
  solicitante_correo varchar(320) not null,
  observaciones text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint actividades_informe_conjunto_codigo_unique unique (conjunto_id, codigo),
  constraint actividades_informe_conjunto_id_id_unique unique (conjunto_id, id)
);
create index actividades_informe_conjunto_fecha_idx on actividades_informe(conjunto_id, fecha);
create index actividades_informe_conjunto_estado_idx on actividades_informe(conjunto_id, estado, activo);

create table actividad_contadores (
  conjunto_id uuid primary key references conjuntos(id) on delete restrict,
  ultimo_valor bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table solicitud_notificaciones (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  solicitud_id uuid not null,
  tipo varchar(40) not null,
  destinatario varchar(320) not null,
  estado notification_status not null default 'PENDIENTE',
  intentos integer not null default 0,
  ultimo_intento_at timestamptz,
  enviada_at timestamptz,
  proveedor_mensaje_id varchar(160),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint solicitud_notificaciones_solicitud_tipo_unique unique (solicitud_id, tipo),
  constraint solicitud_notificaciones_solicitud_fk foreign key (conjunto_id, solicitud_id)
    references solicitudes(conjunto_id, id) on delete restrict
);
create index solicitud_notificaciones_conjunto_estado_idx on solicitud_notificaciones(conjunto_id, estado, created_at);

grant select, insert, update on actividades_informe, actividad_contadores, solicitud_notificaciones to app_runtime;

alter table actividades_informe enable row level security;
alter table actividades_informe force row level security;
alter table actividad_contadores enable row level security;
alter table actividad_contadores force row level security;
alter table solicitud_notificaciones enable row level security;
alter table solicitud_notificaciones force row level security;

create policy actividades_informe_select on actividades_informe for select to app_runtime using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id = (
      select registro_objetivo_id from solicitudes
      where id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and tipo_informacion = 'ACTIVIDAD_INFORME' and correo_verificado_at is not null and enviada_at is null
    )
  )
);
create policy actividades_informe_insert on actividades_informe for insert to app_runtime with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy actividades_informe_update on actividades_informe for update to app_runtime using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
) with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy actividad_contadores_all on actividad_contadores for all to app_runtime using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
) with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy solicitud_notificaciones_select on solicitud_notificaciones for select to app_runtime using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy solicitud_notificaciones_insert on solicitud_notificaciones for insert to app_runtime with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy solicitud_notificaciones_update on solicitud_notificaciones for update to app_runtime using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
) with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

drop policy if exists planes_mantenimiento_select on planes_mantenimiento;
create policy planes_mantenimiento_select on planes_mantenimiento for select to app_runtime using (
  current_setting('app.current_role', true) in ('SUPERADMIN', 'SISTEMA')
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id = (
      select registro_objetivo_id from solicitudes
      where id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and tipo_informacion = 'MANTENIMIENTO' and correo_verificado_at is not null and enviada_at is null
    )
  )
);

drop policy if exists mantenimiento_ejecuciones_select on mantenimiento_ejecuciones;
create policy mantenimiento_ejecuciones_select on mantenimiento_ejecuciones for select to app_runtime using (
  current_setting('app.current_role', true) in ('SUPERADMIN', 'SISTEMA')
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and plan_id = (
      select registro_objetivo_id from solicitudes
      where id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and tipo_informacion = 'MANTENIMIENTO' and correo_verificado_at is not null and enviada_at is null
    )
  )
);

drop policy if exists proveedores_select on proveedores;
create policy proveedores_select on proveedores for select to app_runtime using (
  current_setting('app.current_role', true) in ('SUPERADMIN', 'SISTEMA')
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id = coalesce(
      (select registro_objetivo_id from solicitudes where id = nullif(current_setting('app.current_request_id', true), '')::uuid and tipo_informacion = 'PROVEEDOR' and correo_verificado_at is not null and enviada_at is null),
      (select nullif(datos_propuestos ->> 'proveedorId', '')::uuid from solicitudes where id = nullif(current_setting('app.current_request_id', true), '')::uuid and tipo_informacion = 'MANTENIMIENTO' and correo_verificado_at is not null and enviada_at is null)
    )
  )
);

create or replace function buscar_mantenimiento_publico(p_codigo varchar, p_proveedor_id uuid)
returns table (id uuid, codigo varchar, elemento_servicio varchar, activo boolean)
language sql security definer set search_path = public, pg_temp as $$
  select pm.id, pm.codigo, pm.elemento_servicio, pm.activo
  from planes_mantenimiento pm
  where pm.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and pm.codigo = upper(trim(p_codigo)) and pm.proveedor_id = p_proveedor_id
  limit 1
$$;

create or replace function buscar_actividad_publica(p_codigo varchar, p_correo varchar)
returns table (id uuid, codigo varchar, titulo varchar, solicitante_nombre varchar, solicitante_correo varchar, activo boolean)
language sql security definer set search_path = public, pg_temp as $$
  select a.id, a.codigo, a.titulo, a.solicitante_nombre, a.solicitante_correo, a.activo
  from actividades_informe a
  where a.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and a.codigo = upper(trim(p_codigo)) and lower(a.solicitante_correo) = lower(trim(p_correo))
  limit 1
$$;

revoke all on function buscar_mantenimiento_publico(varchar, uuid) from public;
revoke all on function buscar_actividad_publica(varchar, varchar) from public;
grant execute on function buscar_mantenimiento_publico(varchar, uuid) to app_runtime;
grant execute on function buscar_actividad_publica(varchar, varchar) to app_runtime;

comment on table actividades_informe is 'Actividades operativas aprobadas, preparadas para informes y exportaciones';
comment on table solicitud_notificaciones is 'Resultado de los correos de aprobación o rechazo enviados al solicitante';
