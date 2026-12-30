// Linha do Tempo do Mapa das UCs, na página real (js/mapa-linha-tempo-tela.js). Banco e servidores de imagem falsos.
//
// O QUE ESTE TESTE TRAVA:
//  - o mapa do ano leva TODOS os focos (somados em quadrados), e o total do mapa é o mesmo do cartão; antes eram só os primeiros 1.000;
//  - de longe, os pontos não escondem o desmatamento nem a imagem;
//  - o desmatamento é pedido com o período (sem ele o INPE devolve 2025 em branco) e pintado na cor da legenda;
//  - o que está no mapa entra na legenda e na folha impressa;
//  - a imagem anterior só sai quando a nova chega; a reprodução espera a imagem, para no fim e recomeça;
//  - falha de consulta nunca vira zero;
//  - no celular tudo cabe, com o fechar à vista; em tela estreita também; contraste, letra e sem emoji.
const { test, expect } = require('@playwright/test')
const { abrirTempo, irPara, FOCOS, dia } = require('./fixtures/mapa-tempo.js')
const { alerta, foco, PONTO } = require('./fixtures/mapa-alertas.js')
const { EMOJI } = require('./fixtures/mapa-car.js')
const textosRuins = require('./fixtures/contraste.js')

const n = (page, k) => page.locator('#tl-n-' + k), det = (page, k) => page.locator('#tl-d-' + k)
const nota = page => page.locator('#tl-stat')
const noMapa = page => page.evaluate(() => { let t = 0; _tl.focosL?.eachLayer(l => { t += l._tlN || 1 }); return t })

test('ano: números, barras, todos os focos no mapa e a imagem certa', async ({ page }) => {
  const pedidos = await abrirTempo(page)
  await irPara(page, 2024)
  await expect(page.locator('#tl-val')).toHaveText('2024')
  await expect(n(page, 'desmat')).toHaveText('41.135 ha'); await expect(det(page, 'desmat')).toHaveText('5.699 áreas, 08/2023 a 07/2024')
  await expect(n(page, 'focos')).toHaveText('47.805')
  expect(await noMapa(page)).toBe(FOCOS[2024])
  expect(pedidos.some(u => /api\/sentinel\?.*ano=2024/.test(u))).toBe(true)
  await expect(nota(page)).toContainText('Cada ponto soma os focos de um quadrado de 5 km')
  await expect(page.locator('#tl-slider')).toHaveAttribute('aria-valuetext', '2024, desmatamento 41.135 ha, focos de calor 47.805')
  await expect(page.locator('#tl-g-focos .tl-c')).toHaveCount(26)
  expect(await page.locator('#tl-g-focos .tl-c').nth(23).getAttribute('title')).toBe('2024: 47.805 focos')
  // a barra escolhida fica em cima da bolinha da régua
  const x = await page.evaluate(() => { const b = document.querySelector('#tl-g-focos .tl-sel').getBoundingClientRect(), s = document.getElementById('tl-slider'), r = s.getBoundingClientRect(); return [b.left + b.width / 2, r.left + 9 + (r.width - 18) * s.value / s.max] })
  expect(Math.abs(x[0] - x[1])).toBeLessThan(1.5)
  // clicar numa barra leva àquele ano
  await page.locator('#tl-g-focos .tl-c').nth(9).click()
  await expect(page.locator('#tl-val')).toHaveText('2010')
  await expect(nota(page)).toContainText('não compare os focos com os de 2012 em diante')
  await expect.poll(() => pedidos.some(u => /temporal_mosaic_amz_biome/.test(u) && /2010-01-01/.test(decodeURIComponent(u)))).toBe(true)
  await expect(page.locator('#wg-status')).toContainText('Mosaico do INPE · 2010')
  expect(pedidos.filter(u => /gibs/.test(u))).toEqual([])       // foto de um dia não representa um ano
})

test('ano sem dado: "—" com o motivo, sombra na barra e nada desenhado', async ({ page }) => {
  const pedidos = await abrirTempo(page)
  await irPara(page, 2026)
  await expect(n(page, 'desmat')).toHaveText('—'); await expect(det(page, 'desmat')).toHaveText('O INPE ainda não publicou')
  await irPara(page, 2003)
  await expect(det(page, 'desmat')).toHaveText('O INPE conta por ano desde 2008')
  expect(await page.locator('#tl-g-desmat .tl-c').nth(2).getAttribute('class')).toContain('tl-nulo')
  await expect(page.locator('#mapa-legenda')).not.toContainText('Desmatamento de 2003')
  expect(pedidos.filter(u => /year%3D2003|year=2003/.test(u))).toEqual([])
})

