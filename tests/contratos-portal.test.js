// Contratos no portal nacional (js/contratos-portal.js): nome curto e tipo sugeridos, o que se traz, o que fica de fora, o vencido que foi prorrogado, e a aparência. Dados inventados, gerados pelas funções do banco.
// Servidor: python3 -m http.server 5500. Rodar com --config scripts/visual/pw.config.js.
const { test, expect } = require('@playwright/test')
const { DADOS, contratos } = require('./fixtures/contratos.js')
const textosRuins = require('./fixtures/contraste.js')
const { ctrNoPortal } = require('../js/contratos.js')
const toast = page => page.locator('body > div[style*="z-index:9999"], body > div[style*="z-index: 9999"]').last()
const k = n => `00000000000000-2-${String(n).padStart(6, '0')}/2026`
const abrir = async (page, op = {}) => { await contratos(page, op); await page.click('[data-ctr="portal"]'); await page.locator('#cpo .ctp-resumo, #cpo .alert').first().waitFor() }
const linha = (page, n) => page.locator(`[data-k="${k(n)}"]`)
const pedidos = (page, fn) => page.evaluate(fn => window.__RPC.filter(x => x[0] === fn).map(x => x[1]), fn)
const LISTA = (mudar = {}) => ({ ct_portal_lista: { ...DADOS.portal, ...mudar } })

test('endereço no site do portal sai do número de controle', () => {
  expect(ctrNoPortal('12345678000190-2-000792/2024')).toBe('https://pncp.gov.br/app/contratos/12345678000190/2024/792')
  expect(ctrNoPortal('qualquer coisa')).toBe(''); expect(ctrNoPortal(null)).toBe('')
})

test('o botão diz quantos esperam, e só quem cuida dos contratos o vê', async ({ page }) => {
  await contratos(page); await expect(page.locator('[data-ctr="portal"]')).toHaveText(/Portal nacional \(4\)/)
  await contratos(page, { quem: 'fiscal' }); await expect(page.locator('.imt-linha').first()).toBeVisible(); await expect(page.locator('[data-ctr="portal"]')).toHaveCount(0)
})
test('o aviso do sino abre a janela direto, e o endereço fica limpo', async ({ page }) => {
  await contratos(page, { busca: '?portal=1' }); await expect(page.locator('#cpo .ctp-resumo')).toContainText('4 contratos valendo que ainda não estão aqui'); expect(page.url()).not.toContain('portal')
  await contratos(page, { busca: '?portal=1', quem: 'resumo' }); await expect(page.locator('.imt-linha').first()).toBeVisible(); await expect(page.locator('#cpo')).toHaveCount(0)
})
test('sem nenhum contrato, a tela manda começar pelo portal', async ({ page }) => {
  await contratos(page, { mudar: v => { v.dados.contratos = [] } })
  await expect(page.locator('#ctr-lista')).toContainText('Comece pelo portal nacional: 4 contratos estão valendo lá. Ou traga a planilha')
})

test('sugere nome curto e como cada contrato funciona', async ({ page }) => {
  await abrir(page)
  const v = async n => [await linha(page, n).locator('[data-cpo="nome"]').inputValue(), await linha(page, n).locator('[data-cpo="tipo"]').inputValue()]
  expect(await v(2)).toEqual(['Café torrado e moído', 'consumo']); expect(await v(3)).toEqual(['Acesso à internet via satélite', 'mensal'])
  expect(await v(4)).toEqual(['', 'unica'])   // no portal, o objeto repetia o nome da empresa
  const nomes = await page.evaluate(() => ['Contratação, sob demanda, de pessoa jurídica para prestação de serviços de lavagem de veículos, motos e barcos', 'AQUISIÇÃO DE MATERIAIS DE CONSUMO (LIMPEZA E HIGIENE)', 'Contratação de empresa para prestação de serviços terceirizados e continuados de apoio técnico, administrativo e operacional, com disponibilização de mão de obra',
    'Contrato tem por objeto a Contratação de empresa especializada na confecção de uniformes para atender a Secretaria', 'Aquisição de 1 balança', '', null].map(x => cpoNome(x, 'Empresa')))
  expect(nomes).toEqual(['Lavagem de veículos, motos e barcos', 'Materiais de consumo (limpeza e higiene)', 'Apoio técnico, administrativo e operacional', 'Confecção de uniformes', '1 balança', '', ''])
  expect(await page.evaluate(() => [{ objeto: 'Serviços de jardinagem', valor_mensal: 10 }, { objeto: 'Aquisição de aparelhos de ar condicionado' }, { objeto: 'Serviços de coleta', itens: 3 }, { objeto: 'Aquisição de gêneros alimentícios' }, { objeto: 'Serviços de jardinagem' }].map(cpoTipo))).toEqual(['mensal', 'unica', 'consumo', 'consumo', 'mensal'])
})

