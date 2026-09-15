alter table solicitudes
  add constraint solicitudes_conjunto_id_id_unique unique (conjunto_id, id);

create table solicitud_contadores (
  conjunto_id uuid primary key references conjuntos(id) on delete restrict,
  ultimo_valor bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table solicitud_verificaciones (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  solicitud_id uuid not null,
  codigo_hash varchar(64) not null,
  expira_at timestamptz not null,
  intentos integer not null default 0,
  verificado_at timestamptz,
  direccion_ip varchar(64),
  user_agent text,
  proveedor_mensaje_id varchar(160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint solicitud_verificaciones_solicitud_unique unique (solicitud_id),
  constraint solicitud_verificaciones_solicitud_fk
    foreign key (conjunto_id, solicitud_id)
    references solicitudes(conjunto_id, id) on delete restrict,
  constraint solicitud_verificaciones_intentos_check check (intentos between 0 and 5)
);

create index solicitud_verificaciones_ip_fecha_idx
  on solicitud_verificaciones(conjunto_id, direccion_ip, created_at desc);

revoke all on table solicitud_contadores, solicitud_verificaciones from public;
grant select, insert, update on table solicitud_contadores, solicitud_verificaciones to app_runtime;

alter table solicitud_contadores enable row level security;
alter table solicitud_contadores force row level security;
alter table solicitud_verificaciones enable row level security;
alter table solicitud_verificaciones force row level security;

drop policy if exists conjuntos_select on conjuntos;
create policy conjuntos_select on conjuntos for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and activo = true
    and slug = current_setting('app.current_public_slug', true)
  )
);

drop policy if exists propietarios_select on propietarios;
create policy propietarios_select on propietarios for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) in ('ADMIN_CONJUNTO', 'PUBLICO')
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
);

drop policy if exists solicitudes_select on solicitudes;
create policy solicitudes_select on solicitudes for select to app_runtime
using (
  (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and estado = 'PENDIENTE_VERIFICACION'
  )
);

drop policy if exists solicitudes_insert on solicitudes;
create policy solicitudes_insert on solicitudes for insert to app_runtime
with check (
  (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and estado = 'PENDIENTE_VERIFICACION'
    and revisado_por is null
    and revisado_at is null
  )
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
    and estado = 'PENDIENTE_VERIFICACION'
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
    and estado = 'PENDIENTE'
    and correo_verificado_at is not null
    and revisado_por is null
    and revisado_at is null
  )
);

create policy solicitud_contadores_select on solicitud_contadores for select to app_runtime
using (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy solicitud_contadores_insert on solicitud_contadores for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy solicitud_contadores_update on solicitud_contadores for update to app_runtime
using (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy solicitud_verificaciones_select on solicitud_verificaciones for select to app_runtime
using (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy solicitud_verificaciones_insert on solicitud_verificaciones for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy solicitud_verificaciones_update on solicitud_verificaciones for update to app_runtime
using (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'PUBLICO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

drop policy if exists auditoria_insert on auditoria;
create policy auditoria_insert on auditoria for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and usuario_id is null
    and solicitud_id is not null
  )
);

comment on table solicitud_verificaciones is 'Códigos de correo con hash, vencimiento, intentos e información antiabuso';
comment on table solicitud_contadores is 'Consecutivo visible SOL independiente por conjunto';
