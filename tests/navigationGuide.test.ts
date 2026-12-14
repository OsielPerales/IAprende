import { it, expect } from 'vitest'
import { findTopics, navigationGuide } from '../src/lib/navigationGuide'
import { reviewQueue } from '../src/lib/reviewQueue'

it('limits suggestions and links to the active role', () => {
  for (const role of ['alumno', 'maestro', 'admin'] as const) {
    const {topics, home} = navigationGuide(role, '/admin/necesidades')
    expect(home).toBe(role === 'alumno' ? '/app' : '/' + role)
    expect(topics.some(t => t.page === '/biblioteca')).toBe(role === 'admin')
    expect(topics.some(t => t.page === '/impartir')).toBe(role === 'maestro')
    expect(topics.some(t => t.target === 'course-new')).toBe(role !== 'alumno')
    expect(topics.every(t => !t.page || /^\/[a-z]+$/.test(t.page))).toBe(true)
  }
})
it('suggests actual actions from the editor or the lesson', () => {
  const admin = navigationGuide('admin', '/admin/curso/42/editar/')
  expect(admin.topics[0].page).toBe('editor')
  expect(admin.topics.some(t => t.target === 'course-design')).toBe(true)
  expect(navigationGuide('maestro','/maestro/curso/id/editar').topics.some(t => t.target === 'course-design')).toBe(false)
  expect(navigationGuide('alumno','/app/curso/id').topics[0].target).toBe('lesson-tutor')
})
it('understands a task with accents or question words and returns no invented route', () => {
  const {topics} = navigationGuide('admin', '/admin/biblioteca')
  expect(findTopics(topics, '¿Cómo puedo guardar una PRACTICA?')[0].target).toBe('resource-new')
  expect(findTopics(topics, 'cómo generar con IA')[0].target).toBe('course-ai')
  expect(findTopics(topics, 'tarea inexistente')).toEqual([])
})
const entry = (id: string, checkedAt = '2026-11-01') => ({id, checkedAt, report: {phase:'recopilar' as const, blocked:false}})
const courses = ['a','b','c','d','e'].map(id => ({id, titulo: id.toUpperCase()}))
it('prioritizes failed refreshes and content blockers without double counting decisions or retired courses', () => {
  const queue = reviewQueue([
    entry('b'), {...entry('a'), decision:{}}, {...entry('c'), errorAt:'today', decision:{}},
    {...entry('d'), report:{phase:'corregir' as const, blocked:true}}, {...entry('retired'), errorAt:'today'},
  ],courses)
  expect(queue.attention).toBe(3)
  expect(queue.items.map(row => row.status)).toEqual(['failed','blocked','waiting','decided','missing'])
  expect(queue.counts).toEqual({failed:1,blocked:1,waiting:1,decided:1,missing:1})
})
it('sorts oldest checks first inside a priority and keeps the input intact', () => {
  const records = [entry('b'), entry('a'), entry('e','2026-10-14')]
  expect(reviewQueue(records,courses).items.map(r => r.title)).toEqual(['E','A','B'])
  expect(records[0].id).toBe('b')
  expect(reviewQueue([],courses).attention).toBe(0)
})
