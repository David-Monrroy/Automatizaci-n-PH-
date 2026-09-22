create type maintenance_status as enum ('PENDIENTE', 'EN_CURSO', 'FINALIZADA', 'CANCELADA', 'VENCIDA');
create type maintenance_validation_status as enum ('NO_REQUERIDA', 'PENDIENTE', 'APROBADA', 'RECHAZADA');
create type evidence_status as enum ('PENDIENTE', 'APROBADA', 'RECHAZADA');
create type notification_status as enum ('PENDIENTE', 'ENVIADA', 'ERROR');

create table planes_mantenimiento (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  codigo varchar(24) not null,
  elemento_servicio varchar(180) not null,
  actividad text not null,
  proveedor_id uuid,
  frecuencia varchar(80),
  responsable_interno varchar(180) not null,
  requiere_evidencia boolean not null default true,
  dias_anticipacion integer not null default 3,
  observaciones text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint planes_mantenimiento_conjunto_codigo_unique unique (conjunto_id, codigo),
  constraint planes_mantenimiento_conjunto_id_id_unique unique (conjunto_id, id),
  constraint planes_mantenimiento_proveedor_fk foreign key (conjunto_id, proveedor_id) references proveedores(conjunto_id, id) on delete restrict,
  constraint planes_mantenimiento_anticipacion_check check (dias_anticipacion between 0 and 365)
);
create index planes_mantenimiento_conjunto_activo_idx on planes_mantenimiento(conjunto_id, activo);

create table mantenimiento_ejecuciones (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  plan_id uuid not null,
  fecha_programada date not null,
  fecha_recordatorio date not null,
  fecha_ejecucion date,
  estado maintenance_status not null default 'PENDIENTE',
  estado_validacion maintenance_validation_status not null default 'PENDIENTE',
  observaciones text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mantenimiento_ejecuciones_plan_fecha_unique unique (plan_id, fecha_programada),
  constraint mantenimiento_ejecuciones_conjunto_id_id_unique unique (conjunto_id, id),
  constraint mantenimiento_ejecuciones_plan_fk foreign key (conjunto_id, plan_id) references planes_mantenimiento(conjunto_id, id) on delete restrict
);
create index mantenimiento_ejecuciones_conjunto_estado_fecha_idx on mantenimiento_ejecuciones(conjunto_id, estado, fecha_programada);
create index mantenimiento_ejecuciones_recordatorio_idx on mantenimiento_ejecuciones(fecha_recordatorio, estado);

