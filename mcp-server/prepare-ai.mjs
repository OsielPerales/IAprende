// Stage the same TS sources for the standalone build. The resulting lib is self-contained.
import { cp, mkdir, rm } from 'node:fs/promises'
const root = new URL('../functions/src/', import.meta.url)
const target = new URL('./src/generated-ai/', import.meta.url)
await rm(target, { recursive: true, force: true })
await mkdir(target, { recursive: true })
for (const path of ['ai', 'grade.ts', 'audit.ts', 'opportunity.ts', 'courseVersionCore.ts', 'continuousCore.ts', 'courseVersionService.ts', 'security/http.ts', 'firebaseAdmin.ts', 'mcp/tools/aiTools.ts']) {
  await cp(new URL(path, root), new URL(path, target), { recursive: true })
}
