const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const base = process.env.REVIEW_URL || 'http://127.0.0.1:4173'
let server, browser
;(async () => {
  if (!process.env.REVIEW_URL) {
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'review', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { stdio: 'ignore' })
    let ready = false
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(base)).ok) { ready = true; break } } catch {}
      await new Promise(resolve => setTimeout(resolve, 200))
    }
    if (!ready) throw new Error('El servidor de revisión no inició')
  }
  browser = await chromium.launch({ headless: true, ...(process.env.REVIEW_BROWSER_PATH ? { executablePath: process.env.REVIEW_BROWSER_PATH } : {}) })
  const failures = [], external = [], results = []
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  page.on('pageerror', error => failures.push({ page: page.url(), message: error.message, stack: error.stack }))
  page.on('request', request => { if (/firestore\.googleapis|identitytoolkit\.googleapis|securetoken\.googleapis|cloudfunctions\.net|api\.anthropic/.test(request.url())) external.push(request.url()) })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.getByRole('complementary', { name: 'Controles de revisión visual' }).waitFor()
  const controls = page.getByRole('complementary', { name: 'Controles de revisión visual' })
  for (const [role, path] of [['Alumno', '/app'], ['Maestro', '/maestro'], ['Administrador', '/admin']]) {
    await controls.getByRole('button', { name: role, exact: true }).click()
    await page.waitForURL('**' + path)
    await page.waitForLoadState('networkidle')
    if (role === 'Administrador') {
      const panel = page.getByRole('region', { name: 'Actividad de IA' })
      await panel.getByText('Asistente general').waitFor({ timeout: 10000 })
      const date = panel.getByLabel('Día de actividad en UTC')
      const day = await date.inputValue()
      await date.fill('2020-01-01')
      await panel.getByText('Sin actividad registrada en esta fecha.').waitFor()
      await date.fill(day)
      await panel.getByLabel('Actualizar actividad').click()
      await panel.getByText('6,250').waitFor({ timeout: 10000 })
      results.push('Administrador: consumo, filtro de fecha y actualización')
    }
    const width = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }))
    if (width.document > width.viewport + 3) failures.push(`${role}: desbordamiento horizontal ${width.document}/${width.viewport}`)
    const prefix = role === 'Alumno' ? '/app' : role === 'Maestro' ? '/maestro' : '/admin'
    for (const target of [prefix + '/cursos', prefix + '/grupos', prefix + '/calificaciones']) {
      await page.goto(base + target, { waitUntil: 'networkidle' })
      if (!page.url().endsWith(target)) failures.push(`${role}: no pudo abrir ${target}`)
      const size = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }))
      if (size.document > size.viewport + 3) failures.push(`${target}: desbordamiento horizontal ${size.document}/${size.viewport}`)
      results.push(`${role}: ${target}`)
    }
  }
  await controls.getByRole('button', { name: 'Maestro', exact: true }).click()
  await page.waitForURL('**/maestro')
  await page.goto(base + '/maestro/cursos', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Generar con IA', exact: true }).click()
  await page.getByRole('dialog', { name: 'Generación con IA' }).waitFor()
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click()
  results.push('Maestro: generación no habilitada informa al usuario')
  await page.goto(base + '/maestro/curso/c-ia-estrategica/editar', { waitUntil: 'networkidle' })
  if (!(await page.locator('body').innerText()).includes('IA Estratégica')) failures.push('Editor no cargó el curso de ejemplo')
  results.push('Maestro: editor del curso')
  page.setDefaultTimeout(10000)
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(base + '/maestro/curso/c-ia-estrategica/impartir', { waitUntil: 'networkidle' })
    if (width < 1024) {
      const nav = page.getByRole('navigation', { name: 'Panel de impartición' })
      for (const name of ['Índice', 'Docente', 'Lección']) await nav.getByRole('button', { name }).click()
    }
    const lesson = await page.locator('main').evaluate(el => el.clientWidth)
    if (lesson < Math.min(width, 700) - 20) failures.push('Lección comprimida a ' + lesson)
    results.push('Impartir ' + width + ' px, lección ' + lesson + ' px')
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/maestro/calificaciones', { waitUntil: 'networkidle' })
  await page.getByText('Grupo de revisión', { exact: true }).click()
  await page.getByText(/Evaluación Diagnóstica/i).first().click()
  await page.getByTitle('Calificar manualmente').first().click()
  await page.getByLabel('Comentario para el alumno').fill('Revisa el criterio de precisión')
  await page.getByRole('spinbutton').fill('87')
  await page.getByLabel('Confirmar nota y comentario').click()
  await page.getByLabel('Confirmar nota y comentario').waitFor({ state: 'hidden' })
  await controls.getByRole('button', { name: 'Alumno', exact: true }).click()
  await page.waitForURL('**/app')
  await page.goto(base + '/app/calificaciones', { waitUntil: 'networkidle' })
  await page.getByText(/Revisa el criterio de precisión/).waitFor()
  const grades = await page.locator('body').innerText()
  if (!grades.includes('87%') || grades.includes('NaN')) failures.push('Nota inconsistente')
  results.push('Revisión docente y lectura de nota y comentario por el alumno')
  await page.goto(base + '/app/curso/c-ia-estrategica', { waitUntil: 'networkidle' })
  if (!(await page.locator('body').innerText()).includes('IA Estratégica')) failures.push('Visor no cargó el curso de ejemplo')
  results.push('Alumno: visor del curso')
  if (process.env.REVIEW_SCREENSHOT) await page.screenshot({ path: process.env.REVIEW_SCREENSHOT, fullPage: true })
  if (external.length) failures.push('La revisión intentó contactar un backend real: ' + external.join(', '))
  console.log(JSON.stringify({ viewport: '390x844', results, realBackendRequests: external.length, failures }, null, 2))
  await browser.close()
  if (failures.length) process.exitCode = 1
})().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close(); server?.kill() })
