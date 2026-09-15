create type document_type as enum ('CC', 'CE', 'PASAPORTE', 'NIT', 'OTRO');
create type vehicle_type as enum ('AUTOMOVIL', 'MOTO', 'BICICLETA', 'OTRO');

alter table unidades
  add constraint unidades_conjunto_id_id_unique unique (conjunto_id, id);

create table propietarios (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  tipo_documento document_type not null,
  numero_documento varchar(40) not null,
  nombre varchar(180) not null,
  correo varchar(320),
  telefono varchar(40),
  observaciones text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint propietarios_documento_unique unique (conjunto_id, tipo_documento, numero_documento),
  constraint propietarios_conjunto_id_id_unique unique (conjunto_id, id)
);
create index propietarios_conjunto_nombre_idx on propietarios(conjunto_id, nombre);

create table propietario_unidades (
  propietario_id uuid not null,
  unidad_id uuid not null,
  conjunto_id uuid not null,
  principal boolean not null default false,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (propietario_id, unidad_id),
  constraint propietario_unidades_propietario_fk
    foreign key (conjunto_id, propietario_id)
    references propietarios(conjunto_id, id) on delete restrict,
  constraint propietario_unidades_unidad_fk
    foreign key (conjunto_id, unidad_id)
    references unidades(conjunto_id, id) on delete restrict
);
create index propietario_unidades_conjunto_idx on propietario_unidades(conjunto_id);
create index propietario_unidades_unidad_idx on propietario_unidades(unidad_id);

create table vehiculos (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  propietario_id uuid not null,
  tipo vehicle_type not null,
  placa varchar(20) not null,
  marca varchar(80),
  modelo varchar(80),
  color varchar(60),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehiculos_propietario_fk
    foreign key (conjunto_id, propietario_id)
    references propietarios(conjunto_id, id) on delete restrict,
  constraint vehiculos_placa_unique unique (conjunto_id, placa)
);
create index vehiculos_propietario_idx on vehiculos(propietario_id);
create index vehiculos_conjunto_idx on vehiculos(conjunto_id);

create table mascotas (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  propietario_id uuid not null,
  nombre varchar(120) not null,
  especie varchar(80) not null,
  raza varchar(120),
  color varchar(80),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mascotas_propietario_fk
    foreign key (conjunto_id, propietario_id)
    references propietarios(conjunto_id, id) on delete restrict
);
create index mascotas_propietario_idx on mascotas(propietario_id);
create index mascotas_conjunto_idx on mascotas(conjunto_id);

grant select, insert, update on table propietarios, propietario_unidades, vehiculos, mascotas to app_runtime;

alter table propietarios enable row level security;
alter table propietarios force row level security;
alter table propietario_unidades enable row level security;
alter table propietario_unidades force row level security;
alter table vehiculos enable row level security;
alter table vehiculos force row level security;
alter table mascotas enable row level security;
alter table mascotas force row level security;

create policy propietarios_select on propietarios for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy propietarios_insert on propietarios for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy propietarios_update on propietarios for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy propietario_unidades_select on propietario_unidades for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy propietario_unidades_insert on propietario_unidades for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy propietario_unidades_update on propietario_unidades for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy vehiculos_select on vehiculos for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy vehiculos_insert on vehiculos for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy vehiculos_update on vehiculos for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy mascotas_select on mascotas for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy mascotas_insert on mascotas for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy mascotas_update on mascotas for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