test('desmatamento: o pedido leva o período, e a cor é a da legenda na tela e na folha', async ({ page }) => {
  const pedidos = await abrirTempo(page)
  await irPara(page, 2025)
  const u = pedidos.find(x => /yearly_deforestation_biome/.test(x) && /year(=|%3D)2025/i.test(x))
  expect(new URL(u).searchParams.get('time')).toBe('2007-01-01/2100-01-01')
  expect(u).not.toMatch(/tinta|dc2626/i)
  const cor = await page.evaluate(() => { const t = _tlCamada('prodes').getContainer().querySelector('img'); return [getComputedStyle(t).filter, document.querySelector('#mapa-tinta-dc2626 feFlood').getAttribute('flood-color')] })
  expect(cor[0]).toContain('#mapa-tinta-dc2626'); expect(cor[1]).toBe('#dc2626')
  await expect(page.locator('#mapa-legenda')).toContainText('Desmatamento de 2025')
  await expect(page.locator('#mapa-legenda')).toContainText('Focos de calor de 2025')
  await expect(page.locator('#mapa-legenda')).toContainText('Sentinel-2, época seca de 2025')
  const f = await page.evaluate(async () => {
    const lido = folLerMapa([-74, -11.2, -66.6, -7.1], { mapa: mapaL }), tempo = lido.imagens.filter(i => i.def.id.startsWith('tempo:'))
    const px = document.createElement('canvas'); px.width = px.height = 2; px.getContext('2d').fillStyle = '#ffd7b4'; px.getContext('2d').fillRect(0, 0, 2, 2); const fonte = () => px.toDataURL()
    const url = await folQuadroTiles({ W: 10, H: 10, x0: .3, y0: .5, dx: .01, dy: .01 }, fonte, { formato: 'image/png', tinta: tempo[1].camada.options.tinta })
    const img = new Image(); img.src = url; await img.decode(); const c = document.createElement('canvas').getContext('2d'); c.drawImage(img, 0, 0)
    return { ids: tempo.map(i => i.def.id), legenda: folLegendaDoDesenho(lido, tempo.map(i => i.def)).map(i => i.label), pixel: [...c.getImageData(5, 5, 1, 1).data] }
  })
  expect(f.ids).toEqual(['tempo:imagem', 'tempo:prodes'])
  expect(f.legenda).toEqual(expect.arrayContaining(['Focos de calor de 2025', 'Desmatamento de 2025', 'Sentinel-2 · época seca de 2025 · 10 m']))
  expect(f.pixel).toEqual([220, 38, 38, 255])
})

test('desligar uma série tira do mapa e da legenda, sem pedir a imagem de novo', async ({ page }) => {
  const pedidos = await abrirTempo(page)
  await irPara(page, 2022); const antes = pedidos.length
  await page.locator('[data-tl-liga="focos"]').uncheck()
  await expect(page.locator('#mapa-legenda')).not.toContainText('Focos de calor de 2022')
  expect(await noMapa(page)).toBe(0)
  await page.locator('[data-tl-liga="desmat"]').uncheck()
  await expect(page.locator('#mapa-legenda')).not.toContainText('Desmatamento de 2022')
  await page.locator('[data-tl-liga="focos"]').check()
  await expect.poll(() => noMapa(page)).toBe(FOCOS[2022])
  expect(pedidos.length).toBe(antes)
})

test('na vista do estado o ponto cabe no quadrado de 5 km (4 px): maior que isso vira um tapete sobre o desmatamento', async ({ page }) => {
  await abrirTempo(page)
  const r = await page.evaluate(() => { mapaL.setView([-9.5, -70], 7, { animate: false }); const longe = [1, 14, 57].map(_tlRaio); mapaL.setView([-9.5, -70], 10, { animate: false }); return { longe, perto: _tlRaio(14) } })
  expect(r.longe[1]).toBeLessThan(2); expect(r.longe[2]).toBeLessThan(3); expect(r.longe[0]).toBeGreaterThan(.5); expect(r.perto).toBeGreaterThan(4)
  // o crédito das imagens não fica debaixo do cartão
  const [c, a] = await page.evaluate(() => ['#timeline-bar', '.leaflet-control-attribution'].map(q => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom] }))
  expect(a[2] <= c[0] || a[0] >= c[2] || a[3] <= c[1] || a[1] >= c[3]).toBe(true)
})

