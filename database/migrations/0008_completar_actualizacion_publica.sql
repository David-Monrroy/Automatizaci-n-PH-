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
    and estado = 'PENDIENTE'
    and correo_verificado_at is not null
    and revisado_por is null
    and revisado_at is null
  )
);

comment on policy solicitudes_update on solicitudes is
  'El público solo puede verificar o completar la solicitud exacta autorizada por el servidor';
