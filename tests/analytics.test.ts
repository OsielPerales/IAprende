vi.mock('../functions/src/ai/usage.js', () => ({ recordUsage: vi.fn() }))
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const fake = vi.hoisted(() => ({ collection: vi.fn(), message: vi.fn(), transaction: vi.fn(), version: vi.fn() }))
vi.mock('../functions/src/firebaseAdmin.js', () => ({ db: { collection: fake.collection, runTransaction: fake.transaction } }))
vi.mock('../functions/src/courseVersionService.js',()=>({versionContent:fake.version}))
vi.mock('../functions/src/ai/anthropicClient.js', () => ({ getAnthropic: () => ({ messages: { create: fake.message } }) }))
import { queryClassData } from '../functions/src/ai/analyticsQuery.js'
import { evaluatePrompt, executePrompt } from '../functions/src/ai/promptSimulator.js'
const snapshot = (items: any[]) => ({ docs: items.map((data, n) => ({ id: data.id ?? String(n), data: () => data })), empty: !items.length })
afterEach(() => vi.unstubAllEnvs())
beforeEach(() => { vi.stubEnv('AI_PROVIDER', 'anthropic'); vi.clearAllMocks(); fake.message.mockResolvedValue({ content: [{ type: 'text', text: 'Respuesta' }] }) })
it('empty group roster returns a useful result without an invalid empty in query or AI charge', async () => {
  fake.collection.mockImplementation((name: string) => ({
    where: () => ({ get: async () => snapshot(name === 'grupos' ? [{ id: 'g', nombre: 'Grupo' }] : []) }),
  }))
  expect((await queryClassData('Promedio', 't')).answer).toContain('no tienen alumnos')
  expect(fake.message).not.toHaveBeenCalled()
})
it('class analysis includes all groups and students beyond the first ten', async () => {
  fake.collection.mockImplementation((name: string) => ({
    where: (_field: string, _op: string, values: any) => ({ get: async () => {
      if (name === 'grupos') return snapshot(Array.from({ length: 35 }, (_, n) => ({ id: `g${n}` })))
      if (name === 'grupo_alumnos') return snapshot(values.map((g: string) => ({ grupo_id: g, alumno_id: `a${g.slice(1)}` })))
      if (name === 'curso_grupos') return snapshot(values.map((g: string) => ({ grupo_id: g, curso_id: 'c' })))
      if (name === 'bloques') return snapshot([{ id: 'b', curso_id: 'c' }])
      return snapshot(values.map((id: string) => ({ bloque_id: 'b', alumno_id: id, calificacion: 80 })))
    } }),
    doc: () => ({ get: async () => ({ exists: true, data: () => ({ nombre: 'Alumno', apellido: '' }) }) }),
  }))
  await queryClassData('Promedio', 't')
  const message = fake.message.mock.calls[0][0].messages[0].content
  expect(message).toContain('Participante 35')
  expect(message).not.toContain('a34')
  expect(message).toContain('"totalEntregas": 35')
})
it('simulator validates model evaluation output rather than trusting the tool cast', async () => {
  fake.message.mockResolvedValueOnce({ content: [{ type: 'tool_use', input: { score: 6, feedback: 'Invalid' } }] })
  await expect(evaluatePrompt('Prompt', '')).rejects.toThrow('Invalid evaluation')
  fake.message.mockResolvedValueOnce({ content: [{ type: 'tool_use', input: { score: 4, feedback: 'Bien' } }] })
  expect(await evaluatePrompt('Prompt', '')).toEqual({ score: 4, feedback: 'Bien' })
})
it('simulator execution returns the response field required by the UI', async () => {
  expect(await executePrompt('Redacta')).toEqual({ response: 'Respuesta' })
})

