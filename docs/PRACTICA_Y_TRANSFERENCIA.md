# De una respuesta correcta a una decisión de trabajo

Revisión del 18 de diciembre de 2026 · Base de desarrollo `mejora/ia-fase2` en `dbab2dd`

La prueba que interesa a la academia es si la persona puede tomar una decisión ante un ejemplo diferente, defenderla con evidencia y repetir el desempeño más adelante. En el primer piloto se pueden usar órdenes ficticias de trabajo. La cantidad de mensajes al tutor mide uso, no dominio.

## Qué nos aporta la investigación

| Trabajo | Hallazgo y alcance | Decisión para iAprende |
| --- | --- | --- |
| [Kestin et al., Scientific Reports, 2025](https://www.nature.com/articles/s41598-025-97652-6) | Un tutor diseñado para dos lecciones universitarias de física mejoró el aprendizaje inmediato frente a una clase activa. El resultado depende del diseño y de la materia. | Mantener el tutor contextual y practicar por objetivo concreto. |
| [Bastani et al., PNAS, 2025](https://pubmed.ncbi.nlm.nih.gov/40560616/) | En matemáticas de secundaria el acceso sin restricciones mejoró la práctica y perjudicó el desempeño posterior sin apoyo. Las salvaguardas redujeron el problema. | Pedir una decisión y su fundamento antes de mostrar la solución. Comprobar después con otra tarea. |
| [Tutor CoPilot, Stanford, 2025](https://scale.stanford.edu/publications/tutor-copilot-human-ai-approach-scaling-real-time-expertise) | En tutoría matemática la asistencia al tutor humano aumentó en cuatro puntos porcentuales la probabilidad de dominio en ese estudio. | Vincular las dificultades del grupo con preguntas para debatir y una guía del instructor. |
| [OpenAI, experimento de modo de estudio, 2026](https://openai.com/index/understanding-ai-and-learning-outcomes/) | Se observaron efectos diferentes entre microeconomía y neurociencia. Es investigación del proveedor. | Comparar resultados por competencia y registrar abandonos. Evitar extrapolar una mejora al taller. |
| [IES, guía práctica de aprendizaje](https://ies.ed.gov/ncee/wwc/PracticeGuide/1) | La recuperación y el repaso diferido permiten volver sobre lo aprendido. | Las 72 horas son una decisión operativa del piloto de la academia. No se ha demostrado que sean el intervalo óptimo. |

Dos referencias de producto para el próximo ciclo son las [explicaciones interactivas de ChatGPT](https://openai.com/index/new-ways-to-learn-math-and-science-in-chatgpt/) y las [tarjetas y cuestionarios sobre fuentes de NotebookLM](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-app-quizzes-flashcards/). Las funciones comerciales ilustran posibilidades. Para probar su utilidad aquí haría falta comparar el desempeño con actividades equivalentes.

## Lo que cambia

El tutor por bloque, director pedagógico, generación de cursos, simulaciones, competencias, memoria y libro de calificaciones ya estaban en la base de desarrollo. El repaso previo ofrece otra oportunidad con la pregunta original y una pista. Esta ampliación añade una segunda actividad independiente.

- **Alumno** → Calificaciones → Competencias del curso → Resolver otro caso sin pistas. Se necesita una respuesta válida a una pregunta de opción múltiple etiquetada. Elige una opción, justifica y, si lo deseas, indica tu confianza. La explicación aparece al contrastar. Si tu confianza y tu elección discrepan, revisa el supuesto o intenta explicar la solución sin verla.
- **Instructor** → Calificaciones → grupo → Competencias → Preparar una práctica de grupo. Se ofrece cuando alguien requiere refuerzo. Hay una decisión individual, contraste en parejas y cambio de condición. Revisar la clave antes de proyectar. El docente conserva el control de la clase.
- **Seguimiento** → Recordármelo en 72 h. Volver al inicio transcurrido el plazo y abrir el aviso. El caso de seguimiento cambia de contexto. Quitar el aviso borra el plazo. El seguimiento es voluntario y se consulta al entrar. No se envían mensajes.
- **Sin proveedor** hay cuatro casos de taller para Verificación de resultados y Diseño de instrucciones. Las demás competencias ofrecen una actividad abierta y autoevaluación. La revisión visual no consume IA. No se requiere actualizar cursos existentes que ya tengan competencias.
- **Con proveedor** el usuario elige generar un caso. La aplicación manda por el proxy autenticado una consigna fija, el nombre visible de la competencia y el tipo de práctica. Usar etiquetas sin datos personales. La autenticación y cuota existentes aplican. No se adjuntan preguntas del examen, claves, lista de alumnos, notas ni justificaciones. Una solicitud usa hasta 750 tokens de salida. A los 30 segundos se cancela la espera del navegador, lo que no garantiza cancelar el costo del servidor.
- La validación comprueba estructura, longitudes, opciones distintas e índice. Un caso generado puede ser incorrecto, ambiguo o repetirse. Se identifica como borrador y se puede descartar. Una respuesta inválida deja disponible la práctica local. La justificación se compara por cuenta propia y no se califica por IA.

La práctica no modifica notas, envíos ni logros. El texto queda en memoria de pantalla. Solo si se solicita se guarda un plazo en el navegador con una clave que contiene identificadores de cuenta, curso y etiqueta. Otras personas con acceso al almacenamiento del mismo navegador podrían leer esos identificadores. No se sincroniza entre dispositivos. No es una entrega certificada, un examen seguro ni un registro de cumplimiento.

## Prueba de campo propuesta

1. Preparar tres versiones equivalentes de una orden con datos confirmados, una modificación pendiente y una contradicción. Alternar versiones para reducir el efecto del ejemplo. Retirar identificadores personales.
2. Registrar la decisión inicial individual. Si hay dos grupos comparables, asignar al azar repaso habitual o repaso más caso nuevo y mantener el tiempo disponible. Con un grupo pequeño describir los resultados como piloto.
3. A las 72 horas usar una versión reservada sin tutor. El instructor registra por separado un punto por distinguir lo confirmado, uno por citar la evidencia y uno por indicar cómo resolver la discrepancia. Entregar un pedido incorrecto es un fallo crítico. La práctica generada libremente no sustituye esta prueba común.
4. Reportar inscritos, intentos, ausencias, desacuerdos con la clave, casos descartados y resultados por criterio. Calcular por separado la proporción con 3 de 3 sin fallo crítico entre quienes completaron y entre inscritos. Acompañar cada porcentaje con sus conteos. Comparar minutos y retrabajos por cada 100 pedidos de dificultad similar antes y después. Registrar manualmente, sin atribuir causalidad a una comparación antes y después.
5. Si se resuelve el caso y continúan las incidencias, revisar la captura de pedidos, fuentes y autorizaciones. Si el error persiste en el caso, cambiar el ejemplo y volver a medir.

## Siguientes entregas propuestas

1. Guardar una evidencia voluntaria anonimizada y versionada con revisión por instructor, permisos por grupo, borrado y una única entrega por intento. Distinguir pendientes, ausentes y revisadas. Probar en emulador y en dos dispositivos.
2. Permitir al instructor vincular cada caso a una versión aprobada de Biblioteca. Mostrar el fragmento verificable y abstenerse cuando falte respaldo o haya contradicción. Medir atribuciones incorrectas y costo por caso aprobado.
3. Añadir simuladores con variables de pedido y una vista previa del costo de cada decisión. Comprobar con un caso oculto y contrastar con incidencias del proceso. Los datos de operación requieren autorización e integración independiente.

## Verificación

Ejecutar `npm test`, `npm run build:review` y `npm run test:mobile` con dependencias del repositorio. El recorrido móvil adelanta solo el plazo del navegador de demostración. En desarrollo conectado usar cuentas ficticias para comprobar cuota, error del proveedor, etiquetas de competencia, exactitud y recuperación sin IA. Verificar que Firestore no reciba respuestas adicionales. Evitar datos reales hasta validar el circuito con el responsable.
