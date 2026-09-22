# Arquitectura

## Enfoque

El sistema es un monolito modular: una aplicación Next.js contiene la interfaz y la lógica del servidor, mientras PostgreSQL conserva datos, restricciones, transacciones y políticas de acceso.

## Componentes de producción

1. Servicio web Next.js en Railway.
2. PostgreSQL en Railway, accesible por red privada.
3. Bucket privado compatible con S3 para evidencias.
4. Trabajo programado diario para recordatorios.
5. Trabajo programado frecuente para correos pendientes y reintentos.

Los trabajos programados utilizarán el mismo repositorio con comandos de inicio distintos. Redis no forma parte de la arquitectura inicial; la tabla de salida de PostgreSQL será suficiente para el volumen previsto.

El recordatorio diario ejecuta `npm run jobs:maintenance-reminders`. En Railway debe configurarse
como un servicio Cron separado con horario `0 12 * * *`, equivalente a las 7:00 a. m. de Bogotá.

## Módulos

- Acceso y sesiones.
- Superadministración.
- Conjuntos y unidades.
- Propietarios, vehículos y mascotas.
- Solicitudes.
- Empleados y operadores.
- Proveedores.
- Mantenimientos, recordatorios y evidencias.
- Actividades e informes.
- Auditoría y notificaciones.

Los módulos no acceden directamente entre sí desde la interfaz. Las operaciones de negocio viven en servicios del servidor y las operaciones críticas se ejecutan dentro de transacciones.

## Ambientes

- Local: Docker y datos de demostración.
- Pruebas: base aislada y datos descartables.
- Producción: servicios y secretos propios en Railway.
