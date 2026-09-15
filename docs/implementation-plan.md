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

**Estado:** iniciada. El bloque interno de propietarios, relaciones con unidades, vehículos y mascotas
está implementado. Los apartamentos se escriben al registrar al propietario y se crean o reutilizan
automáticamente dentro del conjunto. La bandeja interna de solicitudes y su aislamiento por conjunto
están implementados. El formulario público por conjunto registra nuevas solicitudes, actualizaciones
y eliminaciones de propietarios con apartamentos, vehículos y mascotas en un solo envío. La
verificación por correo, el límite por IP y los intentos máximos también están implementados. El
siguiente bloque corresponde a la aprobación y el rechazo transaccionales.

## Fase 3 — Operación complementaria

Empleados autorizados, operadores turísticos y proveedores.

## Fase 4 — Mantenimientos

Planes recurrentes, ejecuciones, notificaciones, tokens seguros, evidencias y revisión.

## Fase 5 — Gestión e informes

Dashboard definitivo, actividades, exportación a Excel y generación de PDF.

## Fase 6 — Piloto

Depuración de datos, importación de Las Tres Carabelas, pruebas de aceptación, respaldos, observabilidad y salida controlada a producción.

## Cierre de cada fase

Una fase termina únicamente cuando compila, pasan sus pruebas, existe una demostración verificable y la documentación refleja el resultado final.
