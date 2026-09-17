create type person_type as enum ('NATURAL', 'JURIDICA');

create table operadores_turisticos (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete restrict,
  codigo varchar(24) not null,
  tipo_persona person_type not null,
  tipo_documento document_type not null,
  numero_documento varchar(40) not null,
  nombre varchar(180) not null,
  correo varchar(320),
  telefono varchar(40),
  empresa_agencia varchar(180),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint operadores_turisticos_documento_unique unique (conjunto_id, tipo_documento, numero_documento),
  constraint operadores_turisticos_codigo_unique unique (conjunto_id, codigo),
  constraint operadores_turisticos_conjunto_id_id_unique unique (conjunto_id, id)
);

create index operadores_turisticos_conjunto_nombre_idx
  on operadores_turisticos (conjunto_id, nombre);

create table operador_gestiones (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null,
  operador_id uuid not null,
  propietario_id uuid not null,
  unidad_id uuid not null,
  autoriza_gestion boolean not null default true,
  observaciones text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint operador_gestiones_conjunto_id_id_unique unique (conjunto_id, id),
  constraint operador_gestiones_relacion_unique unique (conjunto_id, operador_id, propietario_id, unidad_id),
  constraint operador_gestiones_operador_fk
    foreign key (conjunto_id, operador_id)
    references operadores_turisticos(conjunto_id, id) on delete restrict,
  constraint operador_gestiones_propietario_fk
    foreign key (conjunto_id, propietario_id)
    references propietarios(conjunto_id, id) on delete restrict,
  constraint operador_gestiones_unidad_fk
    foreign key (conjunto_id, unidad_id)
    references unidades(conjunto_id, id) on delete restrict
);

create index operador_gestiones_conjunto_estado_idx
  on operador_gestiones (conjunto_id, activo);
create index operador_gestiones_propietario_idx
  on operador_gestiones (propietario_id);
create index operador_gestiones_operador_idx
  on operador_gestiones (operador_id);
create index operador_gestiones_unidad_idx
  on operador_gestiones (unidad_id);

create table operador_contadores (
  conjunto_id uuid primary key references conjuntos(id) on delete restrict,
  ultimo_valor bigint not null default 0,
  updated_at timestamptz not null default now()
);

grant select, insert, update on operadores_turisticos, operador_gestiones, operador_contadores to app_runtime;

alter table operadores_turisticos enable row level security;
alter table operadores_turisticos force row level security;
alter table operador_gestiones enable row level security;
alter table operador_gestiones force row level security;
alter table operador_contadores enable row level security;
alter table operador_contadores force row level security;

create policy operadores_turisticos_select on operadores_turisticos for select to app_runtime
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
      from operador_gestiones og
      join solicitudes s on s.registro_objetivo_id = og.propietario_id
      where og.operador_id = operadores_turisticos.id
        and s.id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and s.tipo_informacion = 'OPERADOR_TURISTICO'
        and s.correo_verificado_at is not null
        and s.enviada_at is null
    )
  )
);

create policy operadores_turisticos_insert on operadores_turisticos for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy operadores_turisticos_update on operadores_turisticos for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy operador_gestiones_select on operador_gestiones for select to app_runtime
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
        and tipo_informacion = 'OPERADOR_TURISTICO'
        and correo_verificado_at is not null
        and enviada_at is null
    )
  )
);

create policy operador_gestiones_insert on operador_gestiones for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy operador_gestiones_update on operador_gestiones for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

create policy operador_contadores_select on operador_contadores for select to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy operador_contadores_insert on operador_contadores for insert to app_runtime
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);
create policy operador_contadores_update on operador_contadores for update to app_runtime
using (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
)
with check (
  current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
  and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
);

drop policy if exists propietario_unidades_select on propietario_unidades;
create policy propietario_unidades_select on propietario_unidades for select to app_runtime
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
        and tipo_informacion in ('EMPLEADO_AUTORIZADO', 'OPERADOR_TURISTICO')
        and correo_verificado_at is not null
        and enviada_at is null
    )
  )
);

drop policy if exists unidades_select on unidades;
create policy unidades_select on unidades for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id in (
      select propietario_unidades.unidad_id
      from propietario_unidades
      where propietario_unidades.propietario_id = (
        select registro_objetivo_id
        from solicitudes
        where id = nullif(current_setting('app.current_request_id', true), '')::uuid
          and tipo_informacion in ('EMPLEADO_AUTORIZADO', 'OPERADOR_TURISTICO')
          and correo_verificado_at is not null
          and enviada_at is null
      )
        and propietario_unidades.activo = true
    )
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
        and (
          operacion = 'ACTUALIZACION'
          or tipo_informacion in ('EMPLEADO_AUTORIZADO', 'OPERADOR_TURISTICO')
        )
      )
    )
  )
);

comment on table operadores_turisticos is
  'Identidad única del operador turístico dentro de cada conjunto';
comment on table operador_gestiones is
  'Autorizaciones de gestión vinculadas al propietario y apartamento responsables';
