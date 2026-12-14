# Desarrollos Elaborados · Academia iAprende

El propósito de iAprende es capturar necesidades de Desarrollos Elaborados, convertirlas en conocimiento que pueda enseñarse y evaluarse, y usar los resultados para proponer proyectos de aprendizaje, desarrollo y automatización. La academia conserva la decisión de las personas responsables en cada ciclo.

Consulta la [guía visual](GUIA_INTERFAZ.md) para elegir entre registrar una necesidad y reutilizar material de Biblioteca.

## Ejemplo de trabajo con administración

1. En Administración → Necesidades → Nueva necesidad, escribir un título público como «Registro de incidencias». En la ficha privada registrar la dificultad recurrente y qué evidencia demostraría una mejora. La primera operación guarda la ficha, el informe inicial y un borrador vacío en un lote. También se puede iniciar desde Editar en un curso existente.
2. Abrir Diseño y seguimiento. Elegir un objetivo, nivel, tiempo disponible, meta de promedio, mínimo de alumnos calificados y destino. Los valores iniciales de 45 minutos, 80 % y cinco alumnos son propuestas editables. No acreditan significación estadística.
3. Guardar y auditar. El director sugiere entre cuatro y doce bloques según el tiempo. Las personas principiantes reciben una explicación inicial y las avanzadas comienzan con un reto cuando hay al menos cuatro bloques. La propuesta distribuye tiempo para explicar, practicar y evaluar. Se puede cambiar antes de generar.
4. En un borrador vacío con ficha, elegir Generar bloques en este borrador. Revisar el texto de evidencia que se compartirá con el proveedor y se guardará en el curso. El texto interno de la necesidad no se envía automáticamente. Si el borrador cambia mientras se genera, se cancela la escritura. En cursos con contenido se puede preparar otro borrador independiente. Repetir la auditoría tras editar.
5. En Auditor pedagógico, abrir cada bloque señalado. El servidor revisa de nuevo al publicar. La ficha privada no es obligatoria para publicar un curso convencional. La publicación exige una acción explícita del titular o del administrador.
6. Consultar la bandeja de Necesidades → Revisiones. Abrir el informe, revisar el punto de inflexión, documentar la decisión y aceptar la estrategia, pedir ajustes o crear una propuesta. Una decisión se registra una sola vez por versión. Pedir ajustes deja constancia en administración, sin mensajes externos.
7. Las propuestas se pueden descargar en JSON desde la bandeja. Incluyen la necesidad interna, evidencia, referencia al curso e informe, destino, estrategia y decisión. Tratarlas como documentos internos. Una propuesta de automatización requiere evaluación técnica posterior y no pone en marcha procesos externos.

## Revisión con el administrador

| Modo | Cuándo se valida | Qué se conserva |
| --- | --- | --- |
| Semiautomático | El administrador solicita el informe. El editor también presenta hallazgos locales al editar. | Cada solicitud aceptada guarda una versión con criterios, resultados y autor. |
| Automático | Al guardar y cada día a las 06:00 de Matamoros una vez desplegada la tarea. | Si cambia el contenido o el informe se registra otra versión. Si no cambia, se actualiza la hora de comprobación. |

La tarea no publica, califica ni aprueba proyectos. Una decisión requiere una nota. Si cambia la versión, el contenido o el resultado agregado antes de confirmar, hay que repetir la revisión. Un cambio de estado aparece como punto de inflexión cuando se mantienen versión de contenido, objetivo, meta y tamaño mínimo. Puede haber cambios de participantes. La comparación es descriptiva y no demuestra causalidad.

## Qué revisa el auditor

El motor aplica reglas reproducibles sin coste de inferencia. Comprueba la estructura de los 16 tipos de bloque. Entre los bloqueos están la ausencia de contenido, imágenes pendientes o sin descripción, campos esenciales vacíos, preguntas con identificadores repetidos y opciones o claves inconsistentes. Advierte sobre repeticiones exactas, falta de práctica, competencias sin indicar y cuestionarios sin puntuación. El informe conserva hasta 100 hallazgos y el recuento total. La vista local muestra la lista completa.

La revisión no certifica la exactitud técnica, la calidad de una imagen, la disponibilidad remota de una URL ni la correspondencia semántica de cada pregunta. Tampoco sustituye la revisión de seguridad del HTML escrito manualmente.

| Prioridad | Condición | Estrategia |
| --- | --- | --- |
| 1 | Bloqueos | Corregir y repetir. |
| 2 | Sin evaluación puntuable | Definir cómo se demostrará la habilidad. |
| 3 | Entregas por calificar | Completar la revisión docente. |
| 4 | Muestra menor a la acordada | Reunir más entregas. |
| 5 | Promedio menor que la meta | Ensayar otro caso y volver a medir. |
| 6 | Promedio igual o superior a la meta | Proponer una comprobación en el puesto a las 72 horas. |

Se toma el último cuestionario válido con puntos por orden de bloque y la última entrega por alumno inscrito en grupos asignados al curso. Se utiliza el cálculo compartido de calificación. Una nota manual tiene prioridad. Las entregas sin nota que requieren revisión se cuentan por separado. Quienes no entregaron quedan fuera del promedio. Los informes conservan agregados, sin respuestas individuales. El seguimiento en el puesto, la rúbrica diferida y las mediciones operativas de impacto siguen pendientes.

