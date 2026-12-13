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
| npm run check | 50 pruebas y compilación de web, Functions y MCP |
| Firestore en emulador con tests/firestore.rules.test.mjs | 11 pruebas aprobadas |
| npm run build:review y npm run test:mobile | Compilación y recorrido Chromium con tres perfiles, vista docente a 360, 390, 768 y 1440 px |
| node scripts/validate-curso-ia-v3.mjs | 33 bloques, 14 tipos y 135 minutos |

El recorrido de revisión usa datos simulados. Las pruebas de IA usan respuestas controladas. Se repitió npm run check con Node 22.24.0 y Node 24.24.0. Vite advierte sobre archivos de más de 500 kB tras la minificación.

## Próximos pasos antes de uso con datos reales

1. Para restringir el acceso por docente, definir la pertenencia verificable de cada entrega, migrar las existentes, acotar las consultas del cliente y verificar permisos en reglas y funciones. Probar dos docentes con grupos distintos y un alumno compartido.
2. Validar en staging con dos sesiones, autenticación real y un proveedor de IA configurado. Medir tiempos, costos y calidad frente a una rúbrica docente. Comprobar que los reintentos del resumen no duplican notificaciones.
3. Repetir en teléfono físico con conexión intermitente. Medir la carga inicial y separar las rutas más pesadas antes de publicar.
