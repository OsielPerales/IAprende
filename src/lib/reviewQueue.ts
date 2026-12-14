import type { Report } from '../../functions/src/audit'

export const statusLabels = {
  failed: 'Error de actualización',
  blocked: 'Contenido bloqueado',
  waiting: 'Por decidir',
  decided: 'Con decisión',
  missing: 'Curso no disponible',
}
type ReviewStatus = keyof typeof statusLabels
type Summary = { id: string; checkedAt: string; decision?: unknown; errorAt?: string | null; report: Pick<Report, 'blocked' | 'phase'> }
const rank = Object.keys(statusLabels) as ReviewStatus[]

function classify(review: Summary, available: boolean): ReviewStatus {
  if (!available) return 'missing'
  if (review.errorAt) return 'failed'
  if (review.decision) return 'decided'
  if (review.report.blocked || review.report.phase === 'corregir') return 'blocked'
  return 'waiting'
}

// One current report per course. A failed refresh invalidates its use for a new decision.
export function reviewQueue<T extends Summary>(reviews: T[], courses: { id: string; titulo: string }[]) {
  const titles = new Map(courses.map(c => [c.id, c.titulo || 'Sin título']))
  const counts = { failed: 0, blocked: 0, waiting: 0, decided: 0, missing: 0 }
  const items = reviews.map(review => {
    const status = classify(review, titles.has(review.id))
    counts[status]++
    return { review, title: titles.get(review.id), status }
  }).sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status)
    || a.review.checkedAt.localeCompare(b.review.checkedAt) || a.review.id.localeCompare(b.review.id))
  return { items, counts, attention: counts.failed + counts.blocked + counts.waiting }
}
