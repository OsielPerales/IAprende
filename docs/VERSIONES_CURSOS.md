# iAprende · Publicaciones inmutables y aprendizaje continuo

Implementación candidata para revisión de Desarrollos Elaborados. Base: `mejora/ia-fase2` @ `dbab2dd809d4f167d954e83c20518cd4c6fc7713`. El 19-12-2026 se clonó la rama y se verificaron los 14 blobs de la propuesta antes de aplicarla. Las pruebas usan exclusivamente datos sintéticos y el proyecto local `demo-iaprende`. No se autorizó despliegue, ni cambios de producción.

## Modelo y decisiones

Cada edición publicada tiene un ID físico de curso y bloques exclusivos. Se mantienen las colecciones `cursos`, `bloques`, `respuestas`, `progreso_alumno`, `curso_grupos` y `notificaciones`. Así se preservan rutas y referencias históricas. `academy_course_families` guarda la cabeza, secuencia y borrador único; `academy_course_versions` conserva manifiestos con huella SHA-256 del contenido JSON canónico, número, padre, origen, IDs/huellas de bloques y actor/fecha; `academy_publications` conserva eventos. `academy_version_events` registra descarte. Son colecciones de escritura exclusiva del servidor. El contenido publicado queda congelado para cliente y MCP; la cuenta de servicio y personas con IAM privilegiado pueden alterar documentos, pero el auditor detecta desajustes con el manifiesto. No es almacenamiento WORM ni defensa ante un administrador que altere a la vez contenido y manifiesto. Los recursos externos por URL no son inmutables a nivel de bytes; antes de producción se requiere inventario de medios y almacenamiento versionado o hash del archivo.

1. Crear curso / borrador inicial y publicar con `inspect` como barrera pedagógica.
2. Para un curso legado ya publicado, registrar una línea base actual explícitamente. No inferir que los bloques eran iguales al realizar entregas antiguas.
3. Abrir versión vigente y crear actualización. El servidor copia contenido con nuevos IDs y linaje de bloques; no copia notas, progreso, decisiones o resultados. Si existe ficha pedagógica, copia únicamente el brief en modo semiautomático y crea un informe sin entregas.
4. Editar el borrador, consultar el auditor y comparar con la base. Se muestran cambios de ficha, bloques nuevos, modificados o retirados y cambios de cuestionario. La publicación comprueba nuevamente la huella de base, la huella aprobada del borrador, la cabeza, el titular y el auditor dentro de la transacción. Cualquier cambio posterior invalida la aprobación. Un borrador idéntico no se publica.
5. Elegir sin aviso, repaso recomendado o actualización requerida. Las dos últimas exigen nota y confirmación humana. La nueva versión hereda los grupos de la cabeza actual; las versiones anteriores conservan sus asignaciones. Las notificaciones de aplicación son deterministas por alumno y versión, se crean en la misma transacción y enlazan al nuevo curso. No se envía email ni WhatsApp. La política requerida comunica la necesidad de repasar, no impone aún una obligación formal con plazo o certificación.
6. Restaurar eligiendo una versión histórica, que se copia a un borrador cuyo padre es la cabeza vigente. Revisión, comparación y aprobación antes de publicar un número nuevo. Descartar libera el borrador y conserva su historial sin borrar contenido.

## Trazabilidad y audiencia

Las entregas nuevas fijan `curso_id`, `bloque_id`, `version_hash` y `grupo_id_entrega`. Reglas comprueban que el examen está publicado, huella de la versión, alumno, grupo y asignación; el ID de respuesta sigue la convención del cliente y no se puede cambiar la referencia en una revisión de nota. La auditoría de resultados usa exclusivamente registros vinculados a la huella comprobada, sin depender de la membresía actual. La calificación asistida por IA comprueba la versión y rechaza entregas sin huella verificable antes de llamar al proveedor. No hay recálculo de notas ni migración silenciosa de respuestas antiguas. Las calificaciones manuales pueden revisarse por los permisos existentes; el historial de cada revisión de nota no se incorpora en esta fase. Las pantallas y analítica heredadas aún pueden mostrar calificaciones calculadas a partir del contenido legado; deben identificarse y corregirse en staging antes de certificar el pasado.

Aviso: alumnos que aún pertenecen a grupos asignados a la versión vigente, han completado todos los bloques de una versión anterior y entregaron todos sus cuestionarios, si existen. Un curso sin cuestionarios puede generar avisos con el avance completo, sin certificar competencia. Se admite evidencia de avance del legado adoptado para avisos, no como certificación del aprendizaje. No se avisa a usuarios externos o retirados de grupos; no se presume finalización cuando falte evidencia. Los alumnos con progreso parcial mantienen su versión. Una persona puede aparecer en varias versiones y grupos, pero recibe un solo aviso por actualización. El progreso sigue siendo un registro del alumno, no una prueba de competencia. Se conservan todas las versiones en Mis Cursos con etiqueta de versión; no se cambia automáticamente la inscripción histórica.

