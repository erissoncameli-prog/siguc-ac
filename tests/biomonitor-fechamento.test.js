// ── Biomonitor · Taxas e fechamento da temporada (migrations 398 e 443) ─
// Trava: (1) contado e estimado sempre separados na tela; (2) ninho
// encerrado sem registro não vira "em incubação" nem some do gráfico;
// (3) a taxa em destaque é a da temporada (52,2%), e a dos ninhos conferidos
// (66,9%) diz de quantos ninhos é; (4) o destino dos ovos soma a postura;
// (5) filtro que corta o fechamento não mostra taxa da temporada e diz por quê;
// (6) sem fechamento, nada muda; (7) sem rolagem lateral em 390 px.
// Página real com Supabase falso; números = produção em 28/12/2026.
const { test, expect } = require('@playwright/test')
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'

const FECH = {
  soltos_total: 6500, soltos_contados: 2189, soltos_estimados: 4311, ninhos: 568, ninhos_conferidos: 147,
  ninhos_encerrados: 409, ovos_encerrados: 8970, predados_total: 50, predados_contados: 12, predados_estimados: 38,
  ovos_predados_estimados: 765, ovos_gorados_estimados: 3894, data_soltura: '2026-12-17', predador: 'cachorro',
  metodo: 'Total aproximado informado pela equipe.', lancado_por: 'Servidor de Teste', lancado_em: '2026-12-25T21:09:06Z',
  praias: [
    { praia: 'Praia Berçário 01 JE', soltos_contados: 1793, soltos_estimados: 381, ninhos_encerrados: 74 },
    { praia: 'Praia Berçário 02 FA', soltos_contados: 396, soltos_estimados: 3930, ninhos_encerrados: 335 }],
}
const TAXAS = {
  ninhos: 568, motivo: null, a_conferir: 46,
  conferidos: { ninhos: 147, com_filhote: 145, perdidos: 12, desfecho: 159, encerrados: 409, sem_desfecho: 0, incubados: 3271, vivos: 2189, mortos: 143, nao_nascidos: 775, taxa_pct: 66.9, nidificacao_pct: 91.2 },
  temporada: { estimada: true, ovos_postos: 12451, taxa_pct: 52.2, filhotes: 6500, filhotes_contados: 2189, filhotes_estimados: 4311, goraram: 4669, goraram_contados: 775, goraram_estimados: 3894,
    perdidos: 1036, perdidos_contados: 271, perdidos_estimados: 765, mortos: 143, diferenca: 103, viaveis: 11415, com_filhote: 430, com_filhote_contados: 145, com_filhote_estimados: 285,
    com_filhote_min: 341, com_filhote_max: 516, nidificacao_pct: 75.7, nidificacao_min_pct: 60, nidificacao_max_pct: 90.8, media_filhotes_ninho: 15.1, predados: 50, predados_contados: 12, predacao_pct: 8.8 },
}
// Filtro por UC: 14 dos 36 ninhos só têm total por praia berçário
const TAXAS_UC = { ninhos: 36, motivo: 'recorte', temporada: null, a_conferir: 8,
  conferidos: { ninhos: 22, com_filhote: 21, perdidos: 0, desfecho: 22, encerrados: 14, sem_desfecho: 0, incubados: 453, vivos: 290, mortos: 33, nao_nascidos: 80, taxa_pct: 64, nidificacao_pct: 95.5 } }
const KPIS = { total_ninhos: 568, eclodidos: 147, perdidos: 12, encerrados: 409, transferidos: 0, pendentes: 0, soltados: 145,
  eclodidos_status: 2, em_bercario: 0, total_ovos_postura: 12451, media_ovos_postura: 21.9, total_ovos_viaveis: 12180, total_filhotes_vivos: 2189, total_filhotes_vivos_liquido: 2189,
  total_ovos_predados: 257, total_ovos_descartes: 271, total_filhotes_mortos: 143, total_ovos_nao_nascidos: 775, total_ovos_ninho_perdido: 0, total_ovos_incubados: 3271, ninhos_conferidos: 147,
  total_ovos_encerrados: 8970, total_ovos_em_incubacao: 0, taxa_eclosao_pct: 66.9, taxa_sucesso_nidificacao_pct: 91.2, taxa_predacao_pct: 7.5, bercario_total_entrada: 2062, bercario_total_soltado: 2062, bercario_mortalidade: 0 }

