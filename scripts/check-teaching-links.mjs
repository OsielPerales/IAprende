import { pathToFileURL } from 'node:url'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

// Read only the fields needed for the check. Never print pupil or group IDs.
export async function inspectLinks(db) {
  const result = {}
  for (const [collection, first, second] of [
    ['grupo_alumnos', 'grupo_id', 'alumno_id'],
    ['curso_grupos', 'curso_id', 'grupo_id'],
  ]) {
    const counts = { total: 0, malformed: 0, nonCanonical: 0 }
    for await (const doc of db.collection(collection).select(first, second).stream()) {
      const data = doc.data()
      counts.total++
      if (![data[first], data[second]].every(v => typeof v === 'string' && v.trim() && !v.includes('/'))) counts.malformed++
      else if (doc.id !== `${data[first]}_${data[second]}`) counts.nonCanonical++
    }
    result[collection] = counts
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const projectId = process.argv[2]
  if (!projectId) throw Error('Especifica el ID del proyecto Firebase que deseas revisar.')
  const app = initializeApp({ projectId })
  try {
    const result = await inspectLinks(getFirestore(app))
    console.log(JSON.stringify(result, null, 2))
    if (Object.values(result).some(r => r.malformed || r.nonCanonical)) process.exitCode = 1
  } finally {
    await deleteApp(app)
  }
}
