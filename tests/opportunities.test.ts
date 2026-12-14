import { it, expect } from 'vitest'
import { cleanProcess, opportunity, rankOpportunities, validProcess, type Process } from '../functions/src/opportunity'
const p: Process = { area: 'Taller', paso: 'Capturar la orden dos veces', causa: 'repeticion', casosMes: 120,
  minutosActuales: 15, minutosMeta: 5, fuente: 'Bitácora mensual' }
const piloto = { casos: 12, minutos: 5, evidencia: 'Muestra revisada', calidad: 'cumple' as const }
it('separates potential monthly reduction from a measured pilot', () => {
  expect(opportunity(p)).toMatchObject({ monthlyHours: 20, pilotHours: null, route: 'automatizacion' })
  expect(opportunity({ ...p, piloto })).toMatchObject({ monthlyHours: 20, pilotHours: 2, stage: 'contrastar' })
  expect(opportunity({ ...p, piloto: { ...piloto, minutos: 20 } })).toMatchObject({ pilotHours: -1, stage: 'revisar' })
})
it('requires quality before interpreting time reductions', () => {
  expect(opportunity({ ...p, piloto: { ...piloto, calidad: 'pendiente' } }).stage).toBe('verificar')
  expect(opportunity({ ...p, piloto: { ...piloto, calidad: 'falla' } }).stage).toBe('calidad')
})
it('guides training and development without assuming repetitive work', () => {
  expect(opportunity({ ...p, causa: 'formacion' }).route).toBe('academia')
  expect(opportunity({ ...p, causa: 'variacion' }).route).toBe('desarrollo')
  expect(opportunity({ ...p, causa: 'desconocida' }).stage).toBe('investigar')
})
it('checks measurements and drops extra keys', () => {
  for (const diff of [{ fuente: '' }, { paso: '...' }, { causa: 'constructor' }, { casosMes: 1.5 },
    { minutosActuales: NaN }, { minutosMeta: 15 }, { minutosMeta: -1 }, { piloto: null },
    { piloto: { ...piloto, casos: 0 } }, { piloto: { ...piloto, calidad: 'otra' } }])
    expect(validProcess({ ...p, ...diff })).toBe(false)
  const client = { ...p, monthlyHours: 9000, piloto: { ...piloto, extra: true } }
  expect(cleanProcess(client)).toEqual({ ...p, piloto })
})
it('ranks measured opportunities only and handles ties without mutating the source', () => {
  const rows = [{ id: 'z', brief: { proceso: p } }, { id: 'a', brief: { proceso: p } },
    { id: 'x', brief: {} }, { id: 'b', brief: { proceso: { ...p, casosMes: 240 } } }]
  expect(rankOpportunities(rows).map(row => row.item.id)).toEqual(['b','a','z'])
  expect(rows[0].id).toBe('z')
})
