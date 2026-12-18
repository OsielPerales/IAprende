import { GroupSkills } from '../components/Competencies'
import { grade } from '../lib/grade'
import { useState } from 'react'
import { useStore } from '../store/useStore'
import { useAuth } from '../context/AuthContext'
import {
    Users, ClipboardList, ChevronDown, ChevronUp,
    CheckCircle2, Clock, Edit3, Save, X
} from 'lucide-react'
import { AIGradeButton } from '../components/AIGradeButton'

export function GradebookMaestro() {
    const { user } = useAuth()
    const { grupos, grupoAlumnos, usuarios, cursos, bloques, respuestas, getCursosDeGrupo, updateRespuesta } = useStore()
    const [expandedGrupo, setExpandedGrupo] = useState<string | null>(null)
    const [expandedBloque, setExpandedBloque] = useState<string | null>(null)
    const [editingGrade, setEditingGrade] = useState<{ rid: string; value: string } | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState('')
    const [aiFeedback, setAiFeedback] = useState<Record<string, string>>({}) // rid → feedback

    const saveGrade = async (id: string, groupId: string) => {
        if (!editingGrade || saving) return
        const value = Number(editingGrade.value)
        if (!editingGrade.value.trim() || !Number.isFinite(value) || value < 0 || value > 100) {
            setSaveError('Escribe una nota de 0 a 100.')
            return
        }
        setSaving(true)
        setSaveError('')
        try {
            await updateRespuesta(id, { grupo_revision: groupId, calificacion: value, feedback_maestro: (aiFeedback[id] ?? '').trim() })
            setEditingGrade(null)
        } catch {
            setSaveError('No se pudo guardar. Vuelve a intentarlo.')
        } finally { setSaving(false) }
    }

    const misGrupos = user?.rol === 'admin'
        ? grupos
        : grupos.filter((g) => g.maestro_id === user?.id)

    return (
        <div className="max-w-5xl mx-auto space-y-6">
            <div>
                <h1 className="font-serif text-3xl text-graphite">Calificaciones</h1>
                <p className="text-graphite/50 text-sm mt-1">
                    {misGrupos.length} grupo{misGrupos.length !== 1 ? 's' : ''} · vista de evaluaciones y respuestas
                </p>
            </div>

            {misGrupos.map((grupo) => {
                const isGrupoExpanded = expandedGrupo === grupo.id
                const alumnos = grupoAlumnos
                    .filter((ga) => ga.grupo_id === grupo.id)
                    .map((ga) => usuarios.find((u) => u.id === ga.alumno_id))
                    .filter(Boolean) as typeof usuarios

                const assigned = new Set(getCursosDeGrupo(grupo.id).map(c => c.id))
                const quizBloques = bloques.filter(b => b.tipo === 'cuestionario' && assigned.has(b.curso_id))
                const quizzes = new Map(quizBloques.map(b => [b.id, b]))
                const entries = respuestas.filter(r => quizzes.has(r.bloque_id) && alumnos.some(a => a.id === r.alumno_id))
                const totalRespuestas = entries.length
                const pendientes = entries.filter(r => grade((quizzes.get(r.bloque_id)?.contenido.preguntas ?? []) as any[], r) === null).length

                return (
                    <div key={grupo.id} className="bg-white rounded-2xl shadow-soft border border-graphite/5 overflow-hidden">
                        {/* Group header */}
                        <button
                            onClick={() => setExpandedGrupo(isGrupoExpanded ? null : grupo.id)}
                            className="w-full p-5 flex items-center justify-between hover:bg-cream/30 transition-colors"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-10 h-10 bg-cobalt/10 rounded-xl flex items-center justify-center">
                                    <Users className="w-5 h-5 text-cobalt" />
                                </div>
                                <div className="text-left">
                                    <h3 className="font-medium text-graphite">{grupo.nombre}</h3>
                                    <p className="text-xs text-graphite/40">
                                        {alumnos.length} alumnos · {totalRespuestas} entregas
                                        {pendientes > 0 && (
                                            <span className="ml-2 px-2 py-0.5 bg-orange/10 text-orange rounded-full text-xs">
                                                {pendientes} por calificar
                                            </span>
                                        )}
                                    </p>
                                </div>
                            </div>
                            {isGrupoExpanded
                                ? <ChevronUp className="w-5 h-5 text-graphite/30" />
                                : <ChevronDown className="w-5 h-5 text-graphite/30" />
                            }
                        </button>

                        {isGrupoExpanded && (
                            <div className="border-t border-graphite/5">
                                {cursos.filter(c => assigned.has(c.id)).map(c =>
                                    <GroupSkills key={c.id} title={c.titulo} course={c.id}
                                        group={{ id: grupo.id, name: grupo.nombre }}
                                        members={alumnos.map(a => ({ id: a.id, name: a.nombre + ' ' + a.apellido }))}
                                        blocks={quizBloques} entries={entries} />)}
                                {quizBloques.length === 0 ? (
                                    <div className="p-6 text-center text-sm text-graphite/30 font-mono">
                                        No hay cuestionarios publicados aún
                                    </div>
                                ) : (
                                    quizBloques.map((bloque) => {
                                        const curso = cursos.find((c) => c.id === bloque.curso_id)
                                        const content = bloque.contenido as any
                                        const isQuizExpanded = expandedBloque === bloque.id

                                        const alumnoRespuestas = alumnos.map((alumno) => {
                                            const resp = respuestas.find(
                                                (r) => r.bloque_id === bloque.id && r.alumno_id === alumno.id
                                            )
                                            const nota = grade(content.preguntas || [], resp)
                                            return { alumno, resp, nota }
                                        })

                                        const submitted = alumnoRespuestas.filter((a) => a.resp).length
                                        const avgNota = alumnoRespuestas.filter((a) => a.nota !== null)
                                        const avg = avgNota.length
                                            ? Math.round(avgNota.reduce((s, a) => s + a.nota!, 0) / avgNota.length)
                                            : null

                                        return (
                                            <div key={bloque.id} className="border-b border-graphite/5 last:border-0">
                                                <button
                                                    onClick={() => setExpandedBloque(isQuizExpanded ? null : bloque.id)}
                                                    className="w-full px-5 py-4 flex items-center justify-between hover:bg-cream/20 transition-colors"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <ClipboardList className="w-4 h-4 text-orange flex-shrink-0" />
                                                        <div className="text-left">
                                                            <p className="text-sm font-medium text-graphite">
                                                                {content.titulo || 'Cuestionario'}
                                                            </p>
                                                            <p className="text-xs text-graphite/40">
                                                                {curso?.titulo} · {submitted}/{alumnos.length} entregados
                                                                {avg !== null && ` · promedio ${avg}%`}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        {alumnoRespuestas.some((a) => a.resp && a.nota === null) && (
                                                            <span className="px-2 py-0.5 bg-orange/10 text-orange text-xs rounded-full">
                                                                Por revisar
                                                            </span>
                                                        )}
                                                        {isQuizExpanded
                                                            ? <ChevronUp className="w-4 h-4 text-graphite/30" />
                                                            : <ChevronDown className="w-4 h-4 text-graphite/30" />
                                                        }
                                                    </div>
                                                </button>

                                                {isQuizExpanded && (
                                                    <div className="bg-cream/20 border-t border-graphite/5">
                                                        <div className="table-responsive">
                                                        <table className="w-full text-sm">
                                                            <thead>
                                                                <tr className="border-b border-graphite/5">
                                                                    <th className="text-left px-5 py-3 text-xs font-medium text-graphite/40">Alumno</th>
                                                                    <th className="text-left px-3 py-3 text-xs font-medium text-graphite/40">Estado</th>
                                                                    <th className="text-left px-3 py-3 text-xs font-medium text-graphite/40">Respuestas</th>
                                                                    <th className="text-right px-5 py-3 text-xs font-medium text-graphite/40">Calificación</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-graphite/5">
                                                                {alumnoRespuestas.map(({ alumno, resp, nota }) => {
                                                                    const isEditing = editingGrade?.rid === (resp?.id || '')
                                                                    const preguntas = content.preguntas || []

                                                                    return (
                                                                        <tr key={alumno.id} className="bg-white hover:bg-cream/40 transition-colors">
                                                                            <td className="px-5 py-3">
                                                                                <div className="font-medium text-graphite">{alumno.nombre}</div>
                                                                                <div className="text-xs text-graphite/40 font-mono">{alumno.email}</div>
                                                                            </td>
                                                                            <td className="px-3 py-3">
                                                                                {!resp ? (
                                                                                    <span className="flex items-center gap-1 text-xs text-graphite/30">
                                                                                        <X className="w-3 h-3" /> Sin entregar
                                                                                    </span>
                                                                                ) : nota !== null ? (
                                                                                    <span className="flex items-center gap-1 text-xs text-green-600">
                                                                                        <CheckCircle2 className="w-3 h-3" /> Calificado
                                                                                    </span>
                                                                                ) : (
                                                                                    <span className="flex items-center gap-1 text-xs text-orange">
                                                                                        <Clock className="w-3 h-3" /> Pendiente
                                                                                    </span>
                                                                                )}
                                                                            </td>
                                                                            <td className="px-3 py-3 max-w-xs">
                                                                                {resp && (
                                                                                    <div className="space-y-1">
                                                                                        {preguntas.map((p: any, i: number) => {
                                                                                            const ans = resp.respuestas[p.id]
                                                                                            const isCorrect = p.tipo === 'opcion_multiple' && ans === p.correcta
                                                                                            const isWrong = p.tipo === 'opcion_multiple' && ans !== undefined && ans !== p.correcta
                                                                                            return (
                                                                                                <div key={p.id} className="text-xs flex items-start gap-1.5">
                                                                                                    <span className={`font-mono flex-shrink-0 mt-px ${isCorrect ? 'text-green-500' :
                                                                                                        isWrong ? 'text-red-400' : 'text-cobalt'
                                                                                                        }`}>
                                                                                                        {i + 1}.
                                                                                                    </span>
                                                                                                    <span className="text-graphite/60 truncate max-w-[180px]">
                                                                                                        {p.tipo === 'opcion_multiple'
                                                                                                            ? (ans !== undefined && ans !== null)
                                                                                                                ? p.opciones?.[ans as any] || '—'
                                                                                                                : '—'
                                                                                                            : String(ans || '—').substring(0, 60) + (String(ans || '').length > 60 ? '…' : '')
                                                                                                        }
                                                                                                    </span>
                                                                                                </div>
                                                                                            )
                                                                                        })}
                                                                                    </div>
                                                                                )}
                                                                            </td>
                                                                            <td className="px-5 py-3 text-right">
                                                                                {resp && isEditing && <>
                                                                                    <textarea aria-label="Comentario para el alumno" maxLength={2000}
                                                                                        disabled={saving} rows={3} className="border rounded-xl p-2 text-sm w-56"
                                                                                        value={aiFeedback[resp.id] ?? ''}
                                                                                        onChange={e => setAiFeedback({ [resp.id]: e.target.value })} />
                                                                                    {saveError && <p role="alert">{saveError}</p>}
                                                                                </>}
                                                                                {resp && (
                                                                                    isEditing ? (
                                                                                        <div className="flex items-center gap-1 justify-end">
                                                                                            <input
                                                                                                type="number"
                                                                                                min={0}
                                                                                                max={100}
                                                                                                value={editingGrade!.value}
                                                                                                onChange={(e) => setEditingGrade({ rid: resp.id, value: e.target.value })}
                                                                                                className="w-16 px-2 py-1 rounded-lg bg-cream border border-orange/30 text-sm text-right focus:outline-none focus:ring-2 focus:ring-orange/30"
                                                                                                autoFocus
                                                                                            />
                                                                                            <span className="text-xs text-graphite/40">%</span>
                                                                                            <button
                                                                                                aria-label="Confirmar nota y comentario"
                                                                                                disabled={saving}
                                                                                                onClick={() => saveGrade(resp.id, grupo.id)}
                                                                                                className="p-1 text-green-500 hover:text-green-700"
                                                                                            >
                                                                                                <Save className="w-3.5 h-3.5" />
                                                                                            </button>
                                                                                            <button
                                                                                                aria-label="Cancelar edición" disabled={saving} onClick={() => setEditingGrade(null)}
                                                                                                className="p-1 text-graphite/30 hover:text-graphite"
                                                                                            >
                                                                                                <X className="w-3.5 h-3.5" />
                                                                                            </button>
                                                                                        </div>
                                                                                    ) : (
                                                                                        <div className="flex flex-col items-end gap-1.5">
                                                                                            <div className="flex items-center gap-2">
                                                                                                <span className={`font-mono font-bold text-sm ${nota === null ? 'text-graphite/30' :
                                                                                                    nota >= 80 ? 'text-green-600' :
                                                                                                        nota >= 60 ? 'text-orange' : 'text-red-500'
                                                                                                    }`}>
                                                                                                    {nota !== null ? `${nota}%` : '—'}
                                                                                                </span>
                                                                                                <button
                                                                                                    disabled={saving} onClick={() => {
                                                                                                        setSaveError('')
                                                                                                        setAiFeedback({ [resp.id]: resp.feedback_maestro ?? '' })
                                                                                                        setEditingGrade({ rid: resp.id, value: String(nota ?? '') })
                                                                                                    }}
                                                                                                    className="p-1 text-graphite/20 hover:text-orange transition-colors"
                                                                                                    title="Calificar manualmente"
                                                                                                >
                                                                                                    <Edit3 className="w-3 h-3" />
                                                                                                </button>
                                                                                            </div>
                                                                                            {/* SP1: AI grading for open-ended unanswered questions */}
                                                                                            {resp && nota === null && preguntas.some((p: any) => p.tipo === 'abierta') && (
                                                                                                <AIGradeButton
                                                                                                    respuestaId={resp.id}
                                                                                                    onSuggestion={(score, feedback) => {
                                                                                                        setEditingGrade({ rid: resp.id, value: String(score) })
                                                                                                        setSaveError('')
                                                                                                        setAiFeedback({ [resp.id]: feedback })
                                                                                                    }}
                                                                                                />
                                                                                            )}
                                                                                        </div>
                                                                                    )
                                                                                )}
                                                                            </td>
                                                                        </tr>
                                                                    )
                                                                })}
                                                            </tbody>
                                                        </table>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })
                                )}
                            </div>
                        )}
                    </div>
                )
            })}
        </div>
    )
}
