// Private operational evidence. Never copy this object into a course or an AI prompt.
export const causes = {
  formacion: 'Falta de conocimiento o práctica',
  variacion: 'El proceso cambia según el caso',
  repeticion: 'Trabajo repetitivo con reglas claras',
  desconocida: 'Falta confirmar la causa',
}
export const routes = { academia: 'Academia iAprende', desarrollo: 'Investigación y desarrollo', automatizacion: 'Automatización' }
export type Process = {
  area: string
  paso: string
  causa: keyof typeof causes
  casosMes: number
  minutosActuales: number
  minutosMeta: number
  fuente: string
  piloto?: { casos: number; minutos: number; evidencia: string; calidad: 'pendiente' | 'cumple' | 'falla' }
}
function words(s: unknown, min: number, max: number) {
  return typeof s === 'string' && s.trim().length >= min && s.length <= max
}
function duration(n: number) { return Number.isFinite(n) && n >= 0 && n <= 10080 }
function count(n: number) { return Number.isInteger(n) && n > 0 && n <= 1000000 }

export function validProcess(input: unknown): input is Process {
  const p = input as Process
  if (!p || !words(p.area, 2, 80) || !words(p.paso, 5, 300) || !words(p.fuente, 3, 180)
    || typeof p.causa !== 'string' || !Object.hasOwn(causes, p.causa) || !count(p.casosMes)
    || !duration(p.minutosActuales) || !duration(p.minutosMeta) || p.minutosMeta >= p.minutosActuales) return false
  const test = p.piloto
  return test === undefined || (!!test && count(test.casos) && duration(test.minutos)
    && words(test.evidencia, 5, 300) && ['pendiente','cumple','falla'].includes(test.calidad))
}

export function cleanProcess(p: Process): Process {
  const { area, paso, causa, casosMes, minutosActuales, minutosMeta, fuente, piloto } = p
  return { area: area.trim(), paso: paso.trim(), causa, casosMes, minutosActuales, minutosMeta, fuente: fuente.trim(),
    ...(piloto && { piloto: { casos: piloto.casos, minutos: piloto.minutos, evidencia: piloto.evidencia.trim(), calidad: piloto.calidad } }) }
}

export const actions = {
  investigar: 'Observa un caso completo y confirma dónde aparece el problema.',
  formar: 'Prepara un ejemplo guiado y una práctica con un caso distinto.',
  prototipar: 'Documenta las variantes y ensaya un prototipo con casos representativos.',
  mapear: 'Describe las entradas, las reglas y las excepciones antes de programar.',
  calidad: 'Corrige la pérdida de calidad antes de continuar el piloto.',
  verificar: 'Pide una revisión de calidad antes de interpretar los tiempos.',
  revisar: 'El piloto no alcanzó el tiempo objetivo. Revisa el paso y repite la medición.',
  contrastar: 'El piloto alcanzó el tiempo y la calidad declarados. Contrasta el resultado en otro periodo.',
}
export function opportunity(p: Process) {
  if (!validProcess(p)) throw Error('Datos de proceso inválidos')
  const route = p.causa === 'formacion' ? 'academia' : p.causa === 'repeticion' ? 'automatizacion' : 'desarrollo'
  const initial = { desconocida: 'investigar', formacion: 'formar', variacion: 'prototipar', repeticion: 'mapear' } as const
  const test = p.piloto
  const stage = !test ? initial[p.causa] : test.calidad === 'falla' ? 'calidad' : test.calidad === 'pendiente' ? 'verificar'
    : test.minutos > p.minutosMeta ? 'revisar' : 'contrastar'
  return {
    route: route as keyof typeof routes, stage: stage as keyof typeof actions, action: actions[stage],
    monthlyHours: p.casosMes * (p.minutosActuales - p.minutosMeta) / 60,
    pilotHours: test ? test.casos * (p.minutosActuales - test.minutos) / 60 : null,
  }
}

export function rankOpportunities<T extends { id: string; brief: { proceso?: Process } }>(items: T[]) {
  return items.flatMap(item => validProcess(item.brief.proceso)
    ? [{ item, process: item.brief.proceso, result: opportunity(item.brief.proceso) }] : [])
    .sort((a, b) => b.result.monthlyHours - a.result.monthlyHours || a.item.id.localeCompare(b.item.id))
}
