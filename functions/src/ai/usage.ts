import { provider } from './provider.js'
import { FieldValue } from 'firebase-admin/firestore'
import { db } from '../firebaseAdmin.js'
import type { Task } from './orchestrator.js'

type Counters = Record<'requests' | 'retries' | 'failures' | 'elapsedMs' | 'input' | 'output', number>

export async function recordUsage(task: Task | 'image', counts: Counters) {
  const day = new Date().toISOString().slice(0, 10)
  const counters = Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, FieldValue.increment(value)]))
  await db.collection('ai_metrics').doc(day).set({ [provider() + '_' + task]: counters }, { merge: true })
}
