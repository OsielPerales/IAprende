#!/usr/bin/env node
/**
 * iAprende MCP Server — Standalone (Claude Desktop)
 *
 * Usage:
 *   npm run build
 *   node lib/index.js
 *
 * Claude Desktop config (~/.config/claude/claude_desktop_config.json):
 * {
 *   "mcpServers": {
 *     "iaprende": {
 *       "command": "node",
 *       "args": ["/absolute/path/to/mcp-server/lib/index.js"],
 *       "env": {
 *         "AI_PROVIDER": "gemini",
 *         "GEMINI_API_KEY": "<server-only>",
 *         "FIREBASE_SERVICE_ACCOUNT_JSON": "<base64-encoded-service-account>"
 *       }
 *     }
 *   }
 * }
 */
import { objectiveSchema, designSchema } from './generated-ai/ai/director.js'
import admin from 'firebase-admin'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { handleAiTool } from './generated-ai/mcp/tools/aiTools.js'

// ── Firebase Admin init ───────────────────────────────────────────────────────
if (!admin.apps.length) {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const decoded = Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_JSON, 'base64').toString('utf-8')
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(decoded)) })
  } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    admin.initializeApp()
  } else {
    console.error('[iAprende MCP] ERROR: Set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS')
    process.exit(1)
  }
}

const db = admin.firestore()


// ── Tool definitions ──────────────────────────────────────────────────────────
const TOOLS = [
  {
    name: 'get_platform_stats',
    description: 'Get iAprende platform statistics (users, courses, groups, responses)',
    inputSchema: { type: 'object' as const, properties: {}, required: [] },
  },
  {
    name: 'list_pending_grades',
    description: 'List all student responses without a grade (calificacion === null)',
    inputSchema: { type: 'object' as const, properties: { grupo_id: { type: 'string' } }, required: [] },
  },
  {
    name: 'get_group_roster',
    description: 'Get all students in a group with their performance data',
    inputSchema: {
      type: 'object' as const,
      properties: { grupo_id: { type: 'string' } },
      required: ['grupo_id'],
    },
  },
  {
    name: 'auto_grade_open_answer',
    description: 'Grade an open-ended response using the configured AI provider',
    inputSchema: {
      type: 'object' as const,
      properties: {
        respuesta_id: { type: 'string' },
        rubric: { type: 'string' },
      },
      required: ['respuesta_id'],
    },
  },
  {
    name: 'answer_instructor_query',
    description: 'Answer a natural language question about class performance using real Firestore data',
    inputSchema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Natural language question in Spanish' },
        maestro_id: { type: 'string' },
      },
      required: ['query', 'maestro_id'],
    },
  },
  {
    name: 'generate_course_from_topic',
    description: 'Generate a complete course from a topic description and save it to Firestore',
    inputSchema: {
      type: 'object' as const,
      properties: {
        topic: { type: 'string' },
        industry_context: { type: 'string' },
        maestro_id: { type: 'string' },
        objetivo: objectiveSchema,
        diseno: designSchema,
        num_bloques: { type: 'integer', minimum: 1, maximum: 12, default: 7 },
      },
      required: ['topic', 'industry_context', 'maestro_id'],
    },
  },
  {
    name: 'submit_grade',
    description: 'Write a grade (0-100) to a student response in Firestore',
    inputSchema: {
      type: 'object' as const,
      properties: {
        respuesta_id: { type: 'string' },
        calificacion: { type: 'number' },
        feedback: { type: 'string' },
      },
      required: ['respuesta_id', 'calificacion'],
    },
  },
]

// ── Server setup ──────────────────────────────────────────────────────────────
const server = new Server(
  { name: 'iaprende', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } }
)

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params

  try {
    const result = await dispatchTool(name, args as Record<string, unknown>)
    return { content: [{ type: 'text' as const, text: result }] }
  } catch (err: unknown) {
    const msg = 'No se pudo completar la operación MCP.'
    return { content: [{ type: 'text' as const, text: `Error: ${msg}` }], isError: true }
  }
})

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    { uri: 'iaprende://platform/stats', name: 'Platform Stats', mimeType: 'application/json' },
    { uri: 'iaprende://respuestas/pending', name: 'Pending Grades', mimeType: 'application/json' },
  ],
}))

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri
  const text = await readResource(uri)
  return { contents: [{ uri, mimeType: 'application/json', text }] }
})

// ── Tool dispatcher ───────────────────────────────────────────────────────────
async function dispatchTool(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case 'get_platform_stats': {
      const [u, c, g, r] = await Promise.all([
        db.collection('usuarios').count().get(),
        db.collection('cursos').count().get(),
        db.collection('grupos').count().get(),
        db.collection('respuestas').count().get(),
      ])
      return JSON.stringify({ usuarios: u.data().count, cursos: c.data().count, grupos: g.data().count, respuestas: r.data().count }, null, 2)
    }

    case 'list_pending_grades': {
      const snap = await db.collection('respuestas').where('calificacion', '==', null).get()
      return JSON.stringify(snap.docs.map(d => ({ id: d.id, ...d.data() })), null, 2)
    }

    case 'get_group_roster': {
      const grupoId = args.grupo_id as string
      const gaSnap = await db.collection('grupo_alumnos').where('grupo_id', '==', grupoId).get()
      const alumnoIds = gaSnap.docs.map(d => (d.data() as any).alumno_id as string)
      const rosters = await Promise.all(alumnoIds.map(async id => {
        const [uSnap, rSnap] = await Promise.all([
          db.collection('usuarios').doc(id).get(),
          db.collection('respuestas').where('alumno_id', '==', id).get(),
        ])
        const u = uSnap.data() as any
        const cal = rSnap.docs.map(d => d.data() as any).filter(r => r.calificacion != null)
        return {
          id, nombre: `${u?.nombre} ${u?.apellido}`,
          promedio: cal.length ? Math.round(cal.reduce((s: number, r: any) => s + r.calificacion, 0) / cal.length) : null,
          entregas: rSnap.size,
        }
      }))
      return JSON.stringify(rosters, null, 2)
    }

    case 'auto_grade_open_answer':
    case 'answer_instructor_query':
    case 'generate_course_from_topic':
      return handleAiTool(name, args)

    case 'submit_grade': {
      const { respuesta_id, calificacion, feedback } = args as { respuesta_id: string; calificacion: number; feedback?: string }
      if (calificacion < 0 || calificacion > 100) throw new Error('calificacion must be 0-100')
      await db.collection('respuestas').doc(respuesta_id).update({ calificacion, ...(feedback ? { feedback_maestro: feedback } : {}) })
      return JSON.stringify({ success: true })
    }

    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

async function readResource(uri: string): Promise<string> {
  if (uri === 'iaprende://platform/stats') {
    const [u, c, g, r] = await Promise.all([
      db.collection('usuarios').count().get(),
      db.collection('cursos').count().get(),
      db.collection('grupos').count().get(),
      db.collection('respuestas').count().get(),
    ])
    return JSON.stringify({ usuarios: u.data().count, cursos: c.data().count, grupos: g.data().count, respuestas: r.data().count })
  }
  if (uri === 'iaprende://respuestas/pending') {
    const snap = await db.collection('respuestas').where('calificacion', '==', null).get()
    return JSON.stringify(snap.docs.map(d => ({ id: d.id, alumno_id: (d.data() as any).alumno_id, enviado_at: (d.data() as any).enviado_at })))
  }
  throw new Error(`Unknown resource: ${uri}`)
}

// ── Start ─────────────────────────────────────────────────────────────────────
const transport = new StdioServerTransport()
await server.connect(transport)
console.error('[iAprende MCP] Server running on stdio')
