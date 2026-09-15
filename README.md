# Gestión de Propiedad Horizontal

Aplicación web para un único cliente que administra varios conjuntos residenciales con aislamiento estricto de información.

## Estado

- Fase 0: arquitectura y decisiones documentadas.
- Fase 1: autenticación, conjuntos, asignaciones, unidades y aislamiento por conjunto.
- GitHub y Railway: pendientes hasta contar con las cuentas y los proyectos remotos.

## Requisitos locales

- Node.js 22 o superior.
- Docker Desktop.

## Inicio rápido

1. Copiar `.env.example` como `.env` y cambiar `BETTER_AUTH_SECRET`.
2. Ejecutar `docker compose up -d`.
3. Ejecutar `npm install`.
4. Ejecutar `npm run db:migrate`.
5. Ejecutar `npm run db:seed`.
6. Ejecutar `npm run dev`.

Los usuarios de demostración se describen al finalizar `npm run db:seed`. Las contraseñas solo se crean en desarrollo.

## Validaciones

- `npm run check`: estilo, tipos y pruebas unitarias.
- `npm run test:db`: pruebas de aislamiento RLS contra PostgreSQL.
- `npm run build`: compilación de producción.

La documentación técnica se encuentra en [`docs`](./docs/README.md).
