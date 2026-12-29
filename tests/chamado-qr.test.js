// ── Chamados de TI: QR Code (migration 469) — a página sem conta, o leitor na mesa e a folha de etiquetas ──
// Executar: npx playwright test tests/chamado-qr.test.js   (servidor estático na raiz, porta 5500)
//
// As respostas do banco vêm de tests/fixtures/chamados.json (parte "qr"), geradas pelas funções de verdade. Limites, código do adesivo e validade do
// link são testados no banco (supabase/tests/chamados/local/30_qr.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. Sem conta: pede, acompanha, responde, confirma, reabre e desiste, só pelas funções chamado_publico_*.
// 2. Falta de resposta não envia; queda da internet guarda o que foi escrito e não abre dois pedidos.
// 3. No aparelho fica só o código do link: nem nome, nem telefone, nem o texto.
// 4. Texto escrito por alguém nunca vira código na página.
// 5. Na mesa: o adesivo da TI e o do Patrimônio acham o equipamento; Esc fecha o leitor, não o formulário; a etiqueta leva o endereço certo.
// 6. Contraste, letra, toque e nada rolando de lado, no claro e no escuro, a partir de 320 px.
// CHAMADO_SAIDA=<pasta> guarda as etiquetas e as fotos da página.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
test.use({ timezoneId: 'America/Rio_Branco', permissions: ['clipboard-read', 'clipboard-write'] })
const { BASE, DADOS, ID, EQ, chamados } = require('./fixtures/chamados.js')
const textosRuins = require('./fixtures/contraste.js')
const C = require('../js/chamados.js')
const QR = DADOS.qr, ADESIVO = '000000000002'

// respostas: { nome da função: corpo | { erro, dica } | 'sem rede' | (chamada, corpo) => … }
async function pagina(page, busca, respostas = {}, { tema = 'claro', largura = 390, altura = 844 } = {}) {
  const pedidos = []
  await page.clock.setFixedTime(new Date('2026-12-28T10:00:00-05:00'))
  await page.setViewportSize({ width: largura, height: altura })
  await page.addInitScript(t => localStorage.setItem('siguc_tema', t), tema)
  const padrao = { chamado_publico_equipamento: QR.equipamento, chamado_publico_abrir: { codigo: 'TI-0011', acompanhar: QR.link }, chamado_publico_ver: QR.recebido, chamado_publico_agir: null, ...respostas }
  await page.route('**/*', async r => {
    const u = new URL(r.request().url())
    if (u.origin === new URL(BASE).origin) return r.continue()
    const nome = u.pathname === '/api/env' ? 'env' : (/\/rest\/v1\/(?:rpc\/)?(\w+)/.exec(u.pathname) || [])[1]
    if (!nome) return r.abort()
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers, body: '' })
    if (nome === 'env') return r.fulfill({ json: { supabaseUrl: 'https://banco.invalid', supabaseKey: 'publica' }, headers })
    if (nome === 'config_sistema') return r.fulfill({ json: [], headers })
    const corpo = r.request().postDataJSON()
    pedidos.push([nome, corpo])
    let x = padrao[nome]
    if (typeof x === 'function') x = x(pedidos.filter(p => p[0] === nome).length, corpo)
    if (x === 'sem rede') return r.abort()
    if (x && x.erro) return r.fulfill({ status: 400, headers, json: { code: 'P0001', message: 'chamado: ' + x.erro, hint: x.dica || null } })
    return x === null || x === undefined ? r.fulfill({ status: 204, headers, body: '' }) : r.fulfill({ json: x, headers })
  })
  await page.goto(`${BASE}/pages/chamado-qr.html${busca}`)
  await page.locator('#pr h1').waitFor()
  return pedidos
}
const marca = (page, nome, rotulo) => page.locator(`label:has([name=${nome}])`, { hasText: rotulo }).first().click()
async function preenche(page) {
  await page.fill('#cq-titulo', 'Papel preso na bandeja'); await page.fill('#cq-descricao', 'Já desliguei e liguei.')
  await marca(page, 'impede', 'Em parte'); await marca(page, 'afeta', 'Meu setor')
  await page.fill('#cq-nome', 'Zélia Visitante'); await page.fill('#cq-contato', '(68) 90000-0011'); await page.fill('#cq-local', 'Recepção')
}