test('de perto, os focos saem um por um, com dia e satélite; de longe voltam os quadrados', async ({ page }) => {
  const perto = [{ ano: 2022, lat: -9.97, lon: -67.8, source: 'VIIRS_SNPP_SP', frp: 4.2, acq_date: '2022-09-27' }, { ano: 2022, lat: -9.98, lon: -67.81, source: 'MODIS_SP', frp: 31, acq_date: '2022-08-02' }, { ano: 2022, lat: -8, lon: -72, source: 'MODIS_SP', frp: 9, acq_date: '2022-08-02' }]
  await abrirTempo(page, { perto })
  await irPara(page, 2022)
  await page.evaluate(() => { mapaL.setView([-9.975, -67.805], 13, { animate: false }) })
  await expect(nota(page)).toContainText('Focos um por um.')
  expect(await noMapa(page)).toBe(2)
  const p = await page.evaluate(() => { const c = mapaL.latLngToContainerPoint([-9.97, -67.8]), r = mapaL.getContainer().getBoundingClientRect(); return [r.left + c.x, r.top + c.y] })
  await page.mouse.click(...p)
  await expect(page.locator('.leaflet-popup')).toContainText('27/09/2022'); await expect(page.locator('.leaflet-popup')).toContainText('VIIRS'); await expect(page.locator('.leaflet-popup')).toContainText('4,2 MW')
  await page.evaluate(() => { mapaL.closePopup(); mapaL.setView([-9.5, -70], 7, { animate: false }) })
  await expect.poll(() => noMapa(page)).toBe(FOCOS[2022])
  await expect(nota(page)).toContainText('Cada ponto soma')
})

test('a imagem de antes só sai quando a nova chega', async ({ page }) => {
  await abrirTempo(page, { demora: 900 })
  await irPara(page, 2020)
  const antes = await page.evaluate(() => { window.__a = _tl.vagas.imagem.atual; return !!__a })
  expect(antes).toBe(true)
  await page.evaluate(() => { _tlIr(20) })
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => [mapaL.hasLayer(__a), !!_tl.vagas.imagem.nova])).toEqual([true, true])
  await expect(page.locator('#tl-gira')).toBeVisible()
  await expect.poll(() => page.evaluate(() => [mapaL.hasLayer(__a), !!_tl.vagas.imagem.nova])).toEqual([false, false])
  await expect(page.locator('#tl-gira')).toBeHidden()
  // andar depressa não deixa imagem sobrando
  await page.evaluate(async () => { for (const i of [3, 9, 17, 21]) { _tlIr(i); await new Promise(r => setTimeout(r, 200)) } })
  await page.waitForTimeout(260); await page.evaluate(() => _tl.desenho)
  expect(await page.evaluate(() => { let t = 0; mapaL.eachLayer(l => { if (l instanceof L.TileLayer && /sentinel|temporal_mosaic/.test(l._url + (l.wmsParams?.layers || ''))) t++ }); return t })).toBe(1)
})

test('reproduzir: espera a imagem de cada ano, para no fim e recomeça do início', async ({ page }) => {
  await abrirTempo(page, { demora: 1500 })
  await page.locator('#tl-vel').selectOption('600')
  await irPara(page, 2024)
  const t0 = Date.now()
  await page.locator('#tl-play').click()
  await expect(page.locator('#tl-play')).toHaveAttribute('aria-label', 'Parar')
  await expect(page.locator('#tl-val')).toHaveText('2026', { timeout: 15000 })
  expect(Date.now() - t0).toBeGreaterThan(1950)      // sem esperar a imagem (1,5 s), dois passos levariam 1,4 s
  await expect(page.locator('#tl-play')).toHaveAttribute('aria-label', 'Reproduzir', { timeout: 10000 })
  await expect(page.locator('#tl-val')).toHaveText('2026')
  await page.locator('#tl-play').click()
  await expect(page.locator('#tl-val')).toHaveText('2001')
  await page.locator('#tl-slider').press('ArrowRight')       // mexer na régua para a reprodução
  await expect(page.locator('#tl-play')).toHaveAttribute('aria-label', 'Reproduzir')
})

