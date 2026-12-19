import type { Journal, JournalOperation } from '../../functions/src/learningPath'
import type { FileRow, Operation, Scope } from '../../functions/src/evidence'
import { AI_FUNCTIONS_URL } from './ai'
import { authenticatedFetch } from './http'

import type { ImpactAction, ImpactData } from '../../functions/src/impact'

async function request(body: JournalOperation | (Scope & (Operation | ImpactAction))): Promise<unknown> {
    if (import.meta.env.MODE === 'review') {
        const { reviewEvidence } = await import('../review/firebase')
        return reviewEvidence(body)
    }
    if (!AI_FUNCTIONS_URL) throw Error('Falta configurar la conexión con la academia.')
    const response = await authenticatedFetch(AI_FUNCTIONS_URL + '/academyEvidenceFn', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    return response.json()
}

export async function accessImpact(scope: Scope, op: ImpactAction): Promise<ImpactData> {
    const data = await request({ ...scope, ...op }) as ImpactData
    if (!data?.current || !Array.isArray(data.history)) throw Error('No se pudo consultar la medición.')
    return data
}

export async function accessEvidence(scope: Scope, op: Operation): Promise<FileRow[]> {
    const data = await request({ ...scope, ...op })
    if (!Array.isArray(data)) throw Error('No se pudo verificar el expediente.')
    return data as FileRow[]
}

export async function accessJournal(op: JournalOperation): Promise<Journal> {
    const data = await request(op) as Journal
    if (!Array.isArray(data?.events) || !Number.isSafeInteger(data.version)) throw Error('No se pudo consultar tu ruta.')
    return data
}
