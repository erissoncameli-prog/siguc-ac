// ── Painel do Gestor: só avisos do DEUC (migration 391) ──
// Executar: npx playwright test tests/painel-gestor-avisos.test.js   (servidor estático na raiz, porta 5500)
// Alerta de ninho (DEBIO), frota, cota de rio, LGPD e credenciamento não aparecem no Painel. O filtro é feito no SERVIDOR: no cliente,
// os alertas de quelônios ocupariam o limite de 200 linhas e esconderiam os avisos do DEUC.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const textosRuins = require('./fixtures/contraste.js')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

test('avisos de outros departamentos ficam fora e não escondem os do DEUC', async ({ page }) => {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'filtro-or.js') })
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro')
    const aviso = (id, tipo, titulo, mais = {}) => ({ id, tipo, titulo, ...mais, mensagem: titulo, status: 'enviada', criado_em: '2026-11-13T12:00:00Z' })
    // 250 alertas de ninho mais recentes que o único aviso do DEUC
    const base = [...Array.from({ length: 250 }, (_, i) => aviso('q' + i, 'alerta_quelonios', 'Predação no ninho ' + i)),
      aviso('f1', 'frota', 'Viagem solicitada'), aviso('b1', 'biomonitor', 'Cautela pendente'), aviso('h1', 'hidro', 'Cota de alerta'),
      aviso('l1', 'sistema', 'Revisão anual LGPD', { meta: { modulo: 'lgpd' } }), aviso('k1', 'sistema', 'Credenciamento vence: Brigadas', { meta: { subtipo: 'credenciamento_vencimento' } }),
      aviso('s1', 'sistema', 'Pedido de acesso', { remetente_id: 'u3', meta: { modulo: 'socio' } }), aviso('n1', 'tipo_futuro', 'Outro setor'),
      aviso('c1', 'car', 'CAR novo na UC'), aviso('i1', 'sistema', 'Prazo do IMAC', { meta: { modulo: 'imac' } }),
      aviso('p1', 'sistema', 'Nova pesquisa', { meta: { pesquisa_id: 'x' } }), aviso('m1', 'sistema', 'Escrito à mão', { remetente_id: 'u2' })]
    const consulta = () => {
      let d = base.slice()
      const q = {
        or(f) { d = d.filter(window.filtroOr(f)); return q },
        limit(n) { d = d.slice(0, n); return q },
        then: (ok, er) => Promise.resolve({ data: d, error: null }).then(ok, er),
      }
      for (const k of ['select', 'order', 'eq', 'neq', 'not']) q[k] = () => q
      return q
    }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), {
      get: (t, k) => k === 'from' ? nome => nome === 'notificacoes' ? consulta() : t.from(nome) : t[k],
    })
  })
  await page.goto(`${BASE}/pages/painel-gestor.html?visao=avisos`)
  const cards = page.locator('#avi .imt-linha')
  await expect(cards).toHaveCount(4)
  for (const t of ['CAR novo na UC', 'Prazo do IMAC', 'Nova pesquisa', 'Escrito à mão']) await expect(cards.filter({ hasText: t })).toHaveCount(1)
  await expect(page.locator('#pg-n-avisos')).toHaveText('4')

  // sem ?visao= o Painel abre nas Demandas ao IMAC, com o número de avisos à vista
  await page.goto(`${BASE}/pages/painel-gestor.html`)
  await expect(page.locator('.imt-modo.on')).toContainText('Demandas ao IMAC')
  await expect(page.locator('#imd-raiz')).toBeVisible()
  await expect(page.locator('#pg-avisos')).toBeHidden()
  await expect(page.locator('#pg-n-avisos')).toHaveText('4')
  await page.locator('.imt-modo[data-modo="avisos"]').click()
  await expect(cards).toHaveCount(4)
  await expect(page).toHaveURL(/visao=avisos/)
})

