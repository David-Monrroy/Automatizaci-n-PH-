create extension if not exists pgcrypto;

create type system_role as enum ('SUPERADMIN', 'ADMIN_CONJUNTO');

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email varchar(320) not null,
  email_verified boolean not null default false,
  image text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_email_unique unique (email)
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token text not null,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_token_unique unique (token)
);
create index sessions_user_id_idx on sessions(user_id);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  account_id text not null,
  provider_id text not null,
  access_token text,
  refresh_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  id_token text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounts_provider_account_unique unique(provider_id, account_id)
);
create index accounts_user_id_idx on accounts(user_id);

create table verifications (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index verifications_identifier_idx on verifications(identifier);

create table perfiles (
  user_id uuid primary key references users(id) on delete cascade,
  role system_role not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table conjuntos (
  id uuid primary key default gen_random_uuid(),
  nombre varchar(160) not null,
  slug varchar(120) not null,
  nit varchar(40),
  direccion text,
  correo_administracion varchar(320),
  zona_horaria varchar(64) not null default 'America/Bogota',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conjuntos_slug_unique unique(slug),
  constraint conjuntos_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

create table usuario_conjuntos (
  user_id uuid not null references users(id) on delete cascade,
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(user_id, conjunto_id),
  constraint usuario_conjuntos_un_conjunto_por_usuario unique(user_id)
);
create index usuario_conjuntos_conjunto_idx on usuario_conjuntos(conjunto_id);

create table unidades (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  codigo varchar(40) not null,
  torre varchar(80) not null default '',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint unidades_conjunto_torre_codigo_unique unique(conjunto_id, torre, codigo)
);
create index unidades_conjunto_idx on unidades(conjunto_id);

create table auditoria (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid references conjuntos(id) on delete restrict,
  usuario_id uuid references users(id) on delete restrict,
  accion varchar(100) not null,
  tipo_registro varchar(80) not null,
  registro_id uuid,
  solicitud_id uuid,
  datos_anteriores jsonb,
  datos_nuevos jsonb,
  direccion_ip varchar(64),
  user_agent text,
  creado_en timestamptz not null default now()
);
create index auditoria_conjunto_fecha_idx on auditoria(conjunto_id, creado_en);
create index auditoria_registro_idx on auditoria(tipo_registro, registro_id);

do $$
declare
  migration_owner name := current_user;
begin
  if not exists (select 1 from pg_roles where rolname = 'app_runtime') then
    create role app_runtime nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
  execute format('grant app_runtime to %I', migration_owner);
end
$$;

revoke all on table perfiles, conjuntos, usuario_conjuntos, unidades, auditoria from public;
grant usage on schema public to app_runtime;
grant select, insert, update on table perfiles, conjuntos, usuario_conjuntos, unidades, auditoria to app_runtime;

alter table perfiles enable row level security;
alter table perfiles force row level security;
alter table conjuntos enable row level security;
alter table conjuntos force row level security;
alter table usuario_conjuntos enable row level security;
alter table usuario_conjuntos force row level security;
alter table unidades enable row level security;
alter table unidades force row level security;
alter table auditoria enable row level security;
alter table auditoria force row level security;

create policy perfiles_select on perfiles for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or user_id = nullif(current_setting('app.current_user_id', true), '')::uuid
);
create policy perfiles_insert on perfiles for insert to app_runtime
with check (current_setting('app.current_role', true) = 'SUPERADMIN');
create policy perfiles_update on perfiles for update to app_runtime
using (current_setting('app.current_role', true) = 'SUPERADMIN')
with check (current_setting('app.current_role', true) = 'SUPERADMIN');

create policy conjuntos_select on conjuntos for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy conjuntos_insert on conjuntos for insert to app_runtime
with check (current_setting('app.current_role', true) = 'SUPERADMIN');
create policy conjuntos_update on conjuntos for update to app_runtime
using (current_setting('app.current_role', true) = 'SUPERADMIN')
with check (current_setting('app.current_role', true) = 'SUPERADMIN');

create policy usuario_conjuntos_select on usuario_conjuntos for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or user_id = nullif(current_setting('app.current_user_id', true), '')::uuid
);
create policy usuario_conjuntos_insert on usuario_conjuntos for insert to app_runtime
with check (current_setting('app.current_role', true) = 'SUPERADMIN');
create policy usuario_conjuntos_update on usuario_conjuntos for update to app_runtime
using (current_setting('app.current_role', true) = 'SUPERADMIN')
with check (current_setting('app.current_role', true) = 'SUPERADMIN');

create policy unidades_select on unidades for select to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy unidades_insert on unidades for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy unidades_update on unidades for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy auditoria_select on auditoria for select to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy auditoria_insert on auditoria for insert to app_runtime
with check (
  (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'SUPERADMIN'
    and conjunto_id is null
  )
);

comment on role app_runtime is 'Rol restringido usado dentro de transacciones operativas';
comment on table auditoria is 'Registro inmutable de operaciones críticas';
