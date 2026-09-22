alter table proveedores
  add column tipo_documento document_type,
  add column numero_documento varchar(40);

create unique index proveedores_documento_unique
  on proveedores (conjunto_id, tipo_documento, numero_documento)
  where tipo_documento is not null and numero_documento is not null;

create or replace function buscar_proveedor_publico(
  p_tipo_documento document_type,
  p_numero_documento varchar
)
returns table (
  id uuid,
  nombre varchar,
  correo varchar,
  telefono varchar,
  activo boolean
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.nombre, p.correo, p.telefono, p.activo
  from proveedores p
  where current_setting('app.current_role', true) = 'PUBLICO'
    and p.conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and p.tipo_documento = p_tipo_documento
    and p.numero_documento = upper(trim(p_numero_documento))
  limit 1
$$;

revoke all on function buscar_proveedor_publico(document_type, varchar) from public;
grant execute on function buscar_proveedor_publico(document_type, varchar) to app_runtime;

drop policy if exists proveedores_select on proveedores;
create policy proveedores_select on proveedores for select to app_runtime
using (
  current_setting('app.current_role', true) = 'SUPERADMIN'
  or (
    current_setting('app.current_role', true) = 'ADMIN_CONJUNTO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
  )
  or (
    current_setting('app.current_role', true) = 'PUBLICO'
    and conjunto_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid
    and id = (
      select registro_objetivo_id
      from solicitudes
      where id = nullif(current_setting('app.current_request_id', true), '')::uuid
        and tipo_informacion = 'PROVEEDOR'
        and correo_verificado_at is not null
        and enviada_at is null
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
          or tipo_informacion in ('EMPLEADO_AUTORIZADO', 'OPERADOR_TURISTICO', 'PROVEEDOR')
        )
      )
    )
  )
);

comment on function buscar_proveedor_publico(document_type, varchar) is
  'Búsqueda exacta y mínima para iniciar solicitudes públicas de proveedores sin exponer el directorio';
