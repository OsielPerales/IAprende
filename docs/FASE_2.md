# iAprende · Avance de fase 2

14 de diciembre de 2026 · Base de integración `revision/curso-v3-integrado` en `5531517`. El curso de ejemplo sigue como borrador.

Ver la [guía de las nuevas páginas](GUIA_INTERFAZ.md) y [auditoría pedagógica y diseño avanzado](ACADEMIA_Y_AUDITORIA.md).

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
| npm run check | 116 pruebas y compilación de web, Functions y MCP |
| Firestore en emulador con tests/firestore.rules.test.mjs | 20 pruebas aprobadas |
| Firestore en emulador con tests/academy.emulator.mjs | 1 prueba de integración aprobada |
| npm run build:review y npm run test:mobile | Compilación y recorrido Chromium con tres perfiles, Administración a 360, 768 y 1440 px y vista docente a 360, 390, 768 y 1440 px |
| node scripts/validate-curso-ia-v3.mjs | 33 bloques, 14 tipos y 135 minutos |

El recorrido de revisión usa datos simulados. Las pruebas de IA usan respuestas controladas. La validación del director se ejecutó con Node 22.24.0. Vite advierte sobre archivos de más de 500 kB tras la minificación.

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
| Evaluación de respuestas y diseño de cursos | GEMINI_REASONING_MODEL | 600 y 8000 |
| Asistente, simulador y evaluación de prompts | GEMINI_MODEL | Hasta 4000, 1500 y 600 |
| Consultas, brechas y ruta adaptativa | GEMINI_MODEL | 400, 600 y 400 |
| Traducción y resumen diario | GEMINI_MODEL | 2000 y 200 |

Gemini es el proveedor predeterminado. Las funciones y el servidor MCP local comparten código. Consultar la [guía de cambio de proveedor](PROVEEDORES_IA.md) para usar Anthropic.

- Las cuotas HTTP se aplican antes de la inferencia. El orquestador puede repetir una vez la llamada ante un rechazo 429, 503 o 529 si la espera indicada es de hasta tres segundos. Si falta la cabecera espera entre medio segundo y un segundo. Ante tiempo agotado o errores de validación no repite la operación.
- Cada ejecución intenta sumar sus contadores en un documento de ai_metrics mediante incrementos atómicos. Se midieron 12 escrituras concurrentes en el emulador, con 8 solicitudes de asistente y 4 de evaluación. Los totales fueron 108 tokens de entrada y 120 de salida.
- Solo un administrador puede leer una fecha. El cliente no puede listar ni modificar la colección. Los contadores excluyen textos, nombres e identificadores de alumnos. El registro añade una escritura por ejecución y puede perder eventos si Firestore falla.
- Los fallos del panel corresponden al proveedor, respuestas vacías o truncadas. La validación pedagógica y las escrituras posteriores están fuera de esta medición. Los tokens informados no equivalen a una factura. Quedan pendientes presupuestos monetarios, segmentación por institución y pruebas de carga reales.
- Publicar las reglas y las funciones junto con la interfaz en staging antes de verificar el consumo con una cuenta administradora y un proveedor conectado.

## Memoria académica y tutor

El inicio del alumno calcula el avance de cada curso activo con los bloques vigentes, el progreso del titular y sus entregas. Consulta un documento de progreso por curso al abrir el panel. El botón Continuar lleva al primer bloque pendiente en orden. Abrir curso conserva la posición local cuando existe. Si falta, el visor busca el primer pendiente. El último bloque se puede marcar como visto.

Cada cuestionario requiere una entrega para contar como recorrido. Si hay varias, se usa la más reciente por fecha de envío. Una entrega pendiente de revisión se muestra aparte y no reduce el promedio. El promedio general pondera por igual las evaluaciones calificadas de los cursos activos. Las actividades vistas no demuestran por sí solas dominio académico.

El tutor usa la lección y hasta dos intercambios previos de la conversación actual. El historial se reinicia al cambiar de bloque, cuenta o curso, o al cambiar la opción de compartir avance. Cerrar y volver a abrir el panel dentro del mismo bloque conserva el hilo. La aplicación no escribe el chat en el expediente.

