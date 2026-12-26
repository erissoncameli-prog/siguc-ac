// App de campo da Água: nada do que a pessoa coleta pode se perder ou sair trocado.
// npx playwright test tests/agua-campo.test.js --config scripts/visual/pw.config.js  (servidor: python3 -m http.server 5500)
const { test, expect } = require('@playwright/test')
const path = require('path')
const { criar, instalar, UID, PONTOS } = require('./fixtures/agua-servidor-falso.js')
const FOTO = path.join(__dirname, 'fixtures', 'agua-teste.jpg')
const APP = '/pages/agua-app.html'

// Aparelho de quem já entrou e criou o PIN 1234.
async function aparelho(page, srv, opts) {
  await instalar(page, srv, opts)
  await page.goto(APP)
  await page.evaluate(async ({ UID, PONTOS }) => {
    await aOfflineInit()
    await aOfflineSetConfig('coletor', { id: UID, nome_completo: 'Teste Coletor' })
    await aOfflineSetConfig('pin_hash', await pinHash('1234', UID))
    await aOfflineSetConfig('pin_dono', UID)
    await aOfflineSalvarPontos(PONTOS)
  }, { UID, PONTOS })
}
async function abrir(page, srv, opts) {
  await aparelho(page, srv, opts)
  await page.reload()
  await digitarPin(page)
}
async function digitarPin(page) {
  await expect(page.locator('#tela-bloqueio')).toBeVisible({ timeout: 4000 })
  for (const n of '1234') await page.locator(`#pin-keypad [data-v="${n}"]`).click()
  await expect(page.locator('#tela-home')).toBeVisible()
}
const fila = page => page.evaluate(() => aOfflineListarTodos())
async function preencher(page, { ponto = 'p1', ph = '7,1' } = {}) {
  await page.locator('#btn-nova-coleta').click()
  await expect(page.locator('#tela-form')).toBeVisible()
  await page.selectOption('#f-ponto', ponto)
  await page.fill('#f-ph', ph)
}
const contraste = (page, sel) => page.evaluate(sel => {
  const L = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
  const ler = s => { const m = s.match(/[\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m[3] ?? 1 } }
  const el = document.querySelector(sel), camadas = []
  for (let e = el; e; e = e.parentElement) { const f = ler(getComputedStyle(e).backgroundColor); if (f.a) camadas.push(f); if (f.a === 1) break }
  let fundo = [255, 255, 255]
  for (const f of camadas.reverse()) fundo = fundo.map((v, i) => f.c[i] * f.a + v * (1 - f.a))
  const a = L(ler(getComputedStyle(el).color).c), b = L(fundo)
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
}, sel)

test.beforeEach(({ page }) => { page.on('dialog', d => d.accept()) })

test('abre na hora sem sinal, mesmo com o servidor de contas sem responder', async ({ page }) => {
  const srv = criar()
  await aparelho(page, srv)
  srv.rede = false; srv.sessaoTrava = true
  await page.reload()
  await digitarPin(page)
  await preencher(page)
  await page.locator('#btn-salvar').click()
  await expect(page.locator('#tela-home')).toBeVisible()
  expect(await fila(page)).toHaveLength(1)
})

test('coleta que ficou no meio do envio volta à fila e chega uma vez só', async ({ page }) => {
  const srv = criar()
  await abrir(page, srv)
  await page.evaluate(async () => {
    await aOfflineSalvar({ uuid_cliente: 'u-1', ponto_id: 'p1', data_coleta: '2026-12-10', ph: 7 })
    await aOfflineMarcar('u-1', 'enviando')
    await atualizarBadgeFila()
  })
  await expect(page.locator('#nav-badge')).toHaveText('1')          // parada no envio também conta
  await page.reload()
  await digitarPin(page)
  await expect.poll(async () => (await fila(page))[0].status).toBe('confirmado')
  expect(srv.coletas).toHaveLength(1)
})

test('resposta perdida: o reenvio não troca o código nem apaga o que a mesa lançou', async ({ page }) => {
  const srv = criar()
  await abrir(page, srv)
  srv.perderResposta = 1
  await preencher(page)
  await page.locator('#btn-salvar').click()
  await expect.poll(() => srv.coletas.length).toBe(1)
  await expect.poll(async () => (await fila(page))[0].status).toBe('pendente')
  expect((await fila(page))[0].recusa).toBeFalsy()                   // queda de rede não é erro para a pessoa
  Object.assign(srv.coletas[0], { status: 'completo', ph: 6.9 })     // a mesa trabalhou nesse meio-tempo
  const codigo = srv.coletas[0].codigo_amostra
  expect(await page.evaluate(() => aSyncRodar())).toBe('ok')
  expect(srv.coletas).toHaveLength(1)
  expect(srv.coletas[0]).toMatchObject({ codigo_amostra: codigo, ph: 6.9 })
})

test('código repetido: a fila diz o motivo em português e dá para corrigir ali mesmo', async ({ page }) => {
  const srv = criar()
  srv.coletas.push({ uuid_cliente: 'outra', codigo_amostra: 'FRASCO-7' })
  await abrir(page, srv)
  await preencher(page, { ph: '71' })
  await page.fill('#f-codigo-amostra', 'FRASCO-7')
  await page.setInputFiles('#input-foto-camera', FOTO)
  await expect(page.locator('#foto-grid .foto-thumb')).toBeVisible()
  await page.locator('#btn-salvar').click()
  await expect(page.locator('#home-fila-sub')).toContainText('não foi aceita')
  await page.locator('#btn-ver-fila').click()
  await expect(page.locator('#fila-lista')).toContainText('O código FRASCO-7 já foi usado em outra coleta')
  const antes = srv.chamadas.length
  await page.evaluate(() => aSyncRodar())
  expect(srv.chamadas.length).toBe(antes)                            // não insiste sozinha a cada 45 s

  await page.locator('[data-fila-acao="corrigir"]').click()
  await expect(page.locator('#form-titulo')).toHaveText('Corrigir coleta')
  await expect(page.locator('#f-ph')).toHaveValue('71')
  await expect(page.locator('#foto-grid .foto-thumb')).toBeVisible()
  await page.evaluate(() => aSyncRodar({ manual: true }))            // aberta para correção: não sai pela metade
  expect(srv.coletas).toHaveLength(1)
  await page.fill('#f-ph', '7,1')
  await page.fill('#f-codigo-amostra', 'FRASCO-8')
  await page.locator('#btn-salvar').click()
  await expect(page.locator('#tela-fila')).toBeVisible()
  await expect.poll(() => srv.coletas.length).toBe(2)
  expect(srv.coletas[1]).toMatchObject({ codigo_amostra: 'FRASCO-8', ph: 7.1 })
  // nome da foto = impressão digital dela, na pasta da coleta: nunca troca um arquivo já enviado
  expect(srv.coletas[1].foto_url).toMatch(new RegExp(`/agua-fotos-campo/${srv.coletas[1].uuid_cliente}/[0-9a-f]{64}\\.(webp|jpg)$`))
})

test('corrigir coleta que já chegou: vale até o laudo; depois, a tela explica', async ({ page }) => {
  const srv = criar()
  await abrir(page, srv)
  const corrigir = async ph => {
    await page.locator('#nav-fila').click()
    await page.locator('[data-fila-acao="corrigir"]').click()
    await page.fill('#f-ph', ph)
    await page.locator('#btn-salvar').click()
  }
  srv.perderResposta = 1
  await preencher(page)
  await page.locator('#btn-salvar').click()
  await expect.poll(async () => (await fila(page))[0]?.status).toBe('pendente')
  await corrigir('6,8')
  await expect.poll(() => srv.coletas[0].ph).toBe(6.8)
  expect(srv.coletas).toHaveLength(1)
  await expect.poll(async () => (await fila(page))[0].status).toBe('confirmado')
  await page.evaluate(async () => { const r = (await aOfflineListarTodos())[0]; await aOfflineMarcar(r.uuid_cliente, 'pendente') })
  srv.coletas[0].status = 'completo'
  await corrigir('6,5')
  await expect(page.locator('#fila-lista')).toContainText('não pode mais ser corrigida pelo app')
  expect(srv.coletas[0].ph).toBe(6.8)
})

test('rascunho: sair da tela, ou fechar o app, não apaga o que foi preenchido', async ({ page }) => {
  const srv = criar()
  await abrir(page, srv)
  await preencher(page, { ph: '6,85' })
  await page.fill('#f-obs', 'Margem direita')
  await page.setInputFiles('#input-foto-camera', FOTO)
  await expect(page.locator('#foto-grid .foto-thumb')).toBeVisible()
  await page.locator('#nav-fila').click()
  await page.locator('#nav-nova').click()
  await expect(page.locator('#f-ph')).toHaveValue('6,85')

  await page.locator('#nav-home').click()
  await expect(page.locator('#nova-titulo')).toHaveText('Continuar coleta')
  await page.reload()
  await digitarPin(page)
  await page.locator('#btn-nova-coleta').click()
  await expect(page.locator('#form-aviso')).toContainText('Continuando a coleta')
  await expect(page.locator('#f-ponto')).toHaveValue('p1')
  await expect(page.locator('#f-ph')).toHaveValue('6,85')
  await expect(page.locator('#f-obs')).toHaveValue('Margem direita')
  await expect(page.locator('#foto-grid .foto-thumb')).toBeVisible()
  await page.locator('#btn-salvar').click()
  await expect(page.locator('#nova-titulo')).toHaveText('Nova coleta')   // salvou: rascunho some
  const [r] = await fila(page)
  expect(r).toMatchObject({ ph: 6.85, observacoes: 'Margem direita' })
  expect(r.foto_blob).toMatch(/^data:image/)
  await page.locator('#btn-nova-coleta').click()
  await expect(page.locator('#f-ph')).toHaveValue('')
})

test('dois toques em Salvar gravam uma coleta e gastam um código', async ({ page }) => {
  const srv = criar(); srv.rede = false
  await abrir(page, srv)
  await page.evaluate(() => aEtqAdicionarAoPool([{ codigo: 'COL-2026-0020' }, { codigo: 'COL-2026-0021' }]))
  await preencher(page)
  await page.evaluate(() => { const b = document.getElementById('btn-salvar'); b.click(); b.click(); salvarRegistro() })
  await expect(page.locator('#etiqueta-overlay')).toBeVisible()
  const lista = await fila(page)
  expect(lista.map(r => r.codigo_amostra)).toEqual(['COL-2026-0020'])
  expect(await page.evaluate(() => aEtqContarDisponiveis())).toBe(1)
})

test.describe('GPS', () => {
  test.use({ permissions: ['geolocation'], geolocation: { latitude: -9.9754, longitude: -67.8243, accuracy: 8 } })
  test('é lido ao salvar; longe do ponto, pergunta antes', async ({ page }) => {
    const srv = criar(); srv.rede = false
    await abrir(page, srv)
    await preencher(page)
    await page.locator('#btn-salvar').click()
    await expect(page.locator('#tela-home')).toBeVisible()
    expect((await fila(page))[0].lat).toBeCloseTo(-9.9754, 4)

    page.removeAllListeners('dialog')
    const perguntas = []
    page.on('dialog', d => { perguntas.push(d.message()); d.dismiss() })
    await preencher(page, { ponto: 'p2' })
    await page.locator('#btn-salvar').click()
    await expect.poll(() => perguntas.length).toBe(1)
    expect(perguntas[0]).toContain('km do ponto escolhido')
    await expect(page.locator('#tela-form')).toBeVisible()           // Cancelar deixa conferir
    expect(await fila(page)).toHaveLength(1)
    await expect(page.locator('#btn-salvar')).toBeEnabled()
    expect(await contraste(page, '#btn-ler-gps')).toBeGreaterThan(4.5)
  })
  test('coleta de outro dia não leva a posição de agora', async ({ page }) => {
    const srv = criar(); srv.rede = false
    await abrir(page, srv)
    await preencher(page)
    await page.fill('#f-data', '2026-03-02')
    await page.locator('#btn-salvar').click()
    await expect(page.locator('#tela-home')).toBeVisible()
    expect((await fila(page))[0].lat).toBeNull()
  })
})

test.describe('relógio e idioma do aparelho', () => {
  test.use({ timezoneId: 'America/Rio_Branco', locale: 'en-US' })
  test('à noite a data é a de hoje, e a vírgula vale em aparelho em inglês', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-31T19:30:00-05:00'))
    const srv = criar(); srv.rede = false
    await abrir(page, srv)
    await preencher(page, { ph: '7,45' })
    await expect(page.locator('#f-data')).toHaveValue('2026-12-31')
    await page.locator('#btn-salvar').click()
    await expect(page.locator('#tela-home')).toBeVisible()
    expect((await fila(page))[0]).toMatchObject({ data_coleta: '2026-12-31', ph: 7.45 })
    expect(await contraste(page, '#btn-ver-fila')).toBeGreaterThan(4.5)
    await page.locator('#btn-ver-fila').click()
    await expect(page.locator('#fila-lista')).toContainText('Coleta: 31/12/2026 às 19:30')
  })
})

