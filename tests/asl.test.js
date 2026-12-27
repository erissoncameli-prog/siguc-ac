// ── ASL Fase 2 (pages/asl.html) ───────────────────────────────────────
// Executar: python3 -m http.server 5500 (na raiz) e npx playwright test tests/asl.test.js
//
// TODOS os dados aqui são inventados (repositório público): fornecedor, demanda e valor não existem.
// Nunca trocar pela planilha real.
//
// O que trava:
//  • leitura: só entram demandas SEMAAC; subitem fica na demanda certa; a dependência vem dos comentários;
//  • contas: as cinco faixas somam sempre o planejado, mesmo com saldo negativo;
//  • tela: filtro por faixa, busca, ficha, texto escapado, 390 px sem rolagem lateral;
//  • planilha nova só é gravada depois da confirmação; arquivo sem demanda da SEMA é recusado;
//  • Livro e Mapa: gasto por tipo soma o realizado, área do bloco segue o planejado, tema gravado pela função;
//  • gravação barrada pela RLS (zero linhas) não vira "salvo"; quem só consulta não vê botão de editar.
const fs = require('node:fs')
const path = require('node:path')
const ExcelJS = require('../js/vendor/exceljs-4.4.0.bare.min.js')
const { test, expect } = require('@playwright/test')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')

const cod = (n, uo = 'SEMAAC') => `DE-ASL2-POA3-${uo}-2026-${n}`
function demanda(c, nome, planejado, realizado, situacao, tdr = 'N/A', uo) {
  const l = Array(20).fill(null)
  Object.assign(l, { 0: cod(c, uo), 2: `Atividade ${c}`, 5: nome, 6: planejado, 7: realizado, 9: '1', 10: new Date('2026-01-05'), 11: new Date('2026-12-31'), 12: situacao, 14: tdr, 16: 'N/A', 17: 'N/A', 18: 'N/A', 19: 'N/A' })
  return l
}
const item = (n, metodo, situacao, fornecedor, planejado, realizado) => [null, n, null, null, null, metodo, null, situacao, fornecedor, null, planejado, realizado]
const EXECUCAO = [
  ['POA 3 - Execução'], ['Name'],
  demanda('0001', 'DEMANDA <b>UM</b>', 1000, 300, 'Em andamento'), ['Subitems', 'Name'],
  item(`TDR-ASL2-POA3-SEMAAC-2026-0001_Estudo`, 'TDR', 'Contrato', 'EMPRESA FICTICIA', 500, 0),
  item(`P1-ASL2-POA3-SEMAAC-2026-0001`, 'PRODUTO', 'Finalizado', 'EMPRESA FICTICIA', 200, 200),
  item(`P2-ASL2-POA3-SEMAAC-2026-0001`, 'PRODUTO', '', 'EMPRESA FICTICIA', 300, 0),
  item(`PC-ASL2-POA3-SEMAAC-2026-0001_Bens`, 'PC', 'Processos de Aquisições', '', 150, 0),
  demanda('0002', 'DEMANDA DOIS', 2000, 0, 'Preparação Técnica', 'Parado (condicionado)'),
  demanda('0003', 'DEMANDA TRES', 800, 0, 'Parada'),
  demanda('0001', 'DE OUTRO ESTADO', 99999, 0, 'Em andamento', 'N/A', 'SEMASPA'), ['Subitems', 'Name'],
  item('RAR-OUTRO', 'RAR', 'Finalizado', '', 5, 5),
  demanda('0004', 'DEMANDA QUATRO', 100, 140, 'Em andamento'),
]
const COMENTARIOS = [['Item ID', 'Item Name'], [1, cod('0003'), null, null, null, null, `Atividade condicionada à demanda ${cod('0002')}`]]

async function planilha(execucao = EXECUCAO, comentarios = COMENTARIOS) {
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('execução').addRows(execucao)
  wb.addWorksheet('comentários').addRows(comentarios)
  return Buffer.from(await wb.xlsx.writeBuffer())
}

