import { db } from '../firebaseAdmin.js'
import { HttpError, type Identity } from './http.js'

function denied(): never {
  throw new HttpError(403, 'No tienes acceso a esta actividad.')
}

// The course and pupil must match in one group, even for shared pupils.
// Query by fields so legacy link documents need no ID migration.
export async function requireTeachingAccess(who: Identity, pupil: string, course: string) {
  if (who.role === 'admin') return
  if (who.role === 'alumno') {
    if (who.uid !== pupil) denied()
    return
  }
  if (!pupil || !course) denied()
  const [owned, roster, links] = await Promise.all([
    db.collection('grupos').where('maestro_id', '==', who.uid).get(),
    db.collection('grupo_alumnos').where('alumno_id', '==', pupil).get(),
    db.collection('curso_grupos').where('curso_id', '==', course).get(),
  ])
  const enrolled = new Set(roster.docs.map(d => d.data().grupo_id))
  const assigned = new Set(links.docs.map(d => d.data().grupo_id))
  if (!owned.docs.some(d => enrolled.has(d.id) && assigned.has(d.id))) denied()
}

export async function requireGradingAccess(who: Identity, id: string) {
  if (who.role === 'admin') return
  if (who.role !== 'maestro') denied()
  const entry = (await db.collection('respuestas').doc(id).get()).data()
  if (typeof entry?.alumno_id !== 'string' || typeof entry.bloque_id !== 'string' ||
      !entry.bloque_id || entry.bloque_id.includes('/')) denied()
  const block = (await db.collection('bloques').doc(entry.bloque_id).get()).data()
  if (typeof block?.curso_id !== 'string') denied()
  await requireTeachingAccess(who, entry.alumno_id, block.curso_id)
}