// ── A tela dos avisos (js/avisos-tela.js sobre js/lista-detalhe.js) ──
const H = 36e5, EU = '00000000-0000-4000-8000-000000000001'
const em = h => new Date(Date.now() + h * H).toISOString()
const A = (id, x) => ({ id, tipo: 'ocorrencia', titulo: 'Aviso ' + id, mensagem: 'Texto do aviso ' + id, status: 'enviada', criado_em: em(-50), sla_prazo: null, uc_id: null, uc: null, destinatario: null, remetente: null, escalado_para_usr: null, projeto: null, meta: {}, ...x })
const AVISOS = [
  A('a1', { status: 'em_analise', sla_prazo: em(-73), sla_horas: 48, uc_id: 'u1', uc: { id: 'u1', nome: 'Parque de Teste' } }),
  A('a2', { criado_em: em(-0.01), destinatario_id: EU, titulo: '<img src=x onerror="window.__invadiu=1"> Fogo' }),
  A('a3', { status: 'visualizada', sla_prazo: em(3.5), sla_horas: 48 }),
  A('a4', { tipo: 'car', uc_id: 'u1', uc: { id: 'u1', nome: 'Parque de Teste' }, criado_em: em(-90), meta: { cars: [{ cod: 'AC-1200500-X', municipio: 'Xapuri', tipo: 'IRU', area_na_uc_ha: 12.5, pct_imovel_na_uc: 100, classe: 'alta', relacao: 'mesmo_desenho', motivo: 'Mesmo desenho do CAR cancelado' }], cancelados: [{ cod: 'AC-1200500-Y' }] } }),
  A('a5', { status: 'encaminhada', escalado_para_usr: { nome_completo: 'Pessoa Dois' } }),
  A('a6', { status: 'resolvida', resolvido_em: em(-30) }),
  A('a7', { status: 'resolvida', resolvido_em: em(-24 * 45), criado_em: em(-24 * 50) }),
]
async function abrir(page, { largura = 1366, altura = 860, tema = 'claro', avisos = AVISOS, erro = null } = {}) {
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.addInitScript(([avisos, tema, erro]) => {
    localStorage.setItem('siguc_tema', tema)
    window.__rpc = []; window.__novo = []
    const tab = { notificacoes: avisos, notificacoes_historico: [{ status_novo: 'visualizada', criado_em: '2026-12-01T12:00:00Z', usuario: { nome_completo: 'Pessoa Dois' } }],
      usuarios: [{ id: '00000000-0000-4000-8000-000000000001', nome_completo: 'Pessoa de Teste', perfil: 'gestor', ativo: true }, { id: 'p2', nome_completo: 'Pessoa Dois' }], unidades_conservacao: [{ id: 'u1', nome: 'Parque de Teste' }] }
    const cadeia = (nome, d) => { const p = new Proxy(function () {}, { get(_, k) {
      if (k === 'then') return (ok, er) => Promise.resolve({ data: JSON.parse(JSON.stringify(d)), error: null }).then(ok, er)
      if (k === 'single' || k === 'maybeSingle') return () => Promise.resolve({ data: d[0] || null, error: null })
      if (k === 'insert') return v => { window.__novo.push(v); return Promise.resolve({ error: null }) }
      return () => p } }); return p }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), { get: (t, k) => k === 'from' ? n => tab[n] ? cadeia(n, tab[n]) : t.from(n) : k === 'rpc' ? (fn, args) => {
      if (!/notificacao/.test(fn)) return t.rpc(fn, args)
      window.__rpc.push([fn, args])
      if (erro) return Promise.resolve({ data: null, error: { message: erro } })
      const n = avisos.find(x => x.id === args.p_notificacao_id)
      if (args.p_novo_status) n.status = args.p_novo_status
      return Promise.resolve({ data: null, error: null })
    } : t[k] })
  }, [avisos, tema, erro])
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await page.goto(`${BASE}/pages/painel-gestor.html?visao=avisos`)
  await expect(page.locator('#avi')).toBeVisible({ timeout: 20_000 })
  return erros
}
const linha = (page, id) => page.locator(`#avi .imt-linha[data-id="${id}"]`)
const rpcs = page => page.evaluate(() => window.__rpc)

