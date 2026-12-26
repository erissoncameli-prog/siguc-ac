// App de campo da Água: nada do que a pessoa coleta pode se perder ou sair trocado.
// npx playwright test tests/agua-campo.test.js --config scripts/visual/pw.config.js  (servidor: python3 -m http.server 5500)
const { test, expect } = require('@playwright/test')
const path = require('path')
const { criar, instalar, UID, PONTOS } = require('./fixtures/agua-servidor-falso.js')
const { etapa, preencherCampo, salvar, responder } = require('./fixtures/agua-app-passos.js')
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
  await preencherCampo(page, 'f-ponto', ponto)
  await preencherCampo(page, 'f-ph', ph)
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

test('abre na hora sem sinal, mesmo com o servidor de contas sem responder', async ({ page }) => {
  const srv = criar()
  await aparelho(page, srv)
  srv.rede = false; srv.sessaoTrava = true
  await page.reload()
  await digitarPin(page)
  await preencher(page)
  await salvar(page)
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
  await salvar(page)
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
  await preencherCampo(page, 'f-codigo-amostra', 'FRASCO-7')
  await etapa(page, 'amostra')
  await page.setInputFiles('#input-foto-camera', FOTO)
  await expect(page.locator('#foto-grid .foto-thumb')).toBeVisible()
  await salvar(page)
  await expect(page.locator('#home-fila-card')).toContainText('1 coleta precisa de você')
  await page.locator('#btn-ver-fila').click()
  await expect(page.locator('#fila-lista')).toContainText('O código FRASCO-7 já foi usado em outra coleta')
  const antes = srv.chamadas.length
  await page.evaluate(() => aSyncRodar())
  expect(srv.chamadas.length).toBe(antes)                            // não insiste sozinha a cada 45 s

  await page.locator('[data-fila-acao="corrigir"]').click()
  await expect(page.locator('#form-titulo')).toHaveText('Corrigir coleta')
  await expect(page.locator('#f-codigo-amostra')).toBeVisible()      // abre onde se resolve
  await expect(page.locator('#f-ph')).toHaveValue('71')
  await expect(page.locator('#foto-grid .foto-thumb')).toBeVisible()
  await page.evaluate(() => aSyncRodar({ manual: true }))            // aberta para correção: não sai pela metade
  expect(srv.coletas).toHaveLength(1)
  await preencherCampo(page, 'f-ph', '7,1')
  await preencherCampo(page, 'f-codigo-amostra', 'FRASCO-8')
  await salvar(page)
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
    await preencherCampo(page, 'f-ph', ph)
    await salvar(page)
  }
  srv.perderResposta = 1
  await preencher(page)
  await salvar(page)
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
  await preencherCampo(page, 'f-obs', 'Margem direita')
  await etapa(page, 'amostra')
  await page.setInputFiles('#input-foto-camera', FOTO)
  await expect(page.locator('#foto-grid .foto-thumb')).toBeVisible()
  await page.locator('#btn-back-form').click()
  await expect(page.locator('#nova-titulo')).toHaveText('Continuar coleta')
  await page.reload()
  await digitarPin(page)
  await page.locator('#btn-nova-coleta').click()
  await expect(page.locator('#form-aviso')).toContainText('Continuando a coleta')
  await expect(page.locator('#f-ponto')).toHaveValue('p1')
  await expect(page.locator('#f-ph')).toHaveValue('6,85')
  await expect(page.locator('#f-obs')).toHaveValue('Margem direita')
  await expect(page.locator('#foto-grid .foto-thumb')).toHaveCount(1)
  await expect(page.locator('#foto-grid')).toBeVisible()             // volta na etapa em que parou
  await salvar(page)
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
  await etapa(page, 'conferir')
  await page.evaluate(() => { const b = document.getElementById('btn-salvar'); b.click(); b.click(); salvarRegistro() })
  await expect(page.locator('.ag-folha')).toHaveCount(1)
  await page.evaluate(() => { const b = document.querySelector('[data-a="pular"]'); b.click(); b.click() })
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
    await salvar(page)
    await expect(page.locator('#tela-home')).toBeVisible()
    expect((await fila(page))[0].lat).toBeCloseTo(-9.9754, 4)

    await preencher(page, { ponto: 'p2' })
    await salvar(page)
    await expect(page.locator('.ag-folha')).toContainText('km do ponto escolhido')
    await responder(page, 'Conferir')
    await expect(page.locator('#tela-form')).toBeVisible()           // Cancelar deixa conferir
    expect(await fila(page)).toHaveLength(1)
    await expect(page.locator('#btn-salvar')).toBeEnabled()
    await etapa(page, 'local')
    expect(await contraste(page, '#btn-ler-gps')).toBeGreaterThan(4.5)
  })
  test('coleta de outro dia não leva a posição de agora', async ({ page }) => {
    const srv = criar(); srv.rede = false
    await abrir(page, srv)
    await preencher(page)
    await preencherCampo(page, 'f-data', '2026-03-02')
    await salvar(page)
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
    await salvar(page)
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
  await page.locator('#btn-et-seguir').click()
  await expect(page.locator('#f-ph')).toBeFocused()                  // não passa calado para a etapa seguinte
  await etapa(page, 'conferir')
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
  await responder(page, 'Sair')
  await expect(page.locator('#tela-login')).toBeVisible()
  expect(await page.evaluate(() => [localStorage.getItem('siguc-agua-session'), window.__saidas])).toEqual([null, ['local']])
  await page.reload()
  await expect(page.locator('#tela-login')).toBeVisible()
  await page.getByRole('button', { name: 'Continuar com o PIN de Teste' }).click()
  await digitarPin(page)
  await preencher(page)
  await salvar(page)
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

test('conta desativada: o app fecha ao conferir, com ou sem PIN guardado, e encerra todas as sessões', async ({ page }) => {
  const srv = criar()
  await aparelho(page, srv)
  srv.usuario.ativo = false
  await page.reload()
  await expect(page.locator('#tela-bloqueio')).toBeVisible()
  for (const n of '1234') await page.locator(`#pin-keypad [data-v="${n}"]`).click()
  await expect(page.locator('#tela-login')).toBeVisible()
  await expect(page.locator('#login-erro')).toContainText('inativo')
  await expect(page.locator('#btn-usar-pin')).toBeHidden()
  expect(await page.evaluate(() => window.__saidas)).toEqual(['global'])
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
  await expect(page.locator('#f-ponto')).toBeVisible()               // uma etapa por vez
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

test.describe('tela Campanha', () => {
  test.use({ permissions: ['geolocation'], geolocation: { latitude: -9.97575, longitude: -67.8243, accuracy: 8 } })
  test('diz quantos faltam e o ponto mais perto; a posição não sai do aparelho', async ({ page }) => {
    const srv = criar()
    srv.pontos = [...PONTOS, { ...PONTOS[1], id: 'p3', nome: 'Rio Teste, Barra' }]
    await aparelho(page, srv)
    const hoje = await page.evaluate(() => aDiaLocal()), camp = await page.evaluate(d => aCampanhaDaData(d), hoje)
    srv.deOutros = [{ ponto_id: 'p2', data_coleta: hoje, hora_coleta: '07:40:00', agua_campanhas: camp }]   // outra pessoa coletou
    await page.reload()
    await digitarPin(page)
    await expect(page.locator('#cp-feitos')).toHaveText('1 de 3 pontos coletados')
    await expect(page.locator('#cp-pontos')).toContainText('coletado hoje, 07:40')
    await expect(page.locator('#nova-titulo')).toHaveText('Nova coleta')            // sem pedir, o app não lê a posição
    await page.locator('#btn-perto').click()
    await expect(page.locator('#nova-titulo')).toHaveText('Coletar em Rio Teste, Ponte Nova')
    await expect(page.locator('#nova-sub')).toHaveText('Você está a 39 m do ponto')
    const guardado = await page.evaluate(async () => JSON.stringify([{ ...localStorage }, ...await Promise.all(['coletadas', 'dados_em', 'coletor'].map(aOfflineGetConfig))]))
    expect(guardado).not.toContain('9.97575')
    expect(JSON.stringify(srv.chamadas)).not.toContain('9.97575')

    await page.locator('#btn-nova-coleta').click()
    await expect(page.locator('#f-ponto')).toHaveValue('p1')
    await expect(page.locator('#f-gps-divergencia')).toContainText('a 39 m do ponto')
    await page.locator('#btn-back-form').click()
    await expect(page.locator('#nova-titulo')).toHaveText('Coletar em Rio Teste, Ponte Nova')   // só abriu: não vira rascunho

    await preencher(page)
    await salvar(page)
    await expect(page.locator('#cp-feitos')).toHaveText('2 de 3 pontos coletados')  // vale na hora
  })
})

test('tocar em outro ponto com uma coleta no meio não apaga a primeira', async ({ page }) => {
  const srv = criar(); srv.rede = false
  await abrir(page, srv)
  await preencher(page)
  await page.locator('#btn-back-form').click()
  await page.locator('#cp-pontos [data-ponto="p2"]').click()
  await expect(page.locator('.ag-folha')).toContainText('Há uma coleta começada')
  await responder(page, 'Continuar a coleta')
  await expect(page.locator('#f-ph')).toHaveValue('7,1')
  await expect(page.locator('#f-ponto')).toHaveValue('p1')
  await expect(page.locator('#f-ph')).toBeVisible()                  // na etapa em que parou
})

test('faltou foto, medição e GPS: pergunta o motivo em um toque, manda junto e nunca trava', async ({ page }) => {
  const srv = criar()
  await abrir(page, srv)
  await preencher(page)
  await etapa(page, 'conferir')
  await expect(page.locator('#et-resumo')).toContainText('Falta medir temperatura do ar, temperatura da água, oxigênio dissolvido, turbidez e condutividade')
  await expect(page.locator('#et-resumo')).toContainText('Sem localização: localização desligada no aparelho')
  await page.locator('#btn-salvar').click()
  await page.locator('.ag-folha').getByRole('button', { name: 'Fechar' }).click()
  await expect(page.locator('#btn-salvar')).toBeEnabled()            // fechar volta para conferir
  await salvar(page, ['Chuva', 'Sonda com problema'])
  await expect.poll(() => srv.coletas.length).toBe(1)
  expect(srv.coletas[0].faltas_motivos).toEqual({ foto: 'chuva', medicao: 'sonda_defeito', gps: 'desligado' })

  // Só falta a foto: o toque no motivo já salva. Sem dizer o motivo também vai.
  const medir = async () => { for (const id of ['f-temp-ar', 'f-temp-amostra', 'f-od', 'f-turbidez', 'f-condutividade']) await preencherCampo(page, id, '5') }
  await preencher(page, { ponto: 'p2' }); await medir()
  await salvar(page, ['Outro motivo'])
  await expect.poll(() => srv.coletas.length).toBe(2)
  expect(srv.coletas[1].faltas_motivos).toEqual({ foto: 'outro', gps: 'desligado' })
  await preencher(page); await medir()
  await salvar(page)
  await expect.poll(() => srv.coletas.length).toBe(3)
  expect(srv.coletas[2].faltas_motivos).toEqual({ gps: 'desligado' })
})

for (const [w, h] of [[320, 568], [390, 844]]) {
  test(`a ${w} px nada rola de lado, a letra tem 14 px ou mais e o toque 44 px ou mais`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    const srv = criar(); srv.equipamentos = [{ id: 'e1', nome: 'Sonda de nome bem comprido, modelo HI9829', status: 'ativo' }]
    srv.recusar = { code: 'P0001', message: 'agua: O código X já foi usado em outra coleta. Toque em Corrigir e confira o código do frasco.' }
    await abrir(page, srv)
    const medir = tela => page.evaluate(tela => {
      const ruins = [], raiz = document.querySelector(tela), visivel = e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0
      for (const e of raiz.querySelectorAll('*')) {
        if (!visivel(e) || e.closest('svg, #home-guia-slot, option')) continue
        if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14 && !e.matches('.guia-ajuda-btn, .pill-badge')) ruins.push('letra ' + e.className + ' ' + e.textContent.trim().slice(0, 30))
        const r = e.getBoundingClientRect()
        if (e.matches('button, select, input:not([type=file]), textarea') && !e.matches('.guia-ajuda-btn') && r.height < 44) ruins.push(`toque ${Math.round(r.height)} ${e.id || e.className}`)
        if (r.right > innerWidth + 1) ruins.push('largura ' + (e.id || e.className))
      }
      return [...new Set(ruins)].concat(document.documentElement.scrollWidth > innerWidth ? ['a página rola de lado'] : [])
    }, tela)
    expect(await medir('#tela-home')).toEqual([])
    await preencher(page)
    for (const e of ['local', 'medir', 'amostra', 'conferir']) { await etapa(page, e); expect(await medir('#tela-form'), e).toEqual([]) }
    await page.locator('#btn-salvar').click()
    expect(await medir('.ag-folha')).toEqual([])
    await page.locator('[data-a="pular"]').click()
    await expect(page.locator('#home-fila-card')).toContainText('precisa de você')
    expect(await medir('#tela-home')).toEqual([])
    for (const t of ['fila', 'config', 'historico']) { await page.locator(`#nav-${t}`).click(); await expect(page.locator(`#tela-${t}`)).toBeVisible(); expect(await medir(`#tela-${t}`), t).toEqual([]) }
    await page.locator('#nav-fila').click()
    await expect(page.locator('#fila-lista')).toContainText('Confira o código do frasco')
    for (const sel of ['.fl-motivo', '.fl-estado', '.fl-info', '#nav-config']) expect(await contraste(page, sel), sel).toBeGreaterThan(4.5)
    await page.getByRole('button', { name: 'Trocar código' }).click()
    await expect(page.locator('#f-codigo-amostra')).toBeVisible()
  })
}
