// ── Biomonitor · Fotos do app nos relatórios (migration 445, js/biomonitor-fotos.js) ──
// Trava: (1) a foto aparece com autorização, na proporção dela e com legenda, no Painel, no Detalhado, no Científico e no mapa;
// (2) "Tirar" vale em todos os relatórios e na volta à página; (3) imprimir espera as fotos e nada passa da folha;
// (4) os PDFs levam as fotos; (5) sem foto, ou sem resposta, o relatório abre igual. O lado do banco: supabase/tests/biomonitor/50_fotos_relatorio.sql e 60_fotos_da_mesa.sql;
// (6) as da mesa (js/biomonitor-fotos-mesa.js): saem todas, com legenda, e só quem edita põe, corrige e exclui.
const { test, expect } = require('@playwright/test')
const { abrir, FOTOS, FOTOS_MESA } = require('./fixtures/biomonitor-tela.js')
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

for (const [nome, fotos, nivel] of [['sem foto, para quem só vê', { fotos: [], totais: {} }, 'visualizar'], ['sem resposta do banco', null, 'editar']]) test(`${nome}: o relatório abre igual, sem a seção`, async ({ page }) => {
  await relatorio(page, { fotos, nivel })
  await expect(page.locator('#painel-fotos')).toHaveCount(0)
  await page.locator('#tab-btn-detalhado').click()
  await expect(page.locator('#sec-bercario')).toBeVisible()
  await expect(page.locator('#sec-fotos')).toHaveCount(0)
})

// ── Fotos da temporada, postas pela mesa ──
const JPG = { name: 'soltura.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64') }
const gravado = page => page.evaluate(() => window._rpc.filter(r => r.nome === 'bio_fotos_mesa_salvar').map(r => r.p))
const janela = async (page, op = {}) => { await relatorio(page, { fotos: FOTOS_MESA, ...op }); await page.locator('#painel-fotos').getByRole('button', { name: 'Pôr ou corrigir fotos' }).click(); return page.getByRole('dialog', { name: 'Fotos: Quelônios 2026/2027' }) }

test('fotos da mesa: saem todas, antes das do app, com legenda; sem data diz que não há', async ({ page }) => {
  await relatorio(page, { fotos: FOTOS_MESA })
  const p = page.locator('#painel-fotos')
  await expect(p.locator('.bfo-tit')).toHaveText(['Nascimento', 'Berçário', 'Soltura'])
  await expect(p.locator('.bfo-fig')).toHaveCount(9)                          // 3 + 1 + (3 da mesa + 2 do app)
  await expect(p.locator('figcaption').nth(3)).toContainText('Data não informada · Pesagem de um filhote')
  await expect(p.locator('figcaption').nth(4)).toContainText('17/12/2026 · Equipe solta os filhotes · Margem do rio Modelo')
  await expect(p.locator('.bfo-nota')).toHaveText('9 de 15 fotos.')
  await expect.poll(async () => (await carregadas(page, '#painel-fotos')).every(Boolean)).toBe(true)
  await page.evaluate(() => { window._feitos = []; window._biopdfAbrirPreview = pdf => window._feitos.push((pdf.output().match(/\/Subtype \/Image/g) || []).length) })
  await page.evaluate(() => bioGerarPDFPainel())
  expect(await page.evaluate(() => window._feitos[0])).toBeGreaterThanOrEqual(9)
})