test.describe('Sem conta', () => {
  test('pede ajuda, recebe o link e o aparelho guarda só o código dele', async ({ page }) => {
    const p = await pagina(page, '?e=' + ADESIVO)
    expect(p[0]).toEqual(['chamado_publico_equipamento', { p_codigo: ADESIVO }])
    await expect(page.locator('.cq-equip')).toHaveText('Impressora ou scanner · plaqueta 000788')
    await expect(page.locator('[name=categoria]:checked')).toHaveValue('impressora')   // o assunto já vem pelo tipo do aparelho
    await preenche(page)
    await page.getByRole('button', { name: 'Pedir ajuda' }).click()
    await expect(page.locator('.cq-feito')).toContainText('Pedido enviado')
    const { p_codigo, p: dados } = p.find(x => x[0] === 'chamado_publico_abrir')[1]
    expect(p_codigo).toBe(ADESIVO)
    expect(dados.id).toMatch(/^[0-9a-f-]{36}$/); delete dados.id
    expect(dados).toEqual({ categoria: 'impressora', titulo: 'Papel preso na bandeja', descricao: 'Já desliguei e liguei.', impede: 1, afeta: 1, nome: 'Zélia Visitante', contato: '(68) 90000-0011', local: 'Recepção' })
    expect(page.url()).toBe(`${BASE}/pages/chamado-qr.html?c=${QR.link}`)   // atualizar a página não abre outro
    await expect(page.locator('.cq-passo')).toHaveText('A TI recebeu. Alguém responde até hoje às 10h40.')
    const guardado = await page.evaluate(() => JSON.stringify(localStorage))
    expect(guardado).toContain(QR.link)
    expect(guardado).not.toMatch(/Zélia|90000|Papel|Recepção/)
    expect(new Set(p.map(x => x[0]))).toEqual(new Set(['chamado_publico_equipamento', 'chamado_publico_abrir', 'chamado_publico_ver']))
    // o próximo pedido no mesmo aparelho mostra o caminho de volta
    await page.goto(`${BASE}/pages/chamado-qr.html?e=${ADESIVO}`)
    await expect(page.locator('.cq-meus a')).toHaveAttribute('href', '?c=' + QR.link)
  })
  test('falta algo: não envia, diz o quê e leva até lá', async ({ page }) => {
    const p = await pagina(page, '?e=' + ADESIVO), envia = () => page.getByRole('button', { name: 'Pedir ajuda' }).click(), erro = page.locator('#pr-erro')
    await envia(); await expect(erro).toHaveText('Diga o que está acontecendo.'); await expect(page.locator('#cq-titulo')).toBeFocused()
    await preenche(page); await page.fill('#cq-nome', 'Zélia'); await envia(); await expect(erro).toHaveText('Escreva seu nome e sobrenome.')
    await page.fill('#cq-nome', 'Zélia Visitante'); await page.fill('#cq-contato', 'não tenho'); await envia(); await expect(erro).toContainText('telefone ou ramal'); await expect(page.locator('#cq-contato')).toBeFocused()
    expect(p.filter(x => x[0] === 'chamado_publico_abrir')).toHaveLength(0)
  })
  test('caiu a internet: fica tudo escrito, e tentar de novo manda o mesmo número', async ({ page }) => {
    const p = await pagina(page, '?e=' + ADESIVO, { chamado_publico_abrir: n => n === 1 ? 'sem rede' : n === 2 ? { erro: 'Chegaram muitos pedidos agora. Espere alguns minutos e tente de novo.' } : { codigo: 'TI-0011', acompanhar: QR.link } })
    await preenche(page)
    const envia = () => page.getByRole('button', { name: 'Pedir ajuda' }).click()
    await envia(); await expect(page.locator('#pr-erro')).toContainText('Sem conexão agora'); await expect(page.locator('#cq-nome')).toHaveValue('Zélia Visitante')
    await envia(); await expect(page.locator('#pr-erro')).toHaveText('Chegaram muitos pedidos agora. Espere alguns minutos e tente de novo.')
    await envia(); await expect(page.locator('.cq-feito')).toBeVisible()
    expect(new Set(p.filter(x => x[0] === 'chamado_publico_abrir').map(x => x[1].p.id)).size).toBe(1)
  })
  test('já há pedido aberto; tem conta: o login leva ao formulário com o equipamento', async ({ page }) => {
    await pagina(page, '?e=' + ADESIVO, { chamado_publico_equipamento: { ...QR.equipamento, aberto_em: '2026-12-27T09:00:00-05:00' } })
    await expect(page.locator('.cq-nota')).toContainText('Já há um pedido aberto para este equipamento, de ontem às 9h.')
    await page.getByRole('button', { name: 'Entre e peça por lá' }).click()
    await page.waitForURL(/index\.html/)
    expect(await page.evaluate(() => localStorage.getItem('siguc_redirect'))).toBe(`pages/chamados.html?abrir=1&numero=${ADESIVO}`)
  })
  test('adesivo de bem que não é da TI, de equipamento com baixa, desconhecido e página sem código', async ({ page }) => {
    await pagina(page, '?e=SEMA-000004', { chamado_publico_equipamento: { estado: 'patrimonio' } })
    await expect(page.locator('h1')).toHaveText('Este bem não é da TI')
    await page.getByRole('button', { name: 'Entrar e ver a ficha' }).click(); await page.waitForURL(/index\.html/)
    expect(await page.evaluate(() => localStorage.getItem('siguc_redirect'))).toBe('pages/patrimonio.html?bem=SEMA-000004')
    await pagina(page, '?e=SEMA-000009', { chamado_publico_equipamento: { estado: 'baixado' } }); await expect(page.locator('h1')).toHaveText('Este equipamento não está mais em uso'); await expect(page.locator('#pr')).toContainText('avise a TI'); await expect(page.locator('form')).toHaveCount(0)
    await pagina(page, '?e=x', { chamado_publico_equipamento: { estado: 'nao_achou' } }); await expect(page.locator('h1')).toHaveText('Equipamento não encontrado')
    const p = await pagina(page, ''); await expect(page.locator('#pr')).toContainText('Aponte a câmera do celular'); expect(p).toEqual([])
  })
  test('a TI perguntou: a pergunta aparece no alto e a resposta vai', async ({ page }) => {
    let agora = QR.pergunta
    const p = await pagina(page, '?c=' + QR.link, { chamado_publico_ver: () => agora, chamado_publico_agir: () => { agora = QR.recebido; return null } })
    await expect(page.locator('.cq-passo')).toHaveText('Téo perguntou: “Aparece algum número no visor?”')
    await expect(page.locator('.cq-fases .agora')).toHaveText('Em análisehoje às 9h')
    await page.getByRole('button', { name: 'Enviar' }).click(); await expect(page.locator('#pr-erro')).toHaveText('Escreva a mensagem.')
    await page.fill('#cq-texto', 'Aparece E-04.'); await page.getByRole('button', { name: 'Enviar' }).click()
    await expect(page.locator('.cq-passo')).toContainText('A TI recebeu')
    expect(p.find(x => x[0] === 'chamado_publico_agir')[1]).toEqual({ p_link: QR.link, p_acao: 'responder', p: { texto: 'Aparece E-04.', nota: null } })
  })
  test('resolvido: confirma com nota, ou conta o que falta', async ({ page }) => {
    let agora = QR.resolvido
    const p = await pagina(page, '?c=' + QR.link, { chamado_publico_ver: () => agora, chamado_publico_agir: () => { agora = QR.encerrado; return null } })
    await expect(page.locator('.cq-passo')).toHaveText('Téo avisou que resolveu. Está tudo certo?')
    await expect(page.locator('.cq-conversa')).toContainText('Rolo de papel limpo e testado com dez folhas.')
    await page.getByRole('button', { name: 'Ainda não resolveu' }).click(); await expect(page.locator('#pr-erro')).toHaveText('Conte o que ainda falta.')
    await marca(page, 'nota', '5 · Ótimo'); await page.getByRole('button', { name: 'Sim, está resolvido' }).click()
    await expect(page.locator('.cq-passo')).toHaveText('Encerrado hoje às 9h50. Você deu nota 5.')
    expect(p.find(x => x[0] === 'chamado_publico_agir')[1]).toEqual({ p_link: QR.link, p_acao: 'confirmar', p: { texto: '', nota: '5' } })
    await page.fill('#cq-texto', 'Prendeu de novo.'); await page.getByRole('button', { name: 'Reabrir o pedido' }).click()
    await expect.poll(() => p.filter(x => x[0] === 'chamado_publico_agir').pop()[1].p_acao).toBe('reabrir')
  })
  test('desistir pede dois toques; copiar o link; link vencido some do aparelho', async ({ page }) => {
    const p = await pagina(page, '?c=' + QR.link)
    await page.getByRole('button', { name: 'Copiar o link' }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${BASE}/pages/chamado-qr.html?c=${QR.link}`)
    await page.getByRole('button', { name: 'Não preciso mais' }).click()
    expect(p.filter(x => x[0] === 'chamado_publico_agir')).toHaveLength(0)
    await page.getByRole('button', { name: 'Toque de novo' }).click()
    await expect.poll(() => p.filter(x => x[0] === 'chamado_publico_agir').length).toBe(1)
    await page.evaluate(l => localStorage.setItem('siguc_ti_pedidos', JSON.stringify([{ link: l, codigo: 'TI-0011', em: '2026-11-01T12:00:00Z' }])), QR.link)
    await pagina(page, '?c=' + QR.link, { chamado_publico_ver: { estado: 'nao_achou' } })
    await expect(page.locator('h1')).toHaveText('Este link não vale mais')
    expect(await page.evaluate(() => localStorage.getItem('siguc_ti_pedidos'))).toBe('[]')
  })
  test('o chamado mudou enquanto a pessoa escrevia: mostra como ficou e diz por quê', async ({ page }) => {
    let agora = QR.pergunta
    await pagina(page, '?c=' + QR.link, { chamado_publico_ver: () => agora, chamado_publico_agir: () => { agora = QR.resolvido; return { erro: 'Isto não vale mais para este chamado.', dica: 'mudou' } } })
    await page.getByRole('button', { name: 'Não preciso mais' }).click(); await page.getByRole('button', { name: 'Toque de novo' }).click()
    await expect(page.locator('.cq-passo')).toContainText('avisou que resolveu')
    await expect(page.locator('#pr-erro')).toHaveText('Isto não vale mais para este chamado.')
  })
  test('texto com código dentro aparece como texto', async ({ page }) => {
    const mau = '<img src=x onerror="window.__MAU=1">'
    await pagina(page, '?c=' + QR.link, { chamado_publico_ver: { ...QR.pergunta, titulo: mau, parado_texto: mau, atendente: { nome: mau }, mensagens: [{ ...QR.pergunta.mensagens[0], texto: mau, autor: mau }], equipamento: { tipo: 'outro', numero: mau } } })
    await expect(page.locator('h1')).toHaveText(mau)
    await pagina(page, '?e=x', { chamado_publico_equipamento: { ...QR.equipamento, numero: mau, categorias: [{ codigo: mau, nome: mau }] } })
    await expect(page.locator('.cq-equip')).toContainText(mau)
    expect(await page.evaluate(() => window.__MAU)).toBeUndefined()
    expect(await page.locator('#pr img').count()).toBe(0)
  })
})

test.describe('Na mesa', () => {
  const comQr = { ...DADOS.ti, lista: { ...DADOS.ti.lista, chamados: [{ ...QR.mesa_respondeu }, ...DADOS.ti.lista.chamados] }, detalhes: { ...DADOS.ti.detalhes, [ID(11)]: QR.mesa_respondeu } }
  const abre = async (page, o) => { await chamados(page, o); await page.locator('.imt-linha').filter({ visible: true }).first().waitFor() }
  // o leitor devolve o que a câmera leria; quem lê a imagem é testado em tests/qr-scanner.test.js
  const leitor = (page, lido) => page.evaluate(t => { window.qrScannerAbrir = async () => t }, lido)

  test('o que o QR lido quer dizer', () => {
    expect([`https://x/pages/chamado-qr.html?e=${ADESIVO}`, 'https://x/pages/patrimonio.html?bem=SEMA-000012', ' 000788 ', 'https://outro.site/qualquer', null].map(C.chmLerCodigo)).toEqual([ADESIVO, 'SEMA-000012', '000788', '', ''])
  })
  test('pedido sem conta: quem pediu, o contato, o link para reenviar e o cuidado ao perguntar', async ({ page }) => {
    await abre(page, { dados: comQr, busca: `?item=${ID(11)}` })
    const f = page.locator('#chm-ficha')
    await expect(f).toContainText('de Zélia Visitante · DEUC · pelo QR Code, sem conta')
    await expect(f).toContainText('(68) 90000-0011')
    await expect(f.locator('.chm-conversa li').nth(1)).toContainText('Zélia Visitante')
    await expect(f.locator('.chm-conversa li.da-ti')).toHaveCount(1)
    await expect(page.locator('.imt-linha', { hasText: 'Papel preso' })).toContainText('Escreveu e espera resposta')
    await f.getByRole('button', { name: 'Copiar o link de quem pediu' }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${BASE}/pages/chamado-qr.html?c=${QR.link}`)
    await f.locator('[data-imt-acao="parar"]').click()
    await expect(f).toContainText('Zélia Visitante não tem conta e não recebe aviso: ligue para (68) 90000-0011 ou mande o link do chamado.')
  })
  test('ler o adesivo abre a ficha do equipamento, da TI ou do Patrimônio', async ({ page }) => {
    const eq = DADOS.equipamentos.equipamentos.find(e => e.id === EQ(2))
    await abre(page, { busca: '?ver=equipamentos', respostas: { chamado_equipamento_achar: { id: EQ(2), tipo: 'impressora', descricao: 'Impressora HP' } } })
    await leitor(page, `${BASE}/pages/chamado-qr.html?e=${eq.qr}`)
    await page.locator('[data-che="qr"]').click()
    await expect(page.locator('#che-ficha .imt-det-tit')).toHaveText('Impressora HP M404')
    expect((await page.evaluate(() => window.__RPC.filter(x => x[0] === 'chamado_equipamento_achar').pop()))[1]).toEqual({ p_numero: eq.qr })
    await abre(page, { busca: '?ver=equipamentos' }); await leitor(page, `${BASE}/pages/patrimonio.html?bem=SEMA-000099`)
    await page.locator('[data-che="qr"]').click()
    await expect(page.locator('body')).toContainText('Não achei este equipamento')
  })
  test('ao abrir um chamado, o adesivo preenche a plaqueta; Esc fecha o leitor e deixa o formulário', async ({ page }) => {
    await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => new MediaStream() })
    await abre(page, { quem: 'pessoa', busca: '?abrir=1' })
    await page.fill('#chm-a-titulo', 'Não imprime')
    await page.locator('#chm-a-ler').click()
    await page.locator('.qrscan-overlay.aberto').waitFor()
    await page.keyboard.press('Escape')
    await expect(page.locator('.qrscan-overlay')).not.toHaveClass(/aberto/)
    await expect(page.locator('#chm-a-titulo')).toHaveValue('Não imprime')
    await expect(page.locator('.imt-janela')).toHaveCount(1)
    await leitor(page, `${BASE}/pages/chamado-qr.html?e=788`)
    await page.locator('#chm-a-ler').click()
    await expect(page.locator('#chm-a-plaq')).toHaveValue('788')
    await expect(page.locator('#chm-a-achado')).toHaveText('É: Impressora HP M404.')
  })
  test('etiquetas: o endereço da página sem conta, o número e nada de com quem está', async ({ page }) => {
    await abre(page, { busca: `?equipamento=${EQ(1)}` })
    await page.locator('#che-ficha [data-imt-acao="etiqueta"]').click()
    await page.evaluate(() => { window.__QR = []; const q = window.qrcode; window.qrcode = (...a) => { const o = q(...a), add = o.addData; o.addData = t => { window.__QR.push(t); add.call(o, t) }; return o } })
    const baixar = async fn => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const c = await d.path(); if (process.env.CHAMADO_SAIDA) fs.copyFileSync(c, `${process.env.CHAMADO_SAIDA}/${d.suggestedFilename()}`); const { PDFParse } = require('pdf-parse'), p = new PDFParse({ data: fs.readFileSync(c) }), r = await p.getText(); await p.destroy(); return r.text.replace(/\s+/g, ' ') }
    const uma = await baixar(() => page.locator('.imt-janela [data-ok]').click())
    const eq = DADOS.equipamentos.equipamentos.find(e => e.id === EQ(1))
    expect(await page.evaluate(() => window.__QR)).toEqual([`${BASE}/pages/chamado-qr.html?e=${eq.qr}`])
    expect(uma).toContain('Nº 000451'); expect(uma).toContain('Precisa de ajuda da TI?'); expect(uma).not.toMatch(/Tiago|Sala 4/)
    // a lista da tela, com os filtros
    await page.locator('[data-che="etiquetas"]').click(); await expect(page.locator('.imt-janela')).toContainText('6 etiquetas, com os filtros da tela.')
    await page.check('[value=pequena]')
    const t = await baixar(() => page.locator('.imt-janela [data-ok]').click())
    expect((t.match(/Precisa de ajuda/g) || []).length).toBe(6)
  })
  test('adesivo do Patrimônio lido por quem não entrou leva à página sem conta', async ({ page }) => {
    await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
    await page.addInitScript({ path: require('node:path').join(__dirname, 'fixtures', 'supabase-falso.js') })
    await page.addInitScript(() => { window.__USUARIO_TESTE = null; const c = window.supabase.createClient; window.supabase.createClient = (...a) => new Proxy(c(...a), { get: (o, k) => k === 'auth' ? { ...o.auth, getSession: async () => ({ data: { session: null }, error: null }), getUser: async () => ({ data: { user: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } : o[k] }) })
    await page.goto(`${BASE}/pages/patrimonio.html?bem=SEMA-000012`)
    await page.waitForURL(/chamado-qr\.html\?e=SEMA-000012/)
    // endereço adulterado não leva a lugar nenhum além da entrada
    await page.goto(`${BASE}/pages/patrimonio.html?bem=${encodeURIComponent('//outro.site/x')}`)
    await page.waitForURL(/index\.html$/)
  })
})

test.describe('Aparência da página sem conta', () => {
  for (const tema of ['claro', 'escuro']) test(`${tema}: contraste, letra, toque e largura`, async ({ page }) => {
    test.setTimeout(90000)
    const CASOS = [['?e=' + ADESIVO, { chamado_publico_equipamento: { ...QR.equipamento, aberto_em: '2026-12-27T09:00:00-05:00' } }, 'pedir'], ['?c=' + QR.link, { chamado_publico_ver: QR.pergunta }, 'pergunta'], ['?c=' + QR.link, { chamado_publico_ver: QR.resolvido }, 'resolvido'], ['?c=' + QR.link, { chamado_publico_ver: QR.encerrado }, 'encerrado'], ['?e=SEMA-000004', { chamado_publico_equipamento: { estado: 'patrimonio' } }, 'fora']]
    for (const largura of [390, 320, 1280]) for (const [busca, r, nome] of CASOS) {
      await pagina(page, busca, r, { tema, largura })
      const caso = `${nome} ${largura}`
      if (process.env.CHAMADO_SAIDA && largura === 390) await page.screenshot({ path: `${process.env.CHAMADO_SAIDA}/qr-${nome}-${tema}.png`, fullPage: true })
      expect.soft(await textosRuins(page, '.pr *:not(:disabled)'), caso).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${caso} rola de lado`).toBeLessThanOrEqual(0)
      const baixos = await page.locator('#pr :is(.btn, input:not([type=radio]), .pr-chips label, a, textarea)').evaluateAll(l => l.filter(e => e.getClientRects().length).map(e => [e.textContent.trim().slice(0, 30) || e.id, Math.round(e.getBoundingClientRect().height)]).filter(x => x[1] < 44))
      expect.soft(baixos, `${caso}: baixo demais para o dedo`).toEqual([])
    }
  })
})