async function abrir(page, pagina, { fech = FECH, comp = null, taxas = TAXAS, taxasUC = TAXAS_UC } = {}) {
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (/chart\.js@[^/]+\/dist\/chart\.umd(\.min)?\.js$/.test(u.href)) return r.fulfill({ path: path.join(__dirname, 'fixtures/vendor/chart-4.5.1.umd.min.js') })
    return u.hostname === 'localhost' ? r.continue() : r.abort()
  })
  await page.addInitScript({ path: path.join(__dirname, 'fixtures/supabase-falso.js') })
  await page.addInitScript(rpcs => {
    localStorage.setItem('siguc_tema', 'claro')
    const criar = window.supabase.createClient
    window._rpc = []
    window.supabase = { createClient: (...a) => {
      const c = criar(...a)
      return new Proxy(c, { get: (o, k) => k !== 'rpc' ? o[k] : (nome, p) => {
        window._rpc.push({ nome, p })
        if (nome === 'bio_taxas_temporada' && p.p_uc_id) return Promise.resolve({ data: rpcs.taxas_uc, error: null })
        return nome in rpcs ? Promise.resolve({ data: rpcs[nome], error: null }) : o.rpc(nome, p)
      } })
    } }
  }, { bio_relatorio_completo: { kpis: KPIS }, bio_fechamento_temporada: fech, bio_analise_complementar: comp, bio_taxas_temporada: taxas, taxas_uc: taxasUC })
  await page.goto(`${BASE}/pages/${pagina}.html`)
  if (pagina === 'relatorios-biomonitor') await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
}

test('relatório: contado e estimado separados, encerrados no gráfico e UC tira o total', async ({ page }) => {
  await abrir(page, 'relatorios-biomonitor')
  await expect(page.locator('#painel-conteudo')).toContainText('2.189 contados + 4.311 estimados')
  await page.evaluate(() => relTab('detalhado'))
  const sec = page.locator('#sec-fechamento')
  await expect(sec).toContainText('6.500 filhotes soltos: 2.189 contados e 4.311 estimados. Soltura em 17/12/2026.')
  await expect(sec.locator('tr', { hasText: 'Ninhos predados por cachorro' })).toContainText('123850')
  await expect(sec).toContainText('3.894 goraram')
  await expect(page.locator('#sec-geral')).toContainText('Ninhos encerrados sem registro individual')
  const rosca = await page.evaluate(() => { const c = Chart.getChart('graf-status'); return c.data.datasets[0].data[c.data.labels.indexOf('Encerrado sem registro')] })
  expect(rosca).toBe(371)
  const cartao = lbl => page.locator('#sec-geral .rel-kpi', { hasText: lbl }).first()
  await expect(cartao('Filhotes vivos')).toContainText(/^6\.500Filhotes vivos2\.189 contados \+ 4\.311 estimados$/)
  await expect(cartao('Ovos predados')).toContainText('1.022')
  await expect(cartao('Ninhos perdidos / predados')).toContainText('50')
  await expect(cartao('Ninhos encerrados sem registro')).toContainText('371')
  const ovos = await page.evaluate(() => { const c = Chart.getChart('graf-desfecho').data; return Object.fromEntries(c.labels.map((l, i) => [l, c.datasets[0].data[i]])) })
  expect(ovos).toMatchObject({ 'Filhotes vivos': 6500, 'Ovos não nascidos': 4669, 'Ninho perdido': 765, 'Sem registro individual': 0, 'Diferença de contagem': 103 })
  expect(Object.values(ovos).reduce((a, b) => a + b, 0)).toBe(12451)   // a rosca fecha com os ovos postos
  await expect(cartao('Ovos viáveis')).toContainText('11.415')
  await expect(cartao('Média ovos')).toContainText('21,9')
  const taxas = page.locator('#sec-taxas')
  await expect(taxas).toContainText('A equipe abriu e contou 147 de 568 ninhos')
  await expect(taxas).toContainText('66,9%')
  await expect(taxas).toContainText('145 de 159')
  await expect(taxas).toContainText('Nenhuma morte foi lançada no berçário')
  if (process.env.FOTO_GERAL) await page.locator('#sec-geral').screenshot({ path: process.env.FOTO_GERAL })

  await page.evaluate(async () => {
    const s = document.getElementById('fil-uc'); s.add(new Option('UC', 'uc-1')); s.value = 'uc-1'; window._rpc = []; await aplicar()
  })
  await expect(sec).toContainText('64%')
  await expect(sec).toContainText('Neste filtro não dá para calcular a taxa da temporada: 14 ninhos foram encerrados')
  await expect(sec).not.toContainText('filhotes soltos')
  await expect(cartao('Filhotes vivos')).toContainText('2.189')
  expect(await page.evaluate(() => window._rpc.some(r => r.nome === 'bio_fechamento_temporada'))).toBe(false)
})