import { runDailyDigest } from '../functions/src/scheduled/dailyDigest.js'
it('digest includes more than ten groups/students and creates a daily notification', async () => {
  const create = vi.fn().mockResolvedValue(undefined)
  fake.collection.mockImplementation((name: string) => ({
    where: (_field: string, _op: string, values: any) => ({ get: async () => {
      if (name === 'usuarios') return snapshot([{ id: 't', nombre: 'Instructor' }])
      if (name === 'grupos') return snapshot(Array.from({ length: 35 }, (_, n) => ({ id: `g${n}` })))
      if (name === 'grupo_alumnos') return snapshot(values.map((g: string) => ({ grupo_id: g, alumno_id: `a${g.slice(1)}` })))
      if (name === 'curso_grupos') return snapshot(values.map((g: string) => ({ grupo_id: g, curso_id: 'c' })))
      if (name === 'bloques') return snapshot([{ id: 'b', curso_id: 'c' }])
      return snapshot(values.map((id: string) => ({ bloque_id: 'b', alumno_id: id, calificacion: null, enviado_at: new Date().toISOString() })))
    } }),
    doc: () => ({ get: async () => ({ exists: false }), create }),
  }))
  await runDailyDigest()
  expect(fake.message.mock.calls[0][0].messages[0].content).toContain('Evaluaciones pendientes de calificar: 35')
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ destinatario_id: 't', leida: false }))
})
it('digest retry leaves an existing notification and its read state unchanged', async () => {
  const create = vi.fn()
  fake.collection.mockImplementation((name: string) => ({
    where: () => ({ get: async () => snapshot(name === 'usuarios' ? [{ id: 't', nombre: 'Instructor' }]
      : name === 'grupos' ? [{ id: 'g' }]
      : name === 'grupo_alumnos' ? [{ grupo_id: 'g', alumno_id: 'a' }]
      : name === 'curso_grupos' ? [{ grupo_id: 'g', curso_id: 'c' }]
      : name === 'bloques' ? [{ id: 'b', curso_id: 'c' }]
      : [{ bloque_id: 'b', alumno_id: 'a', calificacion: null, enviado_at: new Date().toISOString() }]) }),
    doc: () => ({ get: async () => ({ exists: true }), create }),
  }))
  await runDailyDigest()
  expect(fake.message).not.toHaveBeenCalled()
  expect(create).not.toHaveBeenCalled()
})

import { classData } from '../functions/src/ai/classData.js'
import { autoGradeRespuesta } from '../functions/src/ai/autoGrade.js'
import { validateCourse } from '../functions/src/ai/courseGenerator.js'
import { translateBlock } from '../functions/src/ai/contentTranslation.js'