test('pôr, corrigir e excluir: uma gravação só, com o arquivo na pasta da temporada', async ({ page }) => {
  const j = await janela(page)
  await expect(j.locator('.bfm-foto')).toHaveCount(4)
  await expect.poll(() => j.locator('.bfm-foto img').evaluateAll(l => l.every(i => i.naturalWidth > 0))).toBe(true)
  await j.locator('#bfm-t1').fill('Filhotes chegam ao rio')
  await j.locator('#bfm-arq').setInputFiles([JPG])
  await expect(j.locator('.bfm-foto')).toHaveCount(5)
  await expect(j.locator('#bfm-t1')).toHaveValue('Filhotes chegam ao rio')    // redesenhar não perde o que foi digitado
  await expect(j.locator('#bfm-e4')).toHaveValue('bercario')                   // repete a anterior
  await j.locator('#bfm-e4').selectOption('soltura'); await j.locator('#bfm-d4').fill('2026-12-17'); await j.locator('#bfm-t4').fill('Foto nova')
  await j.locator('.bfm-foto').first().getByRole('button', { name: 'Excluir' }).click()
  await page.getByRole('alertdialog').or(page.locator('.modal-overlay').last()).getByRole('button', { name: 'Excluir', exact: true }).last().click()
  await expect(j.locator('.bfm-foto')).toHaveCount(4)
  expect(await gravado(page)).toEqual([])                                     // nada antes de Salvar
  const lidas = () => page.evaluate(() => window._rpc.filter(r => r.nome === 'bio_fotos_temporada').length), antes = await lidas()
  await j.getByRole('button', { name: 'Salvar' }).click()
  await expect(j).toBeHidden()
  const [g] = await gravado(page)
  expect(g.p_temporada_id).toBe('t1'); expect(g.p_excluir).toEqual(['m0'])
  expect(g.p_fotos).toEqual([{ id: 'm1', etapa: 'soltura', data: '2026-12-17', lugar: '', legenda: 'Filhotes chegam ao rio' },
    { caminho: expect.stringMatching(/^temporada\/[0-9a-f-]{36}\.(jpg|webp)$/), etapa: 'soltura', data: '2026-12-17', lugar: '', legenda: 'Foto nova' }])
  expect(await page.evaluate(() => window._arq)).toEqual([['enviou', 'biomonitor-fotos', g.p_fotos[1].caminho, expect.any(String), expect.any(String)], ['apagou', 'biomonitor-fotos', 'temporada/m0.jpg']])
  await expect.poll(lidas).toBe(antes + 1)                                     // o relatório se atualiza sozinho
})

test('recusa do banco: a janela fica, com o motivo, e o arquivo enviado é apagado', async ({ page }) => {
  const j = await janela(page)
  await page.evaluate(() => { window.__SALVAR_FALHA = 'a data da foto precisa ficar entre 27/03/2026 e 28/12/2026.' })
  await j.locator('#bfm-arq').setInputFiles([JPG])
  await j.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Não foi salvo: a data da foto precisa ficar entre')).toBeVisible()
  await expect(j.locator('.bfm-foto')).toHaveCount(5)
  const a = await page.evaluate(() => window._arq)
  expect(a.map(x => x[0])).toEqual(['enviou', 'apagou']); expect(a[1][2]).toBe(a[0][2])
  await page.keyboard.press('Escape')                                          // fechar com algo por salvar pergunta antes
  await expect(j).toBeVisible()
})

test('quem só vê não tem o botão; sem foto, quem edita tem por onde pôr, e isso não vai para o papel', async ({ page }) => {
  await relatorio(page, { fotos: FOTOS_MESA, nivel: 'visualizar' })
  await expect(page.locator('#painel-fotos .bfo-fig')).toHaveCount(9)
  await expect(page.locator('[data-bfm-abrir]')).toHaveCount(0)
  await relatorio(page, { fotos: { fotos: [], totais: {} } })
  await expect(page.locator('#painel-fotos')).toContainText('Nenhuma foto nesta seleção.')
  await expect(page.locator('#painel-fotos').getByRole('button', { name: 'Pôr ou corrigir fotos' })).toBeVisible()
  expect(await imprimir(page)).toEqual([])
  await expect(page.locator('#painel-fotos')).toBeHidden()
  await terminar(page)
  await abrir(page, 'analise-cientifica-biomonitor', { dados: DADOS, fotos: FOTOS_MESA })
  await page.locator('#acf-aplicar').click()
  await expect(page.locator('#ac-crescimento .bfo-fig')).toHaveCount(6)
  await expect(page.locator('[data-bfm-abrir]')).toHaveCount(0)
})

for (const [tema, largura] of [['claro', 390], ['escuro', 1366]]) test(`janela das fotos: tema ${tema}, ${largura} px`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 900 })
  const j = await janela(page, { tema })
  expect(await textosRuins(page, '.imt-janela *')).toEqual([])
  expect(await j.locator('.modal-body').evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0)
  await expect.poll(async () => (await j.locator('.bfm-por').boundingBox()).height).toBeGreaterThanOrEqual(largura === 390 ? 44 : 24)   // a janela abre animada
  if (process.env.FOTOS_SAIDA) await page.screenshot({ path: `${process.env.FOTOS_SAIDA}/janela-${tema}-${largura}.png` })
})
