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
    and (
      estado = 'PENDIENTE_VERIFICACION'
      or id = nullif(current_setting('app.current_request_id', true), '')::uuid
    )
  )
);

comment on policy solicitudes_select on solicitudes is
  'El público solo ve solicitudes sin verificar o la solicitud validada dentro de su transacción';