test('traz só os marcados, com o nome e o tipo que a pessoa deixou', async ({ page }) => {
  await abrir(page)
  const ok = page.locator('.imt-janela [data-ok]')
  await expect(ok).toHaveText('Trazer 4 contratos')
  await linha(page, 2).locator('[data-cpo="nome"]').fill('Café da copa'); await linha(page, 4).locator('[data-cpo="nome"]').fill('Uniformes'); await linha(page, 4).locator('[data-cpo="tipo"]').selectOption('consumo')
  await linha(page, 5).locator('[data-cpo="sim"]').uncheck(); await linha(page, 3).locator('[data-cpo="sim"]').uncheck()
  await expect(ok).toHaveText('Trazer 2 contratos'); await expect(linha(page, 2).locator('[data-cpo="nome"]')).toHaveValue('Café da copa')
  await expect(linha(page, 3).locator('[data-cpo="sim"]')).toBeFocused()
  await ok.click()
  await expect(page.locator('#cpo')).toHaveCount(0); await expect(toast(page)).toContainText('2 contratos trazidos')
  const p = (await pedidos(page, 'ct_portal_trazer'))[0].p
  expect(p.trazer).toHaveLength(2)
  expect(p.trazer).toEqual(expect.arrayContaining([{ controle: k(2), tipo: 'consumo', objeto: 'Café da copa' }, { controle: k(4), tipo: 'consumo', objeto: 'Uniformes' }]))
  expect((await pedidos(page, 'ct_dados')).length).toBe(2)   // a lista foi lida de novo
})
test('nada marcado não traz; se o banco recusa, a janela fica', async ({ page }) => {
  await abrir(page, { respostas: { ct_portal_trazer: { erro: 'contratos: Café do Exemplo: o fim é antes do início.' } } })
  for (const n of [3, 4, 5]) await linha(page, n).locator('[data-cpo="sim"]').uncheck()
  const ok = page.locator('.imt-janela [data-ok]'); await expect(ok).toHaveText('Trazer 1 contrato'); await ok.click()
  await expect(toast(page)).toContainText('o fim é antes do início'); await expect(page.locator('#cpo')).toBeVisible(); await expect(ok).toBeEnabled()
  await linha(page, 2).locator('[data-cpo="sim"]').uncheck(); await expect(ok).toBeDisabled()
})

