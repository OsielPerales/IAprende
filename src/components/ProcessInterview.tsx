import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AI_FUNCTIONS_URL } from '../lib/ai'
import { authenticatedFetch } from '../lib/http'
import { causes, routes, opportunity, rankOpportunities, validProcess, type Process } from '../../functions/src/opportunity'
import type { Brief } from '../../functions/src/audit'

const field = 'block w-full min-w-0 mt-1 rounded-xl border border-graphite/15 p-2.5 bg-white text-sm'
const hours = (n: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(n)
const prompts = {
  desconocida: '¿En qué punto se detiene el trabajo y qué registro permitiría comprobar la causa?',
  formacion: '¿Qué tendría que demostrar una persona nueva para completar la tarea sin ayuda?',
  variacion: '¿Qué diferencia un caso normal de uno que necesita una decisión especial?',
  repeticion: '¿Qué dato inicia la tarea y qué excepción debe detenerla para revisión humana?',
}

export function ProcessSummary({ value }: { value: Process }) {
  const r = opportunity(value)
  return <section className="rounded-xl bg-cream text-graphite p-3 space-y-1 text-sm">
    <strong>{hours(r.monthlyHours)} h/mes de reducción potencial</strong>
    <p>{value.casosMes} casos al mes · {value.minutosActuales} → {value.minutosMeta} min por caso</p>
    {r.pilotHours !== null && <p className="font-medium">Diferencia del piloto · {hours(r.pilotHours)} h en {value.piloto?.casos} casos</p>}
    <p>{r.action}</p>
    <p className="text-xs">La proyección supone el mismo volumen mensual. Una diferencia negativa indica más tiempo en el piloto.</p>
  </section>
}

export function ProcessEditor({ value, change, route, choose }: {
  value?: Process; change: (p?: Process) => void; route: Brief['destino']; choose: (d: Brief['destino']) => void
}) {
  const set = (v: Partial<Process>) => value && change({ ...value, ...v })
  const trial = value?.piloto
  const result = validProcess(value) ? opportunity(value) : null
  function input(title: string, n: number, update: (v: number) => void, cases = false) {
    return <label className="min-w-0">{title}
      <input className={field} type="number" required min={cases ? 1 : 0} max={cases ? 1000000 : 10080}
        step={cases ? 1 : 'any'} value={Number.isFinite(n) ? n : ''} onChange={e => update(e.target.valueAsNumber)} />
    </label>
  }
  return <section className="p-3 rounded-xl border border-cobalt/20 space-y-3">
    <label className="font-medium flex gap-2 items-center"><input type="checkbox" checked={!!value}
      onChange={e => change(e.target.checked ? { area: '', paso: '', fuente: '', causa: 'desconocida',
        casosMes: NaN, minutosActuales: NaN, minutosMeta: NaN } : undefined)} /> Medir una oportunidad de proceso</label>
    {value && <>
      <label className="block">Área responsable
        <input className={field} maxLength={80} placeholder="Ej. Producción" value={value.area} onChange={e => set({ area: e.target.value })} /></label>
      <label className="block">Causa probable
        <select className={field} value={value.causa} onChange={e => set({ causa: e.target.value as Process['causa'] })}>
          {Object.entries(causes).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
      <label className="block">{prompts[value.causa]}
        <textarea className={field} aria-label="Paso y condición de revisión" maxLength={300} placeholder="Describe el paso y la condición que debes comprobar." value={value.paso} onChange={e => set({ paso: e.target.value })} /></label>
      <div className="grid gap-3 sm:grid-cols-3">
        {input('Casos al mes', value.casosMes, n => set({ casosMes: n }), true)}
        {input('Minutos actuales por caso', value.minutosActuales, n => set({ minutosActuales: n }))}
        {input('Minutos meta por caso', value.minutosMeta, n => set({ minutosMeta: n }))}
      </div>
      <label className="block">Fuente y periodo de medición
        <input className={field} maxLength={180} value={value.fuente} onChange={e => set({ fuente: e.target.value })} placeholder="Ej. Bitácora de operaciones de noviembre" /></label>
      <label className="flex gap-2"><input type="checkbox" checked={!!trial}
        onChange={e => set({ piloto: e.target.checked ? { casos: NaN, minutos: NaN, calidad: 'pendiente', evidencia: '' } : undefined })} /> Registrar resultados del piloto</label>
      {trial && <>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('Casos del piloto', trial.casos, casos => set({ piloto: { ...trial, casos } }), true)}
          {input('Minutos promedio del piloto', trial.minutos, minutos => set({ piloto: { ...trial, minutos } }))}
        </div>
        <label className="block">Revisión de calidad
          <select className={field} value={trial.calidad} onChange={e => set({ piloto: { ...trial, calidad: e.target.value as typeof trial.calidad } })}>
            <option value="pendiente">Pendiente</option><option value="cumple">Cumple</option><option value="falla">No cumple</option>
          </select></label>
        <label className="block">Evidencia y periodo del piloto
          <textarea className={field} maxLength={300} value={trial.evidencia} onChange={e => set({ piloto: { ...trial, evidencia: e.target.value } })} /></label>
      </>}
      {result ? <>
        <ProcessSummary value={value} />
        <p>Ruta sugerida · {routes[result.route]}</p>
        {result.route !== route && <button type="button" className="btn-secondary" onClick={() => choose(result.route)}>Aplicar ruta sugerida</button>}
      </> : <p className="text-sm text-cobalt">Completa el área, el paso, la fuente y las mediciones. Usa casos enteros positivos y una meta inferior al tiempo actual. Si hay piloto, registra también su evidencia.</p>}
    </>}
  </section>
}

type Advice = { causa: string; alternativa: string; evidencia: string }
export function InterviewAssistant({ apply }: { apply: (v: string) => void }) {
  const [summary, edit] = useState('')
  const [advice, show] = useState<Advice>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  if (!AI_FUNCTIONS_URL) return null
  async function request() {
    wait(true); fail(''); show(undefined)
    try {
      const res = await authenticatedFetch(AI_FUNCTIONS_URL + '/academyInterviewFn', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resumen: summary.trim() }),
      })
      show(await res.json())
    } catch (e) { fail(e instanceof Error ? e.message : 'No se pudo obtener la entrevista.') }
    finally { wait(false) }
  }
  return <details className="rounded-xl bg-cream p-3 text-sm space-y-2">
    <summary className="cursor-pointer font-medium">Preparar preguntas con IA</summary>
    <label className="block">Resumen para el proveedor de IA
      <textarea disabled={busy} className={field} value={summary} maxLength={900}
        onChange={e => { edit(e.target.value); show(undefined) }} placeholder="Describe el proceso sin nombres, pedidos ni datos privados." /></label>
    <p>Solo se enviará este resumen. La consulta usa cuota y es opcional.</p>
    <button type="button" className="btn-secondary" disabled={busy || summary.trim().length < 12} onClick={request}>
      {busy ? 'Consultando…' : 'Enviar resumen y sugerir preguntas'}</button>
    {error && <p role="alert">{error}</p>}
    {advice && <div className="space-y-2">
      <p>1. {advice.causa}</p><p>2. {advice.alternativa}</p>
      <p>Documenta las respuestas en la necesidad interna o en la descripción del paso.</p>
      <p><strong>Evidencia sugerida</strong> · {advice.evidencia}</p>
      <button type="button" className="btn-secondary" onClick={() => apply(advice.evidencia)}>Usar esta evidencia</button>
    </div>}
  </details>
}

