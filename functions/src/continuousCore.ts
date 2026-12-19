import { createHash } from 'node:crypto'
import { digest, type CourseContent } from './courseVersionCore.js'
import { HttpError } from './security/http.js'

// Images are embedded bytes, not remotely mutable URLs. Limit aggregate bytes
// per document to leave space for Firestore metadata and authoring content.
export const MAX_MEDIA_BYTES = 450 * 1024
type Media = { path:string; sha256:string; mime:string; bytes:number }
export function mediaManifest(content: CourseContent, strict = true) {
  const assets: Media[] = [], unresolved: string[] = []
  const bad = (path:string) => { unresolved.push(path) }
  const inspect = (value:unknown,path:string,kind:'image'|'clip'='image') => {
    if (value === undefined || value === null || value === '') return 0
    const m = typeof value === 'string' && /^data:(image\/(?:png|jpeg|webp|gif)|audio\/(?:mpeg|wav|ogg)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
    if (!m || (kind==='image' ? !m[1].startsWith('image/') : m[1].startsWith('image/'))) { bad(path); return 0 }
    const bytes = Buffer.from(m[2],'base64')
    if (!bytes.length || bytes.toString('base64') !== m[2] || bytes.length > MAX_MEDIA_BYTES) { bad(path); return 0 }
    const signature = m[1]==='image/png' ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
      m[1]==='image/jpeg' ? bytes.subarray(0,3).equals(Buffer.from([255,216,255])) :
      m[1]==='image/gif' ? /^GIF8[79]a$/.test(bytes.subarray(0,6).toString()) :
      m[1]==='image/webp' ? bytes.subarray(0,4).toString()==='RIFF' && bytes.subarray(8,12).toString()==='WEBP' :
      m[1]==='audio/wav' ? bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WAVE' :
      m[1]==='audio/ogg' ? bytes.subarray(0,4).toString()==='OggS' :
      m[1]==='audio/mpeg' ? bytes.subarray(0,3).toString()==='ID3'||(bytes[0]===255&&(bytes[1]&224)===224) :
      m[1]==='video/mp4' ? bytes.subarray(4,8).toString()==='ftyp' :
      bytes.subarray(0,4).equals(Buffer.from([26,69,223,163]))
    if (!signature) { bad(path); return 0 }
    assets.push({path,sha256:createHash('sha256').update(bytes).digest('hex'),mime:m[1],bytes:bytes.length})
    return bytes.length
  }
  inspect(content.portada_url,'portada_url')
  for (const b of content.bloques) {
    const prefix=b.origen_bloque??b.id, c=b.contenido
    let size=0
    if (b.tipo==='imagen') size+=inspect(c.url,prefix+'/url')
    if (b.tipo==='multimedia') size+=inspect(c.url,prefix+'/url','clip')
    if (b.tipo==='carrusel' && Array.isArray(c.imagenes)) {
      if(c.imagenes.length>30) bad(prefix+'/imagenes')
      c.imagenes.forEach((image: any,i:number)=>{size+=inspect(image?.url,prefix+'/imagenes/'+i)})
    }
    // HTML references may change outside the snapshot or execute active content.
    // Use the dedicated image blocks instead of embedded HTML media.
    if (typeof c.html==='string' && /<\s*(?:img|picture|video|audio|source|track|iframe|embed|object|link)\b|\b(?:src|srcset|poster)\s*=|url\s*\(/i.test(c.html)) bad(prefix+'/html')
    if(size>MAX_MEDIA_BYTES) bad(prefix+'/total')
  }
  if(strict && unresolved.length) throw new HttpError(409,'Multimedia sin sellar o demasiado grande: '+unresolved.slice(0,4).join(', ')+'. Importa un archivo admitido (450 KiB por bloque); usa bloques dedicados para multimedia HTML.')
  return {schema:1, assets, unresolved, sealed:unresolved.length===0}
}

export type AnswerRecord = { answers:Record<string,unknown>; hash:string; id:string }
type Observation = { key:string; instrument:string; name:string; hit:number|null }
export function observations(content:CourseContent, answers:Map<string,AnswerRecord>) {
  const results:Observation[]=[]
  for(const b of content.bloques.filter(x=>x.tipo==='cuestionario')) {
    const qs=b.contenido.preguntas
    if(!Array.isArray(qs))continue
    const ids=new Map<string,number>()
    for(const q of qs) if(typeof q?.id==='string')ids.set(q.id,(ids.get(q.id)??0)+1)
    for(const q of qs) {
      if(q?.tipo!=='opcion_multiple'||typeof q.id!=='string'||!q.id||ids.get(q.id)!==1||typeof q.texto!=='string'||!q.texto.trim()||
        typeof q.competencia!=='string'||!Array.isArray(q.opciones)||q.opciones.length<2||!q.opciones.every((x:unknown)=>typeof x==='string'&&x.trim())||
        !Number.isInteger(q.correcta)||q.correcta<0||q.correcta>=q.opciones.length) continue
      const name=q.competencia.normalize('NFC').trim().replace(/\s+/g,' ')
      if(!name||name.length>80)continue
      const key=digest([b.origen_bloque??b.id,q.id])
      // Entire item payload, not just label or correct answer; changed item is not comparable.
      const instrument=digest(q)
      const selected=answers.get(b.id)?.answers?.[q.id]
      const hit=typeof selected==='number'&&Number.isInteger(selected)&&selected>=0&&selected<q.opciones.length?Number(selected===q.correcta):null
      results.push({key,instrument,name,hit})
    }
  }
  return results
}
export function competenceComparison(before:Observation[],after:Observation[]) {
  const prior=new Map(before.map(x=>[x.key,x]))
  const rows=new Map<string,{name:string;beforeItems:number;afterItems:number;matched:number;beforeHits:number;afterHits:number;afterAnswered:number;afterCorrect:number}>()
  const row=(name:string)=>{
    const key=name.toLocaleLowerCase('es')
    if(!rows.has(key)) rows.set(key,{name,beforeItems:0,afterItems:0,matched:0,beforeHits:0,afterHits:0,afterAnswered:0,afterCorrect:0})
    return rows.get(key)!
  }
  for(const b of before)row(b.name).beforeItems++
  for(const a of after) {
    const r=row(a.name);r.afterItems++
    if(a.hit!==null){r.afterAnswered++;r.afterCorrect+=a.hit}
    const b=prior.get(a.key)
    if(b&&b.instrument===a.instrument&&b.hit!==null&&a.hit!==null){r.matched++;r.beforeHits+=b.hit;r.afterHits+=a.hit}
  }
  return [...rows.values()].map(r=>({...r,deltaPoints:r.matched?Math.round(1000*(r.afterHits-r.beforeHits)/r.matched)/10:null,
    comparable:r.matched>0, scope:'reactivos objetivos idénticos; no certificación profesional'})).sort((a,b)=>a.name.localeCompare(b.name,'es'))
}
export function dueAt(at:string,days:number){return new Date(new Date(at).getTime()+days*86400000).toISOString()}
export function overdue(task:{status:string;dueAt:string},at=new Date().toISOString()){return task.status!=='accepted'&&task.dueAt<at}
