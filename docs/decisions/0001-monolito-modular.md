# ADR 0001: monolito modular

## Estado

Aceptada.

## Decisión

Usar una sola aplicación Next.js con módulos de dominio internos y PostgreSQL como base de datos.

## Motivo

El sistema pertenece a un solo cliente, el equipo es pequeño y los flujos comparten transacciones. Separar servicios desde el comienzo aumentaría despliegues, fallos y costos sin resolver una necesidad actual.
