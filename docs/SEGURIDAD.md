# Seguridad y datos sensibles

Revisión del 14 de diciembre de 2026. Pruebas en [FASE_2.md](FASE_2.md). Esta revisión no acredita un despliegue de producción.

## Identidad y roles

- Registro por correo y Google: todos los perfiles nuevos nacen como `alumno`. Se eliminó el bootstrap por `VITE_ADMIN_EMAIL`.
- `usuarios/{uid}` conserva `id`, correo y rol ante ediciones del propio usuario. El alumno puede modificar nombre, apellido y avatar; solo un administrador puede cambiar roles.
- El primer administrador debe provisionarse desde Firebase Console o una herramienta Admin SDK de confianza, después de verificar el UID en Auth. Los siguientes cambios de rol pueden hacerse desde Gestión de usuarios. Inicia sesión de nuevo después de cambiar un rol.
- Las Functions HTTP verifican Firebase ID token con comprobación de revocación, rechazan cuentas anónimas y consultan el rol en el perfil protegido. Nunca aceptan el rol del navegador.
- La aplicación conserva un modelo institucional. Los maestros todavía pueden leer las entregas y solicitudes de toda la institución y gestionar cursos y bloques compartidos. La asignación de cursos e inscripción de alumnos en grupos propios sigue a cargo del maestro. No hay aislamiento entre empresas. Los perfiles y las respuestas colaborativas de casos éticos siguen siendo legibles por cuentas registradas. Este modelo debe revisarse antes de alojar instituciones independientes.

## Biblioteca de administración

Las reglas de `academy_knowledge` reservan la lectura y escritura a administración. La primera versión es un borrador. Cada cambio incrementa la revisión de uno en uno. La aprobación y el regreso a borrador se hacen sin modificar el contenido en la misma operación. La cuenta que guarda o cambia el estado queda como última responsable. El cliente carece de permiso para eliminar recursos. El documento conserva la versión actual, sin historial completo.

La interfaz lee el archivo en el navegador y guarda los campos de la ficha en Firestore. La búsqueda se realiza sobre la colección completa en memoria. Los fragmentos se escapan como texto al copiarlos. La transacción comprueba estado y versión, y crea el curso y su bloque juntos. El título y el texto copiados quedan sujetos a las reglas institucionales de cursos y bloques, legibles por cuentas autenticadas incluso en borradores. La confirmación es una revisión humana de la interfaz. Las reglas de cursos permiten que docentes y administradores creen sus propios borradores por otras vías. Desplegar las reglas junto con la web y probar los tres roles antes de usar datos internos.

## Endpoints HTTP

Todas las operaciones HTTP usan `Authorization: Bearer <Firebase ID token>`; el cliente obtiene el token actual en `src/lib/http.ts`. Solo se admite POST, con OPTIONS para preflight. CORS permite Authorization; no sustituye la autenticación.

| Operación | Permiso |
|---|---|
| `academyInterviewFn` | Solo administración. Resumen explícito de 12 a 900 caracteres. Cuota y proveedor activo. |
| `academyReviewFn` | Solo administración. Fichas privadas, revisiones y decisiones. |
| `publishCourseFn` | Titular docente o administrador. Validación en transacción. |
| `aiProxy`, `translateBlockFn`, `evaluatePromptFn`, `executePromptFn` | Cuenta registrada con perfil válido |
| `generateCourseFromTopicFn`, `generateIllustrationFn`, `queryClassDataFn` | Maestro o administrador |
| `autoGradeRespuestaFn` | Administrador o maestro con el alumno y curso de la entrega en un mismo grupo propio |
| Generación/consulta con `maestroId` | Identidad propia; un admin puede seleccionar otro instructor |
| `detectKnowledgeGapsFn` | Informe global reservado al titular o administrador |
| `getPersonalizedLearningPathFn` | Alumno propio, administrador o maestro con el alumno y curso en un mismo grupo propio |
| `mcpServer` HTTP | Solo administrador; sus herramientas/recursos son globales |

Los cuerpos HTTP se limitan a 64 KiB; los handlers validan identificadores, longitudes, rangos y enumeraciones antes de llamar al modelo. La cuota persistente compartida entre endpoints y MCP es de 20 solicitudes por minuto y 200 por día UTC por UID (`ai_usage`, transacción Admin SDK). Los errores inesperados no revelan mensajes del proveedor, tokens ni contenido privado. El digest programado usa la identidad administrada de Cloud Scheduler y queda fuera de esa cuota de usuario.

Las cuotas por cuenta no reemplazan presupuestos del proveedor ni controles contra creación masiva de cuentas. MCP stdio se ejecuta con credenciales administrativas locales: solo en máquinas y clientes de confianza; no tiene la cuota del endpoint HTTP. El MCP HTTP no implementa un flujo OAuth para terceros; el cliente debe poder enviar y renovar el ID token Firebase.

## Reglas y cliente Firestore

- El alumno consulta sus respuestas y solicitudes con filtros por UID; la analítica usa su documento individual. Las notificaciones siempre se filtran por destinatario. Al cerrar sesión se vacía el caché de Zustand.
- Las respuestas se crean sin calificación ni retroalimentación docente. El administrador o el maestro autorizado puede registrar una nota de 0 a 100 y un comentario de hasta 2000 caracteres. Para el maestro se valida el grupo de revisión, su propietario, la inscripción y el curso del bloque en cada escritura.
- Marcar una notificación como leída cambia únicamente `leida` mediante `diff().affectedKeys()`.
- Progreso, casos éticos y solicitudes preservan propietario y referencias. El responsable del grupo o un administrador decide inscripciones. Solo un administrador puede transferir el grupo. Además, el alumno puede reenviar una solicitud rechazada.
- Analytics y cuotas se escriben exclusivamente mediante Admin SDK. Las Rules no protegen operaciones Admin SDK: los endpoints deben aplicar sus propios controles.

Pruebas reproducibles: `npm test` (contratos HTTP, cliente y contenido) y `npm run test:rules` (Firestore Emulator, proyecto ficticio `demo-iaprende`). No apuntan a datos de producción. Las notas locales de progreso no equivalen a calificaciones oficiales ni a certificados.

## Secretos

Nunca guardes claves IA, tokens, contraseñas, cuentas de servicio ni exportaciones de alumnos en Git. `.env.example` contiene solo marcadores. Los valores `VITE_*` se incorporan al JavaScript público; la configuración web Firebase no es un secreto de servidor.

Configura `GEMINI_API_KEY` o `ANTHROPIC_API_KEY` según el [proveedor](PROVEEDORES_IA.md) con Firebase Secrets/Secret Manager. Las Functions que consumen IA vinculan explícitamente ese secreto en sus opciones. Firebase Admin en Cloud Functions usa credenciales administradas; MCP local puede usar `GOOGLE_APPLICATION_CREDENTIALS` o `FIREBASE_SERVICE_ACCOUNT_JSON` en base64. Base64 no cifra una clave.

Si se expone una credencial, revócala/rota en el proveedor y revisa el historial y logs; borrar el último archivo no revoca la clave. No se ejecutaron llamadas pagadas a IA, cambios de IAM ni despliegues en esta revisión.
