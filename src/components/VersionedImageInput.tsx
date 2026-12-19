import { useState } from 'react'
export function VersionedImageInput({url,onChange,label='Importar archivo de imagen',clip=false}:{url?:string;onChange:(url:string)=>void;label?:string;clip?:boolean}){
    const [error,setError]=useState('')
    async function read(file:File|undefined){
        if(!file)return
        setError('')
        const allowed=clip?['audio/mpeg','audio/wav','audio/ogg','video/mp4','video/webm']:['image/png','image/jpeg','image/webp','image/gif']
        if(!allowed.includes(file.type)||file.size>450*1024||!file.size){setError('Selecciona un formato admitido de hasta 450 KiB.');return}
        try{
            if(!clip){const img=await createImageBitmap(file);img.close()}
            const reader=new FileReader()
            reader.onload=()=>{if(typeof reader.result==='string')onChange(reader.result)}
            reader.onerror=()=>setError('No se pudo leer el archivo.')
            reader.readAsDataURL(file)
        }catch{setError('No se pudo decodificar la imagen.')}
    }
    return <div className="text-xs space-y-1 min-w-0">
        <label className="block font-medium">{label}<input type="file" accept={clip?"audio/mpeg,audio/wav,audio/ogg,video/mp4,video/webm":"image/png,image/jpeg,image/webp,image/gif"} className="block w-full mt-1 text-sm" onChange={e=>{void read(e.target.files?.[0]);e.target.value=''}}/></label>
        <p>{url?.startsWith('data:')?'Archivo incorporado; se verificará al publicar.':url?'Referencia externa: importa el archivo original antes de publicar.':'El archivo quedará en la versión publicada. Máximo 450 KiB por bloque.'}</p>
        {error&&<p role="alert" className="text-red-700">{error}</p>}
    </div>
}
