export const sources = { procedimiento: 'Procedimiento', entrevista: 'Entrevista', experiencia: 'Experiencia', documento: 'Documento' }
export type Material = { title: string; area: string; source: string; kind: keyof typeof sources; body: string }
export type Resource = Material & { id: string; state: 'draft' | 'approved'; revision: number; author: string; updated: string }

export function matchesResource(row: Resource, search: string) {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const content = norm([row.title, row.area, row.source, sources[row.kind], row.body].join(' '))
  return norm(search).trim().split(/\s+/).every(word => content.includes(word))
}

export function importedText(name: string, bytes: ArrayBuffer) {
  if (!/\.(txt|md)$/i.test(name) || bytes.byteLength > 16000) throw Error('Selecciona un archivo TXT o MD de hasta 16 KB.')
  let text = ''
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim() }
  catch { throw Error('Guarda el archivo con codificación UTF-8 e inténtalo de nuevo.') }
  if (text.includes('\0') || !text || text.length > 4000) throw Error('Usa texto de 1 a 4000 caracteres. Puedes pegar un fragmento.')
  return text
}

export function courseExcerpt(text: string) {
  return text.trim().split(/\n+/).map(line =>
    '<p>' + line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</p>').join('')
}
