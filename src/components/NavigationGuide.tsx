import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CircleHelp, Crosshair, Search, X } from 'lucide-react'
import { findTopics, navigationGuide } from '../lib/navigationGuide'
import type { UserRole } from '../types'

export function NavigationGuide({ role, path }: { role: UserRole; path: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [active, select] = useState('')
  const [targets, setTargets] = useState<string[]>([])
  const { current, topics, home } = navigationGuide(role, path)
  const visible = findTopics(topics, query)
  const local = visible.filter(t => t.page === current)
  const initial = !current
    ? visible.filter((topic, i) => visible.findIndex(t => t.page === topic.page) === i).slice(0, 4)
    : local.length ? local : visible.slice(0, 3)
  const [all, showAll] = useState(false)
  function open() {
    setTargets([...document.querySelectorAll<HTMLElement>('[data-guide]')].filter(el => el.getClientRects().length).map(el => el.dataset.guide!))
    setQuery(''); select(initialTitle()); showAll(false)
    dialog.current?.showModal()
    dialog.current?.scrollTo(0, 0)
  }
  function initialTitle() {
    return current ? topics.find(t => t.page === current)?.title ?? '' : ''
  }
  function point(target: string) {
    dialog.current?.close()
    const control = document.querySelector<HTMLElement>(`[data-guide="${target}"]`)
    control?.scrollIntoView({ block: 'center' })
    control?.focus({ preventScroll: true })
  }
  return <>
    <button className="flex shrink-0 gap-1.5 items-center min-h-11 px-2 text-sm font-medium text-cobalt rounded-xl hover:bg-cobalt/10"
      onClick={open} aria-haspopup="dialog"><CircleHelp size={17}/>Guía</button>
    <dialog ref={dialog} aria-labelledby="navigation-title"
      className="m-auto w-[min(94vw,28rem)] max-h-[85dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white text-graphite shadow-xl backdrop:bg-graphite/35">
      <div className="sticky top-0 bg-white p-4 pb-3 border-b border-graphite/10">
        <div className="flex items-center justify-between gap-2">
          <h2 id="navigation-title" className="text-2xl">¿Qué quieres hacer?</h2>
          <button aria-label="Cerrar guía" onClick={() => dialog.current?.close()} className="shrink-0 grid place-items-center w-11 h-11 rounded-xl bg-cream"><X size={19}/></button>
        </div>
        <label className="relative block mt-2">
          <Search size={17} className="absolute left-3 top-3.5 text-cobalt"/>
          <input type="search" value={query} aria-label="Buscar en la guía" placeholder="Buscar una tarea" className="h-11 w-full rounded-xl pl-10 pr-3 text-base border border-graphite/20"
            onChange={event => { setQuery(event.target.value); select(''); dialog.current?.scrollTo(0, 0) }}/>
        </label>
      </div>
      <div className="p-4 space-y-2 text-sm">
        <p className="text-xs font-medium text-graphite/70" role="status">{query ? `${visible.length} resultados` : all ? 'Todas las tareas' : current && local.length ? 'En esta página' : 'Para empezar'}</p>
        {(query || all ? visible : initial).map(t => {
          const expanded = active === t.title
          return <div key={t.title} className={'rounded-xl border ' + (expanded ? 'bg-cobalt/5 border-cobalt/20' : 'border-graphite/10')}>
            <button aria-expanded={expanded} onClick={() => select(expanded ? '' : t.title)}
              className="w-full text-left flex items-center justify-between p-3 gap-2 min-h-12 font-medium text-cobalt">
              {t.title}<ArrowRight size={16} className={expanded ? 'rotate-90' : ''}/>
            </button>
            {expanded && <div className="px-3 pb-3 leading-relaxed">
              <ol className="list-decimal pl-5 space-y-1.5">{t.steps.map(s => <li key={s}>{s}</li>)}</ol>
              {t.page !== current ? <>
                {current && <p className="mt-3 text-xs">Guarda tu trabajo antes de cambiar de página.</p>}
                <Link className="mt-2 inline-flex min-h-11 items-center gap-2 text-cobalt underline" to={home + t.page}
                  onClick={() => dialog.current?.close()}>Ir a la página <ArrowRight size={16}/></Link>
              </> : t.target && targets.includes(t.target) &&
                <button className="mt-3 px-3 min-h-11 inline-flex items-center gap-2 rounded-xl bg-cobalt text-white" onClick={() => point(t.target!)}>
                  <Crosshair size={16}/>Mostrar dónde
                </button>}
            </div>}
          </div>
        })}
        {!visible.length && <p className="py-2">Prueba con una palabra como «grupo» o «curso».</p>}
        {query ? <button className="min-h-11 text-cobalt underline" onClick={() => { setQuery(''); select(initialTitle()); showAll(false) }}>Volver a sugerencias</button>
          : initial.length < topics.length && <button className="min-h-11 text-cobalt underline" onClick={() => { showAll(!all); select(''); dialog.current?.scrollTo(0,0) }}>
            {all ? 'Volver a sugerencias' : 'Ver todas las tareas'}</button>}
        <p className="text-xs text-graphite/70">La guía busca en este dispositivo. Solo tú ejecutas las acciones.</p>
      </div>
    </dialog>
  </>
}
