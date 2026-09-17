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

**Estado:** iniciada. Los módulos de proveedores y empleados autorizados están implementados. El
segundo incluye gestión interna, relación con propietarios y apartamentos, formulario público
independiente, verificación por correo, aprobación y rechazo, vigencia automática, auditoría y
aislamiento RLS. El siguiente bloque corresponde a operadores turísticos y luego se completará la
integración pública de proveedores.

## Fase 4 — Mantenimientos

Planes recurrentes, ejecuciones, notificaciones, tokens seguros, evidencias y revisión.

## Fase 5 — Gestión e informes

Dashboard definitivo, actividades, exportación a Excel y generación de PDF.

## Fase 6 — Piloto

Depuración de datos, importación de Las Tres Carabelas, pruebas de aceptación, respaldos, observabilidad y salida controlada a producción.

## Cierre de cada fase

Una fase termina únicamente cuando compila, pasan sus pruebas, existe una demostración verificable y la documentación refleja el resultado final.
