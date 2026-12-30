// Erros dos aplicativos: js/app-erros.js (guardar e enviar) e o cartão de Saúde do Sistema (migration 411).
// O que o banco apaga e quem pode ler: supabase/tests/frota/local/20_erros_e_avisos.sql.
const { test, expect } = require('@playwright/test')
const F = require('./fixtures/frota-servidor-falso')
test.describe.configure({ timeout: 60000 })

const lista = page => page.evaluate(() => aeLer())
const resumo = async page => (await lista(page)).map(e => [e.mensagem, e.vezes]).sort()
const enviados = srv => srv.chamadas.filter(c => c[0] === 'app_erro_registrar').map(c => c[1])

test('App Frota: guarda sem sinal e antes do PIN, envia quando volta e só tira da lista o que chegou', async ({ page }) => {
  const srv = F.criar()
  await F.instalar(page, srv)
  await page.addInitScript(() => { window.FROTA_BUILD = 'v0.0.42 (app)' })
  await page.goto(`${F.BASE}/pages/frota-app.html`)
  await page.locator('#fm-pin-tela').waitFor()
  await F.rede(page, srv, false)
  await page.evaluate(() => { for (let i = 0; i < 3; i++) setTimeout(() => { null.nada }, 0); Promise.reject(new TypeError('promessa quebrada')); Promise.reject(new TypeError('Failed to fetch')); Promise.reject(new Error('timeout')) })
  await expect.poll(async () => resumo(page)).toEqual([["Cannot read properties of null (reading 'nada')", 3], ['promessa quebrada', 1]])
  await page.reload(); await F.pin(page)
  expect(await lista(page)).toHaveLength(2)
  expect(enviados(srv)).toEqual([])

  srv.recusar.app_erro_registrar = 'fora do ar'
  await F.rede(page, srv, true)
  await expect.poll(() => enviados(srv).length).toBe(1)
  expect(await lista(page)).toHaveLength(2) // não chegou: continua guardado
  delete srv.recusar.app_erro_registrar
  srv.atraso = 300
  await page.evaluate(() => { const p = aeEnviar(db), repetido = aeLer()[1]; aeRegistrar(repetido.mensagem, repetido.onde); aeRegistrar('entrou no meio', 'x.js:1'); return p })
  srv.atraso = 0
  const ficou = await resumo(page)
  expect(ficou).toHaveLength(2); expect(ficou).toContainEqual(['entrou no meio', 1]); expect(ficou.every(e => e[1] === 1)).toBe(true) // só a repetição de agora
  const e = enviados(srv).at(-1)
  expect(e).toMatchObject({ p_app: 'frota', p_sistema: expect.stringMatching(/Chrome \d+$/) })
  expect(e.p_aparelho).toMatch(/^[0-9a-f-]{36}$/)
  expect(e.p_erros.map(x => x.versao)).toEqual(['0.0.42', '0.0.42'])
  expect(JSON.stringify(e)).not.toMatch(/exemplo|Silva|00000000-0000-4000-8000-000000000001/) // nem quem é a pessoa
})

test('arquivo do app que não carrega e celular sem espaço viram erro guardado, sem travar a tela', async ({ page }) => {
  const srv = F.criar()
  await F.instalar(page, srv)
  await page.route('**/js/qrcode-generator.js', r => r.fulfill({ status: 404, body: '' }))
  await page.route('**/js/grafico-inexistente.js', r => r.abort())
  srv.recusar.app_erro_registrar = 'x'
  await F.entrar(page)
  expect(await lista(page)).toMatchObject([{ mensagem: 'Arquivo do app não carregou', onde: 'qrcode-generator.js', versao: 'navegador' }])
  await page.evaluate(() => { for (let i = 0; i < 40; i++) aeRegistrar('erro ' + String.fromCharCode(65 + i), 'x.js:1') })
  expect(await lista(page)).toHaveLength(20)
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('cheio') }; aeRegistrar('x'); })
  await expect(page.locator('.fin-heroi')).toBeVisible()
})

const ERROS = [
  { app: 'frota', assinatura: 'a1', mensagem: "Cannot read properties of null (reading 'nome')", vezes: 7, aparelhos: 2, ultima_em: '2026-12-26T13:00:00Z', resolvido: false, onde: 'frota-motorista.js:120', pilha: 'TypeError\n at x <img src=x onerror=alert(1)>', versoes: ['0.0.42'], sistemas: ['Android 14 · Chrome 131'] },
  { app: 'frota', assinatura: 'b2', mensagem: 'A versão 0.0.40 não abriu e foi desfeita', vezes: 1, aparelhos: 1, ultima_em: '2026-12-20T13:00:00Z', resolvido: true, onde: 'frota-atualiza.js', pilha: null, versoes: ['0.0.39'], sistemas: ['Android 12'] }]

