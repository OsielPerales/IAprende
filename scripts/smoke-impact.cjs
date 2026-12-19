const assert = require('node:assert/strict')
module.exports = async function testImpact(page, base, controls, results) {
  const click = async name => {
    const b = page.getByRole('button', {name, exact:true})
    await b.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
    await b.click()
  }
  async function open() {
    await page.goto(base + '/admin/necesidades',{waitUntil:'networkidle'})
    await controls.getByRole('button',{name:'Reducir'}).click()
    await click('Impacto')
  }
  await open()
  await click('Cargar ejemplo ficticio')
  await click('Comparar periodos')
  await page.getByText('Revisar la calidad',{exact:true}).waitFor()
  await page.getByText('+7.5 pp',{exact:true}).waitFor()
  for (const width of [360,768,1440]) {
    await page.setViewportSize({width,height:844})
    assert(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth + 3), 'Impacto excede ' + width)
  }
  await page.setViewportSize({width:390,height:844})
  await click('Guardar medición')
  await page.getByText(/Medición guardada/).waitFor()
  await open()
  await page.getByText('Revisar la calidad',{exact:true}).waitFor()
  const [dl] = await Promise.all([page.waitForEvent('download'),click('Descargar informe JSON')])
  const report = JSON.parse(require('node:fs').readFileSync(await dl.path(),'utf8'))
  assert.equal(report.analysis.reworkPP,7.5)
  assert.equal(report.cohort.enrolled,1)
  await click('Usar como base')
  await page.locator('input[name="afterrework"]').fill('0')
  await click('Comparar periodos')
  await page.getByText('Menor tiempo por pedido',{exact:true}).waitFor()
  results.push('Impacto: comparación, alerta de calidad, historial, recarga y descarga a 360, 768 y 1440 px')
}
