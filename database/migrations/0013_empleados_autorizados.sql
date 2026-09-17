create table empleados_autorizados (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  codigo varchar(24) not null,
  tipo_documento document_type not null,
  numero_documento varchar(40) not null,
  nombre varchar(180) not null,
  telefono varchar(40),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint empleados_autorizados_documento_unique unique (conjunto_id, tipo_documento, numero_documento),
  constraint empleados_autorizados_codigo_unique unique (conjunto_id, codigo),
  constraint empleados_autorizados_conjunto_id_id_unique unique (conjunto_id, id)
);

create index empleados_autorizados_conjunto_nombre_idx
  on empleados_autorizados (conjunto_id, nombre);

create table empleado_autorizaciones (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  empleado_id uuid not null,
  propietario_id uuid not null,
  unidad_id uuid not null,
  labor varchar(160) not null,
  dias_autorizados jsonb not null default '[]'::jsonb,
  hora_inicio time not null,
  hora_fin time not null,
  fecha_inicio date not null,
  fecha_fin date not null,
  autoriza_ingreso boolean not null default true,
  observaciones text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint empleado_autorizaciones_conjunto_id_id_unique unique (conjunto_id, id),
  constraint empleado_autorizaciones_empleado_fk
    foreign key (conjunto_id, empleado_id)
    references empleados_autorizados(conjunto_id, id) on delete restrict,
  constraint empleado_autorizaciones_propietario_fk
    foreign key (conjunto_id, propietario_id)
    references propietarios(conjunto_id, id) on delete restrict,
  constraint empleado_autorizaciones_unidad_fk
    foreign key (conjunto_id, unidad_id)
    references unidades(conjunto_id, id) on delete restrict,
  constraint empleado_autorizaciones_fechas_check check (fecha_fin >= fecha_inicio),
  constraint empleado_autorizaciones_horas_check check (hora_fin > hora_inicio),
  constraint empleado_autorizaciones_dias_check check (jsonb_array_length(dias_autorizados) > 0)
);

create index empleado_autorizaciones_conjunto_estado_idx
  on empleado_autorizaciones (conjunto_id, activo, fecha_fin);
create index empleado_autorizaciones_propietario_idx
  on empleado_autorizaciones (propietario_id);
create index empleado_autorizaciones_empleado_idx
  on empleado_autorizaciones (empleado_id);
create index empleado_autorizaciones_unidad_idx
  on empleado_autorizaciones (unidad_id);

create table empleado_contadores (
  conjunto_id uuid primary key references conjuntos(id) on delete restrict,
  ultimo_valor bigint not null default 0,
  updated_at timestamptz not null default now()
);

grant select, insert, update on empleados_autorizados, empleado_autorizaciones, empleado_contadores to app_runtime;

alter table empleados_autorizados enable row level security;
alter table empleados_autorizados force row level security;
alter table empleado_autorizaciones enable row level security;
alter table empleado_autorizaciones force row level security;
alter table empleado_contadores enable row level security;
alter table empleado_contadores force row level security;

create policy empleados_autorizados_select on empleados_autorizados for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and exists (
      select 1
      from empleado_autorizaciones ea
      join solicitudes s on s.registro_objetivo_id = ea.propietario_id
      where ea.empleado_id = empleados_autorizados.id
        and s.id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and s.tipo_informacion = 'EMPLEADO_AUTORIZADO'
        and s.correo_verificado_at is not null
        and s.enviada_at is null
    )
  )
);

create policy empleados_autorizados_insert on empleados_autorizados for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy empleados_autorizados_update on empleados_autorizados for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy empleado_autorizaciones_select on empleado_autorizaciones for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and propietario_id = (
      select registro_objetivo_id
      from solicitudes
      where id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and tipo_informacion = 'EMPLEADO_AUTORIZADO'
        and correo_verificado_at is not null
        and enviada_at is null
    )
  )
);

create policy empleado_autorizaciones_insert on empleado_autorizaciones for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy empleado_autorizaciones_update on empleado_autorizaciones for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy empleado_contadores_select on empleado_contadores for select to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy empleado_contadores_insert on empleado_contadores for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy empleado_contadores_update on empleado_contadores for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

drop policy if exists solicitudes_update on solicitudes;
create policy solicitudes_update on solicitudes for update to app_runtime
using (
  (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id = nullif(current_setting('app.current_request_id', true), '')::uuid
    and estado in ('PENDIENTE_VERIFICACION', 'PENDIENTE')
  )
)
with check (
  (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id = nullif(current_setting('app.current_request_id', true), '')::uuid
    and correo_verificado_at is not null
    and revisado_por is null
    and revisado_at is null
    and (
      estado = 'PENDIENTE'
      or (
        estado = 'PENDIENTE_VERIFICACION'
        and enviada_at is null
        and (operacion = 'ACTUALIZACION' or tipo_informacion = 'EMPLEADO_AUTORIZADO')
      )
    )
  )
);

comment on table empleados_autorizados is
  'Identidad única del empleado dentro de cada conjunto';
comment on table empleado_autorizaciones is
  'Permisos del empleado vinculados al propietario y apartamento responsables';
