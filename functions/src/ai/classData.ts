import { grade } from '../grade.js'
import { db } from '../firebaseAdmin.js'

async function matching(collection: string, field: string, ids: string[]) {
  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = []
  for (let start = 0; start < ids.length; start += 30) {
    const snapshot = await db.collection(collection).where(field, 'in', ids.slice(start, start + 30)).get()
    docs.push(...snapshot.docs)
  }
  return docs
}

// A pupil can attend another instructor's course or several sections of one course.
export async function classData(groupIds: string[]) {
  const enrollments = await matching('grupo_alumnos', 'grupo_id', groupIds)
  const groups = new Map<string, Set<string>>()
  for (const doc of enrollments) {
    const { alumno_id, grupo_id } = doc.data()
    const enrolled = groups.get(alumno_id) ?? new Set<string>()
    enrolled.add(grupo_id)
    groups.set(alumno_id, enrolled)
  }
  const alumnoIds = [...groups.keys()]
  if (!alumnoIds.length) return { alumnoIds, respuestas: [] }
  const links = await matching('curso_grupos', 'grupo_id', groupIds)
  const courses = new Map<string, Set<string>>()
  for (const link of links) {
    const { grupo_id, curso_id } = link.data()
    const assigned = courses.get(curso_id) ?? new Set<string>()
    assigned.add(grupo_id)
    courses.set(curso_id, assigned)
  }
  const blocks = await matching('bloques', 'curso_id', [...courses.keys()])
  if (!blocks.length) return { alumnoIds, respuestas: [] }
  const questions = new Map(blocks.map(b => [b.id, b.data().contenido?.preguntas]))
  const byBlock = new Map(blocks.map(b => [b.id, courses.get(b.data().curso_id)]))
  const entries = await matching('respuestas', 'alumno_id', alumnoIds)
  const respuestas = entries.map(d => d.data()).filter(r => {
    const assigned = byBlock.get(r.bloque_id)
    return assigned && [...assigned].some(group => groups.get(r.alumno_id)?.has(group))
  }).map((r): FirebaseFirestore.DocumentData => ({
    ...r, calificacion: grade(questions.get(r.bloque_id) ?? [], r),
  }))
  return { alumnoIds, respuestas }
}
