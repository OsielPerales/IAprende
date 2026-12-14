import { isLessonHtml } from './lessonHtml.js'
/**
 * SP2 — Generador de Cursos desde Lenguaje Natural
 *
 * Recibe una descripción del tema y genera una estructura completa de curso
 * con bloques (texto + cuestionario) lista para insertar en Firestore.
 */
import { db } from '../firebaseAdmin.js'
import { runAI } from './orchestrator.js'

interface GeneratedBloque {
  tipo: 'texto' | 'cuestionario'
  contenido: Record<string, unknown>
}

interface GeneratedCourse {
  titulo: string
  descripcion: string
  bloques: GeneratedBloque[]
}

export function validateCourse(value: unknown, count: number): GeneratedCourse {
  const course = value as GeneratedCourse
  const filled = (s: unknown) => typeof s === 'string' && !!s.trim()
  if (!filled(course?.titulo) || !filled(course.descripcion) || !Array.isArray(course.bloques)
      || course.bloques.length !== count) throw Error('Estructura de curso inválida')
  for (const [index, block] of course.bloques.entries()) {
    if (index < count - 1) {
      const html = block?.contenido?.html
      if (block?.tipo !== 'texto' || !isLessonHtml(html))
        throw Error('Contenido de lección inválido')
      continue
    }
    const questions = block?.contenido?.preguntas
    if (block?.tipo !== 'cuestionario' || !Array.isArray(questions) || questions.length !== 4
        || questions.filter(q => q?.tipo === 'abierta').length !== 1) throw Error('Cuestionario incompleto')
    const ids = new Set()
    let total = 0
    for (const q of questions) {
      if (!filled(q?.id) || ids.has(q.id) || !filled(q.texto) || !Number.isFinite(q.puntos) || q.puntos <= 0)
        throw Error('Pregunta inválida')
      for (const [field, limit] of [['competencia', 80], ['pista', 240]] as const) {
        if (q[field] !== undefined && (typeof q[field] !== 'string' || q[field].length > limit))
          throw Error('Metadatos de competencia inválidos')
      }
      ids.add(q.id)
      total += q.puntos
      if (q.tipo !== 'abierta' && (q.tipo !== 'opcion_multiple' || !Array.isArray(q.opciones)
          || q.opciones.length < 2 || !q.opciones.every(filled) || !Number.isInteger(q.correcta)
          || q.correcta < 0 || q.correcta >= q.opciones.length)) throw Error('Opciones inválidas')
    }
    if (total !== 100) throw Error('Puntuación inválida')
  }
  return course
}

export async function generateCourseFromTopic(
  topic: string,
  industryContext: string,
  maestroId: string,
  numBloques = 4
): Promise<{ cursoId: string; titulo: string; bloquesCount: number }> {

  const message = await runAI('course', {
    tools: [{
      name: 'course_structure',
      description: 'Devuelve la estructura completa del curso generado',
      input_schema: {
        type: 'object' as const,
        properties: {
          titulo: { type: 'string', description: 'Título del curso (máx 60 caracteres)' },
          descripcion: { type: 'string', description: 'Descripción del curso (1-2 oraciones)' },
          bloques: {
            type: 'array',
            description: `Array de ${numBloques} bloques de contenido`,
            items: {
              type: 'object',
              properties: {
                tipo: { type: 'string', enum: ['texto', 'cuestionario'] },
                contenido: {
                  type: 'object',
                  properties: {
                    html: { type: 'string' }, titulo: { type: 'string' },
                    preguntas: { type: 'array', items: {
                      type: 'object', required: ['id', 'texto', 'tipo', 'puntos'],
                      properties: {
                        id: { type: 'string' }, texto: { type: 'string' },
                        tipo: { type: 'string', enum: ['opcion_multiple', 'abierta'] },
                        competencia: { type: 'string' }, pista: { type: 'string' },
                        puntos: { type: 'integer' }, correcta: { type: 'integer' },
                        opciones: { type: 'array', items: { type: 'string' } },
                      },
                    } },
                  },
                  description: 'Para texto: {html: string}. Para cuestionario: {titulo: string, preguntas: [{id,texto,tipo,opciones?,correcta?,puntos}]}',
                },
              },
              required: ['tipo', 'contenido'],
            },
          },
        },
        required: ['titulo', 'descripcion', 'bloques'],
      },
    }],
    tool_choice: { type: 'any' },
    messages: [{
      role: 'user',
      content: `Eres un experto en diseño instruccional para capacitación industrial en México.

Genera un curso completo sobre el siguiente tema:
Tema: "${topic}"
Contexto industrial: "${industryContext}"
Número de bloques: ${numBloques}

Estructura esperada:
- ${numBloques - 1} bloque(s) de tipo "texto" con contenido HTML formateado (usa <h2>, <p>, <ul>, <strong>)
- 1 bloque de tipo "cuestionario" al final con 3 preguntas tipo "opcion_multiple" con opciones + 1 pregunta tipo "abierta" (IDs de texto únicos, correcta con índice desde cero, puntos positivos que deben sumar 100)

Las tres preguntas objetivas deben medir una misma habilidad desde distintos ángulos. En cada una escribe el mismo nombre de habilidad en competencia (máximo 80 caracteres) y una pista específica (máximo 240 caracteres) sin revelar la respuesta.

El contenido debe ser práctico, orientado al trabajador de piso, con ejemplos reales del contexto industrial.`,
    }],
  })

  const toolUse = message.content.find(c => c.type === 'tool_use')
  if (!toolUse || toolUse.type !== 'tool_use') throw new Error('la IA no generó estructura de curso')

  const generated = validateCourse(toolUse.input, numBloques)

  // Write to Firestore atomically
  const batch = db.batch()

  const cursoRef = db.collection('cursos').doc()
  batch.set(cursoRef, {
    titulo: generated.titulo,
    descripcion: generated.descripcion,
    maestro_id: maestroId,
    publicado: false,
    created_at: new Date().toISOString(),
    generado_por_ia: true,
  })

  generated.bloques.forEach((bloque, index) => {
    const bloqueRef = db.collection('bloques').doc()
    batch.set(bloqueRef, {
      curso_id: cursoRef.id,
      orden: index + 1,
      tipo: bloque.tipo,
      contenido: bloque.contenido,
      created_at: new Date().toISOString(),
    })
  })

  await batch.commit()

  return {
    cursoId: cursoRef.id,
    titulo: generated.titulo,
    bloquesCount: generated.bloques.length,
  }
}
