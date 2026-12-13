/**
 * SP6 — Digest Diario Inteligente para Maestros
 *
 * Cloud Scheduler trigger (diario 7 AM UTC-6).
 * Para cada maestro, genera un resumen personalizado con Claude
 * y lo escribe en la colección `notificaciones`.
 */
import { classData } from '../ai/classData.js'
import { db } from '../firebaseAdmin.js'
import { getAnthropic } from '../ai/anthropicClient.js'

export async function runDailyDigest(): Promise<void> {
  // Get all maestros
  const maestrosSnap = await db.collection('usuarios')
    .where('rol', '==', 'maestro')
    .get()

  const tasks = maestrosSnap.docs.map(async (maestroDoc) => {
    const maestroId = maestroDoc.id

    try {
      // Get this maestro's groups
      const gruposSnap = await db.collection('grupos')
        .where('maestro_id', '==', maestroId)
        .get()

      if (gruposSnap.empty) return

      const grupoIds = gruposSnap.docs.map(d => d.id)

      const { alumnoIds, respuestas } = await classData(grupoIds)
      const ayer = new Date(Date.now() - 86400000).toISOString()
      const pendientesCount = respuestas.filter(r => r.calificacion == null).length
      const recientesCount = respuestas.filter(r => r.enviado_at >= ayer).length

      if (pendientesCount === 0 && recientesCount === 0) return

      const localDay = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })
      const notification = db.collection('notificaciones').doc(`digest_${maestroId}_${localDay}`)
      if ((await notification.get()).exists) return

      // Generate digest with Claude
      const message = await getAnthropic().messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 200,
        messages: [{
          role: 'user',
          content: `Eres un asistente amigable de la plataforma iAprende. Escribe un mensaje de resumen diario breve y cálido para el instructor.

Datos:
- Evaluaciones pendientes de calificar: ${pendientesCount}
- Nuevas entregas en las últimas 24h: ${recientesCount}
- Número de grupos: ${grupoIds.length}
- Total de alumnos: ${alumnoIds.length}

Escribe en 2-3 oraciones. Sé motivador, específico con los números, y sugiere una acción concreta. En español.`,
        }],
      })

      const cuerpo = message.content[0]?.type === 'text' ? message.content[0].text : ''
      if (!cuerpo) return

      await notification.create({
        destinatario_id: maestroId,
        tipo: 'digest_diario',
        titulo: '🌅 Tu resumen de hoy',
        cuerpo,
        leida: false,
        created_at: new Date().toISOString(),
      })
    } catch (err) {
      console.error(`[dailyDigest] Error para maestro ${maestroId}:`, err)
    }
  })

  await Promise.allSettled(tasks)
  console.log(`[dailyDigest] Digest generado para ${maestrosSnap.size} maestros`)
}