test('resultado da temporada: taxa em destaque, destino dos ovos soma a postura e faixa dos ninhos com filhote', async ({ page }) => {
  await abrir(page, 'relatorios-biomonitor')
  const kpi = t => page.locator('#painel-conteudo .painel-kpi', { hasText: t })
  await expect(kpi('Ovos que viraram filhote')).toContainText('52,2%')
  await expect(kpi('Ovos que viraram filhote')).toContainText('estimativa: 6.500 filhotes de 12.451 ovos postos')
  await expect(kpi('Ninhos com filhote')).toContainText('430 de 568 ninhos, entre 60% e 90,8%')
  await expect(page.locator('#painel-conteudo')).not.toContainText(/7\d[,.]\d% *Sucesso/)
  await page.evaluate(() => relTab('detalhado'))
  const q = page.locator('#sec-fechamento .bfe-taxas')
  await expect(q.locator('.bfe-num')).toHaveText('52,2%')
  await expect(q.locator('.bfe-est')).toHaveText('Estimativa')
  const ovos = await q.locator('tbody tr:not(.bfe-total) td:nth-child(2)').allTextContents()
  expect(ovos.reduce((s, t) => s + Number(t.replace(/\./g, '')), 0)).toBe(12451)
  await expect(q.locator('.bfe-total')).toContainText('12.451')
  await expect(q).toContainText('66,9% dos ovos viraram filhote, em 147 de 568 ninhos')
  await expect(q).toContainText('entre 341 (60%) e 516 (90,8%)')
  await expect(q.getByRole('link', { name: 'Ver os ninhos a conferir' })).toHaveAttribute('href', 'biomonitor-validacao.html?marca=conta')
  expect(await q.locator('.bfe-num').evaluate(e => getComputedStyle(e).fontFamily)).not.toMatch(/Fraunces/)
})

test('temporada em andamento: sem taxa da temporada, com quantos ninhos faltam', async ({ page }) => {
  await abrir(page, 'relatorios-biomonitor', { fech: null, taxas: { ninhos: 40, motivo: 'em_andamento', temporada: null, a_conferir: 0,
    conferidos: { ninhos: 5, com_filhote: 5, perdidos: 1, desfecho: 6, encerrados: 0, sem_desfecho: 34, incubados: 100, vivos: 80, mortos: 5, nao_nascidos: 15, taxa_pct: 80, nidificacao_pct: 83.3 } } })
  await page.evaluate(() => relTab('detalhado'))
  const sec = page.locator('#sec-fechamento')
  await expect(sec).toContainText('São 5 de 40 ninhos. 34 ninhos ainda não têm desfecho.')
  await expect(sec.locator('.bfe-barra')).toHaveCount(0)
})

test('relatório sem fechamento continua como antes', async ({ page }) => {
  await abrir(page, 'relatorios-biomonitor', { fech: null, taxas: null })
  await expect(page.locator('#painel-conteudo')).toContainText('2062 soltos via berçário')
  await expect(page.locator('#sec-fechamento')).toHaveCount(0)
})

