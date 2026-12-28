// ── Biomonitor · Fotos do app nos relatórios (migration 445, js/biomonitor-fotos.js) ──
// Trava: (1) a foto aparece com autorização, na proporção dela e com legenda, no Painel, no Detalhado, no Científico e no mapa;
// (2) "Tirar" vale em todos os relatórios e na volta à página; (3) imprimir espera as fotos e nada passa da folha;
// (4) os PDFs levam as fotos; (5) sem foto, ou sem resposta, o relatório abre igual. O lado do banco: supabase/tests/biomonitor/50_fotos_relatorio.sql.
const { test, expect } = require('@playwright/test')
const { abrir, FOTOS } = require('./fixtures/biomonitor-tela.js')
const { imprimir, terminar } = require('./fixtures/impressao.js')
const textosRuins = require('./fixtures/contraste.js')
const DADOS = require('./fixtures/biomonitor-relatorio.js')
const relatorio = async (page, op = {}) => { await abrir(page, 'relatorios-biomonitor', { dados: DADOS, fotos: FOTOS, ...op }); await page.locator('#painel-conteudo .painel-kpis').waitFor() }
const carregadas = (page, onde) => page.locator(`${onde} .bfo-fig img`).evaluateAll(l => l.map(i => { i.loading = 'eager'; const r = i.getBoundingClientRect(); return i.naturalWidth ? +(r.width / r.height).toFixed(2) : 0 }))

test('Painel e Detalhado: fotos carregadas, inteiras, com legenda e pelos filtros do relatório', async ({ page }) => {
  await relatorio(page)
  const p = page.locator('#painel-fotos')
  await expect(p.locator('.bfo-tit')).toHaveText(['Nascimento', 'Soltura'])
  await expect(p.locator('.bfo-fig')).toHaveCount(5)                          // 3 por etapa, espalhadas
  await expect(p.locator('figcaption').first()).toContainText('15/10/2026 · Ninho PRTESTE-TR-2026-010 · Praia Berçário Modelo 02 · 1 filhote vivo')
  await expect(p.locator('figcaption').nth(2)).toContainText('23/10/2026')
  await expect(p.locator('figcaption').last()).toContainText('17/12/2026 · Margem do rio Modelo · A mesma foto está em 109 registros')
  await expect(p.locator('.bfo-nota')).toHaveText('5 de 11 fotos.')
  await expect.poll(() => carregadas(page, '#painel-fotos')).toEqual([1.33, 1.33, 1.33, 1.33, 0.75])   // deitada e em pé, sem corte
  await expect(p.locator('img').first()).toHaveAttribute('alt', /Nascimento, 15\/10\/2026\. Ninho/)
  await expect(p.locator('a').first()).toHaveAttribute('href', /^data:/)
  const pedidos = await page.evaluate(() => ['bio_fotos_temporada', 'bio_taxas_temporada'].map(n => window._rpc.filter(r => r.nome === n).at(-1).p))
  expect(pedidos[0]).toEqual(pedidos[1])
  await p.getByRole('button', { name: 'Ver todas as fotos' }).click()
  await expect(p.locator('.bfo-fig')).toHaveCount(11)
  await expect(p.locator('.bfo-nota')).toHaveCount(0)
  await page.locator('#tab-btn-detalhado').click()
  await expect(page.locator('#sec-fotos .bfo-fig')).toHaveCount(11)
  await expect.poll(async () => (await carregadas(page, '#sec-fotos')).every(Boolean)).toBe(true)
})

test('Tirar vale em todos os relatórios, fica guardado e tem volta', async ({ page }) => {
  await relatorio(page)
  await page.locator('#painel-fotos').getByRole('button', { name: 'Tirar do relatório: Soltura, 17/12/2026' }).first().click()
  await expect(page.locator('#painel-fotos .bfo-fig')).toHaveCount(4)
  await expect(page.locator('#sec-fotos .bfo-fig')).toHaveCount(10)
  await expect.poll(async () => (await carregadas(page, '#painel-fotos')).every(Boolean)).toBe(true)   // redesenhar pede a autorização de novo
  await abrir(page, 'analise-cientifica-biomonitor', { dados: DADOS, fotos: FOTOS })
  await page.locator('#acf-aplicar').click()
  await expect(page.locator('#ac-crescimento .bfo-fig')).toHaveCount(1)
  await page.getByRole('button', { name: 'Voltar com a foto tirada' }).click()
  await expect(page.locator('#ac-crescimento .bfo-fig')).toHaveCount(2)
})

test('Relatório Científico: cada foto na sua seção, e a folha sai sem corte', async ({ page }) => {
  await abrir(page, 'analise-cientifica-biomonitor', { dados: DADOS, fotos: FOTOS })
  await page.locator('#acf-aplicar').click()
  await expect(page.locator('#ac-crescimento .bfo-tit')).toHaveText('Soltura')
  await expect(page.locator('#ac-perdas .bfo')).toHaveCount(0)
  await page.evaluate(() => { window.print = () => { window._naImpressao = [...document.querySelectorAll('.bfo-fig img')].map(i => i.naturalWidth > 0) } })
  await page.getByRole('button', { name: 'Imprimir' }).click()
  await expect.poll(() => page.evaluate(() => window._naImpressao)).toEqual([true, true])
  expect(await imprimir(page)).toEqual([])
  await terminar(page)
})

