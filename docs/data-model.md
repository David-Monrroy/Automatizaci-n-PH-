# Modelo inicial de datos

## Fase 1

- `users`, `sessions`, `accounts`, `verifications`: autenticación.
- `perfiles`: rol y estado operativo del usuario.
- `conjuntos`: identidad y configuración del conjunto.
- `usuario_conjuntos`: asignación entre administrador y conjunto.
- `unidades`: apartamentos o unidades privadas dentro de un conjunto.
- `auditoria`: eventos importantes e historial inmutable.

## Relaciones aprobadas para fases posteriores

- Un propietario puede estar relacionado con varias unidades.
- Una unidad puede tener varios propietarios.
- Vehículos y mascotas pertenecen a un propietario y a un conjunto.
- Cada registro operativo incluye `conjunto_id`.
- Solicitudes guardan la propuesta original y el registro objetivo, cuando pueda verificarse.
- Planes de mantenimiento generan ejecuciones individuales.
- Evidencias pertenecen a una ejecución de mantenimiento.

Los UUID son llaves internas. Los códigos visibles se generan con contadores independientes por tipo de registro y conjunto.

## Fase 2 — bloque interno implementado

- `propietarios`: identidad, contacto, observaciones y estado dentro de un conjunto.
- `propietario_unidades`: relación muchos a muchos entre propietarios y unidades, con indicador de unidad principal.
- `vehiculos`: vehículos asociados al propietario y al conjunto.
- `mascotas`: mascotas asociadas al propietario y al conjunto.

Los apartamentos se escriben manualmente durante el registro del propietario. El sistema busca la
combinación de conjunto, torre y número: reutiliza la unidad cuando ya existe o la crea internamente
cuando es nueva. El primer apartamento del formulario queda como principal. El administrador del
conjunto puede agregar más apartamentos desde la ficha del propietario.

Las relaciones usan llaves foráneas compuestas con `conjunto_id`. PostgreSQL impide vincular
registros que pertenezcan a conjuntos diferentes, incluso si la aplicación enviara identificadores
incorrectos.

## Fase 2 — bandeja de solicitudes

- `solicitudes`: operación solicitada, tipo de información, estado, solicitante, referencia,
  detalle, propuesta estructurada y relación opcional con el registro objetivo.
- Estados: pendiente de verificación, pendiente, aprobada y rechazada.
- La revisión conserva el usuario, la fecha y las observaciones administrativas.
- El vínculo `auditoria.solicitud_id` permite seguir cada aprobación desde la solicitud hasta los
  cambios aplicados.

Las solicitudes no admiten eliminación física desde la aplicación. Su acceso operativo pertenece
exclusivamente al administrador del conjunto correspondiente.

## Fase 2 — recepción pública verificada

- `solicitud_contadores`: consecutivo `SOL-000001` independiente para cada conjunto.
- `solicitud_verificaciones`: hash del código, vencimiento, intentos, confirmación, IP y referencia
  del proveedor de correo. El código de seis dígitos nunca se almacena en texto plano.
- El enlace `/c/{slug}/solicitud` resuelve únicamente conjuntos activos.
- Una solicitud pública nace como `PENDIENTE_VERIFICACION` y cambia a `PENDIENTE` cuando el código
  se confirma dentro de los 10 minutos y antes de superar cinco intentos.
- El flujo limita a cinco solicitudes por IP y conjunto durante una hora.

En local, cuando no existen credenciales de correo, la pantalla muestra el código para facilitar las
pruebas. Fuera de localhost, `RESEND_API_KEY` y `EMAIL_FROM` son obligatorias para registrar una
solicitud.

## Fase 3 — empleados autorizados

- `empleados_autorizados`: identidad única del empleado por documento dentro de cada conjunto.
- `empleado_autorizaciones`: relación entre empleado, propietario responsable y apartamento, con
  labor, días, horario, fechas de vigencia, permiso de ingreso, observaciones y estado.
- `empleado_contadores`: consecutivo visible `EMP-000001` independiente por conjunto.

Las llaves foráneas compuestas impiden relacionar empleados, propietarios o apartamentos de
conjuntos distintos. Una misma persona puede conservar una identidad y tener varias autorizaciones.
Cuando `fecha_fin` queda en el pasado, la aplicación muestra la autorización como inactiva por
vencimiento sin eliminar el registro ni perder su historial.

El formulario `/c/{slug}/empleados` identifica al propietario por documento, envía el código al
correo que ya está registrado y solo después permite consultar sus apartamentos y autorizaciones.
La solicitud permanece fuera de la bandeja administrativa hasta que el segundo formulario se envía
completamente.

## Fase 3 — operadores turísticos y proveedores

- `operadores_turisticos` conserva la identidad del operador y `operador_gestiones` lo relaciona
  con el propietario y apartamento responsables.
- `proveedores` conserva identificación por documento o NIT, servicio, contacto, frecuencia y
  vigencia contractual.
- Los formularios `/c/{slug}/operadores` y `/c/{slug}/proveedores` verifican el correo antes de
  permitir el envío definitivo. Las propuestas solo modifican los registros cuando el administrador
  las aprueba.
- En proveedores, una función de búsqueda exacta devuelve únicamente los datos mínimos necesarios
  para iniciar la verificación; el directorio completo nunca queda visible en contexto público.

## Fase 4 — mantenimientos y evidencias

- `planes_mantenimiento`: actividad reutilizable, proveedor, frecuencia de referencia, responsable,
  anticipación y requisito de evidencia.
- `mantenimiento_ejecuciones`: fechas concretas y estados pendiente, en curso, finalizada, cancelada
  o vencida. Las nuevas fechas se confirman manualmente.
- `notificaciones`: bandeja idempotente con destinatario, intentos, envío y error por ejecución.
- `evidencia_tokens`: hashes de enlaces de un solo uso con vencimiento y revocación.
- `evidencias_mantenimiento`: archivo privado, datos de ejecución y decisión administrativa.

Una aprobación actualiza evidencia y ejecución dentro de la misma transacción. Un rechazo conserva
el mantenimiento abierto y permite que el administrador emita un enlace seguro nuevo.

## Solicitudes operativas e historial

- `actividades_informe`: actividades aprobadas para consulta operativa e informes, con estado,
  responsable, solicitante y aislamiento por conjunto.
- `actividad_contadores`: consecutivo visible `ACT-000001` independiente por conjunto.
- `solicitud_notificaciones`: salida de correo para avisar al solicitante si su solicitud fue
  aprobada o rechazada, con intentos, error y llave idempotente por solicitud.

Las solicitudes de mantenimientos y actividades usan el mismo patrón público que los demás módulos:
nacen verificadas por correo, solo aparecen en la bandeja cuando el usuario completa el segundo
formulario y aplican cambios a la base de datos únicamente después de la aprobación administrativa.
La pantalla Historial consulta `auditoria` para mostrar los cambios ya almacenados por conjunto.
