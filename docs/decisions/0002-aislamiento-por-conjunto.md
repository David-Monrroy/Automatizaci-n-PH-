# ADR 0002: aislamiento por conjunto

## Estado

Aceptada.

## Decisión

Usar una base PostgreSQL compartida, `conjunto_id` en tablas operativas y RLS como última barrera de acceso.

## Motivo

Una base por conjunto complicaría migraciones, informes generales y mantenimiento. RLS, restricciones y pruebas negativas ofrecen aislamiento verificable en una sola base.
