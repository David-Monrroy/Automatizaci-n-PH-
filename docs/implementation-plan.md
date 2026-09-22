# Plan de implementación

## Fase 0 — Definición

Arquitectura, modelo, seguridad, convenciones y criterios de aceptación.

**Estado:** completada.

## Fase 1 — Base segura

Aplicación, autenticación, perfiles, conjuntos, asignaciones, unidades, paneles y pruebas RLS.

**Estado:** completada. El superadministrador gestiona conjuntos, administradores y asignaciones.
Puede consultar la auditoría global, pero PostgreSQL le impide crear o modificar apartamentos. Las
operaciones sensibles revocan sesiones cuando corresponde y quedan registradas en auditoría.

## Fase 2 — Primer flujo completo

Propietarios, relación con unidades, vehículos, mascotas, formulario público de solicitudes, aprobación transaccional y auditoría.

**Estado:** completada. Incluye el bloque interno de propietarios, relaciones con unidades, vehículos
y mascotas; formularios públicos por conjunto; verificación por correo; bandeja administrativa;
aprobación y rechazo transaccionales; actualización integral de los datos e historial de auditoría.

## Fase 3 — Operación complementaria

Empleados autorizados, operadores turísticos y proveedores.

**Estado:** completada. Los tres módulos incluyen gestión interna, formularios públicos
independientes, verificación por correo, aprobación y rechazo transaccionales, auditoría y
aislamiento RLS. Empleados y operadores se relacionan con propietarios y apartamentos; proveedores
se identifican de forma única por documento o NIT dentro de cada conjunto.

## Fase 4 — Mantenimientos

Planes recurrentes, ejecuciones, notificaciones, tokens seguros, evidencias y revisión.

**Estado:** completada. La recurrencia queda bajo confirmación del administrador: cada nueva fecha
se programa manualmente. El trabajo diario registra y envía recordatorios sin duplicados, genera
tokens de evidencia de un solo uso y continúa procesando los demás registros cuando uno falla. Los
archivos son privados y la aprobación de la evidencia finaliza el mantenimiento en una transacción.

## Cierre de automatización de solicitudes

**Estado:** completado. Las solicitudes públicas ya cubren propietarios, empleados autorizados,
operadores turísticos, proveedores, mantenimientos y actividades. Cada flujo mantiene la secuencia:
formulario, verificación por correo, solicitud pendiente, aprobación o rechazo administrativo,
actualización transaccional del registro, auditoría visible en Historial y notificación al solicitante.

## Fase 5 — Gestión e informes

Dashboard definitivo, exportación a Excel y generación de PDF.

## Fase 6 — Piloto

Depuración de datos, importación de Las Tres Carabelas, pruebas de aceptación, respaldos, observabilidad y salida controlada a producción.

## Cierre de cada fase

Una fase termina únicamente cuando compila, pasan sus pruebas, existe una demostración verificable y la documentación refleja el resultado final.