test('avisos: agrupados pelo que falta fazer, vencido primeiro, e cada filtro com a contagem certa', async ({ page }) => {
  const erros = await abrir(page)
  expect(await page.locator('#avi .imt-grupo').evaluateAll(l => l.map(g => [g.dataset.grupo, g.querySelectorAll('.imt-linha').length]))).toEqual([['vencido', 1], ['decidir', 3], ['analise', 0], ['passado', 1], ['resolvido', 1]].filter(x => x[1]))
  await expect(linha(page, 'a1')).toContainText('Venceu há 3 dias')
  await expect(linha(page, 'a1')).toContainText('Em análise')
  await expect(page.locator('#avi .imt-grupo[data-grupo="decidir"] .imt-linha').first()).toHaveAttribute('data-id', 'a3')      // o prazo mais perto vem antes
  await expect(linha(page, 'a3')).toContainText('Vence em 3 h')
  for (const o of await page.locator('#avi-filtros [data-imt-op]').evaluateAll(l => l.map(b => ({ k: b.dataset.k, n: +b.querySelector('.imt-n').textContent })))) {
    await page.locator(`#avi-filtros [data-k="${o.k}"]`).click()
    await expect(page.locator('#avi .imt-linha'), o.k).toHaveCount(o.n)
    await page.locator(`#avi-filtros [data-k="${o.k}"]`).click()
  }
  for (const m of ['meus', 'hoje', 'critico']) {
    const c = page.locator(`[data-imt-marca="${m}"]`), n = +(await page.locator('.imt-marca', { has: c }).locator('.imt-n').textContent())
    expect(n, m).toBe(1)
    await c.check(); await expect(page.locator('#avi .imt-linha')).toHaveCount(n); await c.uncheck()
  }
  await page.getByRole('button', { name: /resolvidos há mais de 30 dias \(1\)/ }).click()
  await expect(linha(page, 'a7')).toBeVisible()
  expect(await page.evaluate(() => window.__invadiu)).toBeUndefined()
  expect(erros).toEqual([])
})

test('avisos: só conta como visto o que a pessoa abriu', async ({ page }) => {
  await abrir(page, { avisos: AVISOS.filter(a => a.id === 'a2' || a.id === 'a4') })
  await expect(page.locator('#avi-ficha .imt-det-tit')).toContainText('Fogo')          // a tela abriu o primeiro sozinha
  await page.waitForTimeout(300)
  expect(await rpcs(page)).toEqual([])
  await linha(page, 'a4').locator('.imt-abre').click()
  await expect(linha(page, 'a4')).toContainText('Já visto')
  expect(await rpcs(page)).toEqual([['avancar_notificacao', { p_notificacao_id: 'a4', p_novo_status: 'visualizada', p_observacao: null }]])
  // o aviso de CAR novo leva a análise pronta e o caminho para o relatório
  const f = page.locator('#avi-ficha')
  await expect(f.locator('.avi-cars')).toContainText('Chance alta · Mesmo desenho de outro CAR')
  await expect(f).toContainText('1 CAR desta UC foi cancelado no mesmo período')
  await expect(f.getByRole('link', { name: /relatório CAR na UC/ })).toHaveAttribute('href', 'relatorios.html?uc=u1&novos=1#car')
})

test('avisos: um botão principal por vez, e cada ação chama a função certa do banco', async ({ page }) => {
  await abrir(page)
  const f = page.locator('#avi-ficha'), ouro = f.locator('.imt-btn-ouro')
  await linha(page, 'a3').locator('.imt-abre').click()
  await expect(ouro).toHaveText('Começar a análise')
  await ouro.click()
  await expect(ouro).toHaveText('Resolver')
  await ouro.click()
  await page.fill('#avi-obs', 'Equipe foi ao local')
  await expect(page.locator('.imt-btn-ouro')).toHaveCount(1)
  await linha(page, 'a5').locator('.imt-abre').click()                                  // com texto digitado, pergunta antes
  await page.locator('.jan-dialogo').getByRole('button', { name: 'Continuar digitando' }).click()
  await f.locator('[data-ok]').click()
  await expect(f.locator('.imt-det-sit')).toContainText('Resolvido em')
  await expect(ouro).toHaveCount(0)
  // passar para outra pessoa: exige a pessoa
  await linha(page, 'a2').locator('.imt-abre').click()
  await f.getByRole('button', { name: 'Passar para outra pessoa' }).click()
  await expect(page.locator('#avi-quem option')).toHaveCount(2)                          // sem a própria pessoa
  await f.locator('[data-ok]').click()
  await expect(page.locator('#avi-quem')).toBeFocused()
  await page.selectOption('#avi-quem', 'p2')
  await f.locator('[data-ok]').click()
  await expect(f.locator('.imt-form')).toHaveCount(0)
  await linha(page, 'a1').locator('.imt-abre').click()
  await f.getByRole('button', { name: 'Criar projeto no mapa' }).click()
  await expect(page.locator('#avi-ptit')).toHaveValue('Verificação: Aviso a1')
  await f.locator('[data-ok]').click()
  await expect(f.locator('.imt-form')).toHaveCount(0)
  expect((await rpcs(page)).filter(r => r[1].p_novo_status !== 'visualizada')).toEqual([
    ['avancar_notificacao', { p_notificacao_id: 'a3', p_novo_status: 'em_analise', p_observacao: null }],
    ['avancar_notificacao', { p_notificacao_id: 'a3', p_novo_status: 'resolvida', p_observacao: 'Equipe foi ao local' }],
    ['escalar_notificacao', { p_notificacao_id: 'a2', p_usuario_destino: 'p2', p_observacao: null }],
    ['criar_projeto_de_notificacao', { p_notificacao_id: 'a1', p_titulo: 'Verificação: Aviso a1', p_tipo: 'verificacao_campo', p_observacoes: null }],
  ])
})

