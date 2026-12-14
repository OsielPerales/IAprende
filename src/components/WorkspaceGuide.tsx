import { ChevronDown, CircleHelp } from 'lucide-react'

export function WorkspaceGuide({ steps }: { steps: [string, string][] }) {
  return <details className="group rounded-2xl border border-cobalt/15 bg-white text-sm">
    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-cobalt font-medium">
      <CircleHelp size={17} /> Cómo usar esta página
      <ChevronDown size={18} className="ml-auto group-open:rotate-180" />
    </summary>
    <ol className="grid gap-4 px-4 pb-4 sm:grid-cols-3">
      {steps.map(([title, text], i) => <li key={title}>
        <strong className="text-cobalt">{i + 1}. {title}</strong>
        <p className="mt-1 leading-relaxed text-graphite/80">{text}</p>
      </li>)}
    </ol>
  </details>
}
