import { directCourse, type Design } from './director.js'
import { lessonPlan, materialize, type Kind } from './lessonBlocks.js'
/**
 * SP2 — Generador de Cursos desde Lenguaje Natural
 *
 * Recibe una descripción del tema y genera una estructura completa de curso
 * con bloques (actividades + cuestionario) lista para insertar en Firestore.
 */
import { db } from '../firebaseAdmin.js'
import { runAI } from './orchestrator.js'

interface GeneratedBloque {
  tipo: Kind
  contenido: Record<string, unknown>
}

interface GeneratedCourse {
  titulo: string
  descripcion: string
  bloques: GeneratedBloque[]
}

export function validateCourse(value: unknown, count: number, plan = lessonPlan(count)): GeneratedCourse {
  const course = value as GeneratedCourse
  const filled = (s: unknown) => typeof s === 'string' && !!s.trim()
  if (!filled(course?.titulo) || !filled(course.descripcion) || !Array.isArray(course.bloques)
      || course.bloques.length !== count) throw Error('Estructura de curso inválida')
  const bloques: GeneratedBloque[] = []
  for (const [index, block] of course.bloques.entries()) {
    const tipo = plan[index]
    if (block?.tipo !== tipo) throw Error('Secuencia de bloques inválida')
    if (tipo !== 'cuestionario') {
      bloques.push({ tipo, contenido: materialize(tipo, block.contenido) })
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
    const titulo = block.contenido.titulo
    bloques.push({ tipo, contenido: { ...(filled(titulo) ? { titulo } : {}), preguntas: questions.map(q =>
      Object.fromEntries(['id', 'texto', 'tipo', 'opciones', 'correcta', 'puntos', 'competencia', 'pista']
        .filter(k => q[k] !== undefined).map(k => [k, q[k]]))) } })
  }
  return { titulo: course.titulo, descripcion: course.descripcion, bloques }
}

export async function composeCourse(
  topic: string,
  industryContext: string,
  numBloques = 7,
  objective: unknown = 'auto',
  design?: Design
) {

  const { plan, focus, guidance } = directCourse(topic, numBloques, objective, design)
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
                tipo: { type: 'string', enum: [...new Set(plan)] },
                contenido: {
                  type: 'object',
                  properties: {
                    html: { type: 'string' }, titulo: { type: 'string' }, descripcion: { type: 'string' },
                    promptImagen: { type: 'string' },
                    elementos: { type: 'array', items: { type: 'object', required: ['frente'],
                      properties: { frente: { type: 'string' }, reverso: { type: 'string' } } } },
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
Objetivo pedagógico: ${guidance} Evalúa esa habilidad con un caso nuevo en el cuestionario.
Número de bloques: ${numBloques}

Respeta exactamente este orden de tipos: ${plan.join(' → ')}.
Diseña una secuencia sobre un mismo caso. Cada actividad aporta algo nuevo. Si hay dos simulaciones, aumenta la dificultad.
Dentro de contenido usa solo los campos del tipo solicitado. Salvo texto y cuestionario, incluye titulo (hasta 140 caracteres) y descripcion (hasta 600).
- texto: html breve y semántico con ejemplo y pasos. Solo h2,h3,p,ul,ol,li,strong,em,br sin atributos.
- imagen: titulo como pregunta de observación, descripcion de una escena que permita resolverla incluso sin imagen y promptImagen para ilustrar esa escena sin texto, marcas ni datos personales.
- infografia, tarjetas_flip y simulador: 3 elementos con frente (hasta 100 caracteres) y reverso (hasta 240). Usa concepto y ejemplo, pregunta y respuesta, o acción y consecuencia razonada respectivamente. En simulador, descripcion plantea una decisión realista. No incluyas código.
- checklist y caso_etico: 3 elementos con frente para pasos verificables o preguntas de debate sobre el dilema de descripcion.
- campo_libre pide una reflexión aplicada. tabla_editable pide registrar proceso, tiempo semanal, repetición y potencial de apoyo con IA. portada presenta el objetivo.
- 1 bloque de tipo "cuestionario" al final con 3 preguntas tipo "opcion_multiple" con opciones + 1 pregunta tipo "abierta" (IDs de texto únicos, correcta con índice desde cero, puntos positivos que deben sumar 100)

Las tres preguntas objetivas deben medir una misma habilidad desde distintos ángulos. En cada una escribe el mismo nombre de habilidad en competencia (máximo 80 caracteres) y una pista específica (máximo 240 caracteres) sin revelar la respuesta.

El contenido debe ser práctico, orientado al trabajador de piso, con ejemplos reales del contexto industrial.`,
    }],
  })

  const toolUse = message.content.find(c => c.type === 'tool_use')
  if (!toolUse || toolUse.type !== 'tool_use') throw new Error('la IA no generó estructura de curso')

  const generated = validateCourse(toolUse.input, numBloques, plan)

  return { generated, focus }
}

export async function generateCourseFromTopic(
  topic: string, industryContext: string, maestroId: string, numBloques = 7,
  objective: unknown = 'auto', design?: Design,
) {
  const { generated, focus } = await composeCourse(topic, industryContext, numBloques, objective, design)
  // Write to Firestore atomically
  const batch = db.batch()

  const cursoRef = db.collection('cursos').doc()
  batch.set(cursoRef, {
    titulo: generated.titulo,
    descripcion: generated.descripcion,
    maestro_id: maestroId,
    publicado: false,
    objetivo_pedagogico: focus,
    ...(design && { diseno: { nivel: design.nivel, minutos: design.minutos, evidencia: design.evidencia.trim() } }),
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
