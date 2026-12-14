import { expect, it } from 'vitest'
import { courseExcerpt, importedText, matchesResource, type Resource } from '../src/lib/knowledge'

it('finds resources across area, source and body regardless of accents or case', () => {
  const row: Resource = { id:'1', area:'Producción', title:'Orden', body:'Material', source:'Guía', kind:'procedimiento',
    author:'a', revision:1, state:'draft', updated:'2026-12-14' }
  expect(matchesResource(row,'material guia PRODUCCION')).toBe(true)
  expect(matchesResource(row,'producción faltante')).toBe(false)
})
it('imports UTF-8 notes, rejecting empty, oversized or unreadable files', () => {
  const text = (s: string) => new TextEncoder().encode(s).buffer
  expect(importedText('f.MD', text('  Guía\n'))).toBe('Guía')
  for (const bytes of [text(' '), text('a'.repeat(4001)), new Uint8Array([255]).buffer, text('a\0b')])
    expect(() => importedText('note.txt', bytes)).toThrow()
  expect(() => importedText('file.pdf', text('hi'))).toThrow()
})
it('keeps imported markup as literal text in a course', () => {
  expect(courseExcerpt('<b>A</b>\nB & C')).toBe('<p>&lt;b&gt;A&lt;/b&gt;</p><p>B &amp; C</p>')
})