## Operación y pruebas

- Desplegar conjuntamente Functions, reglas e interfaz en pruebas. Configurar VITE_AI_FUNCTIONS_URL. El cliente anterior que escribe directamente el cambio a publicado será rechazado con estas reglas.
- Las colecciones academy_reviews, academy_projects y academy_publications son de lectura administrativa y solo las escribe el backend. El historial se guarda en history y las decisiones en decisions bajo cada revisión. Retirar un curso no elimina su historial. Las reglas institucionales de cursos y bloques siguen permitiendo la edición por personal docente. El control se aplica al pasar a publicado. Queda pendiente aislar las ediciones posteriores mediante versiones publicadas inmutables.
- La tarea dailyAcademyReviewFn ejecuta fichas automáticas en serie. Medir lecturas, duración y errores en el piloto antes de ampliar el volumen. Un fallo queda marcado en la bandeja. La interfaz y el servidor impiden registrar una decisión hasta que se complete una nueva comprobación válida. Las fichas con error quedan fuera de la cartera comparativa. No hay notificaciones externas.
- Ejecutar npm run check y npm run test:rules. Con las funciones compiladas y un emulador local limpio, ejecutar FIRESTORE_EMULATOR_HOST=127.0.0.1:8790 node --test tests/academy.emulator.mjs ajustando el puerto. El caso usa el proyecto demo-iaprende y verifica captura, protección del borrador, publicación, resultados, revisiones programadas y decisiones.
- El modo de revisión web permite ensayar la ficha y simular el informe localmente. El informe se puede consultar en Necesidades durante la navegación en la misma pestaña y se descarta al recargar. No activa tareas programadas ni guarda decisiones reales.

## Entrevista y cartera de oportunidades

En Administración → Necesidades, abre Nueva necesidad. Para editar una ficha existente, entra en el curso y abre Diseño y seguimiento. Marca **Medir una oportunidad de proceso** si el objetivo es reducir el tiempo de una operación. Las necesidades de aprendizaje sin medición de tiempos pueden continuar por el flujo anterior.

1. Registra el área, la causa probable y el paso que debe comprobarse. La pregunta cambia al elegir la causa. Usa el volumen de casos de un mes representativo, el tiempo actual por caso, el objetivo y la fuente con su periodo.
2. Revisa el destino sugerido. Una laguna de conocimiento apunta a la academia, una tarea repetitiva con reglas claras apunta al análisis de automatización, y una causa desconocida o un proceso variable requieren investigación. Aplicar la sugerencia es opcional.
3. Para ampliar la entrevista, escribe un resumen independiente sin nombres, secretos ni referencias a clientes. **Enviar resumen y sugerir preguntas** consume una consulta al proveedor activo. El servidor comprueba identidad, rol y longitud antes de consumir cuota. Envía únicamente el resumen aportado para la consulta. La aplicación no conserva ese texto en la ficha. Registra las conclusiones útiles en los campos internos y revisa la evidencia antes de incorporarla. Al generar el curso, la evidencia educativa puede enviarse al proveedor y quedar visible en el curso.
4. Guarda la ficha. En la bandeja de Desarrollos Elaborados, filtra la cartera por destino. El orden indica horas potenciales de reducción de tiempo de mayor a menor. Antes de iniciar un proyecto, revisa también la fiabilidad de la fuente, los costes y las excepciones. No sumes casos solapados.
5. Tras un piloto, registra en el editor los casos observados, el tiempo promedio, el estado de calidad y la evidencia con su periodo. Guarda y audita para crear una versión. La comprobación diaria reutiliza los datos registrados. No consulta sensores ni sistemas externos.
6. La propuesta JSON incluye la ficha privada y el análisis de la revisión aprobada. Trátala como documentación interna. La aceptación de una ruta no autoriza el inicio de una automatización.

### Ejemplo reproducible con datos sintéticos

| Indicador | Cálculo | Interpretación |
| --- | --- | --- |
| Objetivo mensual | 120 casos × (15 − 5) minutos ÷ 60 = 20 horas | Proyección si se mantiene el volumen y se cumple el objetivo |
| Diferencia del piloto | 12 casos × (15 − 5) minutos ÷ 60 = 2 horas | Comparación de la muestra con el tiempo base informado |
| Piloto más lento | 12 casos × (15 − 20) minutos ÷ 60 = −1 hora | El conjunto de casos consumió una hora adicional frente a la referencia |

Una falla de calidad tiene prioridad sobre la reducción de tiempo. Si la calidad sigue pendiente, la recomendación pide verificarla. Si se cumple, el cálculo compara el promedio del piloto con el objetivo. Alcanzarlo da pie a repetir la medición en otro periodo. Las horas son estimaciones basadas en datos declarados. No implican rentabilidad, efecto causal ni reducción de costes comprobada.

El indicador académico y el operativo se revisan por separado. Un buen promedio de los alumnos puede coexistir con un piloto de baja calidad. En ese caso, contrasta la práctica enseñada con las excepciones reales antes de proponer una ampliación.
