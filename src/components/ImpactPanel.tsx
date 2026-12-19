import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore'
import { skillsFor, skillBlock } from '../lib/competencies'
import { accessImpact } from '../lib/evidence'
import type { Scope } from '../../functions/src/evidence'
import { analyze, validateComparison, type Comparison, type Cohort, type Measurement, type ImpactData } from '../../functions/src/impact'

const field = 'mt-1 block w-full min-w-0 rounded-xl border border-graphite/20 bg-white px-2 min-h-11'
const button = 'min-h-11 rounded-xl border border-cobalt/30 px-3 text-cobalt font-medium disabled:opacity-50'
const primary = 'min-h-11 rounded-xl px-4 bg-cobalt font-medium text-white disabled:opacity-50'
const format = (n: number) => n.toLocaleString('es-MX', { maximumFractionDigits: 2 })
const change = (n: number) => n !== 0 && Math.abs(n) < .005 ? (n < 0 ? '−' : '+') + '<0.005' : (n > 0 ? '+' : '') + format(n)
const example: Comparison = {
  process: 'Ejemplo · Preparación de órdenes', minimum: 20, comparable: true,
  before: { start: '2026-02-01', end: '2026-02-14', source: 'Bitácora ficticia A', orders: 40, minutes: 400, errors: 2, rework: 1 },
  after: { start: '2026-03-01', end: '2026-03-14', source: 'Bitácora ficticia B', orders: 60, minutes: 480, errors: 3, rework: 6 },
}

function Results({ input, cohort }: { input: Comparison; cohort: Cohort }) {
  const r = analyze(input, cohort)
  const { before: a, after: b } = input
  return <section aria-label="Resultados de la comparación" className="rounded-2xl bg-cream/60 p-4 space-y-3 break-words">
    <h3 className="text-lg font-semibold">{input.process}</h3>
    <p>{a.start} al {a.end} · {a.source} · {a.orders} pedidos<br/>{b.start} al {b.end} · {b.source} · {b.orders} pedidos</p>
    <details>
      <summary className="cursor-pointer text-cobalt py-2">Ver cifras de origen</summary>
      {[a, b].map(p => <p key={p.start} className="mb-2">{p.source} · {format(p.minutes)} minutos totales · {p.errors} pedidos con error · {p.rework} con retrabajo</p>)}
      <p>Mínimo por periodo de {input.minimum} pedidos · {input.comparable ? 'Comparabilidad confirmada' : 'Comparabilidad pendiente'}</p>
    </details>
    <div className="grid gap-2 sm:grid-cols-3">
      {([
        ['Minutos por pedido', a.minutes, b.minutes, r.minutes, 'min'],
        ['Pedidos con error', a.errors, b.errors, r.errorsPP, 'pp'],
        ['Pedidos con retrabajo', a.rework, b.rework, r.reworkPP, 'pp'],
      ] as const).map(([label, from, to, delta, unit]) => {
        const pct = unit === 'pp'
        const value = (v: number, orders: number) => format(v / orders * (pct ? 100 : 1)) + (pct ? ' %' : '')
        return <div key={label} className="bg-white p-3 rounded-xl">
          <p>{label}</p><p className={'text-xl font-semibold ' + (delta > 0 ? 'text-red-700' : 'text-cobalt')}>{change(delta)} {unit}</p>
          <p>{value(from, a.orders)} → {value(to, b.orders)}</p>
        </div>
      })}
    </div>
    <p className="text-xs">Antes → después. Los cambios en calidad se expresan en puntos porcentuales (pp).</p>
    <h4 className="font-semibold text-base">{r.title}</h4>
    {r.qualityRisk && <p className="text-red-700">Aumentó la proporción de pedidos con {[
      r.errorsPP > 0 && 'error', r.reworkPP > 0 && 'retrabajo',
    ].filter(Boolean).join(' y ')}.</p>}
    {r.small && <p>Hay un periodo por debajo del mínimo de {input.minimum} pedidos.</p>}
    <p>{r.next}</p>
    <div className="border-t border-graphite/15 pt-3 space-y-1">
      <h4 className="font-semibold">Aplicación en el grupo · {cohort.enrolled} inscritos</h4>
      <p>{cohort.validated} con evidencia validada · {cohort.pending} por revisar · {cohort.revise} por corregir · {cohort.enrolled - cohort.validated - cohort.pending - cohort.revise} sin entrega</p>
      <p>{r.teaching}</p>
    </div>
    <p className="text-xs">Las entregas son voluntarias. Esta comparación describe dos periodos y no demuestra que el curso haya causado el cambio.</p>
  </section>
}

