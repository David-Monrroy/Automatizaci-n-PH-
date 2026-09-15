# Operación del superadministrador

El superadministrador entra por `/acceso` y el sistema lo dirige a `/superadmin`.

## Funciones disponibles

- Consultar el resumen global y las acciones administrativas recientes.
- Crear, editar, activar y desactivar conjuntos.
- Crear cuentas de administradores y asignarlas a un único conjunto.
- Editar, reasignar, activar y desactivar administradores.
- Restablecer contraseñas administrativas y cerrar las sesiones existentes.
- Crear, editar, activar, desactivar y filtrar unidades de cualquier conjunto.

## Reglas operativas

- Los registros se desactivan; la interfaz no hace eliminaciones físicas.
- Un administrador pertenece a un solo conjunto.
- Un conjunto inactivo no acepta nuevas asignaciones ni administradores reactivados.
- Al desactivar un conjunto o un administrador se cierran sus sesiones activas.
- Las contraseñas exigen entre 12 y 128 caracteres y se guardan mediante el algoritmo de Better Auth.
- Cada cambio incluye usuario, fecha, registro afectado, valores relevantes e información de la solicitud en auditoría.

## Seguridad

Las acciones del servidor vuelven a comprobar la sesión y el rol `SUPERADMIN`; no confían en datos
de autorización enviados por el formulario. PostgreSQL permite al superadministrador operar unidades
y consultar o crear auditoría global, mientras conserva el aislamiento de los administradores de
conjunto.
