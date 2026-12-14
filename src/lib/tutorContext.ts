import type { Bloque } from '../types'

// Use only the visible teaching material, never quiz keys, image bytes or learner entries.
export function tutorContext(block?: Pick<Bloque, 'tipo' | 'contenido'>) {
    if (!block) return ''
    const c = block.contenido
    const parts: unknown[] = [c.titulo]
    const list = (value: unknown, ...keys: string[]) => {
        if (!Array.isArray(value)) return
        for (const item of value) {
            if (typeof item === 'string') parts.push(item)
            else for (const key of keys) parts.push(item?.[key])
        }
    }
    switch (block.tipo) {
        case 'texto': parts.push(String(c.html ?? '').replace(/<[^>]*>/g, ' ')); break
        case 'imagen': parts.push(c.alt, c.caption); list(c.cuadros, 'texto'); break
        case 'carrusel': list(c.imagenes, 'caption'); break
        case 'simulador': parts.push(c.instrucciones, c.situacion); break
        case 'simulador_prompt': parts.push(c.instrucciones); break
        case 'infografia': parts.push(c.intro ?? c.descripcion); list(c.pilares, 'titulo', 'descripcion'); break
        case 'tarjetas_flip': parts.push(c.instrucciones); list(c.tarjetas, 'frente'); break
        case 'checklist': parts.push(c.descripcion); list(c.items); break
        case 'campo_libre': parts.push(c.descripcion); break
        case 'tabla_editable': parts.push(c.descripcion); list(c.columnas); break
        case 'caso_etico': parts.push(c.situacion); list(c.preguntas); break
        case 'comparador': parts.push(c.col_a_titulo, c.col_b_titulo); list(c.caracteristicas); break
        case 'mapa_ecosistema': parts.push(c.descripcion); list(c.categorias, 'nombre'); break
        default: return ''
    }
    const content = parts.filter(p => typeof p === 'string' && p.trim()).join(' · ')
    return content ? (block.tipo + ' — ' + content).slice(0, 2000) : ''
}