test('falha: diz que não foi possível consultar, nunca zero nem "ainda não publicou"', async ({ page }) => {
  await abrirTempo(page, { falhaTempo: ['anos', 'mapa'] })
  await irPara(page, 2024)
  for (const k of ['desmat', 'focos']) { await expect(n(page, k)).toHaveText('—'); await expect(det(page, k)).toHaveText('Não foi possível consultar') }
  await expect(nota(page)).toContainText('Os focos não carregaram no mapa.')
})

const meioDia = (d, onde, sat) => { const f = foco('FIRMS', 0, onde, sat); f.data_hora = new Date(Date.parse(dia(d) + 'T17:00:00Z')).toISOString(); return f }
test('dias: a série do período, os marcadores do dia e o período escolhido', async ({ page }) => {
  const pedidos = await abrirTempo(page, { firms: [meioDia(25, PONTO.fora), meioDia(25, PONTO.federal), meioDia(25, PONTO.fora, 'N'), meioDia(24, PONTO.fora)], deter: [alerta('desmatamento', 'baixa', 12, 25, PONTO.fora)] })
  await page.locator('#tl-m-dias').check()
  await expect(page.locator('#tl-g-focos .tl-c')).toHaveCount(31)
  await irPara(page, dia(25))
  await expect(n(page, 'desmat')).toHaveText(/ ha$/)
  const sat = dia(25) >= '2026-11-02' ? 2 : 1       // um VIIRS por vez, como na série de anos
  expect(await page.evaluate(() => [_tl.focosL.getLayers().length, _tl.deterL.getLayers().length])).toEqual([sat, 1])
  expect(pedidos.some(u => u.includes(`/default/${dia(25)}/`))).toBe(true)
  await expect(page.locator('#mapa-legenda')).toContainText(`Alertas de desmatamento de ${dia(25).split('-').reverse().join('/')}`)
  await page.evaluate(() => { _tl.deterL.getLayers()[0].openPopup() })
  await expect(page.locator('.leaflet-popup')).toContainText('Analisar')
  await irPara(page, dia(1))
  await expect(det(page, 'desmat')).toHaveText('O INPE ainda não publicou este dia')
  await page.locator('#tl-periodo').selectOption('90')
  await expect(page.locator('#tl-g-focos .tl-c')).toHaveCount(91)
  await expect(page.locator('#tl-val')).toHaveText(dia(1).split('-').reverse().join('/'))      // o dia escolhido continua
})

// Às 19h30 do Acre já é o dia seguinte em Londres: a régua abria num dia sem foto
for (const fuso of ['America/Rio_Branco', 'UTC', 'Asia/Tokyo']) test.describe(fuso, () => {
  test.use({ timezoneId: fuso })
  test('dias: a régua usa o dia do Acre e abre no último dia com foto', async ({ page }) => {
    await page.clock.setFixedTime('2026-12-30T00:30:00Z')
    const pedidos = await abrirTempo(page)
    await page.evaluate(() => tlSetModo('dias'))
    await expect.poll(() => pedidos.find(u => /gibs/.test(u)) || '').toContain('/default/2026-12-28/')
    await expect(page.locator('#tl-val')).toHaveText('28/12/2026')
    await irPara(page, '2026-12-29')
    await expect(det(page, 'focos')).toHaveText('Até agora, hoje'); await expect(nota(page)).toContainText('A foto de hoje ainda não saiu.')
    expect(await page.evaluate(() => _tl.serie.at(-1).chave)).toBe('2026-12-29')
  })
})

test('dias: escolher datas de outro ano, com os erros ditos na tela', async ({ page }) => {
  await abrirTempo(page, { perto: [{ ano: 2023, lat: -9.97, lon: -67.8, source: 'VIIRS_SNPP_SP', frp: 4.2, acq_date: '2023-09-10' }] })
  await page.evaluate(() => tlSetModo('dias')); await page.locator('#tl-periodo').selectOption('datas')
  const datas = async (a, b) => { for (const [id, v] of [['#tl-ini', a], ['#tl-fim', b]]) { await page.locator(id).fill(v); await page.locator(id).dispatchEvent('change') } }
  await datas('2023-09-20', '2023-09-01'); await expect(page.locator('#tl-datas-er')).toHaveText('A primeira data vem depois da segunda.')
  await datas('2021-01-01', '2023-09-01'); await expect(page.locator('#tl-datas-er')).toHaveText('Escolha um período de até um ano.')
  await datas('2023-09-01', '2023-09-20'); await expect(page.locator('#tl-datas-er')).toHaveText('')
  await expect(page.locator('#tl-g-focos .tl-c')).toHaveCount(20)
  await irPara(page, '2023-09-10')
  expect(await page.evaluate(() => _tl.focosL.getLayers().length)).toBe(1)
  await expect(det(page, 'desmat')).toHaveText('Por dia, só desde 08/2024')
})

