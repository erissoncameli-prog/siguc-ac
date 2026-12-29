// ── Visão Geral: a tela inicial ──
// Executar: npx playwright test tests/visao-geral.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL (pages/dashboard.html) com um banco falso que aplica os filtros, recusa coluna inexistente e corta em 1.000 linhas (tests/fixtures/visao-geral.js).
//
// O QUE ESTE TESTE TRAVA
// 1. Consulta que falha avisa e mostra "—", nunca zero (a tela antiga pedia coluna que não existe e mostrou 0 alertas por meses).
// 2. Alerta conta pela data em que aconteceu, inclusive além de 1.000 linhas; prazo vencido conta só o do DEUC.
// 3. Uma conta só: aberta é toda ocorrência não resolvida nem arquivada; crítica é só a crítica. A de fora do filtro é dita, não escondida.
// 4. Quem não tem acesso a pesquisas ou a tarefas não vê número zerado delas.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { TABELAS, UCS, alertas, mesa } = require('./fixtures/visao-geral.js')
const T = require('./fixtures/tarefas.js'), textosRuins = require('./fixtures/contraste.js')
const { vgContas, vgAtencao, vgArea } = require('../js/visao-geral.js'), { tarResumo, tarProxima } = require('../js/tarefas.js')

const kpis = page => page.locator('#vg-kpis .kpi-valor').allTextContents(), linhas = page => page.locator('#vg-tabela tbody tr'), atencao = page => page.locator('#vg-atencao')
const oc = (id, severidade, status, uc_id) => ({ id, severidade, status, uc_id })

test.describe('Contas', () => {
  const d = (x = {}) => ({ unidades: UCS.filter(u => u.ativo), ocorrencias: [], alertas: [], pesquisas: [], projetos: [], prazos: 0, ...x })
  test('área: milhões, mil ou hectares', () => { expect([5400120, 1442849, 47065, 843, 0].map(h => vgArea(h).join(' '))).toEqual(['5,4 milhões de hectares', '1,44 milhões de hectares', '47 mil hectares', '843 hectares', '0 hectares']) })
  test('o que não carregou fica sem número e fora da frase do que está zerado', () => {
    const c = vgContas(d({ alertas: null, prazos: null }), '', '2026-12-21'); expect([c.alertas, c.recentes, c.noAcre, c.prazos]).toEqual([null, null, null, null]); expect(vgAtencao(c)).toEqual({ itens: [], zerados: 'Nenhuma ocorrência aberta.' })
  })
  test('ocorrência fora do filtro é dita; em "todas" entra a que não é de unidade nenhuma', () => {
    const x = d({ ocorrencias: [oc('1', 'critica', 'aberta', 'lago'), oc('2', 'alta', 'aberta', 'chico'), oc('3', 'baixa', 'aberta', null)] })
    const e = vgContas(x, 'estadual', '2026-12-21'); expect([e.ocorrencias, e.criticas, e.ocorrenciasFora]).toEqual([1, 1, 2]); expect(vgAtencao(e).itens[0].slice(0, 2)).toEqual([1, 'ocorrência aberta, 1 crítica']); expect(vgAtencao(e).zerados).toContain('Fora destas unidades há mais 2 ocorrências abertas.')
    expect(vgContas(x, '', '2026-12-21').ocorrencias).toBe(3)
  })
  test('para você: os mesmos números da tela de Tarefas; próxima reunião só a que é da pessoa', () => {
    const l = T.COM_REUNIOES.lista, agora = Date.parse('2026-12-28T10:00:00-05:00'); expect(tarResumo(l, '2026-12-28')).toEqual({ sua: 5, venceu: 1, reunioes: 2, aprovar: 1 }); expect(tarProxima(l, agora).id).toBe(T.ID(16))
    const so = x => tarProxima([{ ...l.find(d => d.id === T.ID(20)), ...x }], agora); expect(so({}).id).toBe(T.ID(20))
    for (const x of [{ papel: 'super' }, { papel: 'setor' }, { situacao: 'cancelada' }, { reuniao: { ...l.find(d => d.id === T.ID(20)).reuniao, resposta: 'nao_vou' } }]) expect(so(x)).toBe(null)
  })
})

