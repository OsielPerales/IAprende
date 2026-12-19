import { EvidencePanel } from './EvidencePanel'
import { reminderKey } from '../lib/practiceCase'
import { TransferPractice } from './TransferPractice'
import { useState, useEffect, useRef } from 'react'
import { groupSkills, skillBlock, level, skillsFor, type Exercise } from '../lib/competencies'
import type { Bloque, CuestionarioRespuesta } from '../types'

type Evidence = { course: string; blocks: Bloque[]; entries: CuestionarioRespuesta[] }

type Name = { id: string; name: string }
function Practice({ exercise }: { exercise: Exercise }) {
    const [answer, choose] = useState<number>()
    const correct = answer === exercise.correct
    return <fieldset className="mt-3 space-y-2 min-w-0">
        <legend className="font-medium">{exercise.text}</legend>
        {exercise.options.map((option, i) => <button key={i} type="button" aria-pressed={answer === i}
            className={`w-full rounded-xl p-3 text-left border ${answer !== i ? 'bg-white border-graphite/10' :
                correct ? 'bg-green-50 border-green-600' : 'bg-orange/10 border-orange'}`}
            onClick={() => choose(i)}>{option}</button>)}
        {answer !== undefined && <p role="status" className="font-medium">{correct ? 'Correcto. Tu nota original se conserva.' :
            'Inténtalo de nuevo. ' + (exercise.hint || 'Compara las opciones con lo que pide la pregunta.')}</p>}
    </fieldset>
}

export function StudentSkills({ student, course, blocks, entries, expand, groups, target, followUp }: Evidence & { target?: string; followUp?: boolean; student: string; expand?: boolean; groups: Name[] }) {
    const skills = skillsFor(course, student, blocks, entries)
    const focus = useRef<HTMLDivElement>(null)
    const selected = skills.find(s => s.name === target && s.answered > 0)
    useEffect(() => {
        if (selected && focus.current) {
            focus.current.focus({ preventScroll: true })
            focus.current.scrollIntoView({ block: 'start' })
        }
    }, [course, selected?.name])
    if (!skills.length) return null
    return <section aria-label="Competencias del curso" className="p-4 sm:p-5 bg-cream/60 space-y-3 text-sm">
        <h3 className="font-serif text-lg">Competencias del curso</h3>
        <p className="text-graphite/70">El objetivo requiere al menos dos preguntas y todas correctas. El repaso es libre y no cambia tu nota.</p>
        {skills.map(s => <div key={s.name} ref={s === selected ? focus : null} tabIndex={s === selected ? -1 : undefined} className="scroll-mt-24 bg-white rounded-xl p-4 border border-graphite/10 break-words">
            <div className="flex flex-wrap gap-2 items-center justify-between">
                <strong>{s.name}</strong>
                <span className={s.review.length ? 'text-orange-800' : 'text-cobalt'}>{level(s)}</span>
            </div>
            <p className="mt-1">{s.hits} aciertos de {s.answered} respuestas · {s.total} preguntas</p>
            {s.review.length > 0 && <details open={expand && !selected && s === skills[0]} className="mt-2">
                <summary className="cursor-pointer py-2 font-medium text-cobalt">Practicar {s.name}</summary>
                {s.review.map(q => <Practice exercise={q} key={q.key} />)}
            </details>}
            {s.answered > 0 && <TransferPractice key={reminderKey(student, course, s.name)}
                scope={groups.length ? { course, group: groups[0].id, skill: s.name, block: skillBlock(course, blocks, s.name)! } : undefined}
                focus={s === selected} followUp={s === selected && followUp}
                skill={s.name} storageKey={reminderKey(student, course, s.name)} />}
            <EvidencePanel course={course} groups={groups} block={skillBlock(course, blocks, s.name)!} skill={s.name} />
        </div>)}
    </section>
}

export function GroupSkills({ title, members, group, course, blocks, entries }: Evidence & { title: string; members: Name[]; group: Name }) {
    const roster = members.map(a => a.id)
    const skills = groupSkills(course, roster, blocks, entries)
    if (!skills.length) return null
    return <details className="m-4 rounded-xl bg-cream p-4 text-sm">
        <summary className="cursor-pointer font-medium text-cobalt">Competencias · {title}</summary>
        {skills.map(s => <div key={s.name} className="mt-3 border-t border-graphite/10 pt-3 break-words">
            <strong>{s.name}</strong>
            <p>{s.support} por reforzar · {s.reached} con objetivo alcanzado · {s.assessed - s.support - s.reached} con evidencia parcial · {new Set(roster).size - s.assessed} sin evidencia</p>
            {s.support > 0 && <TransferPractice skill={s.name} />}
            <EvidencePanel course={course} groups={[group]} block={skillBlock(course, blocks, s.name)!} skill={s.name} roster={members} />
        </div>)}
    </details>
}