function download(scope: Scope, record: Measurement) {
  const report = { ...scope, ...record, analysis: analyze(record.input, record.cohort),
    note: 'Captura manual. Comparación descriptiva sin atribución causal. Cohorte al guardar.' }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
  a.download = 'impacto-' + record.at.slice(0,10) + '-v' + record.version + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function MeasurementForm({ scope }: { scope: Scope }) {
  const [data, setData] = useState<ImpactData>()
  const [error, fail] = useState('')
  const [saving, busy] = useState(false)
  const [refresh, reload] = useState(0)
  const [preview, show] = useState<Comparison>()
  const [selected, select] = useState(0)
  const [seed, fill] = useState<Comparison>()
  const [key, reset] = useState(0)
  useEffect(() => {
    let active = true
    fail('')
    accessImpact(scope, { action: 'impactRead' }).then(result => {
      if (active) { setData(result); select(result.history[0]?.version ?? 0) }
    }).catch(e => { if (active) fail(e.message) })
    return () => { active = false }
  }, [scope.course, scope.group, scope.skill, scope.block, refresh])
  const record = data?.history.find(r => r.version === selected)
  function start(input?: Comparison) {
    fill(input); reset(n => n + 1); select(0); show(undefined); fail('')
  }
  function compare(form: HTMLFormElement) {
    const entries = new FormData(form)
    const str = (name: string) => String(entries.get(name) ?? '')
    const num = (name: string) => str(name) === '' ? NaN : Number(str(name))
    const period = (k: string) => ({
      start: str(k + 'start'), end: str(k + 'end'), source: str(k + 'source'),
      orders: num(k + 'orders'), minutes: num(k + 'minutes'), errors: num(k + 'errors'), rework: num(k + 'rework'),
    })
    try {
      show(validateComparison({ process: str('process'), minimum: num('minimum'), comparable: entries.has('comparable'),
        before: period('before'), after: period('after') }, new Date().toISOString().slice(0,10)))
      fail('')
    } catch (e) { fail((e as Error).message) }
  }
  async function save() {
    if (!data || !preview || saving) return
    busy(true); fail('')
    try {
      const next = await accessImpact(scope, { action: 'impactSave', version: data.history[0]?.version ?? 0, input: preview })
      setData(next); select(next.history[0].version); show(undefined)
    } catch (e) { fail((e as Error).message) } finally { busy(false) }
  }
  return <div className="space-y-4">
    {!data && !error && <p role="status">Consultando mediciones…</p>}
    {!!data?.history.length && <div className="flex flex-wrap gap-2 items-end">
      <label className="flex-1 min-w-0">Historial de mediciones
        <select className={field} disabled={saving} value={selected} onChange={e => { select(+e.target.value); fail(''); show(undefined) }}>
          {!selected && <option value={0}>Nueva medición</option>}
          {data.history.map(r => <option key={r.version} value={r.version}>#{r.version} · {r.at.slice(0,10)} · {r.input.process}</option>)}
        </select>
      </label>
      {record && <button className={button} onClick={() => start()}>Nueva medición</button>}
    </div>}
    {record && <>
      <p role="status">Medición guardada · Datos del grupo al {new Date(record.at).toLocaleString('es-MX')}</p>
      <Results input={record.input} cohort={record.cohort}/>
      <div className="flex flex-wrap gap-2">
        <button className={primary} onClick={() => start(record.input)}>Usar como base</button>
        <button className={button} onClick={() => download(scope, record)}>Descargar informe JSON</button>
      </div>
    </>}
    {data && !record && <form key={key} onSubmit={e => { e.preventDefault(); compare(e.currentTarget) }}
      onChange={() => { show(undefined); fail('') }} className="space-y-4">
      <fieldset className="min-w-0 space-y-4" disabled={saving}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Nueva medición</h3>
          {import.meta.env.MODE === 'review' && <button className={button} type="button" onClick={() => start(example)}>Cargar ejemplo ficticio</button>}
        </div>
        <p>Usa totales del mismo proceso. Evita nombres, folios y datos de clientes. Un pedido puede tener error y retrabajo. Cuéntalo una vez en cada categoría.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Proceso<input name="process" defaultValue={seed?.process} required maxLength={120} className={field}/></label>
          <label>Mínimo de pedidos por periodo<input type="number" name="minimum" required min={1} defaultValue={seed?.minimum ?? 20} className={field}/></label>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {(['before','after'] as const).map(k => <fieldset key={k} className="min-w-0 rounded-xl border border-graphite/15 p-3 space-y-3">
            <legend className="font-semibold px-1">{k === 'before' ? 'Antes del curso' : 'Después del curso'}</legend>
            <div className="grid gap-3 grid-cols-2">
              {(['start','end'] as const).map(d => <label className="min-w-0" key={d}>{d === 'start' ? 'Inicio' : 'Fin'}
                <input type="date" required name={k+d} defaultValue={seed?.[k][d]} className={field + ' text-xs px-1'}/></label>)}
            </div>
            <label className="block">Fuente de los datos<input required maxLength={120} name={k+'source'} defaultValue={seed?.[k].source} className={field}/></label>
            {([['orders','Pedidos terminados'],['minutes','Minutos totales del proceso'],['errors','Pedidos con error'],['rework','Pedidos con retrabajo']] as const)
              .map(([d, label]) => <label className="flex items-center gap-2 justify-between" key={d}>{label}
                <input type="number" required step={d === 'minutes' ? 'any' : 1} min={d === 'orders' ? 1 : 0} name={k+d}
                  defaultValue={seed?.[k][d]} className="rounded-xl border border-graphite/20 min-h-11 w-24 px-2"/></label>)}
          </fieldset>)}
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" name="comparable" defaultChecked={seed?.comparable}/>
          Los pedidos tienen una complejidad similar y se midieron con los mismos criterios.</label>
        {!preview && <button className={primary}>Comparar periodos</button>}
      </fieldset>
      {preview && <>
        <Results input={preview} cohort={data.current}/>
        <p>Al guardar se actualizarán los conteos de evidencias del grupo. Se conservarán las mediciones anteriores.</p>
        <button type="button" className={primary} disabled={saving} onClick={save}>{saving ? 'Guardando…' : 'Guardar medición'}</button>
      </>}
    </form>}
    {error && <div role="alert">{error} <button className={button} disabled={saving} onClick={() => reload(n => n+1)}>Actualizar</button></div>}
  </div>
}

export function ImpactPanel() {
  const { cursos, grupos, bloques, cursoGrupos } = useStore()
  const [choice, choose] = useState({ course: '', group: '', skill: '' })
  const available = cursos.filter(c => c.publicado && cursoGrupos.some(g => g.curso_id === c.id))
  const course = available.find(c => c.id === choice.course)?.id ?? available[0]?.id ?? ''
  const groups = grupos.filter(g => cursoGrupos.some(a => a.curso_id === course && a.grupo_id === g.id))
  const group = groups.find(g => g.id === choice.group)?.id ?? groups[0]?.id ?? ''
  const skills = skillsFor(course, '', bloques, [])
  const skill = skills.find(s => s.name === choice.skill)?.name ?? skills[0]?.name ?? ''
  const block = skillBlock(course, bloques, skill)
  return <section className="rounded-2xl bg-white p-4 sm:p-6 space-y-4 text-sm" aria-label="Impacto en el trabajo">
    <h2 className="text-xl">Impacto en el trabajo</h2>
    <p>Compara dos periodos de trabajo con las evidencias del grupo. Los datos operativos se capturan manualmente.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="min-w-0">Curso publicado<select className={field} value={course} onChange={e => choose({ course: e.target.value, group: '', skill: '' })}>
        {available.map(c => <option key={c.id} value={c.id}>{c.titulo}</option>)}</select></label>
      <label className="min-w-0">Grupo<select className={field} value={group} onChange={e => choose({ course, group: e.target.value, skill })}>
        {groups.map(g => <option key={g.id} value={g.id}>{g.nombre}</option>)}</select></label>
      <label className="min-w-0">Competencia<select className={field} value={skill} onChange={e => choose({ course, group, skill: e.target.value })}>
        {skills.map(s => <option key={s.name}>{s.name}</option>)}</select></label>
    </div>
    {course && group && block ? <MeasurementForm key={JSON.stringify([course,group,skill,block])} scope={{ course, group, skill, block }}/> :
      <p>Publica un curso, asígnalo a un grupo y etiqueta una pregunta de opción múltiple con la competencia que deseas observar.</p>}
  </section>
}
