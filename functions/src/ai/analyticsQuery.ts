/**
 * SP3 — Consultas en Lenguaje Natural sobre la Clase
 *
 * El maestro escribe una pregunta en NL ("¿quién tuvo el promedio más bajo?")
 * y Claude responde usando datos reales de Firestore.
 */
import { classData } from './classData.js'
import { db } from '../firebaseAdmin.js'
import { getAnthropic } from './anthropicClient.js'

export async function queryClassData(
  query: string,
  maestroId: string
): Promise<{ answer: string; dataUsed: string[] }> {

  // Fetch maestro's groups
  const gruposSnap = await db.collection('grupos')
    .where('maestro_id', '==', maestroId)
    .get()

  const grupos = gruposSnap.docs.map(d => ({ id: d.id, nombre: d.data().nombre })) as any[]
  const grupoIds = grupos.map(g => g.id)

  if (grupoIds.length === 0) {
    return { answer: 'Aún no tienes grupos creados.', dataUsed: [] }
  }

  const { alumnoIds, respuestas } = await classData(grupoIds)
  if (!alumnoIds.length) return { answer: 'Tus grupos aún no tienen alumnos inscritos.', dataUsed: ['grupos'] }

  // Build compact context (avoid token bloat)
  const dataContext = {
    grupos: grupos.map(g => ({ nombre: g.nombre })),
    alumnos: alumnoIds.map((id, index) => {
      const misResp = respuestas.filter(r => r.alumno_id === id)
      const calificadas = misResp.filter(r => r.calificacion != null)
      const promedio = calificadas.length
        ? Math.round(calificadas.reduce((s: number, r: any) => s + r.calificacion, 0) / calificadas.length)
        : null
      return {
        referencia: `Participante ${index + 1}`,
        entregas: misResp.length,
        promedio,
        pendientes: misResp.filter(r => r.calificacion == null).length,
      }
    }),
    resumen: {
      totalEntregas: respuestas.length,
      pendientesCalificar: respuestas.filter(r => r.calificacion == null).length,
      promedioGeneral: (() => {
        const cal = respuestas.filter(r => r.calificacion != null)
        return cal.length ? Math.round(cal.reduce((s: number, r: any) => s + r.calificacion, 0) / cal.length) : null
      })(),
    },
  }

  const message = await getAnthropic().messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 400,
    system: `Eres un asistente analítico para instructores de capacitación industrial en iAprende.
Respondes preguntas sobre el desempeño de sus grupos y alumnos en español, de forma concisa y accionable.
Solo tienes acceso a los datos que se te proporcionan. Usa la referencia exacta Participante N para identificar a cada alumno.`,
    messages: [{
      role: 'user',
      content: `Datos de mis grupos:
${JSON.stringify(dataContext, null, 2)}

Pregunta: ${query}`,
    }],
  })

  const answer = message.content[0]?.type === 'text' ? message.content[0].text : 'No pude procesar la consulta.'

  const mentioned = new Set([...answer.matchAll(/\bParticipante (\d+)\b/gi)].map(m => Number(m[1])))
  const labels: string[] = []
  for (const index of mentioned) {
    const id = alumnoIds[index - 1]
    if (!id) continue
    const profile = (await db.collection('usuarios').doc(id).get()).data()
    if (profile) labels.push(`Participante ${index} · ${profile.nombre} ${profile.apellido ?? ''}`)
  }
  return {
    answer: [answer, ...labels].join('\n'),
    dataUsed: ['grupos', 'alumnos', 'respuestas'],
  }
}
