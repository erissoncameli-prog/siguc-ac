// ── Mapa das UCs · resumo dos alertas e painel de alertas do Catálogo ──
// Executar: npx playwright test tests/mapa-resumo-painel.test.js --config scripts/visual/pw.config.js
// (servidor estático na raiz do repo — http://localhost:5500)
//
// O resumo antigo somava alerta de desmatamento com foco de calor num total só, contava a degradação como hectare
// desmatado, dizia "fora de UC" para o que estava em UC federal escondida e desenhava zero nos dias que não tinha pedido.
// A fonte BDQueimadas aparecia no painel e nunca trazia nada. E, na origem, o painel tinha um véu que matava o mapa.

const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const textosRuins = require('./fixtures/contraste.js')
const { EMOJI } = require('./fixtures/mapa-car.js')
const { PONTO, dia, alerta, foco, abrirAlertas, ligar } = require('./fixtures/mapa-alertas.js')
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })

const DETER = [alerta('desmatamento', 'baixa', 10, 15, PONTO.fora), alerta('desmatamento', 'media', 30, 15, PONTO.estadual), alerta('desmatamento', 'baixa', 8, 20, PONTO.federal), alerta('degradacao', 'media', 136, 20, PONTO.fora)]
const FIRMS = [foco('FIRMS', 20, PONTO.estadual), foco('FIRMS', 30, PONTO.fora, 'N'), foco('FIRMS', 120, PONTO.fora)]                    // o último só entra com 7 dias
const BDQ = [foco('BDQUEIMADAS', 20, PONTO.estadual), foco('BDQUEIMADAS', 20, PONTO.federal, 'AQUA_M-T'), foco('BDQUEIMADAS', 30, PONTO.fora), foco('BDQUEIMADAS', 31, PONTO.fora)]
const TUDO = { deter: DETER, firms: FIRMS, bdq: BDQ }
const resumo = page => page.locator('#resumo-panel'), secao = (page, t) => resumo(page).locator('.cpn-sec', { hasText: t }).first()
const linha = (raiz, r) => raiz.locator('.ars-onde li', { hasText: r }).locator('b')

test('desmatamento, degradação e focos separados; as duas fontes de focos lado a lado, nunca somadas', async ({ page }) => {
  await abrirAlertas(page, TUDO)
  await expect(resumo(page)).toBeVisible()
  await expect(resumo(page).locator('.cpn-passo')).toContainText('3 alertas de desmatamento nos últimos 30 dias, 48 ha, 1 dentro das UCs do mapa.')
  await expect(resumo(page).locator('.cpn-passo')).toContainText('Focos de calor nos últimos 3 dias: 2 pelo FIRMS e 4 pelo BDQueimadas.')
  await expect(secao(page, 'Desmatamento, 30 dias').locator('.ars-nums')).toHaveText(/48 ha\s*desmatados\s*3\s*alertas\s*30 ha\s*o maior alerta/)
  await expect(secao(page, 'Degradação da floresta, 30 dias')).toContainText('1 alerta, 136 ha.')
  const texto = await resumo(page).innerText()
  for (const soma of ['184 ha', '10 registros', '6 focos', '4 alertas']) expect(texto, 'nada somado entre blocos').not.toContain(soma)
  // o painel do Catálogo diz os mesmos números
  const n = async k => page.locator(`[data-alt-n="${k}"]`).innerText()
  expect(await Promise.all(['tipos:desmatamento', 'tipos:degradacao', 'sev:media', 'focos:FIRMS', 'focos:BDQUEIMADAS'].map(n))).toEqual(['3', '1', '2', '2', '4'])
  await expect(page.locator('#alertas-mapa-stat')).toHaveText(`4 alertas no mapa, o mais recente de ${dia(15).split('-').reverse().join('/')}.`)
  // e a legenda também, na cor em que o ponto é desenhado
  expect(await page.evaluate(() => MapaCatalogo.legenda().filter(i => /DETER|Focos/.test(i.label)).map(i => [i.label, i.valor, i.cor]))).toEqual([
    ['DETER — Desmatamento', 3, '#166534'], ['DETER — Degradação da floresta', 1, '#92400E'], ['Focos — FIRMS/NASA', 2, '#7c3aed'], ['Focos — BDQueimadas/INPE', 4, '#ea580c']])
})

