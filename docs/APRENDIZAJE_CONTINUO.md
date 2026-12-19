# Aprendizaje continuo y expedientes de actualización

Fecha de revisión 19-12-2026 · rama de revisión `revision/versiones-cursos-20261219`.
No constituye autorización para desplegar o migrar datos.

## Recorrido de trabajo

1. El titular crea un borrador independiente, cambia materiales o evaluación y compara con la versión vigente. El auditor estructural sigue siendo obligatorio para publicar.
2. Selecciona «Actualización requerida», explica el cambio, establece el plazo (1–90 días, 30 por defecto) y la evidencia observable solicitada. Por compatibilidad, si no especifica evidencia se usa la instrucción de repaso. La política recomendada solo emite aviso.
3. Una transacción crea la versión inmutable, copia las asignaciones y crea un aviso más un expediente por alumno elegible, con ID determinista por versión y alumno. Se toma la última versión previa completada, entre los alumnos de los grupos vigentes; el expediente fija el grupo elegido y ambas huellas. Si no hay alumnos elegibles, no se inventan expedientes.
4. El alumno entra al módulo Aprendizaje continuo desde su menú o aviso. Debe completar todos los bloques y entregar todos los cuestionarios correctamente formados de la versión asignada, con versión y grupo de entrega registrados. El sistema comprueba avance y entrega; el avance es auto-reportado, no una demostración de competencia. Se pide la evidencia descriptiva de aplicación (máximo 3000 caracteres); no se adjuntan datos personales de terceros.
5. El titular o administrador revisa y justifica el resultado. Si solicita ajustes, el alumno puede entregar nuevamente. Para aceptar debe valorar «Demostrada» y justificarla. La fecha límite se aplica al cumplimiento completo, incluido el tiempo de revisión; un expediente pendiente de revisión puede estar vencido sin atribuir por sí mismo la demora al alumno.
6. El auditor pedagógico semiautomático o automático incorpora los conteos de expedientes por versión, pendientes, en revisión, ajustes, cumplidos y vencidos, con recomendaciones de intervención. No cambia resultados, no publica y no cierra trayectorias automáticamente.

Estados: pendiente → en revisión → ajustes → en revisión → cumplida. Cumplida es terminal en este piloto. La marca de vencido se calcula al consultar, no reemplaza el estado. Volver a publicar o restaurar crea una versión independiente; no extingue compromisos previos. Una obligación anterior al módulo no se convierte retroactivamente en expediente; debe revisarse expresamente. Si se retira la pertenencia al grupo fijado, la persona puede consultar su expediente, pero debe solicitar intervención del titular para una nueva entrega.

## Estructuras, trazabilidad y acceso

- `academy_update_tasks/{notificationId}`: familia, dueño, alumno, grupo, título, versión origen/destino y huellas, instrucciones, fecha, estado, revisión, última evidencia y resultado agregado.
- `history/{revision}`: eventos de entrega y revisión creados una sola vez en transacción; actor y fecha del servidor, SHA-256 de JSON canónico. Entrega: IDs y huellas de respuestas (no se duplican respuestas ni clave correcta), bloques verificados, evidencia descriptiva, mediciones. Revisión: dictamen, valoración humana y huella de entrega. Una lectura o revisión rechaza un evento cuyo digest no coincide. Son inmutables frente al cliente y las rutas ordinarias; no sustituyen respaldo ni firma externa contra un administrador con privilegios totales.
- Toda lectura/escritura de expediente se realiza mediante `academyContinuousFn` con ID token y perfil de Firestore. Alumno solo sus expedientes; titular solo sus cursos; administrador todos. Los maestros ajenos no tienen acceso al expediente aunque conozcan su ID. La API no usa IA ni consume claves de proveedor.
- Operaciones: `list` con cursor de 50 registros, `history` por taskId, `submit` y `review` con revisión esperada. Máximo 100 eventos por expediente; retrasos o peticiones concurrentes no sobrescriben historia. Las reglas deniegan acceso directo a expedientes, incluidos subdocumentos, para todos los clientes.
- No hay cambio de calificación ni alteración del curso original. El auditor recibe agregados, no texto de evidencias. Las reglas históricas de lectura global de cursos y respuestas siguen teniendo el alcance institucional anterior (ver VERSIONES_CURSOS).

