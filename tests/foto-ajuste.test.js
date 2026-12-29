// Enquadrar a foto de perfil (js/foto-ajuste.js): Meu perfil, Usuários, brigadistas, motoristas e servidores sem conta.
// A foto do teste é em pé, com faixas de cor: vermelho no alto (o rosto), verde no meio (o peito), azul embaixo.
// Executar: npx playwright test tests/foto-ajuste.test.js --config scripts/visual/pw.config.js   (servidor estático na raiz, porta 5500)
const { test, expect } = require('@playwright/test')
const B = require('./fixtures/banco-falso.js')
const V = require('./fixtures/cadastros.js')
const textosRuins = require('./fixtures/contraste.js')
const { abrirItem } = require('./fixtures/passos-lista.js')
test.use({ timezoneId: 'America/Rio_Branco' })
test.afterEach(({ page }) => { expect(page.__erros || []).toEqual([]) })

const args = async (page, fn) => (await B.pedidos(page, fn)).map(r => r.args)
const janela = page => page.locator('.fja'), quadro = page => page.locator('.fja-quadro')
// folga: com a máquina cheia, o navegador adia a gravação da imagem
const fechou = page => expect(janela(page)).toHaveCount(0, { timeout: 15000 })
const usar = page => page.getByRole('button', { name: 'Usar esta foto' }).click()
const foto = (page, w = 600, h = 1200) => page.evaluate(async ([w, h]) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h
  ;['#ff0000', '#00ff00', '#0000ff'].forEach((x, i) => { g.fillStyle = x; if (h >= w) g.fillRect(0, i * h / 3, w, h / 3 + 1); else g.fillRect(i * w / 3, 0, w / 3 + 1, h) })
  const b = await new Promise(r => c.toBlob(r, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]
}, [w, h]).then(b => ({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(b) }))
// Cor de pontos do arquivo que subiu: [x, y] de 0 a 1
const cores = (page, nome, pontos) => page.evaluate(async ([nome, pontos]) => {
  const k = Object.keys(window.__ARQ).filter(k => new RegExp(nome).test(k)).pop(), i = await createImageBitmap(window.__ARQ[k]), c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = i.width; c.height = i.height; g.drawImage(i, 0, 0)
  return { w: i.width, h: i.height, cor: pontos.map(([x, y]) => { const d = g.getImageData(Math.min(i.width - 1, x * i.width), Math.min(i.height - 1, y * i.height), 1, 1).data; return d[0] > 180 ? 'vermelho' : d[1] > 180 ? 'verde' : d[2] > 180 ? 'azul' : '?' }) }
}, [nome, pontos])
async function escolher(page, w, h) {
  const arq = await foto(page, w, h), [e] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.avatar-foto-wrap').filter({ visible: true }).click()])
  await e.setFiles(arq); await janela(page).waitFor()
}
const abrir = async (page, op) => { await V.usuarios(page, op); await abrirItem(page, 'p1') }

test('foto em pé: começa no alto, e sobem a enquadrada quadrada e a inteira', async ({ page }) => {
  await abrir(page)
  await escolher(page)
  await expect(janela(page).locator('.modal-title')).toContainText("Ajustar foto de Ana D'Ávila")
  await expect(quadro(page)).toBeFocused()
  await usar(page)
  await fechou(page)
  const up = (await args(page, 'storage.upload')).map(u => u.caminho), [g] = await args(page, 'admin_atualizar_foto_usuario')
  expect(up).toHaveLength(2)
  expect(up[0]).toMatch(/^p1\/\d+-5000-2500-10000\.jpg$/)   // centro no meio da largura, a um quarto da altura, com a largura toda
  expect(up[1]).toBe(up[0].replace(/(-\d+){3}\.jpg$/, '-inteira.jpg'))
  expect(g.p_url).toContain('/avatares/' + up[0])   // o banco guarda a enquadrada: as outras telas não mudam
  // 600 × 1200, metade de cima: vermelho até 400 e verde até 600. O recorte do meio, de antes, dava verde e azul.
  expect(await cores(page, '-10000', [[.5, .05], [.5, .6], [.5, .95]])).toEqual({ w: 512, h: 512, cor: ['vermelho', 'vermelho', 'verde'] })
  expect(await cores(page, 'inteira', [[.5, .1], [.5, .5], [.5, .9]])).toEqual({ w: 600, h: 1200, cor: ['vermelho', 'verde', 'azul'] })
})

