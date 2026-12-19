import { useEffect, useState } from 'react'
import { criteria, progress, type FileRow, type Operation, type Scope } from '../../functions/src/evidence'
import { accessEvidence } from '../lib/evidence'
import './TransferPractice.css'

type Named = { id: string; name: string }
type Props = Omit<Scope, 'group'> & { groups: Named[]; roster?: Named[] }
type Save = (op: Operation) => void

export function EvidencePanel({ groups, roster, ...base }: Props) {
    const [open, toggle] = useState(false)
    const [selected, choose] = useState('')
    const group = groups.find(g => g.id === selected) ?? groups[0]
    if (!group) return null
    return <section className="transfer-practice evidence">
        <button type="button" aria-expanded={open} onClick={() => toggle(!open)}>
            {roster ? 'Revisar evidencias' : 'Mi evidencia de aplicación'} · {base.skill} {open ? '−' : '+'}
        </button>
        {open && <div className="transfer-body">
            {groups.length > 1 ? <label>Grupo que recibirá tu entrega
                <select value={group.id} onChange={e => choose(e.target.value)}>
                    {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
            </label> : <strong>Grupo · {group.name}</strong>}
            {import.meta.env.MODE === 'review' && <p>Demostración en este navegador. Usa solo ejemplos ficticios.</p>}
            <Ledger key={JSON.stringify([group.id, base.course, base.skill, base.block])}
                scope={{ ...base, group: group.id }} roster={roster} />
        </div>}
    </section>
}

function Ledger({ scope, roster }: { scope: Scope; roster?: Named[] }) {
    const [rows, setRows] = useState<FileRow[]>()
    const [busy, wait] = useState(true)
    const [error, fail] = useState('')
    const [reload, refresh] = useState(0)
    const [notice, announce] = useState('')
    useEffect(() => {
        let active = true
        wait(true)
        fail('')
        announce('')
        accessEvidence(scope, { action: 'list' }).then(data => {
            if (active) setRows(data)
        }).catch(e => { if (active) { setRows(undefined); fail(e.message) } })
          .finally(() => { if (active) wait(false) })
        return () => { active = false }
    }, [reload, scope.course, scope.block, scope.group, scope.skill])

    async function save(op: Operation) {
        if (busy) return
        wait(true)
        fail('')
        announce('')
        try {
            const [updated] = await accessEvidence(scope, op)
            setRows(old => [updated, ...(old ?? []).filter(r => r.student !== updated.student)])
            announce(op.action === 'withdraw' ? 'Entrega retirada.' :
                op.action === 'review' ? 'Revisión guardada.' : 'Evidencia recibida para revisión.')
        } catch (e) {
            fail(e instanceof Error ? e.message : 'No se pudo confirmar. Actualiza antes de repetir.')
        } finally { wait(false) }
    }
    const names = new Map(roster?.map(r => [r.id, r.name]))
    const visible = (rows ?? []).filter(r => !roster || names.has(r.student))
    const count = (state: string) => visible.filter(r => progress(r) === state).length
    return <>
        <p>El expediente de aplicación se mantiene separado de las calificaciones.</p>
        {busy && <p role="status">Consultando el expediente…</p>}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button type="button" disabled={busy} onClick={() => refresh(n => n + 1)}>Actualizar expediente</button>
        {rows && roster && <div className="evidence-counts">
            <span>{count('Por revisar')} por revisar</span><span>{count('Por corregir')} por corregir</span>
            <span>{count('Validada')} validadas</span><span>{names.size - visible.length} sin entrega</span>
        </div>}
        {visible.map(row => <div key={row.student + ':' + row.version} className="evidence-row">
            <strong>{roster && names.get(row.student) + ' · '}{progress(row)}</strong>
            {row.attempts.map((a, i) => <details key={i} open={i === row.attempts.length - 1}>
                <summary>Intento {i + 1} · {new Date(a.sent).toLocaleString('es-MX')}</summary>
                {a.libraryRevision !== null && <p>Recurso de origen del curso · Versión {a.libraryRevision}</p>}
                <p><b>Decisión</b> · {a.decision}</p>
                <p><b>Fuente</b> · {a.source}</p>
                <p><b>Comprobación</b> · {a.verification}</p>
                {a.review && <div className="transfer-feedback">
                    <strong>Revisión · {new Date(a.review.at).toLocaleDateString('es-MX')}</strong>
                    {criteria.map((label, j) => <p key={label}>{a.review!.checks[j] ? 'Cumple' : 'Revisar'} · {label}</p>)}
                    <p>{a.review.feedback}</p>
                </div>}
            </details>)}
            <fieldset disabled={busy}>
                {progress(row) === 'Por revisar'
                    ? roster ? <Review row={row} save={save} /> : <Withdraw version={row.version} save={save} />
                    : !roster && progress(row) !== 'Validada' && <Submission version={row.version} save={save} />}
            </fieldset>
        </div>)}
    </>
}

function Withdraw({ version, save }: { version: number; save: Save }) {
    return <details><summary>Retirar entrega pendiente</summary>
        <p>Se borrará solo el intento pendiente. Las revisiones anteriores se conservan.</p>
        <button type="button" onClick={() => save({ action: 'withdraw', version })}>Confirmar retiro</button>
    </details>
}

function Submission({ version, save }: { version: number; save: Save }) {
    const [work, edit] = useState({ decision: '', source: '', verification: '' })
    const [confirmed, confirm] = useState(false)
    const fields = [
        ['decision', '¿Qué decidiste en un caso nuevo?'],
        ['source', '¿Qué dato usaste y de qué fuente proviene?'],
        ['verification', '¿Cómo comprobaste el resultado?'],
    ] as const
    return <div className="evidence-form">
        <p>Describe una aplicación concreta. Omite nombres, teléfonos, folios y datos de clientes. Tu práctica privada queda fuera de la entrega.</p>
        {fields.map(([key, label]) => <label key={key}>{label}
            <textarea maxLength={key === 'decision' ? 600 : 400} rows={2} value={work[key]}
                onChange={e => edit({ ...work, [key]: e.target.value })} /></label>)}
        <label><input type="checkbox" checked={confirmed} onChange={e => confirm(e.target.checked)} />
            Revisé que no hay datos sensibles. Comparto estos tres textos con mi nombre de alumno para revisión docente y administrativa.</label>
        <button className="transfer-action" type="button" disabled={!confirmed || Object.values(work).some(x => !x.trim())}
            onClick={() => save({ action: 'submit', version, work, confirmed: true })}>Enviar evidencia</button>
    </div>
}

function Review({ row, save }: { row: FileRow; save: Save }) {
    const [answers, choose] = useState(criteria.map(() => ''))
    const [feedback, edit] = useState('')
    const ready = answers.every(Boolean) && !!feedback.trim()
    const checks = answers.map(v => v === 'yes')
    return <div className="evidence-form">
        {criteria.map((label, i) => <label key={label}>{label}
            <select value={answers[i]} onChange={e => choose(answers.map((v, j) => i === j ? e.target.value : v))}>
                <option value="">Elige un resultado</option><option value="yes">Cumple</option><option value="no">Requiere corrección</option>
            </select></label>)}
        <label>Comentario para continuar<textarea maxLength={600} rows={3} value={feedback} onChange={e => edit(e.target.value)} /></label>
        <button type="button" className="transfer-action" disabled={!ready} onClick={() => save({
            action: 'review', version: row.version, student: row.student, assessment: { checks, feedback },
        })}>{!answers.every(Boolean) ? 'Completa los tres criterios' : checks.every(Boolean) ? 'Validar evidencia' : 'Solicitar corrección'}</button>
    </div>
}