test('avisos: recusa do banco aparece e o que foi digitado fica', async ({ page }) => {
  await abrir(page, { erro: 'Sem permissão para alterar este aviso' })
  const f = page.locator('#avi-ficha')
  await f.locator('.imt-btn-ouro').click()
  await page.fill('#avi-obs', 'Feito')
  await f.locator('[data-ok]').click()
  await expect(page.locator('body')).toContainText('Não foi salvo: Sem permissão para alterar este aviso')
  await expect(page.locator('#avi-obs')).toHaveValue('Feito')
})

test('novo aviso: diz o que falta e grava com o prazo', async ({ page }) => {
  await abrir(page)
  await page.click('[data-avi="novo"]')
  const j = page.locator('.imt-janela')
  await j.locator('[data-ok]').click()
  await expect(page.locator('#avi-n-tit')).toBeFocused()
  expect(await page.evaluate(() => window.__novo)).toEqual([])
  await page.fill('#avi-n-tit', 'Vistoria'); await page.fill('#avi-n-msg', 'Ver a cerca'); await page.selectOption('#avi-n-tipo', 'ocorrencia'); await page.fill('#avi-n-prazo', '24')
  await j.locator('[data-ok]').click()
  await expect(j).toHaveCount(0)
  const [n] = await page.evaluate(() => window.__novo)
  expect(n).toMatchObject({ titulo: 'Vistoria', mensagem: 'Ver a cerca', tipo: 'ocorrencia', sla_horas: 24, status: 'enviada', destinatario_id: null, uc_id: null, remetente_id: EU })
  expect(Math.abs(Date.parse(n.sla_prazo) - Date.now() - 24 * H)).toBeLessThan(60_000)
})

test('avisos no celular: gaveta por cima da lista, nada rola de lado, alvos de 44 px', async ({ page }) => {
  await abrir(page, { largura: 390, altura: 740 })
  const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(await sobra()).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => [...document.querySelectorAll('#pg-avisos button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => b.textContent.trim()))).toEqual([])
  await linha(page, 'a4').locator('.imt-abre').click()
  const f = page.locator('body > #avi-ficha')
  await expect(f).toHaveClass(/aberta/)
  expect(await f.evaluate(e => { const c = e.querySelector('.imt-det-corpo'); return c.scrollWidth - c.clientWidth })).toBeLessThanOrEqual(0)
  await page.keyboard.press('Escape')
  await expect(f).not.toHaveClass(/aberta/)
  await expect(linha(page, 'a4').locator('.imt-abre')).toBeFocused()
  // trocar de aba com a gaveta aberta fecha a gaveta
  await linha(page, 'a5').locator('.imt-abre').click()
  await page.evaluate(() => mudarModo('imac'))
  await expect(f).toBeHidden()
})

test('avisos: contraste e letra nos dois temas, com o formulário aberto', async ({ page }) => {
  for (const tema of ['claro', 'escuro']) {
    await abrir(page, { tema })
    await linha(page, 'a4').locator('.imt-abre').click()
    await expect(page.locator('.avi-cars')).toBeVisible()
    expect(await textosRuins(page, '#pg-avisos *, #imd-acoes *'), tema).toEqual([])
    await page.locator('[data-imt-acao="passar"]').click()
    expect(await textosRuins(page, '#avi-passo *'), tema).toEqual([])
  }
})