it('checks course structure, question identities, points and markup before saving', () => {
  const preguntas = Array.from({ length: 4 }, (_, i) => ({
    id: String(i), texto: 'Pregunta', tipo: i === 3 ? 'abierta' : 'opcion_multiple',
    puntos: 25, correcta: 0, opciones: ['A', 'B'],
  }))
  const lesson = { html: '<p>Introducción</p>' }
  const course = { titulo: 'Curso', descripcion: 'Descripción', bloques: [
    { tipo: 'texto', contenido: lesson }, { tipo: 'cuestionario', contenido: { preguntas } },
  ] }
  expect(validateCourse(course, 2)).toEqual(course)
  Object.assign(preguntas[0], { competencia: 'Verificar datos', pista: 'x'.repeat(241) })
  expect(() => validateCourse(course, 2)).toThrow('competencia')
  Object.assign(preguntas[0], { pista: 'Busca una fuente primaria.' })
  expect(validateCourse(course, 2)).toEqual(course)
  preguntas[0].id = '1'
  expect(() => validateCourse(course, 2)).toThrow('Pregunta')
  preguntas[0].id = '0'
  preguntas[0].puntos = 10
  expect(() => validateCourse(course, 2)).toThrow('Puntuación')
  preguntas[0].puntos = 25
  lesson.html = '<p style="color:red">Texto</p>'
  expect(() => validateCourse(course, 2)).toThrow('Contenido')
})
it('rejects translation markup outside the permitted formatting', async () => {
  fake.collection.mockReturnValue({ doc: () => ({ get: async () => ({
    exists: true, data: () => ({ contenido: { html: '<p>Contenido</p>' } }),
  }) }) })
  fake.message.mockResolvedValueOnce({ content: [{ type: 'text', text: '<iframe></iframe>' }] })
  await expect(translateBlock('b')).rejects.toThrow('Traducción inválida')
})
it('weights mixed answers and rejects out-of-range suggestions before combining', async () => {
  fake.collection.mockImplementation(() => ({ doc: () => ({}) }))
  fake.transaction.mockImplementation(async work=>work({get:async()=>({data:()=>({bloque_id:'b',curso_id:'c',version_hash:'hash',respuestas:{q:0,other:'Ejemplo'}})})}))
  fake.version.mockResolvedValue({hash:'hash',manifest:{exists:true},content:{bloques:[{id:'b',tipo:'cuestionario',contenido:{preguntas:[
    {id:'q',tipo:'opcion_multiple',correcta:0,puntos:60},
    {id:'other',texto:'Explica',tipo:'abierta',puntos:40},
  ]}}]}})
  for (const score of [50, 110]) fake.message.mockResolvedValueOnce({ content: [{ type: 'tool_use',
    input: { score, feedback: 'Bien', confidence: 'high', reasoning: 'Correcto' } }] })
  expect((await autoGradeRespuesta('r')).score).toBe(80)
  await expect(autoGradeRespuesta('r')).rejects.toThrow('Invalid grading')
  fake.message.mockClear()
  fake.version.mockResolvedValue({hash:'different',manifest:{exists:true},content:{bloques:[]}})
  await expect(autoGradeRespuesta('r')).rejects.toMatchObject({status:409})
  expect(fake.message).not.toHaveBeenCalled()
  fake.transaction.mockImplementation(async work=>work({get:async()=>({data:()=>({bloque_id:'b'})})}))
  await expect(autoGradeRespuesta('r')).rejects.toMatchObject({status:409})
  expect(fake.message).not.toHaveBeenCalled()
})
it('matches course and enrolment in the same group and counts objective quizzes as graded', async () => {
  const rows: Record<string, unknown[]> = {
    grupo_alumnos: [{ grupo_id: 'g', alumno_id: 'a' }, { grupo_id: 'h', alumno_id: 'b' }],
    curso_grupos: [{ grupo_id: 'g', curso_id: 'c' }, { grupo_id: 'h', curso_id: 'd' }],
    bloques: [{ id: 'x', curso_id: 'c', contenido: { preguntas: [
      { id: 'q', tipo: 'opcion_multiple', correcta: 0, puntos: 30 },
    ] } }, { id: 'y', curso_id: 'd' }],
    respuestas: ['x', 'y', 'z'].map(bloque_id => ({ bloque_id, alumno_id: 'a', respuestas: { q: 0 } })),
  }
  fake.collection.mockImplementation((name: string) => ({ where: () => ({ get: async () => snapshot(rows[name]) }) }))
  expect((await classData(['g', 'h'])).respuestas).toEqual([expect.objectContaining({ bloque_id: 'x', calificacion: 100 })])
})

import { getPersonalizedLearningPath } from '../functions/src/ai/learningPath.js'
import { detectKnowledgeGaps } from '../functions/src/ai/knowledgeGaps.js'
it('uses current course history only and rejects a malformed next topic', async () => {
  fake.collection.mockImplementation((name: string) => ({ where: () => name === 'bloques'
    ? { orderBy: () => ({ get: async () => snapshot([{ id: 'x' }]) }) }
    : { get: async () => snapshot([{ bloque_id: 'x', calificacion: 87 }, { bloque_id: 'y', calificacion: 0 }]) } }))
  fake.message.mockResolvedValueOnce({ content: [{ type: 'tool_use',
    input: { nivel: 'bueno', mensaje: 'Bien', accion: 'Lee', siguienteTema: {} } }] })
  await expect(getPersonalizedLearningPath('a', 'c', 87, 'Curso', 'Quiz')).rejects.toThrow('Recomendación inválida')
  expect(fake.message.mock.calls[0][0].messages[0].content).toContain('Promedio general: 87%')
})
it('does not overwrite the last report if the provider returns malformed gaps', async () => {
  const set = vi.fn()
  fake.collection.mockReturnValue({
    where: () => ({ get: async () => snapshot([{ bloque_id: 'x', calificacion: 87 }]) }),
    doc: () => ({ get: async () => ({ exists: false }), set }),
  })
  fake.message.mockResolvedValueOnce({ content: [{ type: 'tool_use',
    input: { gaps: [42], strengths: [], priorityTopics: [], summary: 'Bien' } }] })
  await expect(detectKnowledgeGaps('a')).rejects.toThrow('Análisis incompleto')
  expect(set).not.toHaveBeenCalled()
})
