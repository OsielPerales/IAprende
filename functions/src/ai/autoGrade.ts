/**
 * SP1 — Auto-Calificación de Respuestas Abiertas
 *
 * Califica preguntas abiertas con la IA y devuelve score + feedback + confidence.
 * Si confidence === 'high' el maestro puede aceptar directo; si 'medium'/'low'
 * se muestra la sugerencia para que el maestro la confirme.
 */
import { db } from '../firebaseAdmin.js'
import { runAI } from './orchestrator.js'
import { versionContent } from '../courseVersionService.js'
import { HttpError } from '../security/http.js'

export interface AutoGradeResult {
  score: number
  feedback: string
  confidence: 'high' | 'medium' | 'low'
  reasoning: string
}

export async function autoGradeRespuesta(
  respuestaId: string,
  rubric?: string
): Promise<AutoGradeResult> {
  const { respuesta, preguntas } = await db.runTransaction(async tx => {
    const respDoc = await tx.get(db.collection('respuestas').doc(respuestaId))
    const respuesta = respDoc.data()
    if (!respuesta) throw new HttpError(404,'Respuesta no disponible.')
    if (typeof respuesta.curso_id !== 'string' || typeof respuesta.version_hash !== 'string')
      throw new HttpError(409,'Entrega histórica sin versión verificable. Requiere revisión humana.')
    const version = await versionContent(tx,respuesta.curso_id)
    const block = version.content.bloques.find(b=>b.id===respuesta.bloque_id && b.tipo==='cuestionario')
    if (!version.manifest.exists || version.hash!==respuesta.version_hash || !block)
      throw new HttpError(409,'La evaluación no corresponde a una versión verificable.')
    return { respuesta, preguntas:(block.contenido.preguntas as any[]) ?? [] }
  })

  if (preguntas.some(p => !Number.isFinite(p.puntos ?? 0) || p.puntos < 0)) throw new Error('Puntos inválidos')
  const openItems = preguntas
    .filter((p: any) => p.tipo === 'abierta')
    .map((p: any) => ({
      pregunta: p.texto as string,
      respuestaAlumno: String(respuesta.respuestas[p.id] ?? ''),
      puntos: (p.puntos as number) ?? 0,
    }))

  if (openItems.length === 0) throw new Error('No hay preguntas abiertas en esta entrega')

  const questionsBlock = openItems
    .map((q, i) => `Pregunta ${i + 1} (vale ${q.puntos} puntos):\n${q.pregunta}\n\nRespuesta del alumno:\n${q.respuestaAlumno}`)
    .join('\n\n---\n\n')

  const totalPuntos = openItems.reduce((s, q) => s + q.puntos, 0)

  const message = await runAI('grade', {
    tools: [{
      name: 'grading_result',
      description: 'Devuelve el resultado de la calificación estructurado',
      input_schema: {
        type: 'object' as const,
        properties: {
          score: {
            type: 'number',
            description: `Calificación final de 0 a 100 (proporcional a los ${totalPuntos} puntos disponibles)`,
          },
          feedback: {
            type: 'string',
            description: 'Retroalimentación constructiva en español, máx 120 palabras, dirigida al alumno',
          },
          confidence: {
            type: 'string',
            enum: ['high', 'medium', 'low'],
            description: 'high=respuesta clara y evaluable, medium=ambigua pero evaluable, low=muy incompleta o fuera de tema',
          },
          reasoning: {
            type: 'string',
            description: 'Justificación breve de la calificación para el maestro (máx 60 palabras)',
          },
        },
        required: ['score', 'feedback', 'confidence', 'reasoning'],
      },
    }],
    tool_choice: { type: 'any' },
    messages: [{
      role: 'user',
      content: `Eres un evaluador experto en capacitación industrial. Califica las siguientes respuestas abiertas de un trabajador.

${rubric ? `Rúbrica del maestro: ${rubric}\n\n` : ''}Criterios generales: comprensión del concepto, aplicación práctica en contexto laboral, claridad y completitud.

${questionsBlock}`,
    }],
  })

  const toolUse = message.content.find(c => c.type === 'tool_use')
  if (!toolUse || toolUse.type !== 'tool_use') throw new Error('la IA no devolvió resultado estructurado')

  const result = toolUse.input as AutoGradeResult
  if (!Number.isFinite(result?.score) || result.score < 0 || result.score > 100 ||
      !['high', 'medium', 'low'].includes(result.confidence) ||
      typeof result.feedback !== 'string' || !result.feedback.trim() || result.feedback.length > 2000 ||
      typeof result.reasoning !== 'string') throw new Error('Invalid grading response')
  const objective = preguntas.filter(p => p.tipo === 'opcion_multiple')
  const possible = objective.reduce((n, p) => n + Number(p.puntos ?? 0), 0)
  const earned = objective.reduce((n, p) => n + (Number.isInteger(p.correcta) &&
    respuesta.respuestas[p.id] === p.correcta ? Number(p.puntos ?? 0) : 0), 0)
  const score = possible ? Math.round((100 * earned + totalPuntos * result.score) / (possible + totalPuntos)) : result.score
  if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error('Invalid combined score')
  return { score, feedback: result.feedback, reasoning: result.reasoning, confidence: result.confidence }
}