for (const aba of ['painel', 'detalhado']) test(`impressão, ${aba}: espera as fotos, três por linha, sem botão`, async ({ page }) => {
  await page.addInitScript(() => { window.__FOTO_ATRASO = 1200 })
  await relatorio(page)
  await page.locator(`#tab-btn-${aba}`).click()
  const onde = aba === 'painel' ? '#painel-fotos' : '#sec-fotos'
  await page.evaluate(o => { window.print = () => { window._naImpressao = [...document.querySelectorAll(o + ' img')].every(i => i.naturalWidth > 0) } }, onde)
  await page.getByRole('button', { name: 'Imprimir' }).click()
  await expect.poll(() => page.evaluate(() => window._naImpressao)).toBe(true)
  expect(await imprimir(page)).toEqual([])
  expect(await page.locator(`${onde} .bfo-grade`).first().evaluate(g => getComputedStyle(g).gridTemplateColumns.split(' ').length)).toBe(3)
  await expect(page.locator(`${onde} .bfo-tirar`).first()).toBeHidden()
  await terminar(page)
})

test('PDF do Painel e ficha do ninho levam as fotos; a repetida é baixada uma vez', async ({ page }) => {
  await relatorio(page)
  const r = await page.evaluate(async () => {
    const feitos = [], imagens = d => (d.output().match(/\/Subtype \/Image/g) || []).length
    window._biopdfAbrirPreview = pdf => feitos.push(pdf)
    await bioGerarPDFPainel()
    const painel = imagens(feitos[0]), n = i => ({ id: 'n' + i, numero_ninho: 'N-' + i, especie: 'tracaja', status: 'soltado', qtd_ovos: 20, _eventos: [], _lotes: [] })
    const buscar = window._biopdfBuscarDataURL, pedidas = []
    window._biopdfBuscarDataURL = u => { pedidas.push(u); return buscar(u) }
    const fotos = await bioFotosBuscar(db, {}), ninhos = [0, 1].map(i => ({ ...n(i), _fotos: bioFotosEscolher(fotos, { max: Infinity }).filter(f => f.ninhos.includes('n' + i)) }))
    const pdf = await bioMontarPdfNinhos(ninhos, await getCabecalhoRelatorio('biomonitor'), '1')
    window._pdf = pdf.output('datauristring'); window._pdfPainel = feitos[0].output('datauristring')
    return { painel, ficha: imagens(pdf), pedidas: pedidas.filter(Boolean).length, doNinho: ninhos.map(x => x._fotos.length) }
  })
  expect(r.doNinho).toEqual([3, 3])
  expect(r.pedidas).toBe(4)
  expect(r.ficha).toBeGreaterThanOrEqual(4)
  expect(r.painel).toBeGreaterThanOrEqual(5)
  if (process.env.FOTOS_SAIDA) for (const [k, a] of [['_pdf', 'ficha'], ['_pdfPainel', 'painel']]) require('fs').writeFileSync(`${process.env.FOTOS_SAIDA}/${a}.pdf`, Buffer.from((await page.evaluate(x => window[x], k)).split('base64,')[1], 'base64'))
})

test('painel do ninho no mapa: a aba Fotos mostra a foto, ou diz por que não', async ({ page }) => {
  await relatorio(page)
  const abrirFotos = () => page.evaluate(() => { mapaAbrirNinho({ id: 'n3', numero_ninho: 'N-3', especie: 'tracaja', praia_id: 'p1' }); mapaTab('fotos') })
  await abrirFotos()
  await expect(page.locator('#mapa-slide-corpo .bfo-fig')).toHaveCount(11)
  expect(await page.evaluate(() => window._rpc.at(-1).p)).toEqual({ p_ninho_ids: ['n3'] })
  await expect.poll(async () => (await carregadas(page, '#mapa-slide-corpo')).every(Boolean)).toBe(true)
  await expect(page.locator('#mapa-slide-corpo .bfo-tirar')).toHaveCount(0)
})

for (const [tema, largura] of [['claro', 390], ['escuro', 1366]]) test(`legenda e botões legíveis: tema ${tema}, ${largura} px`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 900 })
  await relatorio(page, { tema })
  expect(await textosRuins(page, '#painel-fotos .bfo *')).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const h = (await page.locator('#painel-fotos .bfo-tirar').first().boundingBox()).height
  expect(h).toBeGreaterThanOrEqual(largura === 390 ? 44 : 24)
})

for (const [nome, fotos] of [['sem foto', { fotos: [], totais: {} }], ['sem resposta do banco', null]]) test(`${nome}: o relatório abre igual, sem a seção`, async ({ page }) => {
  await relatorio(page, { fotos })
  await expect(page.locator('#painel-fotos')).toHaveCount(0)
  await page.locator('#tab-btn-detalhado').click()
  await expect(page.locator('#sec-bercario')).toBeVisible()
  await expect(page.locator('#sec-fotos')).toHaveCount(0)
})