const PEND = [
  { id: 'p1', acao: 'Pendência <i>vencida</i>', com_quem: 'Setor A', demanda: '0002', prazo: '2020-01-10', valor: 2000, obs: 'Anotação', feito: false },
  { id: 'p2', acao: 'Pendência feita', com_quem: null, demanda: null, prazo: null, valor: null, obs: null, feito: true },
]

async function abrir(page, { editar = true, linhas = 1, erro = null, vazia = false, tema = 'claro' } = {}) {
  await page.route('**/*', r => (new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort()))
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(o => {
    localStorage.setItem('siguc_tema', o.tema)
    window.__gravou = []
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), { get(t, k) {
      if (k === 'rpc') return (fn, args) => {
        if (fn === 'asl_dados') return Promise.resolve(o.erro ? { data: null, error: o.erro } : { data: { pode_editar: o.editar, nomes: { '0002': 'Nome curto' }, pendencias: o.PEND,
          planilha: o.vazia ? null : { id: 'a', nome: 'teste.xlsx', enviada_em: '2026-02-01T03:00:00Z', demandas: aslLer([o.EXECUCAO.map(l => l.map(x => (/T00:00:00/.test(x) ? new Date(x) : x))), o.COMENTARIOS]) }, anterior: o.vazia ? null : { id: 'b', nome: 'velha.xlsx' } }, error: null })
        if (fn.startsWith('asl_')) { window.__gravou.push([fn, args]); return Promise.resolve({ data: 'novo', error: null }) }
        return t.rpc(fn, args)
      }
      if (k === 'from') return tab => {
        if (!tab.startsWith('asl_')) return t.from(tab)
        return { update(v) { this.v = ['update', v]; return this }, insert(v) { this.v = ['insert', v]; return this }, eq(c, v) { this.onde = [c, v]; return this },
          select() { window.__gravou.push([...this.v, this.onde || null]); return Promise.resolve({ data: Array(o.linhas).fill({ id: 'x' }), error: null }) } }
      }
      return t[k]
    } })
  }, { editar, linhas, erro, vazia, tema, PEND, EXECUCAO, COMENTARIOS })
  await page.goto(`${BASE}/pages/asl.html`)
  await page.locator(erro ? '#asl .mesa-nota' : '#asl h1').waitFor({ timeout: 20_000 })
}
const gravou = page => page.evaluate(() => window.__gravou)
const enviar = async (page, buffer) => page.locator('#asl-arquivo').setInputFiles({ name: 'nova.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })

test('leitura e contas: só a SEMA, dependência pelos comentários e faixas que fecham', async ({ page }) => {
  await abrir(page)
  const r = await page.evaluate(([e, c]) => { const d = aslLer([e, c]), m = aslCalcular(d); return { d, t: m.total, n: m.contratos.length, pago: m.contratos[0].pago, f: m.lista.map(x => x.f), raiz: m.cadeias.map(x => [x.raiz.c, x.presas.map(p => p.c)]) } }, [EXECUCAO, COMENTARIOS])
  expect(r.d.map(x => [x.c, x.itens.length, x.espera])).toEqual([['0001', 4, ''], ['0002', 0, ''], ['0003', 0, '0002'], ['0004', 0, '']])
  expect(r.raiz).toEqual([['0002', ['0003']]])
  expect([r.n, r.pago]).toEqual([1, 200])
  expect(r.f[0]).toEqual({ realizado: 300, contratado: 300, compra: 150, sem: 250, parado: 0 })
  expect(r.f[3].sem).toBe(-40)
  expect(r.t).toMatchObject({ planejado: 3900, realizado: 440, saldo: 3460, parado: 2800 })
  expect(r.t.realizado + r.t.contratado + r.t.compra + r.t.sem + r.t.parado).toBe(r.t.planejado)
})

test('tela: faixas, busca, ficha e texto escapado', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('#asl h1')).toContainText('De cada R$')
  await expect(page.locator('#asl-dem-tit')).toHaveText('Parado ou preso a outra: 2 demandas')
  await page.locator('.asl-faixas button', { hasText: 'Em processo de compra' }).click()
  await expect(page.locator('#asl-dem-corpo tr')).toHaveCount(1)
  await expect(page.locator('#asl-dem-corpo')).toContainText('0001 Demanda <b>um</b>')
  await page.locator('#asl-busca').fill('nome curto')
  await expect(page.locator('#asl-dem-corpo tr')).toHaveCount(1)
  await page.getByRole('button', { name: 'Ver todas' }).click()
  await expect(page.locator('#asl-dem-corpo tr')).toHaveCount(4)
  await expect(page.locator('#asl-dem-corpo tr', { hasText: '0004' }).locator('.asl-neg')).toContainText('−R$')
  await page.locator('#asl-dem-corpo').getByRole('button', { name: /^0001/ }).click()
  await expect(page.locator('#asl-janela')).toContainText('Subitens (4)')
  await expect(page.locator('#asl-janela')).toContainText('05/01/2026 a 31/12/2026')
  await page.keyboard.press('Escape')
  await expect(page.locator('#asl-janela.aberto')).toHaveCount(0)
})