test('o que já venceu fica à parte e só entra com a data da prorrogação', async ({ page }) => {
  await abrir(page)
  await expect(linha(page, 6)).toHaveCount(0)
  await page.getByLabel('Mostrar 1 que já venceu pela data do portal').check()
  await expect(linha(page, 6)).toBeVisible(); await expect(linha(page, 6).locator('[data-cpo="sim"]')).not.toBeChecked(); await expect(linha(page, 6).locator('[data-cpo="fim"]')).toHaveCount(0)
  await linha(page, 6).locator('[data-cpo="sim"]').check()
  const fim = linha(page, 6).locator('[data-cpo="fim"]'), ok = page.locator('.imt-janela [data-ok]'); await expect(fim).toBeFocused()
  await ok.click(); await expect(toast(page)).toContainText('Diga até quando o contrato 210/2025 foi prorrogado'); expect(await pedidos(page, 'ct_portal_trazer')).toEqual([])
  await fim.fill('2026-12-01'); await ok.click(); expect(await pedidos(page, 'ct_portal_trazer')).toEqual([])   // data que já passou também não serve
  await fim.fill('2027-10-31'); await ok.click(); await expect(page.locator('#cpo')).toHaveCount(0)
  expect((await pedidos(page, 'ct_portal_trazer'))[0].p.trazer.find(x => x.controle === k(6))).toEqual({ controle: k(6), tipo: 'mensal', objeto: 'Apoio técnico, administrativo e operacional', terceirizado: true, fim: '2027-10-31' })
})
test('escondeu os vencidos: o que estava marcado lá não vai', async ({ page }) => {
  await abrir(page)
  const c = page.locator('#cpo-venc'); await c.check(); await linha(page, 6).locator('[data-cpo="sim"]').check(); await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Trazer 5 contratos')
  await c.uncheck(); await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Trazer 4 contratos'); await expect(c).toBeFocused()
})
test('terceirização: a marca é sugerida pelo texto, some se o contrato não é de todo mês, e pode ser tirada', async ({ page }) => {
  await abrir(page); await page.locator('#cpo-venc').check()
  const terc = linha(page, 6).locator('[data-cpo="junto"]'), tipo = linha(page, 6).locator('[data-cpo="tipo"]')
  await expect(linha(page, 3).locator('[data-cpo="junto"]')).toHaveCount(0); await linha(page, 6).locator('[data-cpo="sim"]').check(); await expect(terc).toBeChecked()
  await tipo.selectOption('unica'); await expect(terc).toHaveCount(0); await expect(tipo).toBeFocused()
  await tipo.selectOption('mensal'); await terc.uncheck(); await linha(page, 6).locator('[data-cpo="fim"]').fill('2027-10-31'); await page.click('.imt-janela [data-ok]'); await expect(page.locator('#cpo')).toHaveCount(0)
  expect(JSON.stringify(await pedidos(page, 'ct_portal_trazer'))).not.toContain('terceirizado')
})
test('combustível: vai com a marca da Frota', async ({ page }) => {
  await abrir(page, { respostas: LISTA({ lista: DADOS.portal.lista.filter(x => x.controle === k(2)).map(x => ({ ...x, objeto: 'Contratação de empresa para fornecimento de combustível' })) }) })
  await expect(page.getByLabel(/É de combustível para a frota/)).toBeChecked(); await page.click('.imt-janela [data-ok]'); await expect(page.locator('#cpo')).toHaveCount(0)
  expect((await pedidos(page, 'ct_portal_trazer'))[0].p.trazer).toEqual([{ controle: k(2), tipo: 'consumo', objeto: 'Combustível', combustivel: true }])
})
test('deixar de fora e voltar atrás', async ({ page }) => {
  await abrir(page)
  await linha(page, 5).getByRole('button', { name: 'Não é para trazer' }).click(); await expect(toast(page)).toContainText('Deixado de fora')
  await page.getByLabel('Mostrar 1 deixado de fora').check(); await expect(linha(page, 7).locator('[data-cpo="sim"]')).toHaveCount(0)
  await linha(page, 7).getByRole('button', { name: 'Voltar para a lista' }).click()
  expect((await pedidos(page, 'ct_portal_trazer')).map(x => x.p)).toEqual([{ fora: [k(5)] }, { voltar: [k(7)] }])
})

