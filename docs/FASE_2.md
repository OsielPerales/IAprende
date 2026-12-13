# iAprende · Avance de fase 2

13 de diciembre de 2026 · Base de integración `revision/curso-v3-integrado` en `5531517`. El curso de ejemplo sigue como borrador.

## Cómo comprobar el flujo

1. Iniciar con `npm run dev:review` y elegir Maestro. Abrir el curso IA Estratégica y la vista para impartir. En teléfono, alternar entre Índice, Docente y Lección.
2. En Calificaciones, abrir Grupo de revisión y Evaluación Diagnóstica. Editar la entrega, indicar 87 y escribir un comentario. Confirmar.
3. Cambiar a Alumno y abrir Calificaciones. Verificar que aparecen el 87 % y el comentario. Los datos de este recorrido son de demostración.
4. En un entorno de pruebas conectado, solicitar una sugerencia para un cuestionario mixto. Con 60 puntos objetivos acertados y una valoración del 50 % sobre los 40 puntos abiertos, la sugerencia debe ser 80. Revisar el texto antes de guardar. Verificar la persistencia entrando desde otra sesión.

## Qué cambió

- La interfaz y las funciones comparten el cálculo de notas. Una revisión manual tiene prioridad. Si quedan preguntas abiertas sin revisar, la entrega queda pendiente.
- La consulta docente y el resumen diario cruzan inscripción y curso dentro del mismo grupo. El servicio filtra las entregas después de leerlas. El contexto automático para la consulta usa referencias numeradas y recupera localmente los nombres mencionados. El texto libre de la pregunta y los nombres de los grupos aún se envían al proveedor.
- La ruta adaptativa usa el historial del curso. La interfaz distingue la recomendación local cuando el modelo no responde correctamente. Se validan sugerencias, informes de brechas, traducciones y borradores generados antes de utilizarlos.
- La regla de comentarios acepta texto de hasta 2000 caracteres. El modelo de permisos sigue siendo institucional, como se describe en [Seguridad](SEGURIDAD.md).

## Evidencia y límites

| Comprobación | Resultado local |
| --- | --- |
| npm run check | 62 pruebas y compilación de web, Functions y MCP |
| Firestore en emulador con tests/firestore.rules.test.mjs | 18 pruebas aprobadas |
| npm run build:review y npm run test:mobile | Compilación y recorrido Chromium con tres perfiles, vista docente a 360, 390, 768 y 1440 px |
| node scripts/validate-curso-ia-v3.mjs | 33 bloques, 14 tipos y 135 minutos |

El recorrido de revisión usa datos simulados. Las pruebas de IA usan respuestas controladas. Se repitió npm run check con Node 22.24.0 y Node 24.24.0. Vite advierte sobre archivos de más de 500 kB tras la minificación.

## Permisos docentes y compatibilidad

Las sugerencias y recomendaciones para terceros verifican la relación docente, alumno y curso antes de descontar cuota. El informe global queda reservado al titular y al administrador. El navegador envía `grupo_revision` al confirmar la calificación. Firestore comprueba los vínculos vigentes. Las entregas antiguas reciben ese campo al revisarlas.

Antes del despliegue, ejecutar `node scripts/check-teaching-links.mjs ID_DEL_PROYECTO` con credenciales de lectura del entorno correspondiente. La consulta lee todas las inscripciones y asignaciones, por lo que genera lecturas facturables fuera del emulador. Imprime conteos sin nombres ni identificadores. Si detecta campos incompletos o identificadores distintos de `grupoId_alumnoId` y `cursoId_grupoId`, termina con error. Revisar esos registros antes de activar las reglas. El script no modifica datos ni verifica la existencia de los documentos referenciados.

Validar primero en staging. Coordinar la actualización web y las reglas porque la interfaz anterior carece de grupo de revisión y no podrá guardar la primera nota. Comprobar el flujo de aprobación, la calificación y la revocación de permisos tras una baja. La comprobación local utilizó el emulador y datos sintéticos.

## Próximos pasos antes de uso con datos reales

1. Restringir también la lectura de entregas y solicitudes. Migrar los registros y sustituir las consultas institucionales por consultas acotadas antes de endurecer las reglas de lectura. Definir quién autoriza nuevas asignaciones y matrículas si se requiere separación entre instituciones.
2. Validar en staging con dos sesiones, autenticación real y un proveedor de IA configurado. Medir tiempos, costos y calidad frente a una rúbrica docente. Comprobar que los reintentos del resumen no duplican notificaciones.
3. Repetir en teléfono físico con conexión intermitente. Medir la carga inicial y separar las rutas más pesadas antes de publicar.

## Orquestación de IA y consumo diario

En Administración, abrir **Actividad de IA**, elegir un día UTC y pulsar Actualizar. La vista de revisión incluye un ejemplo de 16 solicitudes y 6250 tokens. En la aplicación conectada se consulta un documento diario de Firestore. Una fecha vacía indica ausencia de métricas registradas.

| Familia de tareas | Variable de Functions | Límite de salida por tarea en tokens |
| --- | --- | --- |
| Evaluación de respuestas y diseño de cursos | ANTHROPIC_REASONING_MODEL | 600 y 3000 |
| Asistente, simulador y evaluación de prompts | ANTHROPIC_MODEL | Hasta 4000, 1500 y 600 |
| Consultas, brechas y ruta adaptativa | ANTHROPIC_MODEL | 400, 600 y 400 |
| Traducción y resumen diario | ANTHROPIC_MODEL | 2000 y 200 |

El servidor decide la familia. Sin variables adicionales se mantienen Sonnet para evaluación abierta y diseño, y Haiku para las demás tareas. El cambio abarca las llamadas de Firebase Functions. El servidor MCP independiente conserva su propio cliente.

- Las cuotas HTTP se aplican antes de la inferencia. El orquestador puede repetir una vez la llamada ante un rechazo 429, 503 o 529 si la espera indicada es de hasta tres segundos. Si falta la cabecera espera entre medio segundo y un segundo. Ante tiempo agotado o errores de validación no repite la operación.
- Cada ejecución intenta sumar sus contadores en un documento de ai_metrics mediante incrementos atómicos. Se midieron 12 escrituras concurrentes en el emulador, con 8 solicitudes de asistente y 4 de evaluación. Los totales fueron 108 tokens de entrada y 120 de salida.
- Solo un administrador puede leer una fecha. El cliente no puede listar ni modificar la colección. Los contadores excluyen textos, nombres e identificadores de alumnos. El registro añade una escritura por ejecución y puede perder eventos si Firestore falla.
- Los fallos del panel corresponden al proveedor, respuestas vacías o truncadas. La validación pedagógica y las escrituras posteriores están fuera de esta medición. Los tokens informados no equivalen a una factura. Quedan pendientes presupuestos monetarios, segmentación por institución y pruebas de carga reales.
- Publicar las reglas y las funciones junto con la interfaz en staging antes de verificar el consumo con una cuenta administradora y un proveedor conectado.
