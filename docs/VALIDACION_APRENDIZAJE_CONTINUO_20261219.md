# Validación integral del aprendizaje continuo · 19-12-2026

Base verificada: `bb5dd1d493a82217c675f91979ddb1fd220d9660` en `revision/versiones-cursos-20261219`. Pruebas locales sobre datos sintéticos; proyecto Firebase ficticio `demo-iaprende`, Node 22, Playwright Chromium y Firestore Emulator. Sin conexión a servicios reales ni migraciones.

| Comprobación | Resultado |
| --- | --- |
| Vitest: regresión web/IA/seguridad | 122/122 |
| Pruebas sintéticas de versiones | 8/8 |
| Rules: Firestore emulado | 23/23 |
| Transacciones de versiones | 3/3 |
| Aprendizaje continuo, multimedia y medición | 3/3 |
| Auditor pedagógico integrado | 1/1 |
| **Total pruebas automatizadas** | **160/160** |
| Build web, Functions y MCP | Correctos |
| Build de revisión | Correcto |
| Smoke de interfaz, 360/390/768/1440 px | 26 comprobaciones, 0 errores, 0 solicitudes a backend real |
| Flujo autenticado UI + Auth/Firestore Emulator + handlers Functions | Correcto, código de salida 0 |

## Escenarios comprobados

- Creación de v1, bifurcación, edición de ficha, importación de GIF en portada por navegador, comparación y publicación v2 con 7 días y evidencia solicitada; v1 intacta.
- Aviso requerido y expediente atómico, una sola publicación ante concurrencia, ausencia de expediente para repaso recomendado o población externa. Última versión completada como referencia.
- Rechazo de plazo inválido, publicación con URL mutable, firma de formato inconsistente, archivo demasiado grande; conservación de binarios en restauración. Línea base histórica explícitamente no sellada.
- Rechazo de entrega sin progreso, sin cuestionario, con huella incorrecta o respuestas vacías. Entregas repetidas/concurrentes y revisiones desactualizadas no sobrescriben eventos.
- Medición sintética: reactivo idéntico de «Verificación», 0/1 → 1/1 (+100 pp); «Registro» cambió de instrumento y su delta quedó nulo. No es prueba de impacto real o certificación.
- Alumno entrega evidencia, docente solicita ajustes, alumno reentrega, administrador acepta; en UI docente acepta y estudiante visualiza estado e historial. No se modifican notas de v1 ni v2. Eventos con huella y detección de alteración deliberada.
- Auditor registra cumplimiento (1/1) sin incorporar el texto privado; acceso directo a expediente/eventos denegado por Rules, y API deniega otro alumno y otro titular.
- Restauración histórica como v3 en navegador, sin crear otro aviso cuando la política no lo exige. Acceso a backend real bloqueado.

## Reproducibilidad

```bash
npm run check
npm run build:review
firebase emulators:exec --only firestore --project demo-iaprende "node --test tests/firestore.rules.test.mjs && node --test tests/course-versions.emulator.mjs && node --test tests/continuous-learning.emulator.mjs && node --test tests/academy.emulator.mjs"
npm run test:mobile
npm run test:versions:ui
```

El primer intento de compilación MCP detectó que faltaba el nuevo módulo compartido en `prepare-ai.mjs`; se corrigió y la repetición de `npm run check` terminó con código 0. Vite conserva advertencia no bloqueante de tamaño de bundle (>500 kB); no prueba desempeño de red real. No se validaron codecs de todos los formatos ni carga masiva, impactos reales, archivos largos ni almacenamiento de producción. Véase [límites del piloto](APRENDIZAJE_CONTINUO.md).

Publicación autorizada únicamente en la rama de revisión después de todas las pruebas. No se realiza merge, despliegue, cambio de reglas activas ni escritura en producción.
