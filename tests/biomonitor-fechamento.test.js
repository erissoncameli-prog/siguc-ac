// ── SIGUC Biomonitor · Fechamento da temporada (migration 398) ─────────
// Trava: (1) contado e estimado sempre separados na tela; (2) ninho
// encerrado sem registro não vira "em incubação" nem some do gráfico;
// (3) com filtro de UC o total não aparece (não é dividido por UC);
// (4) sem fechamento, nada muda; (5) sem rolagem lateral em 390 px.
// Página real com Supabase falso; números = produção em 25/12/2026.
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
const KPIS = { total_ninhos: 568, eclodidos: 147, perdidos: 12, encerrados: 409, transferidos: 0, pendentes: 0, soltados: 145,
  eclodidos_status: 2, em_bercario: 0, total_ovos_postura: 12451, total_ovos_viaveis: 12180, total_filhotes_vivos: 2189,
  total_ovos_encerrados: 8970, total_ovos_em_incubacao: 0, taxa_sucesso_nidificacao_pct: 92.5, bercario_total_soltado: 2062 }

async function abrir(page, pagina, { fech = FECH, comp = null } = {}) {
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
        return nome in rpcs ? Promise.resolve({ data: rpcs[nome], error: null }) : o.rpc(nome, p)
      } })
    } }
  }, { bio_relatorio_completo: { kpis: KPIS }, bio_fechamento_temporada: fech, bio_analise_complementar: comp })
  await page.goto(`${BASE}/pages/${pagina}.html`)
  if (pagina === 'relatorios-biomonitor') await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
}

test('relatório: contado e estimado separados, encerrados no gráfico e UC tira o total', async ({ page }) => {
  await abrir(page, 'relatorios-biomonitor')
  await expect(page.locator('#painel-conteudo')).toContainText('6.500 soltos na temporada, com estimativa')
  await page.evaluate(() => relTab('detalhado'))
  const sec = page.locator('#sec-fechamento')
  await expect(sec).toContainText('6.500 filhotes soltos: 2.189 contados e 4.311 estimados. Soltura em 17/12/2026.')
  await expect(sec.locator('tr', { hasText: 'Ninhos predados por cachorro' })).toContainText('123850')
  await expect(sec).toContainText('3.894 goraram')
  await expect(page.locator('#sec-geral')).toContainText('Encerrados sem registro individual')
  const rosca = await page.evaluate(() => { const c = Chart.getChart('graf-status'); return c.data.datasets[0].data[c.data.labels.indexOf('Encerrado sem registro')] })
  expect(rosca).toBe(409)

  await page.evaluate(async () => {
    const s = document.getElementById('fil-uc'); s.add(new Option('UC', 'uc-1')); s.value = 'uc-1'; window._rpc = []; await aplicar()
  })
  await expect(page.locator('#sec-fechamento')).toHaveCount(0)
  expect(await page.evaluate(() => window._rpc.some(r => r.nome === 'bio_fechamento_temporada'))).toBe(false)
})

test('relatório sem fechamento continua como antes', async ({ page }) => {
  await abrir(page, 'relatorios-biomonitor', { fech: null })
  await expect(page.locator('#painel-conteudo')).toContainText('2062 soltos via berçário')
  await expect(page.locator('#sec-fechamento')).toHaveCount(0)
})

test('Relatório Científico: quadro do fechamento e ovos encerrados no funil', async ({ page }) => {
  await abrir(page, 'analise-cientifica-biomonitor', { comp: {
    eventos: { ninhos: 568, ninhos_abertos: 147, ninhos_pendentes: 0, ninhos_encerrados: 409, postura_ini: '2026-08-11', postura_fim: '2026-09-30', eclosao_ini: '2026-10-15', eclosao_fim: '2026-11-11', soltura_ini: '2026-12-17', soltura_fim: '2026-12-17' },
    funil: { postura: 12451, viaveis: 12180, em_incubacao: 0, encerrados: 8970, incubados_abertos: 3271, eclodidos: 2332, emergidos: 2189, soltos: 2189 } } })
  await expect(page.locator('#ac-fechamento')).toContainText('2.189 contados e 4.311 estimados')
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
