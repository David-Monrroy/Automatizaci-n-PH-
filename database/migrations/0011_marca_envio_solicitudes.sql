alter table solicitudes
  add column enviada_at timestamptz;

update solicitudes
set enviada_at = coalesce(correo_verificado_at, created_at)
where estado <> 'PENDIENTE_VERIFICACION'
  and not (
    operacion = 'ACTUALIZACION'
    and estado = 'PENDIENTE'
    and detalle is null
    and revisado_at is null
  );

drop policy if exists vehiculos_select on vehiculos;
create policy vehiculos_select on vehiculos for select to app_runtime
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
        and operacion = 'ACTUALIZACION'
        and estado in ('PENDIENTE_VERIFICACION', 'PENDIENTE')
        and enviada_at is null
        and correo_verificado_at is not null
    )
  )
);

drop policy if exists mascotas_select on mascotas;
create policy mascotas_select on mascotas for select to app_runtime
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
        and operacion = 'ACTUALIZACION'
        and estado in ('PENDIENTE_VERIFICACION', 'PENDIENTE')
        and enviada_at is null
        and correo_verificado_at is not null
    )
  )
);

comment on column solicitudes.enviada_at is
  'Momento en que el usuario terminó y envió formalmente la solicitud';