test('dias: a consulta do período falhou, os números saem do que veio para o mapa', async ({ page }) => {
  await abrirTempo(page, { falhaTempo: ['dias'], firms: [meioDia(3, PONTO.fora)] })
  await page.evaluate(() => tlSetModo('dias')); await irPara(page, dia(4))
  await expect(n(page, 'focos')).toHaveText('0')
  await irPara(page, dia(3)); await expect(n(page, 'focos')).toHaveText('1')
  expect(await page.locator('#tl-g-focos .tl-nulo').count()).toBeGreaterThan(20)
})

test('abrir, arrastar, voltar ao lugar e fechar; a comparação de imagens toma o lugar', async ({ page }) => {
  await abrirTempo(page); await irPara(page, 2024)      // cartão já na altura final
  const caixa = () => page.locator('#timeline-bar').boundingBox(), a = await caixa()
  await page.mouse.move(a.x + 420, a.y + 26); await page.mouse.down(); await page.mouse.move(a.x + 380, a.y - 120, { steps: 5 }); await page.mouse.up()
  const b = await caixa(); expect(Math.round(a.y - b.y)).toBeGreaterThan(100)
  await page.mouse.dblclick(b.x + 420, b.y + 26)
  await expect.poll(async () => Math.round((await caixa()).y)).toBe(Math.round(a.y))
  await page.locator('#tl-recolher').click(); expect((await caixa()).height).toBeLessThan(110)
  await page.locator('#tl-fechar').click()
  await expect(page.locator('#timeline-bar')).toBeHidden(); await expect(page.locator('#tl-fab')).toBeFocused()
  expect(await page.evaluate(() => { let t = 0; mapaL.eachLayer(l => { if (l instanceof L.TileLayer && /sentinel|prodes/.test(l._url)) t++; if (l._tlN) t++ }); return t })).toBe(0)
  await expect(page.locator('#mapa-legenda')).not.toContainText('Focos de calor')
  await page.evaluate(() => { toggleTimeline(); cmpAbrir() })
  await expect(page.locator('#timeline-bar')).toBeHidden()
})

for (const [nome, o, preparo] of [['celular', { celular: true }], ['gaveta e painel do imóvel abertos', {}, () => { wgAbrirTema('alertas'); abrirDetalhesCAR(_carFeatures[0]) }]]) {
  test(`cabe na tela: ${nome}`, async ({ page }) => {
    await abrirTempo(page, o)
    if (preparo) await page.evaluate(preparo)
    for (const modo of ['anos', 'dias']) {
      await page.evaluate(m => tlSetModo(m), modo); await page.waitForTimeout(400)
      const r = await page.evaluate(() => {
        const c = document.getElementById('timeline-bar').getBoundingClientRect(), f = []
        document.querySelectorAll('#timeline-bar :is(button, select, input, b, small, strong, p)').forEach(e => {
          const q = e.getBoundingClientRect(); if (!q.width || e.closest('[hidden]')) return
          if (q.left < c.left - 1 || q.right > c.right + 1 || q.bottom > c.bottom + 1) f.push(e.id || e.className)
          if (/BUTTON|SELECT/.test(e.tagName)) { const no = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (!e.contains(no)) f.push('coberto: ' + e.id) }
        })
        return { f, dentro: c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, lado: document.documentElement.scrollWidth - innerWidth }
      })
      expect(r).toEqual({ f: [], dentro: true, lado: 0 })
    }
  })
}

test('contraste, letra e sem emoji, nos anos e nos dias', async ({ page }) => {
  await abrirTempo(page)
  for (const modo of ['anos', 'dias']) {
    await page.evaluate(m => tlSetModo(m), modo); await page.waitForTimeout(500)
    expect(await textosRuins(page, '#timeline-bar *, #tl-fab, #tl-fab *')).toEqual([])
    expect(await page.locator('#timeline-bar').innerText()).not.toMatch(EMOJI)
    expect(await page.evaluate(() => [...document.querySelectorAll('#timeline-bar *')].filter(e => /Fraunces/.test(getComputedStyle(e).fontFamily)).length)).toBe(0)
  }
})
