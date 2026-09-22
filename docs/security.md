# Seguridad y aislamiento

## Capas

1. Better Auth valida identidad, contraseña y sesión.
2. El servidor comprueba que perfil, conjunto y asignación estén activos.
3. Todas las operaciones reciben el contexto del usuario desde la sesión; nunca desde un campo enviado por el navegador.
4. PostgreSQL aplica RLS sobre cada tabla operativa.
5. Llaves foráneas compuestas evitarán relaciones entre registros de conjuntos distintos.

La aplicación mantiene una conexión limitada a las tablas de autenticación y otra conexión operativa que inicia con el rol `app_runtime`. La primera solo resuelve sesiones e identidad; los módulos de negocio no pueden importarla.

## Contexto de PostgreSQL

Cada transacción operativa configura de forma local:

- `app.current_user_id`
- `app.current_tenant_id`
- `app.current_role`

Después cambia al rol restringido `app_runtime`. Las variables desaparecen al terminar la transacción y no se filtran entre conexiones reutilizadas.

## Reglas

- Un administrador consulta y modifica únicamente su `conjunto_id`.
- El superadministrador gestiona conjuntos y usuarios.
- Las tablas críticas usan eliminación lógica.
- La auditoría no permite actualización ni eliminación desde la aplicación.
- Los archivos son privados y se consultan mediante enlaces temporales.
- Los secretos nunca se guardan en Git.

## Formularios públicos

El contexto `PUBLICO` solo puede resolver el conjunto activo indicado por el `slug`. Puede crear una
solicitud en estado `PENDIENTE_VERIFICACION`, consultar su verificación y realizar una única
transición a `PENDIENTE` después de validar el código. No puede consultar solicitudes ya pendientes,
aprobadas o rechazadas.

Los códigos se protegen con HMAC-SHA256 usando el secreto del servidor. Vencen en 10 minutos, tienen
cinco intentos y el registro de IP aplica un límite de cinco solicitudes por hora y conjunto. Un campo
señuelo añade protección básica contra envíos automatizados.

Los formularios de proveedores localizan registros existentes mediante una función de búsqueda
exacta por conjunto, tipo de documento y número. Después de verificar el correo, RLS permite leer
únicamente el proveedor asociado con esa solicitud y bloquea el resto del directorio.

Las solicitudes públicas de mantenimientos y actividades usan funciones de búsqueda exacta para
actualización o inactivación. Mantenimientos exige proveedor verificado y código del mantenimiento;
actividades exige código y correo registrado. Después de verificar el correo, RLS solo habilita la
lectura del registro relacionado con esa solicitud incompleta.

## Evidencias privadas

Los enlaces de evidencia contienen 256 bits aleatorios. PostgreSQL conserva únicamente SHA-256,
fecha de expiración, uso y revocación. La función pública valida el token y habilita una sola
ejecución dentro del conjunto indicado por el enlace.

Los archivos aceptados son PDF, JPG, PNG y WebP, con máximo 10 MB. El servidor valida MIME y firma
binaria. En producción se almacenan en un bucket S3 privado; la descarga exige sesión administrativa
y vuelve a aplicar RLS. En desarrollo se usa `.local-storage`, excluido de Git.

## Pruebas obligatorias

Cada nueva tabla operativa debe demostrar `SELECT`, `INSERT`, `UPDATE` y `DELETE` permitidos y denegados para identidades representativas.