async function saude(page, tema, resposta) {
  await page.addInitScript(t => localStorage.setItem('siguc_tema', t), tema)
  await page.addInitScript({ path: 'tests/fixtures/supabase-falso.js' })
  await page.addInitScript(r => {
    const cria = window.supabase.createClient
    window.__erros = r; window.__resolvidos = []
    window.supabase.createClient = (...a) => { const c = cria(...a); return new Proxy(c, { get: (o, k) => k !== 'rpc' ? o[k] : (f, p) => {
      if (f === 'app_erros_resumo') return Promise.resolve(window.__erros ? { data: window.__erros, error: null } : { data: null, error: { message: 'Sem permissão' } })
      if (f === 'focos_satelites_situacao') return Promise.resolve(window.__satelites ? { data: window.__satelites, error: null } : { data: null, error: { message: 'Sem permissão' } })
      if (f === 'app_erros_resolver') { window.__resolvidos.push(p); window.__erros.find(e => e.assinatura === p.p_assinatura).resolvido = true; return Promise.resolve({ data: null, error: null }) }
      return o.rpc(f, p)
    } }) }
  }, resposta)
  await page.route(u => !u.href.startsWith(F.BASE), r => r.abort())
  await page.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'healthy', checks: { database: { status: 'healthy', latency: 5 }, auth: { status: 'healthy', latency: 5 } }, features: [{}] }) }))
  await page.goto(`${F.BASE}/pages/saude-sistema.html`)
  await expect(page.locator('#saude-essenciais .saude-linha').first()).toBeVisible()
}

for (const [tema, largura] of [['claro', 1280], ['escuro', 390]]) test(`Saúde do Sistema (${tema}, ${largura} px): lista, detalhe e resolvido`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 900 })
  await saude(page, tema, ERROS)
  const card = page.locator('#saude-erros-card')
  await expect(card.locator('.saude-erro').first()).toContainText("Cannot read properties of null (reading 'nome')")
  await expect(card.locator('.saude-erro').first()).toContainText('Frota 0.0.42 · 7 vezes em 2 celulares · última em')
  await expect(card.locator('.saude-erro:visible')).toHaveCount(1)
  await card.getByText('Detalhes técnicos').first().click()
  await expect(card.locator('pre').first()).toContainText('frota-motorista.js:120')
  await expect(card.locator('pre img')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  if (process.env.FOTOS) await card.screenshot({ path: `${process.env.FOTOS}/erros-${tema}.png` })
  await card.getByRole('button', { name: 'Marcar como resolvido' }).click()
  await expect(card).toContainText('Nenhum erro em aberto.')
  await expect(card).toContainText('2 resolvidos')
  expect(await page.evaluate(() => window.__resolvidos)).toEqual([{ p_app: 'frota', p_assinatura: 'a1' }])
})

test('quem não administra o sistema não vê o cartão', async ({ page }) => {
  await saude(page, 'claro', null)
  await expect(page.locator('#saude-erros-card')).toBeHidden()
})

// Satélites dos focos de calor (migrations 471 e 475)
for (const [tema, largura] of [['claro', 1280], ['escuro', 390]]) test(`Saúde do Sistema (${tema}, ${largura} px): satélite em dia, parado e aposentado`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 900 })
  await page.addInitScript(() => { window.__satelites = [
    { nome: 'NOAA-20', encerrado_em: null, nota: null, ultimo_dia: '2026-12-29', coletado_em: '2026-12-29T14:15:00Z', erro: null, parado: false },
    { nome: 'Aqua', encerrado_em: null, nota: 'A NASA prevê o fim dele para setembro de 2027.', ultimo_dia: '2026-12-20', coletado_em: '2026-12-20T14:15:00Z', erro: 'HTTP 500 <b>', parado: true },
    { nome: 'Terra', encerrado_em: '2026-12-01', nota: 'Encerrado pela NASA. O Aqua, do mesmo sensor, continua.', ultimo_dia: '2026-12-01', coletado_em: null, erro: null, parado: false },
    { nome: 'Suomi NPP', encerrado_em: '2026-11-02', nota: 'Aposentado pela NOAA. O NOAA-20 entrou no lugar dele.', ultimo_dia: '2026-11-02', coletado_em: null, erro: null, parado: false }] })
  await saude(page, tema, null)
  const l = page.locator('#saude-satelites .saude-linha')
  await expect(l).toHaveCount(4)
  await expect(l.nth(0)).toContainText('Dados da NASA até 29/12/2026')
  await expect(l.nth(0)).toContainText('Em dia')
  await expect(l.nth(1)).toContainText('HTTP 500 <b>. A NASA prevê o fim dele para setembro de 2027.')
  await expect(l.nth(1).locator('.saude-pill')).toHaveText('Parado')
  await expect(l.nth(2)).toContainText('Último dia: 01/12/2026. Encerrado pela NASA. O Aqua')     // o Terra parado não se esconde atrás do Aqua
  await expect(l.nth(2).locator('.saude-pill')).toHaveText('Aposentado')
  await expect(l.nth(3)).toContainText('Último dia: 02/11/2026. Aposentado pela NOAA.')
  await expect(l.nth(3).locator('.saude-pill')).toHaveText('Aposentado')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  if (process.env.FOTOS) await page.locator('#saude-satelites-card').screenshot({ path: `${process.env.FOTOS}/satelites-${tema}.png` })
})

test('sem acesso ou sem resposta, o cartão dos satélites não aparece', async ({ page }) => {
  await saude(page, 'claro', null)
  await expect(page.locator('#saude-satelites-card')).toBeHidden()
})
