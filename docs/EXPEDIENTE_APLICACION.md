# Expediente de aplicación por competencia

## Piloto con una orden de taller

En Calificaciones, abre **Mi evidencia de aplicación** en Verificación de resultados. Si tienes el mismo curso en varios grupos, selecciona al destinatario. El aviso local de 72 horas es una invitación a volver. La entrega puede hacerse antes o después y el sistema no afirma que transcurrieron 72 horas.

| Campo | Ejemplo ficticio | Criterio docente |
| --- | --- | --- |
| Decisión | Registré doce exhibidores y dejé seis en espera. | La decisión responde a la situación. |
| Fuente | La orden aprobada incluye doce. El mensaje de ampliación carece de autorización. | El dato está respaldado y distingue lo solicitado de lo autorizado. |
| Comprobación | Contrasté el lote con la orden y pedí autorización antes de cambiar la cantidad. | Otra persona puede repetir la comprobación. |

El alumno redacta tres textos nuevos y autoriza compartirlos. La aplicación conserva su identidad académica. Hay que anonimizar el ejemplo antes de enviarlo. La casilla de consentimiento no elimina datos personales automáticamente. La justificación privada de la práctica, la confianza y el diálogo del tutor quedan fuera del envío. La IA no evalúa estas entregas.

En **Calificaciones → grupo → Competencias → Revisar evidencias**, el instructor revisa cada criterio y escribe un comentario. Los tres criterios cumplidos validan la evidencia. Cualquier criterio pendiente abre otro intento. El alumno puede retirar la última entrega pendiente antes de la revisión. Una revisión cerrada permanece en el historial. Los contadores reflejan el último estado por alumno inscrito. «Sin entrega» incluye a quienes aún no participaron. La actividad es voluntaria y no afecta al promedio ni certifica desempeño laboral.

## Persistencia y permisos

- Revisión visual usa datos ficticios y almacenamiento del navegador. Cambia de perfil con la barra de revisión y vuelve a abrir el expediente. El botón Restablecer elimina las entregas de demostración. No uses datos reales.
- Conexión real usa la función HTTP autenticada `academyEvidenceFn` y Firestore. Requiere la URL de Functions configurada. El servidor comprueba grupo, asignación, publicación y competencia del cuestionario. Cada alumno lee y envía solo lo suyo. El maestro debe tener a cargo el grupo. Administración puede revisar. Se excluye a antiguos miembros. El expediente se consulta solo al abrirlo o actualizarlo.
- Los registros viven en `academy_transfer/{grupo}/courses/{curso}/skills/{competencia}/students/{alumno}`. La lectura y escritura directa desde un cliente están bloqueadas. Cada transacción verifica la versión incluso después de un retiro. Si dos pestañas intentan modificar el mismo expediente, la segunda debe actualizar. La hora se asigna en el servidor.
- Al crear un curso desde Biblioteca se conserva el identificador y la revisión original en `academy_origins/{curso}`. El enlace es privado para administración. Cada entrega muestra solo el número de revisión de origen. Puede haberse editado el texto compartido. Este número no representa una copia histórica íntegra del recurso ni la versión del curso. Los cursos anteriores carecen de referencia automática.
- El historial completo de cada competencia se conserva en un documento por alumno. Antes de crecer a grupos grandes, paginar el listado y separar el historial en intentos individuales. Si cambia el nombre de una competencia o se despublica el curso se pierde el acceso por esta vista. Conservar las etiquetas de los cursos activos o migrar sus expedientes antes de hacerlo.
- Pendientes para operación con datos reales incluyen política de conservación y borrado de revisiones, cuentas de prueba en DEV y evaluación de carga. No hay alertas externas ni vinculación automática con órdenes reales.

## Comprobaciones de entrega

1. Ejecutar las pruebas de dominio con `npm test` y las de permisos con `npm run test:rules` sobre el emulador. Ejecutar `npm run test:evidence` para probar la función compilada con identidades de Auth, envíos simultáneos y lectura posterior en Firestore de prueba. Revisar cuota de lecturas y duración con grupos realistas.
2. Ejecutar `npm run test:mobile` en revisión. El recorrido incluye consentimiento, corrección, reenvío, validación y la conservación del 75 % del ejemplo.
3. En un proyecto de desarrollo desplegar juntos Functions, reglas e interfaz. Comprobar rechazo sin sesión con `npm run test:staging`. Repetir con alumno, docente, docente ajeno y administración. Abrir el mismo expediente en dos dispositivos y revisar que un intento antiguo no sobrescriba el nuevo.
4. Crear un curso desde un recurso aprobado, añadir un cuestionario etiquetado, revisar y publicar en DEV. Confirmar que el número de origen permanece estable al modificar el recurso y que el expediente no copia documentos privados.
