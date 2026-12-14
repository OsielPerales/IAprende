import type { Brief } from '../../functions/src/audit'
import { useAuth } from '../context/AuthContext'
import { directCourse, objectives, levels, validDesign, type Design } from '../../functions/src/ai/director'
import { labels, materialize } from '../../functions/src/ai/lessonBlocks'
import { authenticatedFetch } from '../lib/http'
/**
 * SP2 — Modal de Generación de Cursos desde Lenguaje Natural
 *
 * El maestro describe el tema y el contexto industrial.
 * La IA genera la estructura completa del curso y lo guarda en Firestore.
 * Al terminar navega al editor del nuevo curso.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Wand2, X, Loader2, Sparkles } from 'lucide-react'

import { AI_FUNCTIONS_URL } from '../lib/ai'

const example = materialize('simulador', {
  titulo: 'Verificación', descripcion: 'La IA sugiere una cifra sin fuente. ¿Qué haces?',
  elementos: [
    { frente: 'Pedir otra respuesta', reverso: 'Repetir la consulta puede reproducir el mismo error.' },
    { frente: 'Consultar el registro original', reverso: 'Compara la fecha, las unidades y el valor antes de usar la cifra.' },
  ],
})

interface Props {
  onFilled?: () => void
  initial?: { borradorId?: string; topic: string; brief: Brief; count: number }
  maestroId: string
  onClose: () => void
}

export function CourseGeneratorModal({ maestroId, onClose, onFilled, initial }: Props) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [topic, setTopic] = useState(initial?.topic ?? '')
  const [advanced, enable] = useState(!!initial)
  const [design, setDesign] = useState<Design>({ nivel: initial?.brief.nivel ?? 'intermedio', minutos: initial?.brief.minutos ?? 45, evidencia: initial?.brief.evidencia ?? '' })
  const [context, setContext] = useState('')
  const [numBloques, setNumBloques] = useState(initial?.count ?? 7)
  const [loading, setLoading] = useState(false)
  const [objetivo, setObjetivo] = useState<string>(initial?.brief.objetivo ?? 'auto')
  const { focus, guidance, plan } = directCourse(topic, numBloques, objetivo, advanced && validDesign(design) ? design : undefined)
  const preview = <section className="space-y-2 rounded-xl bg-cream p-3">
    <label className="block text-sm font-medium">Objetivo del curso
      <select value={objetivo} disabled={loading} onChange={e => setObjetivo(e.target.value)}
        className="mt-1 w-full rounded-lg bg-white p-2 text-sm">
        {Object.entries(objectives).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <label className="block"><input type="checkbox" disabled={!!initial?.borradorId} checked={advanced} onChange={e => enable(e.target.checked)} /> Diseño avanzado</label>
    {advanced && <div className="space-y-2 text-sm">
      <label className="block">Nivel de entrada
        <select className="w-full bg-white p-2" value={design.nivel} onChange={e => setDesign({ ...design, nivel: e.target.value as Design['nivel'] })}>
          {Object.entries(levels).map(([k,v]) => <option value={k} key={k}>{v}</option>)}
        </select></label>
      <label className="block">Duración en minutos (10 a 480)
        <input className="w-full bg-white p-2" type="number" value={design.minutos || ''} onChange={e => setDesign({ ...design, minutos: Number(e.target.value) })} /></label>
      <label className="block">Evidencia para el curso
        <textarea className="w-full bg-white p-2" value={design.evidencia} maxLength={300} onChange={e => setDesign({ ...design, evidencia: e.target.value })} /></label>
      <p>Al generar, la evidencia se enviará al proveedor y se guardará con el curso. Omite datos privados.</p>
      {!validDesign(design) && <p>Revisa la duración y escribe al menos 5 caracteres de evidencia.</p>}
    </div>}
    <p aria-live="polite" className="text-sm"><strong>{objectives[focus]}.</strong> {guidance}</p>
    <ol className="flex flex-wrap gap-1" aria-label="Secuencia del borrador">
      {plan.map((kind, i) => <li key={i} className="rounded-lg bg-cobalt/10 text-cobalt text-xs px-2 py-1">{i + 1}. {labels[kind]}</li>)}
    </ol>
  </section>
  const [error, setError] = useState<string | null>(null)

  const handleGenerate = async () => {
    if (!topic.trim()) return
    setLoading(true)
    setError(null)
    try {
      const res = await authenticatedFetch(`${AI_FUNCTIONS_URL}/generateCourseFromTopicFn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          industryContext: context.trim() || 'capacitación industrial general',
          maestroId,
          numBloques, objetivo, borradorId: initial?.borradorId, diseno: advanced ? design : undefined,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || `Error ${res.status}`)
      }
      const { cursoId } = await res.json()
      onClose()
      if (initial?.borradorId) { onFilled?.(); return }
      navigate(`/${user?.rol === 'admin' ? 'admin' : 'maestro'}/curso/${cursoId}/editar`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al generar el curso')
    } finally {
      setLoading(false)
    }
  }

  if (!AI_FUNCTIONS_URL) return <div role="dialog" aria-label="Generación con IA" style={{ bottom: 'var(--review-offset, 0px)' }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-graphite/40">
    <div className="bg-white rounded-2xl p-6 max-w-md max-h-full overflow-y-auto space-y-4">
      <h2 className="font-serif text-xl">Generación con IA</h2>
      <p>La generación de cursos con IA no está habilitada en esta versión. Puedes crear un curso manualmente y revisar los contenidos de ejemplo.</p>
      <input aria-label="Tema de prueba" className="w-full p-2 border rounded-lg" value={topic}
        onChange={e => setTopic(e.target.value)} placeholder="Prueba un tema sin guardar" />
      {preview}
      <h3 className="font-medium">Prueba una simulación de ejemplo</h3>
      <iframe sandbox="" title="Ejemplo de decisión" className="w-full h-72" srcDoc={String(example.html)} />
      <button className="btn-primary" onClick={onClose}>Cerrar</button>
    </div>
  </div>

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-graphite/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-cobalt/10 rounded-xl flex items-center justify-center">
              <Wand2 className="w-5 h-5 text-cobalt" />
            </div>
            <div>
              <h2 className="font-serif text-lg text-graphite">Generar curso con IA</h2>
              <p className="text-xs text-graphite/40">La IA creará la estructura completa</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-graphite/5 rounded-lg">
            <X className="w-5 h-5 text-graphite/40" />
          </button>
        </div>

        {/* Form */}
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-graphite mb-1.5">
              Tema del curso <span className="text-orange">*</span>
            </label>
            <textarea
              value={topic}
              onChange={e => setTopic(e.target.value)}
              placeholder="Ej: Seguridad en el manejo de productos químicos peligrosos…"
              rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-graphite/10 bg-cream text-sm text-graphite placeholder:text-graphite/30 focus:outline-none focus:ring-2 focus:ring-cobalt/30 resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-graphite mb-1.5">
              Contexto industrial
            </label>
            <input
              type="text"
              value={context}
              onChange={e => setContext(e.target.value)}
              placeholder="Ej: planta de manufactura de plásticos, turno nocturno…"
              className="w-full px-3 py-2.5 rounded-xl border border-graphite/10 bg-cream text-sm text-graphite placeholder:text-graphite/30 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-graphite mb-1.5">
              Número de bloques
            </label>
            <select
              value={numBloques}
              onChange={e => setNumBloques(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-graphite/10 bg-cream text-sm text-graphite focus:outline-none focus:ring-2 focus:ring-cobalt/30"
            >
              {[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => (
                <option key={n} value={n}>{n} bloques</option>
              ))}
            </select>
            {preview}
            {plan.includes('imagen') && <p className="text-xs mt-2">El borrador incluye una escena descrita. Genera la ilustración desde Editar en el bloque Imagen o pega una URL.</p>}
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 rounded-xl text-sm text-red-600">{error}</div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-graphite/10 text-graphite/60 text-sm hover:bg-graphite/5 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleGenerate}
            disabled={loading || !topic.trim() || (advanced && !validDesign(design))}
            className="flex-1 py-2.5 rounded-xl bg-cobalt text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-cobalt/90 transition-colors disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generando…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generar curso
              </>
            )}
          </button>
        </div>

        {loading && (
          <p className="text-xs text-center text-graphite/40">
            La IA está diseñando tu curso…
          </p>
        )}
      </div>
    </div>
  )
}
