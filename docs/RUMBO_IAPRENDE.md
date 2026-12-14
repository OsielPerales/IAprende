# iAprende · Del curso a la práctica en el trabajo

**Misión de la academia.** Capturar necesidades de Desarrollos Elaborados, transformarlas en conocimiento verificable y convertir la evidencia en propuestas de capacitación, desarrollo y automatización. Consulta el [flujo de trabajo con administración](ACADEMIA_Y_AUDITORIA.md).

**Destino propuesto.** Convertir iAprende en una plataforma de capacitación en español donde el instructor define una habilidad, el alumno practica desde el teléfono y la organización comprueba si puede aplicarla en su puesto. La primera meta es completar ese recorrido en una institución con un curso real.

## Cómo se verá un ciclo completo

Una instructora quiere que su equipo distinga un dato confiable de una respuesta de IA sin respaldo. Selecciona «Reconocer y distinguir», revisa dos ejemplos, corrige la ilustración y aprueba el curso. En su teléfono, una alumna identifica la fuente, justifica su elección y recibe una pista si confunde una afirmación con evidencia. Después resuelve un caso diferente. A las 72 horas entrega un ejemplo anonimizado de su trabajo. La instructora aplica una rúbrica y decide si hace falta otra práctica.

El ejemplo describe el destino. La entrega diferida y la rúbrica de transferencia son trabajo pendiente.

## Qué existe en la rama de fase 2

- **Alumno.** Visor web adaptable, reanudación, entregas, notas, repaso por competencia y tutor contextual. La memoria de avance del tutor se activa voluntariamente.
- **Docente.** Editor, impartición, grupos, revisión de notas, borradores multimedia y propuestas de ilustración. El primer director pedagógico elige una secuencia según el tema y permite cambiar de objetivo.
- **Administración.** Roles, actividad de IA y cuotas de solicitudes. Gemini es el proveedor inicial. Anthropic es opcional para texto. Con Anthropic se conserva la inserción manual de imágenes.
- **Límites.** La revisión local usa datos sintéticos. Queda por comprobar el ciclo conectado en dos dispositivos, la calidad y el coste de los modelos reales y la separación por organización. La interfaz móvil es web.

## Hoja de ruta y condiciones para avanzar

| Orden | Responsable propuesto | Objetivo específico | Evidencia de cierre |
| --- | --- | --- | --- |
| 1 · Consolidar la fase 2 | Ingeniería y calidad | Asegurar inscripción, progreso y calificación en una institución | En pruebas conectadas, rechazar, volver a solicitar, aprobar y entregar. Un reintento deja una sola entrega. Dos dispositivos y el docente ven la misma nota y comentario después de recargar. |
| 2 · Autoría y publicación | Producto y docencia | Alinear objetivo, actividades y evaluación | Revisar un curso de cada enfoque. Cada pregunta mide la habilidad prevista. Bloquear publicación con contenido incompleto, conservar versión aprobada y permitir restaurarla. |
| 3 · Práctica adaptativa | Pedagogía e ingeniería | Convertir errores en práctica dirigida | Un error abre pista, ejercicio diferente y nueva medición. Se conserva la nota original y el docente distingue primer intento y repaso. |
| 4 · Transferencia a 72 horas | Instructor y responsable del área | Comprobar aplicación en el puesto | Registrar actividad, evidencia sin información sensible, rúbrica, decisión humana y seguimiento de pendientes. |
| 5 · Escala comercial | Operaciones y seguridad | Incorporar otras organizaciones sin mezclar datos ni gastos | Dos organizaciones de prueba no pueden consultar ni modificar recursos ajenos en web, Functions ni MCP. Validar presupuestos, restauración, registro de cambios y administración por organización. |

Los permisos y el control del gasto se revisan desde el primer piloto. La separación institucional es condición previa para incorporar una segunda empresa. El modelo de ingresos, los precios y las integraciones externas se decidirán con los resultados del piloto.

## Cómo decide el director pedagógico

El modo automático usa reglas en español sobre el título o tema. Si hay señales de varios enfoques, prioriza dilemas, después reconocimiento visual y finalmente procedimientos. En ausencia de indicios usa el recorrido integral. La selección explícita del instructor prevalece. La vista previa funciona localmente sin enviar datos a un modelo.

| Objetivo | Ejemplo de tema | Inicio de un curso de cuatro bloques | Comprobación sugerida |
| --- | --- | --- | --- |
| Integral | Introducción a la calidad | HTML, infografía, simulación | Explicar y aplicar un concepto |
| Visual | Identificar defectos | Observación, infografía, tarjetas | Distinguir dos ejemplos nuevos |
| Procedimiento | Registrar una incidencia | Lista, simulación, HTML | Ejecutar los pasos y comprobar el resultado |
| Decisión | Privacidad de clientes | Dilema, simulación, reflexión | Justificar una opción y sus consecuencias |

El cuarto bloque es la evaluación. La web permite entre 3 y 12 bloques. Functions y MCP conservan compatibilidad de 1 a 12. El campo opcional `objetivo` admite `auto`, `integral`, `visual`, `procedimiento` y `decision`. El servidor recalcula el plan, comprueba el orden y guarda `objetivo_pedagogico` con el borrador. La IA redacta el contenido. El director todavía no utiliza el desempeño individual para seleccionar la secuencia.

## Cómo medir el piloto

**Indicador principal propuesto.** De los alumnos con seguimiento vencido, qué proporción demostró la habilidad en su trabajo con evidencia aprobada. Mostrar también pendientes, casos sin entrega y tamaño de la cohorte. Una entrega ausente queda pendiente de evidencia.

| Pregunta | Medición |
| --- | --- |
| ¿Aprendieron? | Comparar aciertos del diagnóstico y del caso nuevo por competencia, solo con intentos comparables. |
| ¿Pueden continuar en otro dispositivo? | Registrar reanudaciones correctas sobre las intentadas y diferencias de nota o duplicados. |
| ¿Ayuda al docente? | Medir minutos desde el primer borrador hasta la aprobación y correcciones por tipo de bloque. |
| ¿Es sostenible? | Conciliar solicitudes, imágenes descartadas, tiempos y factura real por curso aprobado. |
| ¿Es seguro ampliar el piloto? | Repetir pruebas de permisos entre perfiles, grupos y organizaciones. Detener la ampliación ante accesos cruzados. |

Primero se establece la línea base. Los objetivos numéricos de mejora se fijarán con la institución después del primer ciclo.

## Siguiente entrega

1. Ejecutar el recorrido de inscripción y entrega en un entorno de pruebas conectado, con dos cuentas y dos dispositivos.
2. Revisar los cuatro borradores con Gemini real, incluyendo una imagen aceptada y otra descartada. Medir coste y latencia. Verificar el proveedor alternativo sin llamadas implícitas a Gemini.
3. Verificar en el piloto el auditor, la bandeja de decisiones y los cambios de estrategia. Separar la edición de la versión publicada y permitir restaurarla.
4. Elegir una competencia del piloto, diseñar su ejercicio de repaso y acordar una rúbrica para la tarea diferida.

Referencias del proyecto · [Fase 2](FASE_2.md) · [Permisos](SEGURIDAD.md) · [Proveedores](PROVEEDORES_IA.md)
