import { expect, it } from 'vitest'
import { evaluate, inspect, validBrief, type Brief } from '../functions/src/audit'
import { directCourse, objectives } from '../functions/src/ai/director'
const brief: Brief = { necesidad: 'Reducir errores', evidencia: 'Reporte firmado', objetivo: 'visual',
  nivel: 'inicial', minutos: 45, modo: 'semi', meta: 80, muestra: 2, destino: 'automatizacion' }
const question = { id: 'q', texto: 'Pregunta', tipo: 'opcion_multiple', opciones: ['A','B'], correcta: 0, puntos: 10 }
const exam = { tipo: 'cuestionario', id: 'quiz', orden: 1, contenido: { preguntas: [question] } }
const entry = { alumno_id: 'u', enviado_at: '2026-01-01', respuestas: { q: 0 }, calificacion: null }
const other = { ...entry, alumno_id: 'v', calificacion: 60 }
it('plans by proficiency and preserves the assessment at every length', () => {
  for (const nivel of ['inicial','intermedio','avanzado'] as const) for (const focus of Object.keys(objectives))
    for (let count = 1; count <= 12; count++) {
      const { plan, guidance } = directCourse('Tema', count, focus, { ...brief, nivel })
      expect(plan).toHaveLength(count)
      expect(plan.at(-1)).toBe('cuestionario')
      expect(guidance).toContain(brief.evidencia)
      if (count >= 4 && nivel !== 'intermedio') expect(plan[count >= 11 ? 1 : 0]).toBe(nivel === 'inicial' ? 'texto' : 'simulador')
    }
})
it('rejects invalid capture fields', () => {
  for (const bad of [{ modo: 'automatic' }, { nivel: 'x' }, { minutos: 9 }, { meta: 101 }, { muestra: 0 },
    { objetivo: 'constructor' }, { destino: 'test' }, { evidencia: '' }, { necesidad: '...' }])
    expect(validBrief({ ...brief, ...bad })).toBe(false)
})
it('blocks empty courses, missing illustrations and inconsistent quizzes, warns on repetition', () => {
  expect(inspect('Curso', []).blocked).toBe(true)
  for (const change of [{ correcta: 2 }, { puntos: -1 }, { opciones: ['A',' a '] }, { id: '' }])
    expect(inspect('Tema', [{ ...exam, contenido: { preguntas: [{ ...question, ...change }] } }]).blocked).toBe(true)
  const image = { ...exam, tipo: 'imagen', contenido: { alt: 'Escena', url: '' } }
  expect(evaluate('Tema', [image], brief, []).phase).toBe('corregir')
  image.contenido.url = 'https://example.org/img.jpg'
  const result = evaluate('Tema', [image, image], brief, [])
  expect(result.phase).toBe('instrumentar')
  expect(result.findings.some(f => f.action.includes('repite'))).toBe(true)
})
it('counts the latest submission per person and treats manual scores and pending work separately', () => {
  const report = evaluate('Tema', [exam], brief, [entry, other])
  expect(report).toMatchObject({ phase: 'transferir', graded: 2, mean: 80 })
  expect(evaluate('Tema', [exam], brief, [entry, entry]).phase).toBe('recopilar')
  expect(evaluate('Tema', [exam], brief, [{ ...entry, calificacion: 0, enviado_at: '2026-01-02' }, entry, other]))
    .toMatchObject({ phase: 'reforzar', mean: 30, graded: 2 })
  expect(evaluate('Tema', [{ ...exam, contenido: { preguntas: [{ ...question, tipo: 'abierta' }] } }], brief, [entry, other]))
    .toMatchObject({ phase: 'calificar', pending: 1, mean: 60 })
})