## Seguridad y límites del piloto

- Funciones autenticadas y autorización titular/admin; no se introducen llamadas a IA ni proveedores externos.
- Reglas protegen cambios de dueño, linaje, publicación, edición/borrado/movimiento de bloques y escrituras de manifiestos. El MCP con Admin SDK ahora comprueba que el curso es un borrador activo en transacción.
- Permanece el modelo de lectura de una institución de la fase 2: los listeners globales leen cursos y bloques para usuarios autenticados. Los borradores se separan en escritura y ciclo de vida, no en confidencialidad de lectura. La separación institucional y restricción de lectura requieren rediseñar listeners y reglas.
- Límite inicial 100 bloques, 100 grupos, 300 alumnos elegibles, 20 versiones previas y 350 escrituras estimadas por operación de publicación. Si supera el límite, falla sin publicar parcialmente. Escala posterior: outbox transaccional paginado con reintentos y métricas; no activar masivamente sin pruebas de carga. Las consultas de historial también pueden superar tiempo o tamaño de transacción; el piloto debe medirlo.
- La migración de datos legados debe inventariar cursos previamente retirados, documentos huérfanos, grupos con IDs no canónicos y URLs mutables. El servidor impide una primera publicación si detecta un evento previo, progreso o entregas históricas; no puede detectar historia ya eliminada. No autorizar despliegue hasta completar el inventario, conservar copias y probar reglas. La entrega nueva presupone vínculos canónicos, y se rechaza cuando no existen.

## Validación y criterios de aceptación

La propuesta del 16-12-2026 tenía ocho pruebas aisladas aprobadas. La segunda sesión recuperó el checkout real, instaló dependencias a partir de los tres lockfiles y ejecutó el código integrado. Se corrigieron las regresiones de la barrera HTTP, la simulación de calificación y el empaquetado del MCP standalone. Se amplió el criterio de finalización para cursos sin examen o con múltiples cuestionarios, se agregó detección de versiones legadas retiradas con evidencia y se verificó publicación concurrente.

Comandos reproducibles (Node 22, Java 21):

```bash
npm ci
npm --prefix functions ci
npm --prefix mcp-server ci
npm run check
npm run test:rules
npm run test:academy
npm run build:review
npx playwright install chromium
npm run test:mobile
npm run test:versions:ui
```

`npm run check` incluye las pruebas sintéticas nuevas y las compilaciones de web, Functions y MCP. `test:rules` y `test:academy` usan el proyecto ficticio local; nunca usar un ID real. Se agregaron pruebas de versiones a la CI de verificación, sin introducir despliegues ni acciones de escritura en producción.

El recorrido `test:versions:ui` usa Playwright y Auth/Firestore locales con los handlers HTTP compilados. Comprueba la operación desde la interfaz y bloquea las solicitudes fuera de localhost.

Antes de autorizar una implementación en staging o producción:

- Verificar la UI con cuentas sintéticas y dos dispositivos, la entrega de cuestionarios y navegación desde notificaciones. No invocar proveedores reales en las pruebas de esta rama.
- Inventariar y respaldar datos legados con autorización, detectar antiguas versiones no verificables, migrar enlaces no canónicos y medios. Probar rollback de código sin reactivar escrituras sobre publicaciones; la reversión del código no debe revertir los datos.
- Obtener autorización separada para staging/producción; no habilitar mensajes externos. Una revisión de código no es autorización de despliegue.

## Siguiente etapa

Bandeja de actualización requerida con plazo, responsable, evidencia del repaso, estado y evaluación de transferencia; registrar revisiones de calificación y consolidar informes comparables por competencia; versionar archivos multimedia; completar separación de lectura por organización y grupos; distinguir versiones históricas en analítica ejecutiva. El auditor debe recomendar una acción, no reescribir un curso por cuenta propia.

## Ampliación del 19-12-2026: aprendizaje continuo

Se implementa la bandeja de obligaciones con plazo, expediente versionado, evidencia y revisión humana, medición por reactivos comparables y manifiesto de multimedia. Véase [Aprendizaje continuo](APRENDIZAJE_CONTINUO.md) para contratos, límites, seguridad y comportamiento histórico. La calificación y separación de publicaciones se conservan. La integración incluye el auditor pedagógico y pruebas de emulador/GUI.