test('UC federal escondida não vira "fora de UC", nem no resumo nem no filtro', async ({ page }) => {
  await abrirAlertas(page, TUDO)
  const d = secao(page, 'Desmatamento, 30 dias')
  await expect(linha(d, 'Dentro das UCs do mapa')).toHaveText('1'); await expect(linha(d, 'Em UC que não está no mapa')).toHaveText('1'); await expect(linha(d, 'Fora de qualquer UC')).toHaveText('1')
  await expect(d).toContainText('Serra do Divisor')
  await expect(secao(page, 'Por UC').locator('tr', { hasText: 'Serra do Divisor' })).toContainText('fora do mapa agora')
  await expect(page.locator('#alt-ucs')).toHaveText('UCs do mapa: as 9 que estão à vista em Áreas Territoriais.')
  await page.check('[name="alerta-loc"][value="fora_uc"]')
  expect(await page.evaluate(() => [_filtrarAlertas().length, _filtrarFocos().length, _filtrarFocos().filter(f => f._ucNome).length])).toEqual([2, 3, 0])
  await expect(resumo(page)).toContainText('Filtro ligado: só fora de qualquer UC.')
  // mostrar as federais muda a conta sozinha
  await page.click('[data-ars="filtros"]')
  await expect(page.locator('[name="alerta-loc"][value="todos"]')).toBeChecked()
  await page.evaluate(() => { _ucEsfFed = true; _renderizarUC() })
  await expect(linha(d, 'Dentro das UCs do mapa')).toHaveText('2'); await expect(linha(d, 'Em UC que não está no mapa')).toHaveCount(0)
})

test('dia sem dado não vira zero: cada série no seu período, e a do DETER para na última imagem', async ({ page }) => {
  await abrirAlertas(page, TUDO)
  const desmate = secao(page, 'Desmatamento, 30 dias')
  const titulos = l => l.locator('.ars-serie rect title').allTextContents()
  const t = await titulos(desmate), dm = n => dia(n).slice(5).split('-').reverse().join('/')
  expect(t[0]).toContain(dm(30)); expect(t.at(-1), 'nada depois da última imagem').toBe(`${dm(15)} — 40 ha em 2 alertas`); expect(t).toHaveLength(16)
  await expect(desmate).toContainText('Depois disso ainda não há dado.')
  await expect(secao(page, 'Focos de calor, 3 dias').locator('.ars-serie'), 'três dias não pedem gráfico').toHaveCount(0)
  await page.selectOption('#focos-dias', '7')
  await expect(secao(page, 'Focos de calor, 7 dias')).toBeVisible()
  const s = await titulos(secao(page, 'Focos de calor, 7 dias').locator('.ars-focos > div').first())
  expect(s).toHaveLength(8); expect(s[0]).toContain(dm(7)); expect(s.at(-1)).toContain(dm(0)); expect(s.reduce((n, x) => n + parseInt(x.split('— ')[1], 10), 0), 'os três focos, cada um no seu dia').toBe(3)
  // teclado: uma parada, setas percorrem os dias
  await desmate.locator('.gt-svg').focus(); await page.keyboard.press('End')
  await expect(desmate.locator('.gt-live')).toContainText('40 ha em 2 alertas')
})