test('texto que não é número não é gravado calado', async ({ page }) => {
  const srv = criar(); srv.rede = false
  await abrir(page, srv)
  await preencher(page, { ph: '7,4a' })
  await page.locator('#btn-salvar').click()
  await expect(page.getByText('Confira o número em "pH"')).toBeVisible()
  await expect(page.locator('#tela-form')).toBeVisible()
  expect(await fila(page)).toHaveLength(0)
})

test('sair sem internet encerra a sessão deste aparelho e o PIN segue valendo', async ({ page }) => {
  const srv = criar()
  await abrir(page, srv)
  srv.rede = false
  await page.locator('#nav-config').click()
  await page.locator('#btn-sair').click()
  await expect(page.locator('#tela-login')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('siguc-agua-session'))).toBeNull()
  await page.reload()
  await expect(page.locator('#tela-login')).toBeVisible()
  await page.getByRole('button', { name: 'Continuar com o PIN de Teste' }).click()
  await digitarPin(page)
  await preencher(page)
  await page.locator('#btn-salvar').click()
  await expect(page.locator('#tela-home')).toBeVisible()
  srv.rede = true
  await page.evaluate(() => aSyncRodar())
  await expect(page.locator('#home-sessao')).toBeVisible()           // guarda e pede para entrar, não perde
  await page.locator('#btn-entrar-de-novo').click()
  await page.fill('#login-email', 'a@b.c'); await page.fill('#login-senha', 'x')
  await page.locator('#btn-fazer-login').click()
  await expect(page.locator('#tela-home')).toBeVisible()
  await expect(page.locator('#home-sessao')).toBeHidden()
  await page.evaluate(() => aSyncRodar())
  await expect.poll(() => srv.coletas.length).toBe(1)
})

