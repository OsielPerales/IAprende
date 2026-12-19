# Validación de versiones de iAprende — 19 de diciembre de 2026

**Base Git verificada:** `mejora/ia-fase2` @ `dbab2dd809d4f167d954e83c20518cd4c6fc7713`.

**Alcance autorizado:** revisión de código en una rama separada si se superan las pruebas. No hay autorización para staging, producción, despliegues, cambios de datos reales, uso de proveedores IA reales ni envío externo de notificaciones.

Entorno: Node v22.22.0, Java 21, Firestore Emulator v1.19.8, Chromium Headless Shell 141 (Playwright). Los tres lockfiles se instalaron con `npm ci`. Todas las escrituras de prueba se realizaron sobre el proyecto ficticio local `demo-iaprende`; las cuentas, grupos, cursos, notas y avisos son sintéticos.

## Resultados reproducibles

| Prueba | Resultado |
| --- | --- |
| `npm test` | 122/122 en 17 suites |
| `npm run test:versions` | 8/8 |
| `npm run test:rules` | 22/22 en emulador |
| `npm run test:academy` | 4/4 escenarios: 3 de versiones, 1 auditoría |
| `npm run build` | Web TypeScript/Vite compilada |
| `npm --prefix functions run build` | Functions compilado |
| `npm --prefix mcp-server run build` | MCP standalone compilado |
| `npm run build:review` | Compilación de revisión |
| `npm run test:mobile` | Recorrido visual de roles, 26 comprobaciones a 360/390/768/1440 px |
| `npm run test:versions:ui` | Recorrido real local docente/alumno con Auth/Firestore, HTTP y navegador |

Las 156 pruebas enumeradas por los runners (122+8+22+4) se distinguen de los recorridos de navegador; no son usuarios reales. Los logs del emulador muestran denegaciones intencionales en las pruebas negativas de reglas; esas denegaciones son el resultado esperado.

## Escenario integrado

1. Docente autenticado abre una v1 publicada y comprueba que no se puede editar.
2. Crea un borrador cuyo ID y bloques son distintos. Edita la descripción, compara y confirma una actualización requerida. La publicación v2 conserva la v1.
3. Alumno autenticado abre el aviso desde la campana, contesta un cuestionario de v2 y persiste `curso_id`, `version_hash`, `grupo_id_entrega`; la nota de v1 permanece en 100.
4. Docente restaura v1 como un borrador y lo publica como v3, sin reescribir v1/v2 ni producir un aviso no solicitado.
5. Se comprueba un único aviso, ausencia de errores de página y ausencia de peticiones a backend real. En el recorrido visual independiente, también se verifica la interfaz de solo lectura y el borrador editable.

## Correcciones realizadas en la validación

- Se recuperó el checkout auténtico después de resolver el certificado local y se aplicaron los 14 archivos de bases verificados.
- Se rechazó acceso de alumnos antes de la transacción de publicación, se adaptó el test de la calificación a los manifiestos y se incluyeron las dependencias de versionado en el build MCP.
- Se ensayó una doble petición concurrente de creación y publicación, el criterio de avance sin examen y con varios cuestionarios; cuando no hay cuestionario el progreso por sí mismo no demuestra competencia.
- Se bloqueó la publicación inicial de un legado retirado si quedan eventos, progreso o respuestas históricas. Se conserva la historia detectable.
- Se corrigió el desbordamiento horizontal de la vista publicada a 360 px. La prueba local del recorrido real reveló que la campana no se montaba para alumnos; se habilitó y se ajustó el panel para móvil.
- Se incorporaron los nuevos runners a la CI de verificación; no hay trabajo de despliegue.

El primer intento del navegador completo del sistema falló por sus binarios/restricciones del entorno. Se instaló Chromium Headless Shell y se ejecutaron las suites. Un intento de la prueba visual mientras se editaba el frontend fue interrumpido por una recarga en caliente; se repitió sobre fuentes estables.

## Límites que deben permanecer visibles

El éxito local no certifica las bases de producción. Los archivos externos vía URL no están sellados a nivel de bytes, las lecturas globales autenticadas de la fase 2 aún no aíslan borradores por confidencialidad, no se reconstruyen evidencias eliminadas y los avisos requeridos no son un sistema formal de recertificación. La migración de históricos y enlaces no canónicos, el volumen transaccional, el inventario de medios y la estrategia de reversión deben verificarse en un entorno de staging autorizado. No se han probado Gemini ni otros proveedores reales. La compilación advierte sobre el tamaño de los chunks existentes; se recomienda optimización posterior.

Ver [VERSIONES_CURSOS.md](VERSIONES_CURSOS.md) para arquitectura y criterios de paso a piloto.
