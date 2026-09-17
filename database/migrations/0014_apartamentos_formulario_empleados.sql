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
        and tipo_informacion = 'EMPLEADO_AUTORIZADO'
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
          and tipo_informacion = 'EMPLEADO_AUTORIZADO'
          and correo_verificado_at is not null
          and enviada_at is null
      )
        and propietario_unidades.activo = true
    )
  )
);

comment on policy propietario_unidades_select on propietario_unidades is
  'El público verificado solo consulta vínculos del propietario de la solicitud de empleados';
comment on policy unidades_select on unidades is
  'El público verificado solo consulta apartamentos activos del propietario de la solicitud de empleados';