create table mantenimiento_contadores (
  conjunto_id uuid primary key references conjuntos(id) on delete restrict,
  ultimo_valor bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table evidencias_mantenimiento (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  ejecucion_id uuid not null,
  codigo varchar(24) not null,
  actividad_realizada text not null,
  fecha_ejecucion date not null,
  tipo_evidencia varchar(80) not null,
  storage_key text not null,
  nombre_archivo varchar(255) not null,
  mime_type varchar(120) not null,
  tamano_bytes bigint not null,
  observaciones text,
  estado evidence_status not null default 'PENDIENTE',
  revisado_por uuid references users(id) on delete restrict,
  revisado_at timestamptz,
  motivo_revision text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evidencias_mantenimiento_conjunto_codigo_unique unique (conjunto_id, codigo),
  constraint evidencias_mantenimiento_conjunto_id_id_unique unique (conjunto_id, id),
  constraint evidencias_mantenimiento_ejecucion_fk foreign key (conjunto_id, ejecucion_id) references mantenimiento_ejecuciones(conjunto_id, id) on delete restrict,
  constraint evidencias_mantenimiento_tamano_check check (tamano_bytes > 0 and tamano_bytes <= 10485760)
);
create unique index evidencias_mantenimiento_ejecucion_pendiente_unique on evidencias_mantenimiento(ejecucion_id) where estado = 'PENDIENTE';
create index evidencias_mantenimiento_conjunto_estado_idx on evidencias_mantenimiento(conjunto_id, estado, created_at);

create table evidencia_contadores (
  conjunto_id uuid primary key references conjuntos(id) on delete restrict,
  ultimo_valor bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table evidencia_tokens (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  ejecucion_id uuid not null,
  token_hash varchar(64) not null unique,
  expira_at timestamptz not null,
  usado_at timestamptz,
  revocado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evidencia_tokens_ejecucion_fk foreign key (conjunto_id, ejecucion_id) references mantenimiento_ejecuciones(conjunto_id, id) on delete restrict
);
create index evidencia_tokens_ejecucion_idx on evidencia_tokens(ejecucion_id, expira_at);

create table notificaciones (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  ejecucion_id uuid not null,
  tipo varchar(80) not null,
  destinatario varchar(320),
  estado notification_status not null default 'PENDIENTE',
  intentos integer not null default 0,
  ultimo_intento_at timestamptz,
  enviada_at timestamptz,
  proveedor_mensaje_id varchar(160),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notificaciones_ejecucion_tipo_unique unique (ejecucion_id, tipo),
  constraint notificaciones_ejecucion_fk foreign key (conjunto_id, ejecucion_id) references mantenimiento_ejecuciones(conjunto_id, id) on delete restrict
);
create index notificaciones_conjunto_estado_idx on notificaciones(conjunto_id, estado, created_at);

grant select, insert, update on planes_mantenimiento, mantenimiento_ejecuciones, mantenimiento_contadores,
  evidencias_mantenimiento, evidencia_contadores, evidencia_tokens, notificaciones to app_runtime;

alter table planes_mantenimiento enable row level security;
alter table planes_mantenimiento force row level security;
alter table mantenimiento_ejecuciones enable row level security;
alter table mantenimiento_ejecuciones force row level security;
alter table mantenimiento_contadores enable row level security;
alter table mantenimiento_contadores force row level security;
alter table evidencias_mantenimiento enable row level security;
alter table evidencias_mantenimiento force row level security;
alter table evidencia_contadores enable row level security;
alter table evidencia_contadores force row level security;
alter table evidencia_tokens enable row level security;
alter table evidencia_tokens force row level security;
alter table notificaciones enable row level security;
alter table notificaciones force row level security;

create policy planes_mantenimiento_select on planes_mantenimiento for select to app_runtime using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or current_setting('app.current_role', true) = 'SISTEMA'
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
);
create policy planes_mantenimiento_insert on planes_mantenimiento for insert to app_runtime with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy planes_mantenimiento_update on planes_mantenimiento for update to app_runtime using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
) with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy mantenimiento_ejecuciones_select on mantenimiento_ejecuciones for select to app_runtime using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or current_setting('app.current_role', true) = 'SISTEMA'
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
);
create policy mantenimiento_ejecuciones_insert on mantenimiento_ejecuciones for insert to app_runtime with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy mantenimiento_ejecuciones_update on mantenimiento_ejecuciones for update to app_runtime using (
  (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or current_setting('app.current_role', true) = 'SISTEMA'
) with check (
  (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or current_setting('app.current_role', true) = 'SISTEMA'
);

create policy mantenimiento_contadores_select on mantenimiento_contadores for select to app_runtime using (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid);
create policy mantenimiento_contadores_insert on mantenimiento_contadores for insert to app_runtime with check (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid);
create policy mantenimiento_contadores_update on mantenimiento_contadores for update to app_runtime using (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid) with check (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid);

create policy evidencias_mantenimiento_select on evidencias_mantenimiento for select to app_runtime using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
);
create policy evidencias_mantenimiento_insert on evidencias_mantenimiento for insert to app_runtime with check (
  (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and ejecucion_id = nullif(current_setting('app.current_evidence_execution_id', true), '')::uuid
    and estado = 'PENDIENTE' and revisado_por is null and revisado_at is null
  )
);
create policy evidencias_mantenimiento_update on evidencias_mantenimiento for update to app_runtime using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
) with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy evidencia_contadores_select on evidencia_contadores for select to app_runtime using (
  (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' or current_setting('app.current_role', true) = 'PUBLICO')
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy evidencia_contadores_insert on evidencia_contadores for insert to app_runtime with check (
  (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' or current_setting('app.current_role', true) = 'PUBLICO')
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy evidencia_contadores_update on evidencia_contadores for update to app_runtime using (
  (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' or current_setting('app.current_role', true) = 'PUBLICO')
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
) with check (
  (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' or current_setting('app.current_role', true) = 'PUBLICO')
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy evidencia_tokens_select on evidencia_tokens for select to app_runtime using (current_setting('app.current_role', true) = 'SISTEMA');
create policy evidencia_tokens_insert on evidencia_tokens for insert to app_runtime with check (current_setting('app.current_role', true) = 'SISTEMA');
create policy evidencia_tokens_update on evidencia_tokens for update to app_runtime using (current_setting('app.current_role', true) = 'SISTEMA') with check (current_setting('app.current_role', true) = 'SISTEMA');

create policy notificaciones_select on notificaciones for select to app_runtime using (
  current_setting('app.current_role', true) = 'SISTEMA'
  or current_setting('app.current_role', true) = 'SUPERADMIN'
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
);
create policy notificaciones_insert on notificaciones for insert to app_runtime with check (current_setting('app.current_role', true) = 'SISTEMA');
create policy notificaciones_update on notificaciones for update to app_runtime using (current_setting('app.current_role', true) = 'SISTEMA') with check (current_setting('app.current_role', true) = 'SISTEMA');

drop policy if exists proveedores_select on proveedores;
create policy proveedores_select on proveedores for select to app_runtime using (
  current_setting('app.current_role', true) in ('SUPERADMIN', 'SISTEMA')
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id = (
      select registro_objetivo_id from solicitudes
      where id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and tipo_informacion = 'PROVEEDOR' and correo_verificado_at is not null and enviada_at is null
    )
  )
);

drop policy if exists conjuntos_select on conjuntos;
create policy conjuntos_select on conjuntos for select to app_runtime using (
  current_setting('app.current_role', true) in ('SUPERADMIN', 'SISTEMA')
  or (current_setting('app.current_role', true) = 'ADMIN_CONJUNTO' and id = nullif(current_setting('app.current_tenant_id', true), '')::uuid)
  or (current_setting('app.current_role', true) = 'PUBLICO' and activo = true and slug = current_setting('app.current_public_slug', true))
);

create or replace function validar_token_evidencia(p_token_hash varchar)
returns table (
  ejecucion_id uuid,
  conjunto_id uuid,
  conjunto_nombre varchar,
  plan_codigo varchar,
  elemento_servicio varchar,
  actividad text,
  proveedor_nombre varchar,
  fecha_programada date
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token_id uuid;
  v_ejecucion_id uuid;
begin
  if current_setting('app.current_role', true) <> 'PUBLICO' then
    return;
  end if;

  select t.id, t.ejecucion_id into v_token_id, v_ejecucion_id
  from evidencia_tokens t
  join mantenimiento_ejecuciones e on e.id = t.ejecucion_id and e.conjunto_id = t.conjunto_id
  where t.token_hash = p_token_hash
    and t.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and t.usado_at is null and t.revocado_at is null and t.expira_at > now()
    and e.estado not in ('FINALIZADA', 'CANCELADA')
  limit 1;

  if v_token_id is null then return; end if;
  perform set_config('app.current_evidence_token_id', v_token_id::text, true);
  perform set_config('app.current_evidence_execution_id', v_ejecucion_id::text, true);

  return query
  select e.id, e.conjunto_id, c.nombre, p.codigo, p.elemento_servicio, p.actividad,
    coalesce(pr.nombre, 'Sin proveedor asignado')::varchar, e.fecha_programada
  from mantenimiento_ejecuciones e
  join planes_mantenimiento p on p.id = e.plan_id and p.conjunto_id = e.conjunto_id
  join conjuntos c on c.id = e.conjunto_id
  left join proveedores pr on pr.id = p.proveedor_id and pr.conjunto_id = p.conjunto_id
  where e.id = v_ejecucion_id;
end;
$$;

create or replace function consumir_token_evidencia()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token_id uuid := nullif(current_setting('app.current_evidence_token_id', true), '')::uuid;
begin
  if current_setting('app.current_role', true) <> 'PUBLICO' or v_token_id is null then return false; end if;
  update evidencia_tokens set usado_at = now(), updated_at = now()
  where id = v_token_id and usado_at is null and revocado_at is null and expira_at > now();
  return found;
end;
$$;

revoke all on function validar_token_evidencia(varchar) from public;
revoke all on function consumir_token_evidencia() from public;
grant execute on function validar_token_evidencia(varchar), consumir_token_evidencia() to app_runtime;

comment on table planes_mantenimiento is 'Configuración reutilizable del mantenimiento; las siguientes fechas se programan manualmente';
comment on table notificaciones is 'Bandeja de salida e historial idempotente de recordatorios de mantenimiento';
comment on table evidencia_tokens is 'Tokens de un solo uso almacenados únicamente como hash';
