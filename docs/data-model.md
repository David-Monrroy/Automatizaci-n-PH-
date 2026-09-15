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
