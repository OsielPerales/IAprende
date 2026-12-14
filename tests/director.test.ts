import { expect, it } from 'vitest'
import { directCourse, objectives } from '../functions/src/ai/director'
import { lessonPlan } from '../functions/src/ai/lessonBlocks'

it('adapts to Spanish topics, accents and teacher overrides', () => {
  expect(directCourse('Ética de datos', 4).plan).toEqual(['caso_etico', 'simulador', 'campo_libre', 'cuestionario'])
  expect(directCourse('Identificar defectos', 3).plan).toEqual(['imagen', 'infografia', 'cuestionario'])
  expect(directCourse('Ejecutar el protocolo', 3).plan).toEqual(['checklist', 'simulador', 'cuestionario'])
  expect(directCourse('Privacidad', 3, 'visual').focus).toBe('visual')
  expect(directCourse('Introducción', 7).plan).toEqual(lessonPlan(7))
})
it('preserves length, variety, cover and final assessment across every configuration', () => {
  for (const objective of Object.keys(objectives)) for (let n = 1; n <= 12; n++) {
    const { plan } = directCourse('Decisión', n, objective)
    expect(plan).toHaveLength(n)
    expect(plan.at(-1)).toBe('cuestionario')
    expect(new Set(plan).size).toBe(Math.min(n, 11))
    if (n >= 11) expect(plan[0]).toBe('portada')
  }
})
it('rejects unsupported goals', () => {
  for (const value of ['constructor', '', 'javascript', null, {}]) expect(() => directCourse('Tema', 4, value)).toThrow()
})
