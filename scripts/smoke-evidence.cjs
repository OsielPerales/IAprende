// Invoked from the visual review build, with the pupil on the grades page.
module.exports = async function evidence(page, controls) {
  const open = role => page.getByRole('button', { name: role === 'Alumno'
    ? /Mi evidencia de aplicación · Verificación de resultados/
    : /Revisar evidencias · Verificación de resultados/ }).click()
  const switchRole = async role => {
    const home = role === 'Alumno' ? '/app' : '/maestro'
    await controls.getByRole('button', { name: role, exact: true }).click()
    await page.waitForURL('**' + home)
    await page.goto(new URL(home + '/calificaciones', page.url()).href, { waitUntil: 'networkidle' })
    if (role === 'Maestro') {
      await page.getByText('Grupo de revisión', { exact: true }).click()
      await page.getByText(/Competencias · IA Estratégica/).click()
    }
    await open(role)
  }
  const send = async source => {
    const button = page.getByRole('button', { name: 'Enviar evidencia' })
    await page.getByLabel(/Qué decidiste en un caso nuevo/).fill('Registré doce piezas.')
    await page.getByLabel(/Qué dato usaste/).fill(source)
    await page.getByLabel(/Cómo comprobaste el resultado/).fill('Conté los productos y contrasté las cantidades.')
    if (await button.isEnabled()) throw Error('Se habilitó el envío sin consentimiento')
    await page.getByLabel(/Revisé que no hay datos sensibles/).check()
    await button.click()
    await page.getByText('Evidencia recibida para revisión.').waitFor()
  }
  const assess = async pass => {
    await page.getByText('1 por revisar', { exact: true }).waitFor()
    await page.getByLabel('Decisión clara y pertinente').selectOption('yes')
    await page.getByLabel('Dato respaldado por una fuente').selectOption(pass ? 'yes' : 'no')
    await page.getByLabel('Comprobación reproducible').selectOption('yes')
    await page.getByLabel('Comentario para continuar').fill(pass ? 'Fuente identificada.' : 'Cita el documento.')
    await page.getByRole('button', { name: pass ? 'Validar evidencia' : 'Solicitar corrección' }).click()
    await page.getByText('Revisión guardada.').waitFor()
  }
  await open('Alumno')
  await send('Un resumen de IA.')
  await switchRole('Maestro')
  await assess(false)
  await switchRole('Alumno')
  await page.getByText('Cita el documento.').waitFor()
  await send('Orden ficticia aprobada por doce piezas.')
  await switchRole('Maestro')
  await assess(true)
  await switchRole('Alumno')
  await page.getByText('Fuente identificada.').waitFor()
  await page.getByText(/Intento 2 ·/).waitFor()
  await page.getByText('75%', { exact: true }).first().waitFor()
}
