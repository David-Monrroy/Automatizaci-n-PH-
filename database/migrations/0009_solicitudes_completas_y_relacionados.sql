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
      or (estado = 'PENDIENTE_VERIFICACION' and operacion = 'ACTUALIZACION')
    )
  )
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
        and estado = 'PENDIENTE_VERIFICACION'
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
        and estado = 'PENDIENTE_VERIFICACION'
        and correo_verificado_at is not null
    )
  )
);

comment on policy solicitudes_update on solicitudes is
  'Las actualizaciones verificadas permanecen ocultas hasta completar el formulario';
comment on policy vehiculos_select on vehiculos is
  'El público solo consulta vehículos del propietario de su actualización verificada';
comment on policy mascotas_select on mascotas is
  'El público solo consulta mascotas del propietario de su actualización verificada';