test('conta desativada: o app fecha ao conferir, com ou sem PIN guardado', async ({ page }) => {
  const srv = criar()
  await aparelho(page, srv)
  srv.usuario.ativo = false
  await page.reload()
  await expect(page.locator('#tela-bloqueio')).toBeVisible()
  for (const n of '1234') await page.locator(`#pin-keypad [data-v="${n}"]`).click()
  await expect(page.locator('#tela-login')).toBeVisible()
  await expect(page.locator('#login-erro')).toContainText('inativo')
  await expect(page.locator('#btn-usar-pin')).toBeHidden()
})

test('voltar do aparelho fecha o que está por cima e nunca perde a coleta', async ({ page }) => {
  const srv = criar(); srv.rede = false
  await abrir(page, srv)
  await preencher(page)
  await page.evaluate(() => abrirEtiquetaOverlay({ codigo_amostra: 'X' }))
  expect(await page.evaluate(() => agVoltar())).toBe(true)
  await expect(page.locator('#etiqueta-overlay')).toBeHidden()
  await expect(page.locator('#tela-form')).toBeVisible()
  expect(await page.evaluate(() => agVoltar())).toBe(true)
  await expect(page.locator('#tela-home')).toBeVisible()
  await expect(page.locator('#nova-titulo')).toHaveText('Continuar coleta')
  expect(await page.evaluate(() => agVoltar())).toBe(false)          // no Início: minimiza, não fecha tela
})