## Medición honesta

Compara reactivos de opción múltiple etiquetados con competencia, identificados por linaje de bloque + ID de pregunta, y con huella idéntica de todo el instrumento. Solo cuenta pares con respuestas válidas, concluyentes y asociadas a ambas versiones. Un cambio de pregunta, opciones, puntos, etiqueta u otra propiedad elimina ese reactivo de la comparación. Se cuentan aciertos por reactivo (no promedio ponderado por puntos; no sustituye calificación); rúbricas y respuestas abiertas no se autocalifican como competencia. Se presentan cobertura, aciertos actuales, pares comparables, y delta en puntos porcentuales. Sin par comparable se muestra ausencia de comparación, no un cero. Las líneas base históricas sin pin de entrega no se certifican. La aceptación de evidencia de aplicación es una valoración humana distinta del delta y no certifica competencia profesional.

## Multimedia versionado

El editor puede importar imágenes PNG, JPEG, WebP o GIF (imagen, carrusel, portada) y clips breves MP3, WAV, OGG, MP4 y WebM (bloque audio/video con título y transcripción). El archivo se guarda como data URI en el contenido de la versión: no depende de que una URL siga existiendo. Por versión, `media` registra ruta estable por linaje, MIME, número de bytes y SHA-256 del binario. Se verifica base64 canónico y firma de formato mínima, no se promete análisis antivirus ni validación exhaustiva de codecs. Las imágenes importadas también se decodifican en el navegador. Se compara alta, baja y reemplazo de medios por ruta. Restaurar desde una versión sellada conserva sus bytes; el nuevo curso tiene su propia huella.

Las nuevas publicaciones rechazan URLs mutables en campos multimedia, formatos no admitidos, exceso de tamaño y referencias HTML de media/recursos estáticos (usar bloques dedicados). El límite es 450 KiB binarios agregados por documento/bloque y 300 recursos por curso, dejando margen bajo el máximo de Firestore; documentos excesivos por otros campos o transacciones demasiado grandes fallan. Los simuladores inline pueden ejecutar su código; la huella cubre el código almacenado, no garantiza comportamiento de recursos obtenidos dinámicamente. Los hipervínculos de referencia no constituyen archivos sellados.

Los cursos legados se mantienen accesibles. Adopción de línea base registra pendientes de sellado, sin afirmar que las URLs históricas conservaron bytes. Publicaciones anteriores que no tienen manifiesto de media no se reescriben. Para una nueva versión, el docente importa los binarios originales. Los videos y audio de tamaño real para un curso futuro requieren almacenamiento de objetos content-addressed, reglas, límites, validación de archivos y respaldo; no se habilita Cloud Storage en este piloto.

## Operación antes de cualquier despliegue

- Piloto sintético exclusivo; sin proveedores IA, producción, Cloud Storage real, notificaciones externas ni migración.
- Conservar límites previos: hasta 100 bloques, 100 grupos, 20 versiones consideradas y 350 escrituras por transacción. Con obligación se cuentan dos escrituras por persona además de los grupos y metadatos; falla completa si excede el límite. Evaluar outbox paginada y reintentos en una etapa de escala.
- Próxima etapa: infraestructura de objetos inmutables para videos largos, adjuntos probatorios con control de acceso/retención, rúbricas por competencia y responsable alterno con delegación explícita, recordatorios programados y métricas de tiempo de revisión, separación de lectura institucional, plan de recuperación y carga; solo tras autorización para staging.
- Validar el inventario histórico antes de cualquier migración. No desplegar Functions/rules ni tocar producción sin autorización separada.
