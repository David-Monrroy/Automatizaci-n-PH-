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