test('pendências: vencida em vermelho, salvar, marcar e excluir com confirmação', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('#asl-pend .asl-neg')).toContainText('10/01/2020 (vencido)')
  await page.locator('#asl-nova').click()
  await page.getByRole('textbox', { name: 'Ação' }).fill('Nova ação')
  await page.locator('#asl-janela [name=demanda]').selectOption('0003')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.locator('#asl-janela')).toHaveCount(0)
  await page.locator('[data-feito=p1]').click()
  await expect.poll(async () => (await gravou(page)).length).toBe(2)
  await page.getByRole('button', { name: 'Pendência <i>vencida</i>' }).click()
  await page.locator('#asl-excluir').click()
  expect((await gravou(page)).length).toBe(2)
  await page.getByRole('button', { name: 'Excluir', exact: true }).last().click()
  await expect(page.locator('#asl-janela')).toHaveCount(0)
  const g = await gravou(page)
  expect(g[0]).toEqual(['insert', { acao: 'Nova ação', com_quem: null, demanda: '0003', prazo: null, valor: null, obs: null }, null])
  expect(g[1]).toEqual(['update', { feito: true }, ['id', 'p1']])
  expect(g[2]).toEqual(['update', { excluida_em: expect.any(String) }, ['id', 'p1']])
})

test('gravação com zero linhas não é tratada como salva', async ({ page }) => {
  await abrir(page, { linhas: 0 })
  await page.locator('#asl-nova').click()
  await page.getByRole('textbox', { name: 'Ação' }).fill('Não grava')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Não foi possível salvar')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Ação' })).toHaveValue('Não grava')
})

test('planilha: só grava depois de confirmar; a de outro órgão é recusada', async ({ page }) => {
  await abrir(page)
  await enviar(page, await planilha(EXECUCAO.slice(10, 13)))
  await expect(page.getByText('Não encontrei demandas da SEMA Acre')).toBeVisible()
  await page.keyboard.press('Escape')
  await enviar(page, await planilha())
  await expect(page.getByText('Planejado: R$ 3.900,00 (hoje: R$ 3.900,00)')).toBeVisible()
  expect(await gravou(page)).toEqual([])
  await page.getByRole('button', { name: 'Usar planilha nova' }).click()
  await expect.poll(async () => (await gravou(page)).length).toBe(1)
  const [fn, { p }] = (await gravou(page))[0]
  expect([fn, p.nome, p.demandas.length, p.demandas[0].itens.length, p.demandas[0].inicio, p.demandas[2].espera]).toEqual(['asl_planilha_enviar', 'nova.xlsx', 4, 4, '2026-01-05', '0002'])
  await page.locator('#asl-voltar').click()
  await page.getByRole('button', { name: 'Voltar', exact: true }).click()
  await expect.poll(async () => (await gravou(page))[1]).toEqual(['asl_planilha_usar', { p_id: 'b' }])
})

test('quem só consulta não vê botão de editar; sem acesso e sem planilha dizem o que fazer', async ({ page, context }) => {
  await abrir(page, { editar: false })
  await expect(page.locator('#asl-enviar, #asl-nova, #asl-voltar, [data-edita]')).toHaveCount(0)
  await expect(page.locator('[data-feito=p1]')).toBeDisabled()
  const p2 = await context.newPage()
  await abrir(p2, { erro: { code: '42501', message: 'sem acesso' } })
  await expect(p2.locator('#asl')).toContainText('Peça a liberação')
  const p3 = await context.newPage()
  await abrir(p3, { vazia: true })
  await expect(p3.locator('#asl h1')).toHaveText('Nenhuma planilha carregada')
  await enviar(p3, await planilha())
  await expect(p3.getByText('Demandas: 4', { exact: true })).toBeVisible()
})