test('falha de consulta não vira zero nem apaga o que já havia; "Tentar de novo" resolve', async ({ page }) => {
  await abrirAlertas(page, { ...TUDO, falha: ['DETER', 'BDQUEIMADAS'] })
  await expect(resumo(page)).toContainText('Os alertas de desmatamento não puderam ser consultados agora.')
  await expect(resumo(page)).not.toContainText(/Nenhum alerta|0 ha/)
  await expect(secao(page, 'Por UC').locator('thead')).toHaveText(/^UC\s*FIRMS$/)
  await expect(page.locator('#alertas-mapa-stat')).toContainText('Não foi possível consultar os alertas.')
  await expect(page.locator('[data-alt-n="focos:BDQUEIMADAS"]')).toHaveText(''); await expect(page.locator('[data-alt-n="focos:FIRMS"]')).toHaveText('2')
  await page.evaluate(() => { __T.falha = [] })
  await secao(page, 'Desmatamento, 30 dias').locator('[data-alt="repetir"]').click()
  await expect(resumo(page)).toContainText('3 alertas de desmatamento')
  // a atualização automática falhou: ficam os últimos que vieram, com o aviso
  await page.evaluate(async () => { __T.falha = ['DETER', 'FIRMS']; await _altCarregar(); _altRedesenhar() })
  await expect(resumo(page)).toContainText('A última atualização falhou'); await expect(resumo(page)).toContainText('3 alertas de desmatamento')
  expect(await page.evaluate(() => _focosNrtMapa.filter(f => f.fonte === 'FIRMS').length)).toBe(2)
  // com outro período, o que havia não serve
  await page.selectOption('#alertas-dias', '7')
  await expect(resumo(page)).toContainText('não puderam ser consultados agora')
})

test('filtros: tipo, severidade e fonte recortam mapa e resumo, e voltam ao reabrir o tema', async ({ page }) => {
  await abrirAlertas(page, TUDO)
  await page.uncheck('[data-alerta-tipo="degradacao"]'); await page.uncheck('[data-alerta-sev="media"]'); await page.uncheck('[data-foco-fonte="FIRMS"]')
  expect(await page.evaluate(() => [_alertasLayer.getLayers().length, _focosNrtLayer.getLayers().length])).toEqual([2, 4])
  await expect(resumo(page)).toContainText('Filtro ligado: sem severidade média; sem degradação da floresta; sem FIRMS (NASA).')
  await expect(page.locator('[data-alt-n="sev:media"]'), 'a contagem diz o que a caixa traria').toHaveText('1')
  await page.evaluate(() => { wgAbrirTema('mun'); wgAbrirTema('alertas') })
  await expect(page.locator('[data-alerta-sev="media"]')).not.toBeChecked(); await expect(page.locator('#alertas-toggle')).toBeChecked()
  await page.uncheck('#alertas-toggle')
  await expect(resumo(page)).toBeHidden(); expect(await page.evaluate(() => [_alertasLayer, _focosNrtLayer])).toEqual([null, null])
})

test('lido com o mapa em uso: clicar no mapa não fecha; dá lugar a outro painel e volta; o ✕ é lembrado', async ({ page }) => {
  await abrirAlertas(page, { ...TUDO, largura: 1700 })
  const fechou = await page.evaluate(() => { let n = 0; const f = fecharResumoAlertas; fecharResumoAlertas = (...a) => { n++; f(...a) }; wgFechar(); mapaL.fire('click', { latlng: L.latLng(-9.9, -67.7), originalEvent: {} }); fecharResumoAlertas = f; return n })
  expect(fechou, 'nem pisca').toBe(0); await expect(resumo(page)).toBeVisible()
  // o imóvel toma o lugar; ao fechar, o resumo volta
  await page.evaluate(() => irParaCAR('AC-TESTE-A'))
  await expect(page.locator('#car-det-panel')).toBeVisible(); await expect(resumo(page)).toBeHidden()
  await page.click('#car-det-panel [data-cpn="fechar"]')
  await expect(resumo(page)).toBeVisible()
  // Esc tira da frente sem gravar a escolha; o ✕ grava
  await page.keyboard.press('Escape'); await expect(resumo(page)).toBeHidden()
  expect(await page.evaluate(() => [localStorage.getItem('siguc_resumo_alertas'), _resumoAutoAbrir()])).toEqual([null, true])
  await page.evaluate(() => abrirResumoAlertas())
  await page.click('[data-ars="fechar"]')
  await page.evaluate(() => { irParaCAR('AC-TESTE-A'); fecharDetalhesCAR() }); await page.waitForTimeout(60)
  await expect(resumo(page), 'dispensado não volta').toBeHidden()
  expect(await page.evaluate(() => _resumoAutoAbrir())).toBe(false)
  await ligar(page); await expect(resumo(page)).toBeHidden()
  await page.click('[onclick="abrirResumoAlertas()"]'); await expect(resumo(page)).toBeVisible()
  // o nome da UC leva o mapa até ela
  const antes = await page.evaluate(() => mapaL.getCenter().lng)
  await resumo(page).getByRole('button', { name: 'Rio Gregório' }).click()
  await expect.poll(() => page.evaluate(() => mapaL.getCenter().lng)).not.toBe(antes)
})