test('Relatório Científico: quadro do fechamento e ovos encerrados no funil', async ({ page }) => {
  await abrir(page, 'analise-cientifica-biomonitor', { comp: {
    eventos: { ninhos: 568, ninhos_abertos: 147, ninhos_pendentes: 0, ninhos_encerrados: 409, postura_ini: '2026-08-11', postura_fim: '2026-09-30', eclosao_ini: '2026-10-15', eclosao_fim: '2026-11-11', soltura_ini: '2026-12-17', soltura_fim: '2026-12-17' },
    funil: { postura: 12451, viaveis: 12180, em_incubacao: 0, encerrados: 8970, incubados_abertos: 3271, eclodidos: 2332, emergidos: 2189, soltos: 2189 } } })
  await expect(page.locator('#ac-fechamento')).toContainText('2.189 contados e 4.311 estimados')
  await expect(page.locator('#ac-fechamento .bfe-num')).toHaveText('52,2%')
  await expect(page.locator('#ac-resumo')).toContainText('Cerca de 430 de 568 ninhos tiveram filhote')
  await expect(page.locator('#ac-funil')).toContainText('Viraram filhote na temporada toda (estimativa)')
  await expect(page.locator('#ac-perdas')).toContainText('soma 765 ovos de 38 ninhos predados')
  await expect(page.locator('#ac-funil')).toContainText('Sem registro individual (409 ninhos encerrados)')
  await expect(page.locator('#ac-funil')).not.toContainText('Ainda em incubação')
})

test('390 px: a página não rola de lado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrir(page, 'relatorios-biomonitor')
  await page.locator('#painel-conteudo .painel-kpis').waitFor()
  await page.evaluate(() => relTab('detalhado'))
  await page.locator('#sec-fechamento').scrollIntoViewIfNeeded()
  if (process.env.FOTO) await page.locator('#sec-fechamento').screenshot({ path: process.env.FOTO })
  expect(await page.evaluate(() => { const r = document.querySelector('.bfe').getBoundingClientRect(); return r.right <= innerWidth })).toBe(true)
})

test('app, aba Dados: cartões somam a estimativa; com espécie escolhida, só o contado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures/supabase-falso.js') })
  await page.route('**/api/env', r => r.fulfill({ json: { supabaseUrl: 'https://stub.supabase.co', supabaseKey: 'stub' } }))
  await page.goto(`${BASE}/pages/biomonitor.html`)
  await page.locator('#tela-login').waitFor()
  await page.evaluate(async ([fech, taxas]) => {
    const dados = () => ({ grupo_ninhos: 568, filhotes_vivos: 2189, eclodidos: 147, taxa_sucesso_nidificacao_pct: 92.5,
      por_status: { perdido: 12, encerrado: 409, soltado: 145, eclodido: 2 },
      desfecho_ovos: { filhotes_vivos: 2189, ovos_nao_nascidos: 775, ovos_encerrados: 8970 } })
    window._rpcApp = { bio_dados_aba: dados, bio_fechamento_temporada: () => fech, bio_taxas_temporada: () => taxas }
    window._bioDB_client = new Proxy(window._bioDB_client || {}, { get: (o, k) => k !== 'rpc' ? o[k] : n => Promise.resolve({ data: window._rpcApp[n]?.() ?? null, error: null }) })
    window._graf = null
    _bioCarregarChartJS = async () => null
    _bioRenderizarGraficos = d => { window._graf = d }
    bioMostrarTela('tela-dados')
    await bioCarregarTelaDados()
  }, [FECH, TAXAS])
  await expect(page.locator('#bio-kpi-filhotes')).toHaveText('6500')
  await expect(page.locator('#bio-kpi2-perdidos')).toHaveText('50')
  await expect(page.locator('#bio-fechamento')).toContainText('2.189 contados e 4.311 estimados')
  await expect(page.locator('#bio-fechamento .bfe-num')).toHaveText('52,2%')
  await expect(page.locator('#bio-fechamento a')).toHaveCount(0)   // o link da mesa não serve no celular
  const g = await page.evaluate(() => window._graf)
  expect(g.desfecho_ovos).toMatchObject({ filhotes_vivos: 6500, ovos_nao_nascidos: 4669, ovos_ninho_perdido: 765, ovos_encerrados: 0 })
  expect(g.por_status.encerrado).toBe(371)
  if (process.env.FOTO_APP) await page.screenshot({ path: process.env.FOTO_APP })
  // Por espécie o banco devolve outro nº de encerrados: a parcela não entra
  await page.evaluate(async () => {
    const antes = window._rpcApp.bio_dados_aba
    window._rpcApp.bio_dados_aba = () => { const d = antes(); d.por_status.encerrado = 100; return d }
    await bioCarregarTelaDados()
  })
  await expect(page.locator('#bio-kpi-filhotes')).toHaveText('2189')
})