test('arrastar, aproximar, teclado e girar mudam o que é guardado, sem passar da borda', async ({ page }) => {
  await abrir(page)
  await escolher(page)
  const q = await quadro(page).boundingBox(), x = q.x + q.width / 2, y = q.y + q.height / 2
  const ponto = () => page.evaluate(() => { const c = document.querySelector('.fja-pe canvas'), d = (yy) => { const p = c.getContext('2d').getImageData(56, yy, 1, 1).data; return p[0] > 180 ? 'v' : p[1] > 180 ? 'g' : 'a' }; return d(4) + d(56) + d(108) })
  expect(await ponto()).toBe('vvg')
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 900, { steps: 8 }); await page.mouse.up()
  expect(await ponto()).toBe('gaa')   // foi até embaixo e parou na borda da foto
  await page.mouse.move(x, y); await page.mouse.wheel(0, -300)
  expect(Number(await janela(page).locator('input[type=range]').inputValue())).toBeGreaterThan(10)
  await quadro(page).focus()
  for (let i = 0; i < 90; i++) await page.keyboard.press('ArrowUp')
  expect(await ponto()).toBe('vvv')
  await janela(page).getByRole('button', { name: 'Girar a foto' }).click()   // vira deitada: volta ao começo, no meio
  expect(await ponto()).toBe('ggg')
  await usar(page); await fechou(page)
  expect((await args(page, 'storage.upload'))[0].caminho).toMatch(/-5000-5000-10000\.jpg$/)
  expect(await cores(page, 'inteira', [[.1, .5], [.5, .5], [.9, .5]])).toEqual({ w: 1200, h: 600, cor: ['azul', 'verde', 'vermelho'] })
})

test('aproximar uma foto em pé não tira a cabeça: quem está no alto continua no alto', async ({ page }) => {
  await abrir(page)
  await escolher(page)
  await page.locator('.fja input[type=range]').fill('20')
  await janela(page).getByRole('button', { name: 'Aproximar', exact: true }).click()
  await usar(page); await fechou(page)
  const [x, y, lado] = (await args(page, 'storage.upload'))[0].caminho.match(/(-\d+){3}/)[0].slice(1).split('-').map(Number)
  expect(x).toBe(5000); expect(lado).toBeLessThan(6000)
  expect(Math.abs(y * 1200 - lado * 600 / 2)).toBeLessThan(1200)   // o alto do círculo no alto da foto (folga do arredondamento)
})

test('ajustar posição: reabre a foto inteira no mesmo lugar e, ao trocar, apaga as duas antigas', async ({ page }) => {
  await abrir(page)
  await escolher(page)
  await page.locator('.fja input[type=range]').fill('40'); await quadro(page).focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown')
  await usar(page); await fechou(page)
  const [primeira] = (await args(page, 'storage.upload')).map(u => u.caminho), menu = page.locator('#avatar-menu-overlay')
  await page.locator('.avatar-foto-wrap').click()
  await expect(menu.getByRole('button')).toHaveText([/Ver foto em tela cheia/, /Ajustar posição/, /Trocar foto/, /Cancelar/])
  await menu.getByRole('button', { name: 'Ajustar posição' }).click()
  await janela(page).waitFor()
  expect((await args(page, 'storage.download')).pop()).toBe('avatares/' + primeira.replace(/(-\d+){3}\.jpg$/, '-inteira.jpg'))
  await usar(page); await fechou(page)
  const segunda = (await args(page, 'storage.upload'))[2].caminho, de = c => c.match(/(-\d+){3}/)[0].slice(1).split('-').map(Number)
  de(segunda).forEach((n, i) => expect(Math.abs(n - de(primeira)[i])).toBeLessThanOrEqual(2))   // sem mexer, continua onde estava
  expect((await args(page, 'storage.remove')).pop()).toEqual([primeira, primeira.replace(/(-\d+){3}\.jpg$/, '-inteira.jpg')])
})

test('foto guardada antes desta janela abre como está, e sai quando é trocada', async ({ page }) => {
  await abrir(page)
  await page.evaluate(async () => { window.__TAB.gente.find(u => u.id === 'p1').foto_url = 'http://supabase.falso/storage/v1/object/public/avatares/p1/123.jpg'; await usrCarregar('p1') })
  await expect(page.locator('#usr-ficha .avatar-foto')).toHaveText('')
  await page.locator('.avatar-foto-wrap').click()
  await page.getByRole('button', { name: 'Ajustar posição' }).click()
  await usar(page); await fechou(page)
  expect(await args(page, 'storage.download')).toEqual(['avatares/p1/123.jpg'])
  expect((await args(page, 'storage.remove')).pop()).toEqual(['p1/123.jpg'])
})

test('desistir não grava nada; Esc fecha só esta janela', async ({ page }) => {
  await abrir(page)
  await escolher(page)
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await fechou(page)
  await escolher(page); await page.keyboard.press('Escape')
  await fechou(page)
  await expect(page.locator('#usr-ficha')).toContainText("Ana D'Ávila")
  expect(await args(page, 'storage.upload')).toEqual([])
})

test('o banco recusou: tira os dois arquivos, diz o motivo e guarda o enquadramento', async ({ page }) => {
  await abrir(page)
  await escolher(page)
  await page.evaluate(() => { window.__ERROS.admin_atualizar_foto_usuario = 'Sem permissão' })
  await usar(page)
  await expect(page.getByText('A foto não foi salva: Sem permissão')).toBeVisible()
  await expect(janela(page)).toBeVisible()
  const up = (await args(page, 'storage.upload')).map(u => u.caminho)
  expect(await args(page, 'storage.remove')).toEqual([up])
  await page.evaluate(() => { window.__ERROS.admin_atualizar_foto_usuario = '' })
  await usar(page); await fechou(page)
})

