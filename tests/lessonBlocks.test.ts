import { expect, it, vi } from 'vitest'
import { lessonPlan, materialize, labels } from '../functions/src/ai/lessonBlocks'
import { tutorContext } from '../src/lib/tutorContext'
import { generateCourseFromTopic } from '../functions/src/ai/courseGenerator'

const fake = vi.hoisted(() => ({ set: vi.fn(), commit: vi.fn(), ai: vi.fn() }))
vi.mock('../functions/src/ai/orchestrator.js', () => ({ runAI: fake.ai }))
vi.mock('../functions/src/firebaseAdmin.js', () => ({ db: {
  batch: () => fake, collection: () => ({ doc: () => ({ id: 'draft' }) }),
} }))
const data = { titulo: 'Comprobar', descripcion: 'Una cifra', html: '<p>Ejemplo</p>', promptImagen: 'Escena',
  elementos: [{ frente: 'A', reverso: 'Uno' }, { frente: 'B', reverso: 'Dos' }],
  progreso_field: 'otro', url: 'https://invalid.example',
  preguntas: Array.from({ length: 4 }, (_, i) => ({ tipo: i === 3 ? 'abierta' : 'opcion_multiple',
    id: String(i), texto: 'Pregunta', puntos: 25, opciones: ['A', 'B'], correcta: 1 })),
}
it('plans valid lengths including short MCP courses and every supported activity', () => {
  for (let size = 1; size <= 12; size++) {
    const plan = lessonPlan(size)
    expect(plan).toHaveLength(size)
    expect(plan.at(-1)).toBe('cuestionario')
    expect(new Set(plan).size).toBe(Math.min(11, size))
  }
  expect(new Set(lessonPlan(12))).toEqual(new Set(Object.keys(labels)))
  expect(() => lessonPlan(2.5)).toThrow()
})
it('writes one complete draft with native content and no model-controlled URLs or progress fields', async () => {
  const bloques = lessonPlan(12).map(tipo => ({ tipo, contenido: data }))
  const result = { content: [{ type: 'tool_use', input: { titulo: 'Curso', descripcion: 'Demo', bloques } }] }
  fake.ai.mockResolvedValue(result)
  await generateCourseFromTopic('Curso', 'Demo', 'teacher', 12)
  const writes = fake.set.mock.calls.map(c => c[1])
  expect(writes).toHaveLength(13)
  expect(writes[0]).toMatchObject({ publicado: false, maestro_id: 'teacher' })
  expect(writes.find(w => w.tipo === 'imagen').contenido).toMatchObject({ url: '', promptImagen: 'Escena' })
  expect(writes.find(w => w.tipo === 'checklist').contenido.progreso_field).toBe('auditoria_etica')
  expect(writes.find(w => w.tipo === 'tabla_editable').contenido.columnas).toHaveLength(4)
  bloques[1].tipo = 'imagen'
  await expect(generateCourseFromTopic('Curso', 'Demo', 'teacher', 12)).rejects.toThrow('Secuencia')
  expect(fake.commit).toHaveBeenCalledTimes(1)
})
it('renders escaped decisions and excludes executable markup', () => {
  const block = materialize('simulador', { ...data, descripcion: '<script>bad()</script>', html: '<img>' })
  expect(block.html).toContain('&lt;script&gt;')
  expect(block.html).toContain('<summary>A</summary>')
  expect(block.html).not.toMatch(/<script|<img/)
  expect(() => materialize('tarjetas_flip', { ...data, elementos: [] })).toThrow()
})
it('restricts the tutor to learner-facing cues', () => {
  expect(tutorContext({ tipo: 'cuestionario', contenido: data })).toBe('')
  expect(tutorContext({ tipo: 'imagen', contenido: { ...data, alt: 'Vista' } })).toBe('imagen — Comprobar · Vista')
  expect(tutorContext({ tipo: 'tarjetas_flip', contenido: { tarjetas: data.elementos } })).toBe('tarjetas_flip — A · B')
  expect(tutorContext({ tipo: 'simulador', contenido: data })).not.toContain('Ejemplo')
})

it('uses the instructor override for the model request, validation and saved draft', async () => {
  vi.clearAllMocks()
  const tipos = ['caso_etico', 'simulador', 'campo_libre', 'cuestionario']
  const input = { titulo: 'Curso', descripcion: 'Ejemplo', bloques: tipos.map(tipo => ({ tipo, contenido: data })) }
  fake.ai.mockResolvedValueOnce({ content: [{ type: 'tool_use', input }] })
  await generateCourseFromTopic('Identificar señales', 'Taller', 'teacher', 4, 'decision')
  expect(fake.ai.mock.calls[0][1].messages[0].content).toContain(tipos.join(' → '))
  expect(fake.set.mock.calls[0][1]).toMatchObject({ objetivo_pedagogico: 'decision', publicado: false })
  expect(fake.set.mock.calls.slice(1).map(call => call[1].tipo)).toEqual(tipos)
  expect(fake.commit).toHaveBeenCalledTimes(1)
})
