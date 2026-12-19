# Mi ruta de aprendizaje

## Cómo probarla

1. En la revisión visual elige **Alumno → Inicio → Mi ruta de aprendizaje**. Pulsa **Simular un segundo curso con datos ficticios**. Esto agrega un microcurso de control de órdenes y una respuesta de ejemplo solo en el navegador.
2. Abre **Ver mi recorrido**. Compara los resultados de Verificación de resultados en ambos cursos y pulsa **Practicar ahora**.
3. Resuelve el caso, justifica la respuesta y contrasta tu decisión. Si lo deseas, elige **Necesité ayuda** o **Lo hice sin ayuda**. Al volver a Inicio se muestra la sugerencia siguiente. La práctica libre conserva la nota original.
4. En el curso de control de órdenes abre **Tutor IA**. Activa **Adaptar con otros cursos** para incluir la pauta visible en la siguiente pregunta. La revisión simula las respuestas del tutor.
5. En Inicio puedes consultar y eliminar las autoevaluaciones en **Cómo funciona y cómo borrar mis datos**. Las entregas académicas y los avisos locales de 72 horas se gestionan por separado.

## Qué significa la recomendación

La ruta utiliza cursos publicados y asignados, con al menos una respuesta válida de opción múltiple por competencia. Agrupa las etiquetas tras normalizar espacios, mayúsculas y Unicode. Conserva acentos. Una etiqueta coincidente facilita la navegación, pero no certifica que dos objetivos sean equivalentes. El equipo académico debe revisar los nombres y criterios comunes.

La fila de cada curso suma resultados de la entrega más reciente de cada bloque. La fecha es la última respuesta válida de esa competencia. Los aciertos son independientes de la calificación global. Las preguntas abiertas, las visitas y las actividades sin respuesta quedan fuera.

Se priorizan los repasos vencidos, las dificultades repetidas y los errores recientes. Si la persona registró una práctica después del cuestionario, la sugerencia se adapta a su autoevaluación. El plazo de prueba es de 3 días con apoyo o de 7 días sin apoyo. Repetir de forma independiente al vencer el plazo de 7 días amplía el siguiente intervalo a 21 días. Repetir antes de tiempo no lo amplía. Un nuevo registro con ayuda reinicia el ciclo. Son decisiones para el piloto, pendientes de validación con alumnos. El plazo se consulta en Inicio y no envía mensajes externos.

## Privacidad y operación

El tutor solo ofrece la opción adicional cuando otro curso asignado tiene resultados en una competencia del actual. La aplicación elige entre dos pautas fijas mediante las respuestas de otros cursos. La casilla se inicia desactivada, es independiente del resumen del curso y cambiarla reinicia el chat. El contexto adicional excluye títulos de otros cursos, identificadores, notas, textos de respuestas y autoevaluaciones. El contenido del bloque actual y la pregunta siguen formando parte del chat habitual.

La función autenticada academyEvidenceFn atiende journalRead, journalAdd y journalClear. La cuenta de alumno viene de la sesión. El servidor verifica la inscripción y la competencia al agregar. Conserva en academy_transfer/{uid}/memory/journal las últimas 60 autoevaluaciones con identificador de curso, competencia, fecha de servidor y elección. El borrado vacía los eventos y conserva una versión para rechazar escrituras antiguas. También se pueden borrar después de perder una inscripción. La vista de revisión guarda datos ficticios en el navegador y no sincroniza dispositivos.

Verificar con npm test, npm run test:mobile, npm run test:rules y npm run test:evidence. Antes de producción, desplegar cliente y función en DEV y ensayar dos dispositivos, permisos y respuestas del proveedor de IA con datos de prueba. Comparar en un caso independiente cuántos participantes resuelven sin pistas después de cada intervalo. Separar esa medición de la confianza declarada.