test('foto que já tinha chegado não prende o envio', async ({ page }) => {
  const srv = criar()
  await abrir(page, srv)
  await page.evaluate(async () => {
    const foto_blob = 'data:image/jpeg;base64,' + btoa('foto')
    await aSubirArquivo(db, 'agua-fotos-campo', 'u-9', aSyncBase64ParaBlob(foto_blob), 'jpg')   // a resposta deste envio se perdeu
    await aOfflineSalvar({ uuid_cliente: 'u-9', ponto_id: 'p1', data_coleta: '2026-12-10', foto_blob })
    await aSyncRodar()
  })
  await expect.poll(async () => (await fila(page))[0].status).toBe('confirmado')
  expect(srv.arquivos[0]).toBe(srv.arquivos[1])
  expect(srv.coletas[0].foto_url).toContain(srv.arquivos[0])
  expect((await fila(page))[0].codigo_amostra).toBe('COL-2026-0001')   // código do sistema volta para a etiqueta
})

test('PIN errado várias vezes: o teclado espera, fechar o app não escapa e nada se perde', async ({ page }) => {
  test.setTimeout(60000)
  await page.clock.install({ time: new Date('2026-12-26T15:00:00Z') })
  const srv = criar(); srv.rede = false
  await aparelho(page, srv)
  await page.evaluate(() => aOfflineSalvar({ uuid_cliente: 'u-1', ponto_id: 'p1', data_coleta: '2026-12-10' }))
  await page.reload()
  const erro = page.locator('#lock-erro'), tecla = n => page.locator(`#pin-keypad [data-v="${n}"]`)
  const errar = async () => { for (const n of '9999') await tecla(n).click(); await page.clock.runFor(1500) }
  await expect(page.locator('#tela-bloqueio')).toBeVisible()
  for (let i = 0; i < 4; i++) { await errar(); await expect(erro).toContainText('PIN incorreto') }
  await expect(erro).toContainText('Mais um erro')
  await errar()
  await expect(erro).toContainText('Muitas tentativas')
  await expect(tecla(1)).toBeDisabled()
  await expect(page.locator('#btn-esqueci-pin')).toBeEnabled()

  await page.reload()
  await expect(erro).toContainText(/Espere 0:5\d/)
  await expect(tecla(1)).toBeDisabled()
  await page.clock.fastForward(61000)
  await expect(tecla(1)).toBeEnabled()
  await expect(erro).toBeHidden()
  await errar()
  await expect(erro).toContainText(/Espere (1:5\d|2:00)/)                // a espera cresce
  await page.clock.fastForward(121000)
  for (const n of '1234') await tecla(n).click()
  await page.clock.runFor(2000)
  await expect(page.locator('#tela-home')).toBeVisible()
  expect(await page.evaluate(() => aOfflineGetConfig('pin_erros'))).toBeNull()
  expect(await fila(page)).toHaveLength(1)
})

test('no aplicativo Android a sessão fica guardada no aparelho, não some ao fechar', async ({ page }) => {
  await page.route(/cdn\.jsdelivr\.net|fonts\.g|api\.github\.com|supabase\.falso/, r => r.abort())
  await page.addInitScript(() => {
    window.__SIGUC_ENV = { supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' }   // o APK traz as credenciais embutidas
    window.clientes = []
    window.supabase = { createClient: (u, k, o) => {
      window.clientes.push([o.auth.storageKey, o.auth.storage === localStorage])
      return { auth: { getSession: async () => ({ data: { session: null } }) }, from: () => ({}) }
    } }
  })
  await page.goto(APP)
  await expect.poll(() => page.evaluate(() => window.clientes.at(-1))).toEqual(['siguc-agua-session', true])
})
