import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ChevronDown, Library, Plus, Search, FileText, MessagesSquare, Lightbulb, ListChecks } from 'lucide-react'
import { addDoc, collection, doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { WorkspaceGuide } from '../components/WorkspaceGuide'
import { db } from '../lib/firebase'
import { useAuth } from '../context/AuthContext'
import { courseExcerpt, importedText, matchesResource, sources, type Resource, type Material } from '../lib/knowledge'

const icons = { documento: FileText, entrevista: MessagesSquare, experiencia: Lightbulb, procedimiento: ListChecks }
const empty: Material = { title: '', area: '', source: '', body: '', kind: 'procedimiento' }
const field = 'mt-1 block w-full rounded-xl border border-graphite/20 p-3 bg-white text-base text-graphite'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-cobalt hover:bg-cobalt-light text-white px-4 py-2 text-sm font-medium disabled:opacity-50'
const states = { all: 'Todos', draft: 'Borradores', approved: 'Aprobados' }
const path = 'academy_knowledge'

export default function Knowledge() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [rows, load] = useState<Resource[]>([])
  const [status, setStatus] = useState('Cargando recursos…')
  const [search, query] = useState('')
  const [filter, select] = useState<keyof typeof states>('all')
  const [active, expand] = useState('')
  const [editor, setEditor] = useState<{ original?: Resource; data: Material; transfer: boolean }>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [message, announce] = useState('')
  const [limit, show] = useState(12)
  useEffect(() => onSnapshot(collection(db, path), snap => {
    load(snap.docs.map(d => ({ ...d.data(), id: d.id } as Resource)).sort((a,b) => b.updated.localeCompare(a.updated)))
    setStatus('')
  }, () => { load([]); setStatus('No se pudo abrir la biblioteca. Revisa tu sesión y vuelve a intentarlo.') }), [])
  const visible = rows.filter(r => (filter === 'all' || r.state === filter) && matchesResource(r, search))
  function edit(original?: Resource, transfer = false) {
    const { title, area, source, body, kind } = original ?? empty
    setEditor({ original, transfer, data: { title, area, source, body, kind } })
    fail(''); announce(''); window.scrollTo({ top: 0 })
  }
  async function save(row?: Resource, change?: 'approved' | 'draft') {
    if (!user || busy) return
    const data = editor?.data
    const transfer = editor?.transfer
    if (data && (!data.title.trim() || !data.area.trim() || !data.source.trim() || !data.body.trim())) {
      fail('Completa los campos con texto antes de guardar.'); return
    }
    wait(true); fail(''); announce('')
    try {
      const stamp = { author: user.id, updated: new Date().toISOString() }
      let id = row?.id
      if (!row && data) {
        id = (await addDoc(collection(db, path), { ...data, ...stamp, revision: 1, state: 'draft' })).id
      } else if (row) {
        const courseId = crypto.randomUUID()
        await runTransaction(db, async tx => {
          const ref = doc(db, path, row.id)
          const current = (await tx.get(ref)).data()
          if (current?.revision !== row.revision || current?.state !== row.state)
            throw Error('El recurso cambió en otra sesión. Vuelve a abrirlo antes de continuar.')
          if (transfer && data) {
            if (row.state !== 'approved') throw Error('Aprueba primero el recurso.')
            tx.set(doc(db, 'cursos', courseId), { titulo: data.title.trim(), descripcion: '', maestro_id: user.id, publicado: false, created_at: stamp.updated })
            tx.set(doc(db, 'academy_origins', courseId), { resource: row.id, revision: row.revision })
            tx.set(doc(db, 'bloques', crypto.randomUUID()), { curso_id: courseId, tipo: 'texto', orden: 1,
              contenido: { html: courseExcerpt(data.body) }, created_at: stamp.updated })
          } else {
            tx.update(ref, { ...data, ...stamp, revision: row.revision + 1, state: change ?? 'draft' })
          }
        })
        if (transfer) { navigate('/admin/curso/' + courseId + '/editar'); return }
      }
      setEditor(undefined); select('all'); query(''); expand(id ?? ''); show(12)
      announce(change === 'approved' ? 'Recurso aprobado. Ya puedes preparar un curso.' : 'Borrador guardado. Revisa su contenido antes de aprobarlo.')
    } catch (e) { fail(e instanceof Error ? e.message : 'No se pudo guardar. Conservamos tus cambios en pantalla.') }
    finally { wait(false) }
  }
  if (editor) {
    const { original, data, transfer } = editor
    const update = (patch: Partial<Material>) => setEditor({ ...editor, data: { ...data, ...patch } })
    return <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl">{transfer ? 'Preparar un curso' : original ? 'Editar recurso' : 'Nuevo recurso'}</h1>
      <p className="text-sm leading-relaxed">{transfer
        ? 'Revisa el título y elimina información interna del texto. Ambos serán visibles para usuarios registrados, aunque el curso sea un borrador. La fuente y el área quedan en la biblioteca.'
        : 'Documenta una sola práctica. El recurso queda en administración y podrás revisarlo antes de usarlo.'}</p>
      <form onSubmit={e => { e.preventDefault(); void save(original) }} className="bg-white rounded-2xl p-5 shadow-soft">
        <fieldset disabled={busy} className="space-y-4 text-sm min-w-0">
          <label className="block">Título<input autoFocus className={field} required maxLength={120} value={data.title} onChange={e => update({title: e.target.value})} placeholder="Ej. Revisar una orden antes de producir" /></label>
          {!transfer && <>
            <div className="grid sm:grid-cols-2 gap-4">
              <label>Área<input className={field} required maxLength={80} value={data.area} onChange={e => update({area: e.target.value})} placeholder="Producción" /></label>
              <label>Tipo de recurso<select className={field} value={data.kind} onChange={e => update({kind: e.target.value as Material['kind']})}>
                {Object.entries(sources).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
            </div>
            <label className="block">Fuente y fecha<input className={field} required maxLength={180} value={data.source} onChange={e => update({source: e.target.value})} placeholder="Ej. Manual de operaciones, diciembre de 2026" /></label>
            <details><summary className="text-cobalt cursor-pointer">Importar texto de un archivo TXT o MD</summary>
              <p className="my-2">Se lee en este dispositivo como texto plano, hasta 16 KB y 4000 caracteres.</p>
              <input className="w-full" type="file" accept=".txt,.md" aria-label="Archivo de texto" onChange={async e => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file || (data.body && !confirm('¿Sustituir el texto de este formulario?'))) return
                wait(true); fail('')
                try {
                  if (file.size > 16000) throw Error('El archivo supera 16 KB. Pega solo la parte necesaria.')
                  update({ body: importedText(file.name, await file.arrayBuffer()) })
                } catch (e) { fail(e instanceof Error ? e.message : 'No se pudo abrir el archivo.') }
                finally { wait(false) }
              }} />
            </details>
          </>}
          <label className="block">{transfer ? 'Texto que pasará al curso' : 'Contenido'}
            <textarea className={field} rows={7} required maxLength={4000} value={data.body} onChange={e => update({body: e.target.value})}
              placeholder="¿Qué se hace, en qué orden y cómo se comprueba el resultado?" /></label>
          <p className="text-right text-xs text-graphite/70">{data.body.length} / 4000</p>
          {transfer && <label className="flex items-start gap-2"><input type="checkbox" required />Revisé el texto y autorizo compartirlo con usuarios registrados.</label>}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex gap-2 flex-wrap">
            <button className={primary}>{transfer ? 'Crear borrador de curso' : 'Guardar borrador'}</button>
            <button type="button" className="btn-ghost" onClick={() => { setEditor(undefined); fail('') }}>Cancelar</button>
          </div>
        </fieldset>
      </form>
    </div>
  }

  return <section className="max-w-5xl mx-auto space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-3xl mb-1">Biblioteca</h1>
        <p className="text-sm text-graphite/75">Guarda lo que aprende tu equipo y conviértelo en material de capacitación.</p></div>
      <button data-guide="resource-new" className={primary} onClick={() => edit()}><Plus size={18} /> Nuevo recurso</button>
    </div>
    <WorkspaceGuide steps={[
      ['Documenta', 'Escribe una experiencia o importa texto. Registra el área y la fuente.'],
      ['Revisa', 'Abre la tarjeta y valida su contenido. Solo administración tiene acceso a esta biblioteca.'],
      ['Reutiliza', 'Copia el contenido aprobado a un curso nuevo. El original se conserva por separado.'],
    ]}/>
    <div className="flex flex-wrap gap-3 items-center">
      <label className="relative flex-1 min-w-48"><Search size={18} className="absolute top-3.5 left-3 text-cobalt"/>
        <input type="search" data-guide="resource-search" aria-label="Buscar recursos" className="pl-10 pr-3 h-12 border border-graphite/15 bg-white rounded-xl w-full" value={search}
          onChange={e => { query(e.target.value); show(12) }} placeholder="Buscar por tema o área" /></label>
      <select className="bg-white rounded-xl px-3 h-12 border border-graphite/15" aria-label="Filtrar recursos" value={filter}
        onChange={e => { select(e.target.value as keyof typeof states); show(12) }}>
        {Object.entries(states).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </div>
    {message && <p role="status" className="text-cobalt text-sm">{message}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {status ? <p role="status">{status}</p> : !visible.length ? <div className="bg-white rounded-2xl p-8 text-center">
      <Library size={32} className="mx-auto text-cobalt mb-3"/><h2 className="text-xl">{rows.length ? 'Sin coincidencias' : 'Tu primer recurso'}</h2>
      <p className="text-sm text-graphite/70 my-2">{rows.length ? 'Prueba otra palabra o cambia el filtro.' : 'Empieza por un procedimiento que el equipo consulte con frecuencia.'}</p>
      {rows.length > 0 && <button className="btn-ghost" onClick={() => { query(''); select('all') }}>Limpiar filtros</button>}
    </div> : <div className="space-y-3">
      {visible.slice(0,limit).map(row => {
        const Icon = icons[row.kind]
        const open = active === row.id
        const approved = row.state === 'approved'
        return <article key={row.id} className="bg-white rounded-2xl border border-graphite/10 overflow-hidden">
          <button className="flex items-center gap-3 w-full text-left p-4 hover:bg-cobalt/5" aria-expanded={open}
            onClick={() => expand(open ? '' : row.id)}>
            <span className="p-3 rounded-xl bg-mint/60 text-cobalt"><Icon size={20}/></span>
            <span className="flex-1 min-w-0 break-words"><strong className="font-medium">{row.title}</strong>
              <span className="block text-xs text-graphite/70 mt-1">{row.area} · {sources[row.kind]} · {approved ? 'Aprobado' : 'Borrador'}</span></span>
            <ChevronDown size={18} className={open ? 'rotate-180' : ''}/>
          </button>
          {open && <div className="px-5 pb-5 text-sm break-words space-y-3">
            <p className="text-cobalt">Fuente · {row.source} · Versión {row.revision}</p>
            <p className="whitespace-pre-wrap leading-relaxed">{row.body}</p>
            <div className="flex flex-wrap gap-2">
              <button className={primary} disabled={busy} onClick={() => approved ? edit(row, true) : save(row, 'approved')}>
                <BookOpen size={16}/>{approved ? 'Usar en curso' : 'Aprobar recurso'}</button>
              <button className="btn-ghost" disabled={busy} onClick={() => approved ? save(row,'draft') : edit(row)}>
                {approved ? 'Volver a borrador' : 'Editar recurso'}</button>
            </div>
          </div>}
        </article>
      })}
      {limit < visible.length && <button className="btn-secondary" onClick={() => show(limit + 12)}>Mostrar más</button>}
    </div>}
  </section>
}