test('o texto do portal está à mão, e o que vem de lá não vira código na tela', async ({ page }) => {
  const lista = DADOS.portal.lista.map(x => x.controle === k(2) ? { ...x, objeto: 'Aquisição de <img src=x onerror="window.__XSS=1"> café', empresa: '"><img src=x onerror="window.__XSS=1">' } : x)
  await abrir(page, { respostas: LISTA({ lista }) })
  await linha(page, 2).locator('summary').click(); await expect(linha(page, 2)).toContainText('onerror'); expect(await page.evaluate(() => window.__XSS)).toBeUndefined()
  await linha(page, 3).locator('summary').click(); await expect(linha(page, 3).locator('details')).toContainText('para atender as unidades de conservação (Pregão eletrônico 43/2026)')
  const a = linha(page, 3).getByRole('link', { name: 'Abrir no portal nacional' }); await expect(a).toHaveAttribute('href', 'https://pncp.gov.br/app/contratos/00000000000000/2026/3'); await expect(a).toHaveAttribute('rel', 'noopener noreferrer')
})
test('diz quando a consulta veio incompleta, atrasou ou ainda não aconteceu', async ({ page }) => {
  await abrir(page); await expect(page.locator('#cpo')).toContainText('repete toda segunda-feira'); await expect(page.locator('#cpo .imt-alerta')).toHaveCount(0)
  await abrir(page, { respostas: LISTA({ incompleta: true }) }); await expect(page.locator('#cpo .imt-alerta')).toContainText('não respondeu a tudo')
  await abrir(page, { respostas: LISTA({ em: '2026-12-10T10:00:00+00:00' }) }); await expect(page.locator('#cpo .imt-alerta')).toContainText('A consulta está atrasada')
  await abrir(page, { respostas: LISTA({ lista: [], aqui: 9 }) }); await expect(page.locator('#cpo')).toContainText('Tudo o que está valendo no portal já está aqui.'); await expect(page.locator('.imt-janela [data-ok]')).toBeDisabled()
  await contratos(page, { respostas: LISTA({ em: null, lista: [], aqui: 0 }) }); await page.click('[data-ctr="portal"]'); await expect(page.locator('#cpo')).toContainText('A primeira consulta ainda não foi feita')
  await abrir(page, { respostas: { ct_portal_lista: { erro: 'contratos: Só quem cuida dos contratos faz isto.' } } }); await expect(page.locator('#cpo .alert')).toHaveText('Só quem cuida dos contratos faz isto.')
})
test('a ficha leva ao contrato no portal, para quem vê tudo', async ({ page }) => {
  const c = DADOS.gere.dados.contratos.find(x => DADOS.gere.fichas[x.id].portal)
  await contratos(page, { busca: '?item=' + c.id }); await expect(page.getByRole('link', { name: 'Ver no portal nacional' })).toHaveAttribute('href', 'https://pncp.gov.br/app/contratos/00000000000000/2026/1')
  await contratos(page, { busca: '?item=' + c.id, quem: 'resumo' }); await expect(page.locator('.imt-det-topo')).toBeVisible(); await expect(page.getByRole('link', { name: 'Ver no portal nacional' })).toHaveCount(0)
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390]) test(`aparência: ${tema}, ${largura} px`, async ({ page }) => {
  await abrir(page, { tema, largura, respostas: LISTA({ incompleta: true }) })
  await page.locator('#cpo-venc').check(); await linha(page, 6).locator('[data-cpo="sim"]').check(); await page.locator('#cpo-fora').check(); await linha(page, 3).locator('summary').click(); await page.waitForTimeout(280)
  expect.soft(await textosRuins(page, '.imt-ov *:not(:disabled, :disabled *)')).toEqual([])
  expect.soft(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, (b => b.scrollWidth - b.clientWidth)(document.querySelector('.imt-janela .modal-body'))]), 'rola de lado').toEqual([0, 0])
  const min = largura < 700 ? 34 : 24
  expect.soft(await page.locator('.imt-janela :is(button, summary, select, input:not([type=checkbox]), .cpo-marca)').evaluateAll((l, min) => l.filter(e => e.getClientRects().length && e.getBoundingClientRect().height < min).map(e => [e.textContent.trim().slice(0, 30), e.getBoundingClientRect().height]), min), 'baixo demais').toEqual([])
  if (process.env.FOTOS) { await page.locator('.imt-janela .modal-body').evaluate(e => { e.scrollTop = 0 }); await page.screenshot({ path: `${process.env.FOTOS}/portal-${tema}-${largura}.png` }); await page.locator('.imt-janela .modal-body').evaluate(e => { e.scrollTop = e.scrollHeight }); await page.screenshot({ path: `${process.env.FOTOS}/portal-${tema}-${largura}-fim.png` }); await page.keyboard.press('Escape'); await page.screenshot({ path: `${process.env.FOTOS}/portal-${tema}-${largura}-lista.png` }) }
})