Compartir avance está desactivado inicialmente. Al activarlo, el alumno ve el resumen que se adjunta a su siguiente pregunta. Incluye conteos y una pauta didáctica. Los intervalos iniciales son menos de 70 para explicación guiada, 70 a 89 para práctica y 90 o más para un reto. Sin notas se pide explorar conocimientos previos. Son criterios de orientación y no afectan la calificación. El resumen excluye identificadores, notas exactas, comentarios y respuestas de evaluaciones. El texto que escribe el usuario en el chat sí se envía en modo conectado.

En la revisión móvil, avanzar dos bloques, volver al anterior y abrir el inicio. Con las dos entregas de ejemplo aparecen cuatro bloques completados. Continuar debe abrir el tercero, que es el primero pendiente. Abrir el tutor, activar el resumen, enviar una pregunta y desactivar la opción para limpiar el hilo. El modo de revisión simula las respuestas. Queda pendiente comprobar la sincronización entre dos dispositivos conectados al mismo proyecto.

## Competencias y práctica por curso

En el editor de cuestionarios, asignar el mismo nombre de competencia a dos o más preguntas de opción múltiple. Añadir una pista específica por pregunta. Para cuestionarios anteriores, las etiquetas son opcionales. Un cuestionario sin etiquetas conserva su calificación y queda fuera del cálculo de competencias. Los generadores de cursos y cuestionarios solicitan estos campos al proveedor. El maestro debe revisar la correspondencia antes de publicar.

| Estado orientativo | Criterio inicial |
|---|---|
| Sin evidencia | Ninguna respuesta válida |
| Por reforzar | Al menos un error |
| Evidencia parcial | Solo aciertos, pero faltan preguntas o solo existe una |
| Objetivo alcanzado | Todas las preguntas correctas y al menos dos respuestas |

Cada reactivo cuenta una vez, independientemente de su puntuación. Se toma la última entrega de cada alumno por bloque. El motor omite preguntas abiertas, opciones inválidas y elementos sin etiqueta. La nota manual se conserva. La vista docente agrupa a los alumnos inscritos por curso asignado sin sumar duplicados. La evaluación es formativa y no acredita una competencia profesional.

Para verificar con datos de ejemplo, abrir Calificaciones y desplegar el grupo como maestro. El resumen identifica a un alumno que requiere refuerzo en Verificación de resultados. Como alumno, elegir Repasar en el inicio, seleccionar una opción incorrecta y revisar la pista. Corregir la opción y recargar. La evaluación conserva su 75 %. La práctica es local y no produce una segunda entrega ni un cambio de estado. Para obtener evidencia adicional el docente puede crear otra evaluación.

Los indicadores se calculan con las preguntas vigentes. Cambiar las etiquetas, opciones o claves después de recibir entregas puede alterar la interpretación histórica. Conviene crear otra versión del cuestionario si cambia su contenido. La actualización del ejemplo no modifica los cursos ya guardados en Firestore.

## Diseño de cursos y tutoría por actividad

En Cursos → Generar con IA se muestran de 3 a 12 bloques. Web, Functions y MCP proponen siete por defecto. En el enfoque integral se genera una lección HTML, una infografía, una escena de observación, tarjetas, una simulación de decisiones, una lista de verificación y el cuestionario. Al aumentar la longitud se añaden reflexión, dilema, bitácora, portada y una segunda simulación. El [director pedagógico](RUMBO_IAPRENDE.md) adapta esta secuencia integral al objetivo y la longitud. El modelo proporciona contenido y el servidor construye cada actividad antes de guardar el borrador en un lote.

- Las simulaciones del generador de cursos usan elementos HTML nativos y texto escapado. Se pueden probar sin credenciales en el diálogo de generación de la versión de revisión.
- En Imagen → Editar, revisar la escena, generar y elegir Usar ilustración o Descartar. Antes de aceptar, comprobar exactitud y texto alternativo. El editor comprime el resultado a JPEG de hasta 1100 píxeles y menos de 500 000 caracteres en el documento. Para muchos cursos ilustrados conviene migrar los archivos a almacenamiento de objetos y medir el coste de las lecturas.
- El tutor usa descripciones, instrucciones y conceptos del bloque. En las imágenes se basa en el texto proporcionado. Las tarjetas comparten el frente. El cuestionario queda fuera del tutor.
- La comprobación en staging debe cubrir generación real de un borrador, revisión visual, recarga del editor, proyección y lectura como alumno. Verificar tiempos y coste antes de habilitarlo en producción.
