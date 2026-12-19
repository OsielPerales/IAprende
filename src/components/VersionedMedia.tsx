export function VersionedMedia({contenido}:{contenido:Record<string,unknown>}){
    const url=typeof contenido.url==='string'?contenido.url:''
    return <section className="p-4 space-y-3 min-w-0">
      <h3 className="font-medium">{String(contenido.titulo||'Recurso multimedia')}</h3>
      {url.startsWith('data:video/')?<video controls preload="metadata" src={url} className="w-full max-h-96 rounded-xl"/>:url.startsWith('data:audio/')?<audio controls preload="metadata" src={url} className="w-full"/>:<p>No hay archivo incorporado.</p>}
      <details><summary className="cursor-pointer">Transcripción o descripción accesible</summary><p className="whitespace-pre-wrap break-words">{String(contenido.transcripcion||'')}</p></details>
    </section>
}
