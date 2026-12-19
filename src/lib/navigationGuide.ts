import type { UserRole } from '../types'

export type GuideTopic = {
  page: string
  title: string
  steps: [string, string]
  target?: string
  terms?: string
}

const study: GuideTopic[] = [
  { page: '', title: 'Retomar mi aprendizaje', terms: 'avance continuar empezar progreso reanudar',
    steps: ['Busca la tarjeta de tu curso en Inicio.', 'Pulsa Empezar o Continuar para ir al primer bloque pendiente.'] },
  { page: '', title: 'Seguir mi ruta de aprendizaje', target: 'learning-route', terms: 'competencias repaso memoria autoevaluaciones borrar',
    steps: ['En Inicio, revisa qué competencia conviene practicar y abre tu recorrido.', 'Pulsa Practicar ahora o Hacer el repaso. Al terminar puedes registrar si necesitaste ayuda.'] },
  { page: '/grupos', title: 'Solicitar acceso a un grupo', terms: 'inscripción entrar unirme',
    steps: ['Busca tu grupo y pulsa Solicitar ingreso.', 'Espera la aprobación. Si ya enviaste la solicitud, revisa aquí su estado.'] },
  { page: '/cursos', title: 'Encontrar mis cursos',
    steps: ['Abre un curso publicado de tus grupos.', 'Si falta uno, comprueba tu ingreso en Mis Grupos y pregunta al docente si ya lo asignó.'] },
  { page: '/calificaciones', title: 'Consultar una nota y repasar', terms: 'calificación resultado comentario evaluación',
    steps: ['Consulta el resultado y el comentario de tu docente. Una entrega pendiente aún requiere revisión.', 'Si hay repaso disponible, practica con la pista. Se conserva tu nota original.'] },
]

const teach: GuideTopic[] = [
  { page: '/cursos', title: 'Crear un curso', target: 'course-new', terms: 'borrador capacitación',
    steps: ['Elige Nuevo curso y escribe un título apto para usuarios registrados.', 'Abre Editar curso y añade una práctica y una evaluación.'] },
  { page: '/cursos', title: 'Generar con IA', target: 'course-ai', terms: 'gemini asistente imágenes html',
    steps: ['Define el tema y el objetivo. Evita incluir datos internos.', 'Revisa la secuencia de bloques antes de generar. La generación conectada consume cuota.'] },
  { page: '/cursos', title: 'Revisar y publicar', target: 'course-search', terms: 'publicación retirar auditor',
    steps: ['Busca el curso y abre Editar curso para corregir los bloqueos del auditor.', 'Si tienes permiso, vuelve a la tarjeta y abre Más acciones para publicar o retirar.'] },
  { page: '/grupos', title: 'Organizar un grupo', target: 'group-new', terms: 'inscripción solicitudes asignar alumnos',
    steps: ['Crea un grupo o abre uno existente.', 'Revisa las solicitudes y usa la pestaña Cursos para asignar la capacitación.'] },
  { page: '/calificaciones', title: 'Calificar entregas', terms: 'nota evaluación comentario pendiente',
    steps: ['Abre el grupo y la evaluación para ver las entregas.', 'Revisa las respuestas y confirma la nota y el comentario para el alumno.'] },
]

