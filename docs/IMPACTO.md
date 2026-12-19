# Impacto en el trabajo

En **Administración → Necesidades → Impacto**, elige un curso publicado, un grupo asignado y una competencia de opción múltiple. Cartera estima oportunidades. Impacto compara dos periodos registrados manualmente y conserva una fotografía de la aplicación del aprendizaje al guardar.

## Piloto de preparación de pedidos

1. Acuerda antes del curso qué pedidos entran, cómo medir el tiempo y qué se considera un error o retrabajo. Usa el mismo equipo y familias de complejidad similar. Documenta si hubo cambios de herramienta, personal o mezcla de trabajos.
2. Suma el tiempo de preparación de los pedidos terminados. Cuenta cada pedido una vez por indicador, aunque tenga varios errores. Un pedido puede pertenecer a ambas categorías. Excluye cancelaciones en ambos periodos.
3. Captura fechas sin solapamiento y referencias a bitácoras verificables sin nombres, folios ni texto privado. Los 20 pedidos sugeridos por periodo son un umbral operativo ajustable, sin garantía de significancia estadística. El sistema no conoce la fecha real de cada capacitación.
4. Confirma la comparabilidad únicamente si se cumplieron los criterios. Examina los datos originales, la alerta de calidad y la práctica sugerida. Guarda y descarga el informe JSON para uso interno. Cada guardado añade una versión independiente. Para corregir una captura, usa la anterior como base y guarda una nueva medición.
5. Repite el piloto. Evita sumar los resultados entre competencias o entre mediciones que compartan pedidos. No se consulta CNC Master ni se calcula ahorro económico.

## Ejemplo ficticio reproducible en la vista de revisión

| Medida | Antes | Después | Cambio |
| --- | ---: | ---: | ---: |
| Pedidos terminados | 40 | 60 | +20 |
| Minutos totales | 400 | 480 | +80 |
| Minutos por pedido | 10 | 8 | −2 |
| Con error | 2 de 40 | 3 de 60 | 0 puntos porcentuales |
| Con retrabajo | 1 de 40 | 6 de 60 | +7.5 puntos porcentuales |

Divide las cantidades por el volumen de su periodo. Para calidad, multiplica la diferencia de proporciones por 100. El panel calcula la diferencia después menos antes y redondea para mostrarla. Ante deterioro de calidad, revisa las causas antes de ampliar el piloto. Ante una muestra pequeña, reúne más observaciones. Si faltan evidencias docentes, pide una demostración voluntaria. Si hay correcciones pendientes, practica el criterio más incumplido en los últimos intentos. En un empate se usa el orden de la rúbrica.

Las recomendaciones se calculan con reglas explícitas y sin llamadas a modelos generativos. Los inscritos al guardar pueden diferir de quienes trabajaron en cada periodo. El resultado es descriptivo. No permite atribuir causalidad al curso, evaluar personas ni cambiar calificaciones.

## Operación técnica

La función autenticada academyEvidenceFn admite impactRead e impactSave solo para administración. Comprueba asignación, publicación y competencia. La transacción consulta los últimos intentos de inscritos activos y conserva los conteos junto a las cifras declaradas bajo academy_transfer/{grupo}/courses/{curso}/skills/{competencia}/measurements/{versión}. El cliente no escribe directamente. Un conflicto de versión devuelve 409. La descarga incluye el alcance, la fuente declarada y conteos, sin copiar respuestas ni identificadores de alumnos. Evita difundir informes de grupos pequeños.

El historial se lee completo por competencia. Antes de escalar, definir retención y paginación. Si se retira la asignación o se renombra la competencia, el historial anterior queda en su ruta original y puede dejar de aparecer. La vista de revisión usa datos ficticios en el navegador. Desplegar Functions y reglas en DEV junto con el cliente antes de ensayar con otras cuentas.

Verificar con npm test, npm run test:rules, npm run test:evidence y npm run test:mobile. Las pruebas de integración usan los emuladores de Firebase, el recorrido móvil usa la versión de revisión.
