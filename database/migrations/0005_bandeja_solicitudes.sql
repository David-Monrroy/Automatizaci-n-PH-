create type request_operation as enum ('NUEVA', 'ACTUALIZACION', 'ELIMINACION');
create type request_information_type as enum (
  'PROPIETARIO',
  'EMPLEADO_AUTORIZADO',
  'OPERADOR_TURISTICO',
  'PROVEEDOR',
  'MANTENIMIENTO',
  'ACTIVIDAD_INFORME'
);
create type request_status as enum (
  'PENDIENTE_VERIFICACION',
  'PENDIENTE',
  'APROBADA',
  'RECHAZADA'
);

create table solicitudes (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  codigo varchar(24) not null,
  operacion request_operation not null,
  tipo_informacion request_information_type not null,
  estado request_status not null default 'PENDIENTE_VERIFICACION',
  solicitante_nombre varchar(180) not null,
  solicitante_correo varchar(320) not null,
  solicitante_telefono varchar(40),
  referencia varchar(160),
  detalle text,
  registro_objetivo_id uuid,
  datos_propuestos jsonb not null default '{}'::jsonb,
  correo_verificado_at timestamptz,
  revisado_por uuid references users(id) on delete restrict,
  revisado_at timestamptz,
  observaciones_administrador text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint solicitudes_conjunto_codigo_unique unique (conjunto_id, codigo),
  constraint solicitudes_revision_completa_check check (
    estado not in ('APROBADA', 'RECHAZADA')
    or (revisado_por is not null and revisado_at is not null)
  )
);

create index solicitudes_conjunto_estado_fecha_idx
  on solicitudes(conjunto_id, estado, created_at desc);
create index solicitudes_conjunto_tipo_idx
  on solicitudes(conjunto_id, tipo_informacion);
create index solicitudes_registro_objetivo_idx
  on solicitudes(conjunto_id, registro_objetivo_id);

alter table auditoria
  add constraint auditoria_solicitud_fk
  foreign key (solicitud_id) references solicitudes(id) on delete restrict;

revoke all on table solicitudes from public;
grant select, insert, update on table solicitudes to app_runtime;

alter table solicitudes enable row level security;
alter table solicitudes force row level security;

create policy solicitudes_select on solicitudes for select to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy solicitudes_insert on solicitudes for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy solicitudes_update on solicitudes for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

comment on table solicitudes is 'Bandeja de solicitudes públicas e internas aislada por conjunto';
comment on column solicitudes.datos_propuestos is 'Carga validada que será aplicada transaccionalmente al aprobar';