test('arquivo que não abre é recusado com o que fazer', async ({ page }) => {
  await abrir(page)
  const [e] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.avatar-foto-wrap').click()])
  await e.setFiles({ name: 'x.heic', mimeType: '', buffer: Buffer.from('x') })
  await expect(page.getByText('Não abriu. Salve como JPG ou PNG e tente de novo.')).toBeVisible()
  await fechou(page)
})

test('Meu perfil: ajustar e remover; Esc não fecha o perfil junto', async ({ page }) => {
  await V.usuarios(page)
  await page.locator('#sidebar-avatar').click(); await page.getByRole('menuitem', { name: 'Meu perfil' }).click()
  await expect(page.locator('.pf-foto-acoes .btn')).toHaveText(['Enviar foto'])
  await page.setInputFiles('#pf-file', await foto(page)); await janela(page).waitFor()
  await page.keyboard.press('Escape')
  await fechou(page); await expect(page.locator('.perfil-overlay.aberto')).toBeVisible()
  await page.setInputFiles('#pf-file', await foto(page)); await usar(page)
  await expect(page.getByText('Foto atualizada em todos os apps.')).toBeVisible()
  await expect(page.locator('.pf-foto-acoes .btn')).toHaveText(['Trocar foto', 'Ajustar posição', 'Remover'])
  for (const t of ['claro', 'escuro']) { await page.evaluate(t => SigucTema.definir(t), t); await page.waitForTimeout(250); expect.soft(await textosRuins(page, '.pf-nota, .pf-nota *')).toEqual([]) }
  await page.locator('.pf-foto-acoes').getByRole('button', { name: 'Ajustar posição' }).click()
  await usar(page); await fechou(page)
  const up = (await args(page, 'storage.upload')).map(u => u.caminho)
  expect(up).toHaveLength(4); expect(await args(page, 'storage.remove')).toEqual([up.slice(0, 2)])
  await page.locator('.pf-foto-acoes').getByRole('button', { name: 'Remover' }).click()
  await page.locator('.jan-dialogo').getByRole('button', { name: 'Remover' }).click()
  await expect(page.locator('.pf-foto-acoes .btn')).toHaveText(['Enviar foto'])
  expect((await args(page, 'storage.remove')).pop()).toEqual(up.slice(2))   // LGPD: a enquadrada e a inteira
})

test('várias fotos: cada uma começa no alto e dá para ajustar antes de enviar', async ({ page }) => {
  await V.estrutura(page, { busca: '?ver=servidores', tab: { serv: [V.semConta('v2', 'Oto Melo', 's3'), V.semConta('v3', 'Lia Prado', 's3')] } })
  const arq = await foto(page)
  await page.locator('[data-srv="fotos"]').first().click()
  await page.setInputFiles('#srv-fotos', [{ ...arq, name: 'Oto Melo.png' }, { ...arq, name: 'Lia Prado.png' }])
  await page.locator('[data-srv-ajustar="1"]').click()
  await expect(janela(page).locator('.modal-title')).toHaveText('Ajustar foto de Lia Prado')
  const antes = await page.locator('[data-srv-foto="1"] img').getAttribute('src')
  await quadro(page).focus(); for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowDown')
  await usar(page); await fechou(page)
  expect(await page.locator('[data-srv-foto="1"] img').getAttribute('src')).not.toBe(antes)
  await page.check('#srv-f-ok'); await page.getByRole('button', { name: 'Enviar 2 fotos' }).click()
  await expect(page.locator('.imt-janela')).toHaveCount(0)
  const up = (await args(page, 'storage.upload')).map(u => u.caminho).filter(c => !/inteira/.test(c)).sort()
  expect(up[0]).toMatch(/^v2\/\d+-5000-2500-10000\.jpg$/); expect(up[1]).toMatch(/^v3\/\d+-5000-7500-10000\.jpg$/)
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) {
  test(`letra, contraste, largura e alvo de toque — ${largura}px ${tema}`, async ({ page }) => {
    await abrir(page, { tema, largura, altura: 740 })
    await escolher(page)
    await page.waitForTimeout(380)
    expect.soft(await textosRuins(page, '.fja *:not(:disabled)')).toEqual([])
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect.soft(await page.locator('.fja button').evaluateAll(l => l.filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5 }).length)).toBe(0)
    const c = await janela(page).boundingBox()
    expect.soft(c.y).toBeGreaterThanOrEqual(0); expect.soft(c.y + c.height).toBeLessThanOrEqual(740)
    if (process.env.FOTO_SAIDA) await page.screenshot({ path: `${process.env.FOTO_SAIDA}/ajuste-${largura}-${tema}.png` })
  })
}
