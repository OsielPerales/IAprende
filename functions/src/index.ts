import { handleContinuous } from './continuousService.js'
import { interview } from './ai/interview.js'
import { isObjective, validDesign } from './ai/director.js'
import { generateIllustration } from './ai/image.js'
import { provider, providerSecret } from './ai/provider.js'
/** Authenticated HTTP APIs; scheduled jobs use their managed service identity. */
import { onRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { handleAiProxy } from './proxy/aiProxy.js'
import { autoGradeRespuesta } from './ai/autoGrade.js'
import { automaticAudits, handleReview, publishCourse, prepareDraft } from './auditService.js'
import { handleVersions } from './courseVersionService.js'
import { composeCourse, generateCourseFromTopic } from './ai/courseGenerator.js'
import { queryClassData } from './ai/analyticsQuery.js'
import { detectKnowledgeGaps } from './ai/knowledgeGaps.js'
import { getPersonalizedLearningPath } from './ai/learningPath.js'
import { translateBlock, type SimplifyLevel } from './ai/contentTranslation.js'
import { executePrompt, evaluatePrompt } from './ai/promptSimulator.js'
import { runDailyDigest } from './scheduled/dailyDigest.js'
import { handleMcpHttp } from './mcp/mcpHttpFunction.js'
import { protectedPost, requireStaff, requireAdmin, instructorId, text, documentId, number, HttpError } from './security/http.js'

import { requireGradingAccess, requireTeachingAccess } from './security/teaching.js'

const options = { timeoutSeconds: 60, secrets: [providerSecret()], maxInstances: 5 }
export const aiProxy = onRequest(options, handleAiProxy)
export const autoGradeRespuestaFn = onRequest(options, protectedPost(async (body, who, spend) => {
  requireStaff(who)
  const id = documentId(body, 'respuestaId'), rubric = text(body, 'rubric', 4000, true)
  await requireGradingAccess(who, id)
  await spend()
  return autoGradeRespuesta(id, rubric)
}))
export const academyInterviewFn = onRequest(options, protectedPost(async (body, who, spend) => {
  requireAdmin(who)
  const summary = text(body, 'resumen', 900).trim()
  if (summary.length < 12) throw new HttpError(400, 'Describe el proceso con al menos 12 caracteres.')
  await spend()
  return interview(summary)
}))
export const generateIllustrationFn = onRequest(options, protectedPost(async (body, who, spend) => {
  requireStaff(who)
  const prompt = text(body, 'prompt', 1000)
  if (provider() !== 'gemini' || !process.env.GEMINI_API_KEY?.trim())
    throw new HttpError(409, 'La generación de imágenes requiere Gemini configurado. Puedes insertar una URL.')
  await spend()
  return generateIllustration(prompt)
}))
export const generateCourseFromTopicFn = onRequest({ ...options, timeoutSeconds: 120, memory: '512MiB' }, protectedPost(async (body, who, spend) => {
  const maestro = instructorId(who, body.maestroId)
  const topic = text(body, 'topic', 1000), context = text(body, 'industryContext', 4000)
  const count = number(body, 'numBloques', 1, 12, 7)
  if (!Number.isInteger(count)) throw new HttpError(400, 'numBloques debe ser entero.')
  if (body.objetivo !== undefined && !isObjective(body.objetivo)) throw new HttpError(400, 'Objetivo inválido.')
  if (body.diseno !== undefined && !validDesign(body.diseno)) throw new HttpError(400, 'Diseño inválido.')
  if (body.borradorId !== undefined) {
    requireAdmin(who)
    if (!body.diseno) throw new HttpError(400, 'Se requiere el diseño del curso.')
    const save = await prepareDraft(documentId(body, 'borradorId'), who)
    await spend()
    return save(await composeCourse(topic, context, count, body.objetivo, body.diseno), body.diseno)
  }
  await spend()
  return generateCourseFromTopic(topic, context, maestro, count, body.objetivo, body.diseno)
}))
export const queryClassDataFn = onRequest(options, protectedPost(async (body, who, spend) => {
  const maestro = instructorId(who, body.maestroId), query = text(body, 'query', 2000)
  await spend()
  return queryClassData(query, maestro)
}))
export const detectKnowledgeGapsFn = onRequest(options, protectedPost(async (body, who, spend) => {
  const id = documentId(body, 'alumnoId')
  if (who.uid !== id) requireAdmin(who)
  await spend()
  return detectKnowledgeGaps(id)
}))
export const getPersonalizedLearningPathFn = onRequest(options, protectedPost(async (body, who, spend) => {
  const id = documentId(body, 'alumnoId'), curso = documentId(body, 'cursoId')
  const score = number(body, 'recentScore', 0, 100), course = text(body, 'courseTitle', 500), quiz = text(body, 'quizTitle', 500)
  await requireTeachingAccess(who, id, curso)
  await spend()
  return getPersonalizedLearningPath(id, curso, score, course, quiz)
}))
export const translateBlockFn = onRequest(options, protectedPost(async (body, _who, spend) => {
  const id = documentId(body, 'bloqueId'), language = text(body, 'targetLanguage', 80, true) || 'es'
  const level = body.simplifyLevel ?? 'simpler'
  if (!['same', 'simpler', 'basic'].includes(level as string)) throw new HttpError(400, 'simplifyLevel inválido.')
  await spend()
  return translateBlock(id, language, level as SimplifyLevel)
}))
export const evaluatePromptFn = onRequest(options, protectedPost(async (body, _who, spend) => {
  const prompt = text(body, 'prompt', 12000), rubric = text(body, 'rubrica', 4000, true)
  await spend()
  return evaluatePrompt(prompt, rubric)
}))
export const executePromptFn = onRequest(options, protectedPost(async (body, _who, spend) => {
  const prompt = text(body, 'prompt', 12000)
  await spend()
  return executePrompt(prompt)
}))
export const dailyDigestFn = onSchedule({
  schedule: '0 7 * * *', timeZone: 'America/Mexico_City', timeoutSeconds: 300,
  secrets: [providerSecret()], maxInstances: 1,
}, async () => { await runDailyDigest() })
export const mcpServer = onRequest({ ...options, timeoutSeconds: 540, memory: '512MiB' }, handleMcpHttp)

const reviewOptions = { timeoutSeconds: 120, maxInstances: 4, memory: '512MiB' as const }
export const academyReviewFn = onRequest(reviewOptions, protectedPost(async (body, who) => handleReview(body, who)))
export const publishCourseFn = onRequest(reviewOptions, protectedPost(async (body, who) =>
  publishCourse(documentId(body, 'cursoId'), who, body)))
export const academyContinuousFn = onRequest(reviewOptions, protectedPost(async (body,who) => handleContinuous(body,who)))
export const academyVersionsFn = onRequest(reviewOptions, protectedPost(async (body,who) => handleVersions(body,who)))
export const dailyAcademyReviewFn = onSchedule({
  schedule: '0 6 * * *', timeZone: 'America/Matamoros', timeoutSeconds: 540, maxInstances: 1, memory: '512MiB',
}, automaticAudits)
