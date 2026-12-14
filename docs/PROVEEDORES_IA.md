# Cómo cambiar de proveedor de IA en iAprende

La configuración se aplica a toda la instancia del servidor. El navegador no selecciona proveedores, modelos ni secretos. Cada instalación de MCP local usa su propio entorno.

| Configuración | Gemini predeterminado | Anthropic opcional |
|---|---|---|
| AI_PROVIDER | gemini | anthropic |
| Secreto en Firebase | GEMINI_API_KEY | ANTHROPIC_API_KEY |
| Tareas habituales | GEMINI_MODEL | ANTHROPIC_MODEL |
| Cursos y calificación abierta | GEMINI_REASONING_MODEL | ANTHROPIC_REASONING_MODEL |

## Cambio en Firebase

1. En el proyecto de pruebas, establecer `AI_PROVIDER=gemini` o `AI_PROVIDER=anthropic` en el archivo de entorno del proyecto en Functions, por ejemplo `functions/.env.ID_DEL_PROYECTO`. Reemplazar ID_DEL_PROYECTO por el identificador real. El valor debe coincidir en el despliegue y en ejecución. Si se omite, se usará Gemini. Para conservar una instalación anterior de Anthropic, seleccionarlo explícitamente antes de actualizar.
2. Guardar la clave correspondiente en Secret Manager mediante `firebase functions:secrets:set GEMINI_API_KEY --project ID_DEL_PROYECTO` o el equivalente para Anthropic. Introducir el valor en el diálogo privado. Evitar variables VITE para credenciales. Se vincula únicamente el secreto seleccionado.
3. Compilar y volver a desplegar las funciones HTTP, el resumen programado y MCP HTTP en el mismo proyecto. Cambiar el entorno del navegador no cambia el proveedor. La web usa VITE_AI_FUNCTIONS_URL y VITE_AI_PROXY_URL. Se mantiene compatibilidad con VITE_AI_CLAUDE_URL.
4. Verificar tutor, ejercicio estructurado y borrador de curso con datos ficticios. Confirmar en Administración → Actividad de IA que el proveedor figura junto a la tarea. Si falla una verificación, volver al valor anterior, comprobar su secreto y desplegar de nuevo. No hay conmutación automática entre proveedores.

## MCP local

Ejecutar `npm --prefix mcp-server run build` desde el repositorio completo. El paso previo copia el código compartido de Functions al directorio generado. El resultado compilado puede ejecutarse con sus dependencias, las credenciales administrativas de Firebase y las variables del proveedor elegido. Reiniciar el proceso al cambiar el proveedor. El servidor local opera con permisos administrativos y no aplica la cuota HTTP.

## Modelos y límites de validación

Se usan [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) para las tareas habituales y [Gemini 3.8 Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash) para cursos y evaluación abierta. Las variables de modelo permiten ajustar cada familia sin modificar el código. Revisar la disponibilidad de los modelos en la cuenta antes de desplegar.

Los intentos se limitan al proveedor seleccionado. Una clave ausente, una respuesta bloqueada o contenido incompleto provocan un error controlado. Los tokens de salida de Gemini incluyen los de razonamiento informados. Las métricas anteriores conservan su etiqueta original, sin atribución retroactiva. Las pruebas locales usan el SDK de Google con transporte simulado. No acreditan calidad pedagógica, facturación ni disponibilidad de una cuenta real.

## Ilustraciones de curso

El editor llama a `generateIllustrationFn` únicamente cuando el docente solicita una propuesta. Con Gemini se usa `GEMINI_IMAGE_MODEL` o `gemini-3.1-flash-image` de forma predeterminada. Verificar [disponibilidad de generación de imágenes](https://ai.google.dev/gemini-api/docs/image-generation) y coste en el proyecto de pruebas. Cada solicitud válida consume cuota, incluso si el docente descarta el resultado. La operación no reintenta y registra métricas bajo `gemini_image`.

Con Anthropic la función devuelve 409 antes del consumo de cuota. Siguen disponibles el diseño de la escena y la inserción manual mediante URL. El servidor nunca intenta cambiar de proveedor por su cuenta.