export function Portfolio({ items, title }: { items: { id: string; brief: Brief }[]; title: (id: string) => string | undefined }) {
  const [filter, change] = useState('')
  const rows = rankOpportunities(items).filter(r => title(r.item.id))
  if (!rows.length) return null
  const visible = rows.filter(r => !filter || r.item.brief.destino === filter)
  return <section className="my-4 rounded-xl bg-white text-graphite p-4 space-y-2">
    <h3 className="font-serif text-xl">Cartera de oportunidades</h3>
    <p>Ordenada por reducción mensual potencial. Verifica la calidad y las excepciones antes de elegir un proyecto.</p>
    <select aria-label="Filtrar por destino" className={field} value={filter} onChange={e => change(e.target.value)}>
      <option value="">Todos los destinos</option>
      {Object.entries(routes).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
    </select>
    {!visible.length && <p>Sin mediciones en este destino.</p>}
    {visible.map(({item,process,result}) => <Link key={item.id} to={'/admin/curso/' + item.id + '/editar'}
      className="block rounded-xl bg-cream p-3 break-words hover:underline">
      <strong>{hours(result.monthlyHours)} h/mes · {process.area}</strong>
      <p>{title(item.id)} · {routes[item.brief.destino]}</p>
      <p>{result.action}</p>
    </Link>)}
  </section>
}