test.describe('Tela', () => {
  test('abre nas estaduais, com os números, os gráficos e a lista', async ({ page }) => {
    await mesa(page); await expect(linhas(page)).toHaveCount(9); expect(await kpis(page)).toEqual(['10', '922', '7', '0']); await expect(page.locator('#vg-e-estadual')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#vg-kpis')).toContainText('1 de proteção integral, 9 de uso sustentável'); await expect(page.locator('#vg-kpis')).toContainText('6 de queimada e 1 de desmatamento'); await expect(page.locator('#vg-kpis')).toContainText('3 arquivadas')
    await expect(atencao(page).locator('a')).toHaveText(['3 alertas nos últimos 7 dias, em APA Lago do Amapá']); await expect(atencao(page).locator('a')).toHaveAttribute('href', 'mapa.html?tema=alertas'); await expect(atencao(page)).toContainText('Nenhuma ocorrência aberta, nenhum prazo vencido e nenhuma pesquisa com pendência.')
    await expect(page.locator('#vg-alertas li:has(b)')).toHaveText([/^APA Lago do Amapá5/, /^Floresta Estadual do Afluente2/]); expect(await linhas(page).locator('a').first().getAttribute('href')).toBe('unidades.html?item=lago')
    expect(await page.locator('.vg-tab th').allTextContents()).toEqual(['Unidade', 'Alertas', 'Área (ha)'])   // coluna só de traços não aparece
    await page.locator('[data-vg="todas"]').click(); await expect(linhas(page)).toHaveCount(10); await expect(linhas(page).nth(9).locator('a')).toBeFocused(); await expect(page.locator('#vg-lista')).not.toContainText('Unidade desativada')
  })
  test('o filtro muda tudo, vai para o endereço e volta dele', async ({ page }) => {
    await mesa(page); await page.locator('#vg-e-todas').click(); await expect(page.locator('#vg-e-todas')).toBeFocused(); expect(await kpis(page)).toEqual(['13', '2,03', '19', '0']); await expect(page.locator('#vg-kpis')).toContainText('No Acre todo, 201'); await expect(linhas(page).first()).toContainText('RESEX Chico Mendes'); await expect(linhas(page).first()).toContainText('Reserva Extrativista, federal')
    expect(new URL(page.url()).search).toBe('?esfera=todas'); await page.locator('#vg-e-municipal').click(); expect(await kpis(page)).toEqual(['1', '843', '0', '0']); await expect(page.locator('#vg-alertas')).toContainText('Nenhum alerta nestas unidades.'); await expect(atencao(page)).toContainText('Nenhum alerta nos últimos 7 dias')
    const url = page.url(); await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.goto('about:blank'); await page.goto(url); await expect(page.locator('#vg-e-municipal')).toHaveAttribute('aria-pressed', 'true'); await page.locator('#vg-e-estadual').click(); expect(new URL(page.url()).search).toBe('')
  })
  test('conta todos os alertas do período, além de 1.000', async ({ page }) => {
    await mesa(page, { tabelas: { alertas_ambientais: [...alertas('lago', 'queimada', 30, 3), ...alertas(null, 'desmatamento', 1220, 3)] } }); await expect(linhas(page)).toHaveCount(9); expect((await kpis(page))[2]).toBe('30'); await page.locator('#vg-e-todas').click(); await expect(page.locator('#vg-kpis')).toContainText('No Acre todo, 1.250')
  })
  test('o que está aberto ou vencido aparece em vermelho e leva à tela certa', async ({ page }) => {
    const n = (id, tipo, meta) => ({ id, tipo, meta, status: 'enviada', sla_prazo: '2026-12-01T00:00:00Z' })
    await mesa(page, { tabelas: { ocorrencias: [oc('1', 'critica', 'aberta', 'lago'), oc('2', 'alta', 'em_atendimento', 'lago'), oc('3', 'critica', 'resolvida', 'lago'), oc('4', 'critica', 'arquivada', 'lago')], notificacoes: [...TABELAS.notificacoes, n('a', 'car'), n('b', 'sistema', { modulo: 'imac' }), n('c', 'frota')],
      pesquisas: [{ id: 'p', etapa: 'em_campo', uc_id: 'lago', inadimplente: true }] } })
    await expect(atencao(page).locator('a')).toHaveText(['3 alertas nos últimos 7 dias, em APA Lago do Amapá', '2 ocorrências abertas, 1 crítica', '2 avisos com prazo vencido', '1 pesquisa com pendência'])
    expect(await atencao(page).locator('a').evaluateAll(l => l.map(a => a.getAttribute('href')))).toEqual(['mapa.html?tema=alertas', 'mapa.html?tema=ocorrencias', 'painel-gestor.html?visao=avisos', 'pesquisas.html']); await expect(atencao(page).locator('p')).toHaveCount(0)
    expect(await page.locator('.vg-tab th').allTextContents()).toEqual(['Unidade', 'Alertas', 'Ocorrências', 'Pesquisas', 'Área (ha)']); expect((await kpis(page))[3]).toBe('1')
  })
  test('consulta que falha avisa e mostra "—"; tentar de novo resolve', async ({ page }) => {
    await mesa(page, { falha: ['alertas_ambientais', 'ocorrencias'] }); await expect(page.locator('#vg-falhas')).toContainText('Não carregou: ocorrências, alertas.'); expect(await kpis(page)).toEqual(['10', '922', '—', '0'])
    await expect(page.locator('#vg-alertas')).toContainText('Os alertas não carregaram.'); await expect(atencao(page)).not.toContainText(/alerta|ocorrência/); await page.evaluate(() => { window.__FALHA = [] }); await page.locator('[data-vg="de-novo"]').click(); await expect(page.locator('#vg-falhas')).toBeEmpty(); expect((await kpis(page))[2]).toBe('7')
  })
  test('sem as unidades não inventa zero', async ({ page }) => { await mesa(page, { falha: ['unidades_conservacao'] }); await expect(page.locator('#vg-falhas')).toContainText('Não carregou: unidades.'); expect((await kpis(page)).slice(0, 3)).toEqual(['—', '—', '—']) })
  test('para você: tarefas, reuniões e a próxima; nada esperando; sem acesso nem pergunta', async ({ page }) => {
    const itens = page.locator('#vg-voce-itens'); await mesa(page, { tarefas: T.COM_REUNIOES.lista })
    await expect(itens.locator('a')).toHaveText(['5 tarefas esperam por você (1 vencida)', '2 reuniões esperam por você', '1 para você aprovar', /^Reunião hoje das 9h30 às 12h: Oficina do plano de manejo/]); await expect(itens.locator('a').last()).toHaveAttribute('href', 'tarefas.html?item=' + T.ID(16))
    const outra = async o => { const p = await page.context().newPage(); await mesa(p, o); return p }
    let p = await outra({}); await expect(p.locator('#vg-voce')).toContainText('Nenhuma tarefa ou reunião esperando por você agora.')
    p = await outra({ falha: ['tarefas_lista'] }); await expect(p.locator('#vg-voce')).toContainText('O resumo não carregou.'); expect(await kpis(p)).toEqual(['10', '922', '7', '0'])
    p = await outra({ perms: { tarefas: 'sem_acesso' } }); await expect(linhas(p)).toHaveCount(9); await expect(p.locator('#vg-voce')).toHaveCount(0); expect(await p.evaluate(() => window.__PEDIU)).not.toContain('tarefas_lista')
  })
  test('quem não vê pesquisas não recebe um zero; quem não é do DEUC não ganha link para tela fechada', async ({ page }) => {
    await mesa(page, { tabelas: { pesquisas: [], notificacoes: [{ id: 'a', tipo: 'car', status: 'enviada', sla_prazo: '2026-12-01T00:00:00Z' }] }, perms: { monitoramento: 'sem_acesso' } }); await expect(linhas(page)).toHaveCount(9)
    expect(await kpis(page)).toEqual(['10', '922', '7']); await expect(atencao(page)).not.toContainText('pesquisa'); await expect(atencao(page).locator('.vg-item')).toHaveText('1 aviso com prazo vencido'); await expect(atencao(page).locator('a')).toHaveCount(1)
  })
  test('nome com código não vira código', async ({ page }) => {
    const mal = '<img src=x onerror="window.__mal=1">'; await mesa(page, { tabelas: { unidades_conservacao: [{ ...UCS[0], nome: mal }] }, tarefas: T.COM_REUNIOES.lista.map(d => ({ ...d, titulo: mal })) })
    await expect(linhas(page).locator('a')).toHaveText(mal); await expect(page.locator('#vg-voce-itens a').last()).toContainText(mal); expect(await page.evaluate(() => window.__mal)).toBeUndefined()
  })
})

for (const tema of ['claro', 'escuro']) for (const largura of [320, 390, 768, 1366]) test(`${largura} ${tema}: contraste, letra, toque e nada de lado`, async ({ page }) => {
  await mesa(page, { tema, largura, busca: '?esfera=todas', tarefas: T.COM_REUNIOES.lista, tabelas: { alertas_ambientais: [...TABELAS.alertas_ambientais, ...alertas('macaua', 'degradacao', 6, 3)], ocorrencias: [oc('1', 'critica', 'aberta', 'lago')] } }); await expect(linhas(page)).toHaveCount(9); await expect(page.locator('#vg-voce-itens a').first()).toBeVisible()
  await page.waitForTimeout(200); expect(await textosRuins(page, '.vg *')).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(await page.locator('.vg :is(b, .vg-nome, button, a, .kpi-valor)').evaluateAll(l => l.filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.outerHTML.slice(0, 80)))).toEqual([])
  expect(await page.locator('.vg-itens b').evaluateAll(l => l.filter(e => e.getClientRects().length && e.offsetHeight > 30).length)).toBe(0)   // número não quebra no meio
  expect(await page.locator('.vg :is(button, a)').evaluateAll((l, m) => l.filter(b => b.offsetParent && b.getBoundingClientRect().height < (b.closest('table') ? 24 : m)).map(b => b.outerHTML.slice(0, 80)), largura < 700 ? 40 : 24)).toEqual([])
})