const manage: GuideTopic[] = [
  { page: '/necesidades', title: 'Registrar una necesidad', target: 'need-new', terms: 'problema proceso automatización',
    steps: ['Describe la dificultad en la ficha privada. Usa un título apto para usuarios registrados.', 'Define qué evidencia demostraría una mejora y registra la necesidad para crear el borrador.'] },
  { page: '/necesidades', title: 'Priorizar revisiones', target: 'review-list', terms: 'informes resultados decisiones pendientes',
    steps: ['En Revisiones, filtra los informes que requieren atención.', 'Abre el informe y revisa la evidencia antes de aceptar una estrategia o pedir ajustes.'] },
  { page: '/necesidades', title: 'Comparar oportunidades', target: 'review-portfolio', terms: 'ahorro horas cartera automatización',
    steps: ['Activa la medición de proceso en la ficha de la necesidad.', 'Consulta Cartera para comparar el tiempo potencial con la medición del piloto.'] },
  { page: '/necesidades', title: 'Medir impacto en el trabajo', target: 'review-impact', terms: 'pedidos calidad retrabajos errores antes después',
    steps: ['En Impacto, elige curso publicado, grupo y competencia.', 'Compara periodos y guarda la medición para conservar el estado del grupo.'] },
  { page: '/necesidades', title: 'Consultar propuestas', target: 'review-projects', terms: 'proyectos descargar json',
    steps: ['Abre Propuestas y despliega la decisión que te interesa.', 'La descarga contiene datos internos. Una propuesta de automatización necesita revisión técnica.'] },
  { page: '/biblioteca', title: 'Guardar una práctica', target: 'resource-new', terms: 'biblioteca importar archivo documento procedimiento conocimiento',
    steps: ['Registra el área y la fuente. Escribe la práctica o importa texto TXT o MD.', 'Guarda el borrador y revisa el contenido antes de aprobarlo.'] },
  { page: '/biblioteca', title: 'Usar un recurso en un curso', target: 'resource-search', terms: 'biblioteca convertir aprobado',
    steps: ['Busca el recurso aprobado y pulsa Usar en curso.', 'Quita los datos internos antes de confirmar. El título y el texto serán visibles para usuarios registrados.'] },
  { page: '/usuarios', title: 'Revisar permisos', target: 'user-search', terms: 'roles usuarios',
    steps: ['Busca a la persona por nombre o correo.', 'Comprueba su identidad y el rol que necesita antes de guardar cualquier cambio.'] },
  { page: '', title: 'Consultar actividad de IA', target: 'usage-day', terms: 'consumo tokens cuota',
    steps: ['Selecciona un día en Actividad de IA. El corte diario se calcula en UTC.', 'Revisa solicitudes y fallos por función. Los recuentos de tokens no son una factura.'] },
]

const editor: GuideTopic[] = [
  { page: 'editor', title: 'Añadir una actividad', target: 'block-add', terms: 'bloque imagen texto simulador',
    steps: ['Abre Agregar bloque. Elige una imagen para observar, una lista para comprobar pasos o un caso para decidir.', 'El bloque aparece al final. Ábrelo y pulsa Editar para personalizarlo.'] },
  { page: 'editor', title: 'Resolver un bloqueo', target: 'course-audit', terms: 'auditor pedagógico',
    steps: ['Despliega Auditor pedagógico y localiza el bloqueo.', 'Pulsa el número del bloque señalado, corrige el contenido y comprueba el informe.'] },
]

export function navigationGuide(role: UserRole, pathname: string) {
  const home = role === 'alumno' ? '/app' : '/' + role
  const path = pathname.slice(home.length).replace(/\/$/, '')
  const current = /^\/curso\/[^/]+\/editar$/.test(path) ? 'editor' :
    /^\/curso\/[^/]+$/.test(path) ? 'lesson' : path
  const topics: GuideTopic[] = role === 'alumno' ? [...study] : [...teach]
  if (role === 'admin') topics.unshift(...manage)
  if (role === 'maestro') topics.push({ page: '/impartir', title: 'Impartir una clase', terms: 'sesión docente',
    steps: ['Selecciona el curso que vas a presentar.', 'En el teléfono alterna entre Índice, Docente y Lección durante la clase.'] })
  if (current === 'editor' && role !== 'alumno') {
    topics.push(...editor)
    if (role === 'admin') topics.push({ page: current, title: 'Diseño y seguimiento', target: 'course-design', terms: 'meta evidencia informe',
      steps: ['Ajusta objetivo, muestra, meta y modo de revisión en la ficha privada.', 'Revisa el informe y documenta la decisión. La publicación es independiente.'] })
  }
  if (current === 'lesson' && role === 'alumno') topics.push({ page: current, title: 'Preguntar al tutor', target: 'lesson-tutor',
    steps: ['Abre Tutor IA y pregunta por el bloque actual sin incluir información personal.', 'Puedes elegir si compartes tu resumen de avance con el tutor.'] })
  return { home, current, topics: topics.sort((a,b) => Number(b.page === current) - Number(a.page === current)) }
}

const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export function findTopics(topics: GuideTopic[], search: string) {
  const words = (normalize(search).match(/[a-z0-9]+/g) ?? []).filter(w =>
    w.length >= 2 && !['el','la','lo','un','una','al','mi','mis','las','los','como','que','de','en','con','quiero','puedo','donde','para'].includes(w))
  return topics.filter(t => {
    const content = normalize([t.title, t.page, t.terms, ...t.steps].join(' '))
    return words.every(w => content.includes(w))
  })
}