// Gastos inventados: 0001 tem 300 gastos e 200 explicados por subitem; 0004 tem 140 sem subitem.
test('Livro: filtro, ordem, demanda aberta e gasto que soma o realizado', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await abrir(page)
  await page.getByRole('tab', { name: 'Livro de demandas' }).click()
  await expect(page).toHaveURL(/#livro$/)
  await expect(page.locator('#asl-p-mesa')).toBeHidden()
  const linhas = () => page.locator('#asl-livro-corpo tr').evaluateAll(l => l.map(x => x.dataset.linha))
  expect(await linhas()).toEqual(['0002', '0003', '0001', '0004'])          // maior saldo primeiro
  await expect(page.locator('#asl-aberta')).toContainText('140%')           // abre na que passou do planejado
  await page.locator('[data-ordem=realizado]').click()
  expect(await linhas()).toEqual(['0001', '0004', '0002', '0003'])
  await expect(page.locator('[data-col=realizado]')).toHaveAttribute('aria-sort', 'descending')
  await page.locator('[data-sit="Em andamento"]').click()
  expect(await linhas()).toEqual(['0001', '0004'])
  await expect(page.locator('#asl-livro-pe')).toContainText('1.100')
  await page.locator('[data-abre="0001"]').click()
  await expect(page.locator('#asl-aberta')).toContainText('Consultorias (TDR e produtos), 1 item')
  await expect(page.locator('#asl-aberta')).toContainText('Diferença sem subitem')
  expect(await page.evaluate(() => [aslGastos(_asl.m.lista).reduce((s, x) => s + x.v, 0), _asl.m.total.realizado])).toEqual([440, 440])
  expect(await page.locator('#asl-p-livro b, #asl-p-livro i').filter({ hasText: 'UM' }).count()).toBe(0)
})

test('Mapa: área dos blocos segue o planejado, sem tema vai à parte e mudar o tema grava', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await abrir(page)
  await page.evaluate(() => { _asl.d.temas = { '0001': 'ucs', '0002': 'restauracao', '0003': 'restauracao' }; aslAba('mapa') })
  await expect(page.locator('.asl-tema h2')).toHaveText(['Restauração', 'Unidades de conservação', 'Sem tema'])
  const razao = await page.evaluate(() => {
    const a = c => { const r = document.querySelector(`.asl-blocos [data-ficha="${c}"]`).getBoundingClientRect(); return r.width * r.height }
    return a('0002') / a('0003')
  })
  expect(razao).toBeGreaterThan(2.4); expect(razao).toBeLessThan(2.6)       // 2000 ÷ 800
  await expect(page.locator('.asl-blocos button[tabindex="0"]')).toHaveCount(1)
  await page.locator('.asl-blocos [data-ficha="0002"]').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.asl-blocos [data-ficha="0003"]')).toBeFocused()
  await page.locator('.asl-blocos [data-ficha="0001"]').click()
  await page.locator('#asl-tema').selectOption('biodiversidade')
  await expect.poll(async () => (await gravou(page)).at(-1)).toEqual(['asl_tema_definir', { p_codigo: '0001', p_tema: 'biodiversidade' }])
  await expect(page.locator('.asl-tema h2')).toHaveText(['Restauração', 'Biodiversidade', 'Sem tema'])
})

for (const tema of ['claro', 'escuro']) {
  test(`cabe em 390 px sem rolar de lado (${tema})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await abrir(page, { tema })
    const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    for (const aba of ['livro', 'mapa', 'mesa']) {
      await page.locator(`#asl-aba-${aba}`).click()
      expect(await sobra()).toBeLessThanOrEqual(0)
    }
    await page.locator('#asl-dem-corpo .asl-link').first().click()
    expect(await sobra()).toBeLessThanOrEqual(0)
  })
}
