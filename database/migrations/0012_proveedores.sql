create table proveedores (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  codigo varchar(24) not null,
  nombre varchar(180) not null,
  servicio varchar(180) not null,
  nombre_contacto varchar(180),
  cargo_contacto varchar(120),
  correo varchar(320),
  telefono varchar(40),
  frecuencia varchar(80),
  requiere_contrato boolean not null default false,
  fecha_inicio_contrato date,
  fecha_fin_contrato date,
  observaciones text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint proveedores_conjunto_codigo_unique unique (conjunto_id, codigo),
  constraint proveedores_conjunto_id_id_unique unique (conjunto_id, id),
  constraint proveedores_fechas_contrato_check check (
    fecha_fin_contrato is null
    or fecha_inicio_contrato is null
    or fecha_fin_contrato >= fecha_inicio_contrato
  )
);

create index proveedores_conjunto_nombre_idx on proveedores (conjunto_id, nombre);
create index proveedores_conjunto_servicio_idx on proveedores (conjunto_id, servicio);

create table proveedor_contadores (
  conjunto_id uuid primary key references conjuntos(id) on delete restrict,
  ultimo_valor bigint not null default 0,
  updated_at timestamptz not null default now()
);

grant select, insert, update on proveedores, proveedor_contadores to app_runtime;

alter table proveedores enable row level security;
alter table proveedores force row level security;

create policy proveedores_select on proveedores for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
);

create policy proveedores_insert on proveedores for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy proveedores_update on proveedores for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

alter table proveedor_contadores enable row level security;
alter table proveedor_contadores force row level security;

create policy proveedor_contadores_select on proveedor_contadores for select to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy proveedor_contadores_insert on proveedor_contadores for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy proveedor_contadores_update on proveedor_contadores for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

comment on table proveedores is
  'Directorio de proveedores aislado por conjunto; la inactivacion conserva su historial';

comment on table proveedor_contadores is
  'Consecutivo de codigos PROV independiente por conjunto';
