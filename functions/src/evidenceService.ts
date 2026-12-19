import { db } from './firebaseAdmin.js'
import { EvidenceError } from './evidence.js'
import { academyRequest } from './impact.js'
import { protectedPost, HttpError } from './security/http.js'

export const handleEvidence = protectedPost(async (body, actor) => {
  try {
    return await db.runTransaction(tx => academyRequest(body, actor, {
      async read(path) { return (await tx.get(db.doc(path))).data() },
      async list(path, group) {
        const ref = db.collection(path)
        const snap = await tx.get(group ? ref.where('grupo_id', '==', group) : ref)
        return snap.docs.map(d => ({ id: d.id, data: d.data() }))
      },
      write(path, row) { tx.set(db.doc(path), row) },
    }, new Date().toISOString()))
  } catch (error) {
    if (error instanceof EvidenceError) throw new HttpError(error.status, error.message)
    throw error
  }
})
