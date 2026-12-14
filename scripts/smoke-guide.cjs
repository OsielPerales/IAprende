const assert = require('node:assert/strict')
const guide = page => page.getByRole('dialog', { name: '¿Qué quieres hacer?' })
const open = page => page.getByRole('button', {name:'Guía', exact:true}).click()
async function capture(page, name) {
  if (process.env.WORKSPACE_SHOTS)
    await page.screenshot({animations:'disabled',path: process.env.WORKSPACE_SHOTS + '/' + name + '.png'})
}

exports.testRole = async function(page, role) {
  await open(page)
  const dialog = guide(page)
  const input = dialog.getByLabel('Buscar en la guía')
  await input.fill('biblioteca')
  if (role === 'Administrador') {
    await dialog.getByText('Guardar una práctica').waitFor()
  } else {
    await dialog.getByText('0 resultados').waitFor()
    assert.equal(await dialog.locator('a').count(), 0)
  }
  await input.fill('grupo')
  await dialog.getByRole('button', {name: role === 'Alumno' ? 'Solicitar acceso a un grupo' : 'Organizar un grupo'}).click()
  await dialog.getByRole('link', {name:'Ir a la página'}).click()
  const root = {Alumno:'/app', Maestro:'/maestro', Administrador:'/admin'}[role]
  await page.waitForURL('**' + root + '/grupos')
  assert.equal(await dialog.isVisible(), false)
  await page.goBack()
  await page.waitForURL('**' + root)
}

exports.testAction = async function(page) {
  await open(page)
  const dialog = guide(page)
  await dialog.getByText('Registrar una necesidad').waitFor()
  for (const width of [360,768,1440]) {
    await page.setViewportSize({width,height:844})
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
    if (width === 360) await capture(page, 'guia-360')
  }
  await page.setViewportSize({width:390,height:844})
  await dialog.getByRole('button', {name:'Mostrar dónde'}).click()
  const control = page.getByRole('button', {name:'Nueva necesidad',exact:true})
  assert.equal(await control.getAttribute('aria-expanded'), 'false')
  assert.equal(await control.evaluate(el => el === document.activeElement), true)
  await open(page)
  await page.keyboard.press('Escape')
  assert.equal(await dialog.isVisible(), false)
}

exports.testQueue = async function(page, controls, results) {
  await controls.getByRole('button',{name:'Reducir'}).click()
  await page.getByRole('button', {name:'Abrir menú'}).click()
  await page.getByRole('link', {name:'Necesidades',exact:true}).click()
  await page.getByText('1 por atender').waitFor({timeout:8000})
  const filter = page.getByLabel('Filtrar revisiones')
  await filter.selectOption('decided')
  await page.getByRole('button',{name:'Ver todos',exact:true}).click()
  await page.getByText('Ver criterios y resultados').click()
  await page.setViewportSize({width:360,height:844})
  assert(await page.locator('main').evaluate(el => el.scrollWidth <= el.clientWidth + 2))
  await page.getByRole('heading',{name:'Prioridades de revisión'}).evaluate(el => el.scrollIntoView({block:'start',behavior:'instant'}))
  await capture(page, 'prioridades-360')
  await page.locator('article a[href$="#informe"]').click()
  const report = page.getByRole('region', {name:'Informe pedagógico'})
  await report.waitFor({timeout:8000})
  await page.waitForFunction(() => document.activeElement.id === 'informe',null,{timeout:5000})
  assert.equal(await report.getByRole('heading', {name:/Informe 1/}).count(), 1)
  await page.setViewportSize({width:390,height:844})
  await controls.getByRole('button',{name:'Mostrar controles',exact:true}).click()
  results.push('Guía por rol, señalamiento sin ejecutar, filtros y acceso directo al informe de la simulación')
}
