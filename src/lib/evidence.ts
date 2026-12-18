import type { FileRow, Operation, Scope } from '../../functions/src/evidence'
import { AI_FUNCTIONS_URL } from './ai'
import { authenticatedFetch } from './http'

export async function accessEvidence(scope: Scope, op: Operation): Promise<FileRow[]> {
    const body = { ...scope, ...op }
    if (import.meta.env.MODE === 'review') {
        const { reviewEvidence } = await import('../review/firebase')
        return reviewEvidence(body)
    }
    if (!AI_FUNCTIONS_URL) throw Error('Falta configurar la conexión con la academia.')
    const response = await authenticatedFetch(AI_FUNCTIONS_URL + '/academyEvidenceFn', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const data: unknown = await response.json()
    if (!Array.isArray(data)) throw Error('No se pudo verificar el expediente.')
    return data as FileRow[]
}
