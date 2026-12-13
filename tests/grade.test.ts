import { expect, it } from 'vitest'
import { grade } from '../src/lib/grade'
const quiz = [{ id: 'q', tipo: 'opcion_multiple', correcta: 0, puntos: 10 }]
const entry = { calificacion: null, respuestas: { q: 0 } }
it('handles zero, pending and restored answers', () => {
  expect(grade(quiz)).toBeNull()
  expect(grade(quiz, entry)).toBe(100)
  expect(grade(quiz, { ...entry, calificacion: 0 })).toBe(0)
  expect(grade(quiz, { ...entry, calificacion: NaN })).toBeNull()
  expect(grade([{ ...quiz[0], puntos: 0 }], entry)).toBeNull()
})
it('waits for review of mixed quizzes', () => {
  const mixed = [...quiz, { id: 'b', tipo: 'abierta', puntos: 10 }]
  expect(grade(mixed, entry)).toBeNull()
  expect(grade(mixed, { ...entry, calificacion: 85 })).toBe(85)
})