test('balão do foco e teste das fontes: sem emoji, com o satélite por extenso, e o que vem do banco escapado', async ({ page }) => {
  await abrirAlertas(page, TUDO)
  const b = await page.evaluate(() => altFocoBalaoHTML({ ..._focosNrtMapa.find(f => f.fonte === 'FIRMS' && f.satelite === 'N'), _ucNome: '<img src=x>' }))
  expect(b).toContain('Suomi NPP'); expect(b).toContain('4,1 MW'); expect(b).toContain('normal'); expect(b).toContain('&lt;img'); expect(b).not.toMatch(EMOJI)
  await page.evaluate(() => { const v = db; db = new Proxy(v, { get: (t, k) => k === 'functions' ? { invoke: async () => ({ data: { fontes: { deter: { ok: true, registros: 12 }, firms: { ok: false, erro: 'HTTP 503' }, bdqueimadas: { ok: true, registros: 1 } } }, error: null }) } : v[k] }) })
  await page.click('#btn-testar-mapa')
  const d = page.locator('#diag-body-mapa')
  await expect(d).toContainText('DETER (INPE): respondeu'); await expect(d).toContainText('FIRMS (NASA): não respondeu'); await expect(d).toContainText('HTTP 503'); await expect(d).toContainText('12 registros na fonte agora')
  await page.evaluate(() => { appState.perfil = 'tecnico'; toggleLayerBar('mun'); toggleLayerBar('alertas') })
  await expect(page.locator('#btn-testar-mapa')).toHaveCount(0)
})

for (const [nome, celular] of [['computador', false], ['celular', true]]) test(`aparência (${nome}): contraste, letra, número sem Fraunces, sem emoji, dentro da tela`, async ({ page }) => {
  await abrirAlertas(page, { ...TUDO, celular })
  const confere = async raiz => {
    expect(await textosRuins(page, raiz + ' *')).toEqual([])
    expect(await page.locator(raiz).innerText()).not.toMatch(EMOJI)
  }
  await confere('#mlb-dropdown .alt')
  if (celular) { await expect(resumo(page), 'no celular ele cobriria o mapa').toBeHidden(); await page.click('[onclick="abrirResumoAlertas()"]') }
  await page.evaluate(() => { document.getElementById('ars-fontes').open = true })
  await confere('#resumo-panel')
  expect(await page.evaluate(() => [...document.querySelectorAll('#resumo-panel *')].filter(e => /fraunces/i.test(getComputedStyle(e).fontFamily)).length)).toBe(0)
  expect(await page.evaluate(() => { const c = document.querySelector('#resumo-panel .cpn-corpo'); return [c.scrollWidth - c.clientWidth <= 1, document.documentElement.scrollWidth <= innerWidth] })).toEqual([true, true])
  if (!celular) expect(await page.evaluate(() => getComputedStyle(document.querySelector('.lgm')).display), 'gaveta e resumo abertos: a legenda sai da frente do mapa').toBe('none')
  else expect(await page.evaluate(() => [...document.querySelectorAll('#resumo-panel .wg-link, #resumo-panel .btn, #resumo-panel .wg-btn-ic')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => b.textContent))).toEqual([])
})
