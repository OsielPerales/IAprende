import { useState } from 'react'
import { authenticatedFetch } from '../lib/http'
import { AI_FUNCTIONS_URL } from '../lib/ai'

// Keep the accepted draft small enough for an existing Firestore block.
export async function compactImage(url: string) {
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(url) || url.length > 6100000) throw Error('Formato de imagen inválido.')
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1100 / Math.max(img.width, img.height))
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('No se pudo preparar la vista previa.')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.85, 0.7, 0.55]) {
        const jpeg = canvas.toDataURL('image/jpeg', quality)
        if (jpeg.startsWith('data:image/jpeg;') && jpeg.length < 500000) return jpeg
    }
    throw Error('La ilustración es demasiado grande.')
}

export function IllustrationStudio({ initial, accept }: { initial: string; accept: (url: string, prompt: string) => void }) {
    const [prompt, change] = useState(initial)
    const [preview, show] = useState('')
    const [busy, wait] = useState(false)
    const [error, fail] = useState('')
    async function generate() {
        wait(true)
        fail('')
        try {
            const res = await authenticatedFetch(AI_FUNCTIONS_URL + '/generateIllustrationFn', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: prompt.trim() }),
            })
            const result = await res.json()
            if (!res.ok) throw Error(result.error || 'No se pudo generar la imagen.')
            show(await compactImage(result.url))
        } catch (err) {
            fail(err instanceof Error ? err.message : 'No se pudo generar la ilustración.')
        } finally { wait(false) }
    }
    return <section className="rounded-xl bg-cobalt/5 p-4 space-y-3 text-sm">
        <label className="block font-medium">Ilustración con Gemini
            <textarea className="block mt-2 w-full rounded-lg p-3 font-normal" value={prompt} maxLength={1000}
                disabled={busy} onChange={e => { change(e.target.value); show('') }} rows={3}
                placeholder="Describe una escena sin datos personales…" />
        </label>
        {!AI_FUNCTIONS_URL ? <p>Generación no habilitada. Puedes usar una URL.</p> : preview ? <>
            <img src={preview} alt="Propuesta de ilustración" className="rounded-xl w-full" />
            <p>Revisa los detalles y ajusta el texto alternativo antes de publicar.</p>
            <button className="btn-primary" onClick={() => { accept(preview, prompt.trim()); show('') }}>Usar ilustración</button>
            <button className="btn-ghost" onClick={() => show('')}>Descartar</button>
        </> : <button className="btn-secondary" disabled={busy || !prompt.trim()} onClick={generate}>
            {busy ? 'Generando…' : 'Generar ilustración'}</button>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
}
