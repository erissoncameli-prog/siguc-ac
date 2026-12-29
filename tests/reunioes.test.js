// ── Painel de reuniões (migration 458) ──
// Executar: npx playwright test tests/reunioes.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL (aba Reuniões de pages/tarefas.html) com o que as funções do banco devolvem (tests/fixtures/reunioes.json). Quem vê cada reunião, a trava de
// 5 respostas e a lotação escrita de qualquer jeito são testados no banco (supabase/tests/tarefas/local/50_painel.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. As contas batem com a soma feita à mão sobre os mesmos dados, em todo filtro; reunião em que ninguém assinou não derruba o comparecimento.
// 2. O número de "Pede atenção" = linhas depois do clique; filtro no endereço volta igual; valor estranho no endereço é ignorado.
// 3. Quem não é chefia não vê nem pede o público; resposta de um filtro antigo não aparece no novo; menos de 5 respostas não vira gráfico.
// 4. O relatório não leva nome de ninguém nem o assunto de reunião restrita.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { DADOS, setor, mesa } = require('./fixtures/reunioes.js')
const textosRuins = require('./fixtures/contraste.js')
const R = require('../js/reunioes.js'), T = require('./fixtures/tarefas.js')

const D = DADOS.diretora, DEUC = setor('DEUC'), f = (x = {}) => R.reuFiltro(x, D), corpo = page => page.locator('#re-corpo'), linhas = page => page.locator('#re-lista tbody tr')
const chamadas = page => page.evaluate(() => window.__RPC.filter(x => x[0] === 'reunioes_publico').map(x => x[1]))
const reuniao = x => ({ id: 'x', dia: '2026-12-10', titulo: 'X', setor: DEUC, projeto: '', estado: 'realizada', decidida: true, chamados: 2, sem_resposta: 0, feitas: 0, abertas: 0, vencidas: 0, presencas: [], ...x })

test.describe('Contas', () => {
  test('períodos: o que chega até hoje não tem fim; ano passado tem', () => {
    const p = per => R.reuPeriodo({ per, de: '', ate: '' }, '2026-12-28')
    expect([p('mes'), p('3m'), p('12m'), p('ano'), p('passado'), p('tudo')]).toEqual([{ de: '2026-12-01' }, { de: '2026-10-01' }, { de: '2026-01-01' }, { de: '2026-01-01' }, { de: '2025-01-01', ate: '2025-12-31' }, {}])
    expect(R.reuPeriodo({ per: '3m' }, '2027-01-02')).toEqual({ de: '2026-11-01' }); expect(R.reuPeriodo({ per: '12m' }, '2027-01-02')).toEqual({ de: '2026-02-01' })
    expect(R.reuPeriodoNome({ per: 'passado' }, '2026-12-28')).toBe('de 01/01/2025 a 31/12/2025')
  })
  test('valor estranho no endereço é ignorado', () => {
    expect(f({ per: 'x', setor: 'apagado', projeto: 'Outro', pede: 'nada', de: '2026-01-01' })).toEqual({ per: '12m', de: '', ate: '', setor: '', projeto: '', pede: '' })
    expect(f({ per: 'datas', de: '2026-13', ate: '2026-05-01', setor: DEUC, projeto: '-', pede: 'vencida' })).toEqual({ per: 'datas', de: '', ate: '2026-05-01', setor: DEUC, projeto: '-', pede: 'vencida' })
  })
  test('a soma à mão dá o mesmo, em cada setor e projeto', () => {
    for (const x of [{}, { setor: DEUC }, { setor: setor('DIMA') }, { projeto: 'ASL Fase 2' }, { projeto: '-' }, { per: 'datas', de: '2026-05-01', ate: '2026-09-30' }]) {
      const l = D.reunioes.filter(r => (!x.setor || r.setor === x.setor) && (!x.projeto || r.projeto === (x.projeto === '-' ? '' : x.projeto)) && (!x.de || (r.dia >= x.de && r.dia <= x.ate))), c = R.reuContas(R.reuFiltrar(D, f(x)))
      let real = 0, pres = 0, da = 0, cham = 0, feitas = 0, todas = 0; const pessoas = new Set()
      for (const r of l) if (r.estado === 'realizada') { real++; feitas += r.feitas; todas += r.feitas + r.abertas; for (const [quem, , foi] of r.presencas) { pres++; da += foi; pessoas.add(quem) } if (r.presencas.length) cham += r.chamados }
      expect(c, JSON.stringify(x)).toMatchObject({ realizadas: real, presencas: pres, pessoas: pessoas.size, tarefas: todas, feitas, comparecimento: Math.round(da / cham * 100), concluidas: Math.round(feitas / todas * 100) })
      const o = R.reuOrigens(D, l); expect(o.sema.total + o.fora.total).toBe(pres); expect(R.reuColunas(l, f(x), D.hoje).reduce((s, m) => s + m.presencas, 0)).toBe(pres)
    }
  })
  test('ninguém assinou não é 0%; sem tarefa não é 0%', () => {
    expect(R.reuContas([reuniao(), reuniao({ presencas: [[1, 0, 1]] })])).toMatchObject({ realizadas: 2, comparecimento: 50, concluidas: null }); expect(R.reuContas([reuniao()]).comparecimento).toBeNull()
  })
  test('meses sem reunião aparecem com zero; período longo vira por ano', () => {
    const l = [reuniao({ dia: '2026-11-03' }), reuniao({ dia: '2027-02-03' })], m = R.reuColunas(l, { per: 'tudo' }, '2027-02-10')
    expect(m.map(x => x.rotulo + x.ano)).toEqual(['nov2026', 'dez', 'jan2027', 'fev']); expect(m.map(x => x.reunioes)).toEqual([1, 0, 0, 1])
    expect(R.reuColunas([reuniao({ dia: '2025-01-03' }), ...l], { per: 'tudo' }, '2027-02-10').map(x => [x.rotulo, x.reunioes])).toEqual([['2025', 1], ['2026', 1], ['2027', 1]])
  })
  test('muitos lugares: 8 e uma linha com o resto', () => {
    const d = { origens: Array.from({ length: 12 }, (_, i) => ({ nome: 'Lugar ' + String.fromCharCode(65 + i), sema: false })) }, o = R.reuOrigens(d, [reuniao({ presencas: d.origens.map((_, i) => [i, i, 0]) })])
    expect(o.fora.linhas.length).toBe(9); expect(o.fora.linhas[8]).toEqual({ nome: 'Outros 4 lugares', n: 4 }); expect(o.fora.todos.length).toBe(12)
  })
})

test.describe('Tela', () => {
  test('números, meses e lista', async ({ page }) => {
    await mesa(page); await expect(page.locator('.re-kpis')).toContainText('14'); const c = R.reuContas(R.reuFiltrar(D, f()))
    expect(await page.locator('.re-kpis .kpi-valor').allTextContents()).toEqual([String(c.realizadas), String(c.presencas), c.comparecimento + '%', c.concluidas + '%'])
    await expect(page.locator('.re-frase')).toHaveText('As reuniões do seu setor e dos que ficam abaixo dele.'); await expect(page.locator('.re-colunas').first().locator('li')).toHaveCount(11)
    await expect(linhas(page)).toHaveCount(10); await expect(page.locator('#re-lista')).toContainText('As 10 mais recentes de 17'); await page.locator('[data-re="todas"]').click(); await expect(linhas(page)).toHaveCount(17); await expect(linhas(page).nth(10).locator('a')).toBeFocused()
    await expect(page.getByRole('link', { name: 'Capacitação de monitores' })).toHaveAttribute('href', 'tarefas.html?item=' + D.reunioes.find(r => r.titulo === 'Capacitação de monitores').id)
  })
  test('pede atenção: o número é o de linhas depois do clique, e outro clique tira', async ({ page }) => {
    await mesa(page)
    for (const k of Object.keys(R.REU_ATENCAO)) {
      const b = page.locator('#re-ver-' + k), n = +await b.locator('b').textContent(); expect(n).toBe(D.reunioes.filter(R.REU_ATENCAO[k].vale).length)
      await b.click(); await expect(linhas(page)).toHaveCount(n); await expect(b).toHaveAttribute('aria-pressed', 'true'); await expect(b).toBeFocused(); expect(page.url()).toContain('pede=' + k)
      await b.click(); await expect(linhas(page)).toHaveCount(10); expect(page.url()).not.toContain('pede=')
    }
  })
  test('filtros valem para tudo, vão para o endereço e voltam dele', async ({ page }) => {
    await mesa(page); await page.selectOption('#re-projeto', 'Fundo Amazônia'); await expect(linhas(page)).toHaveCount(2); await expect(page.locator('#re-publico')).toContainText('13 respostas em 17 presenças')
    expect((await chamadas(page)).pop()).toEqual({ p_de: '2026-01-01', p_ate: null, p_setor: null, p_projeto: 'Fundo Amazônia' })
    const url = new URL(page.url()); await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.goto('about:blank'); await page.goto(url.href)
    await expect(page.locator('#re-projeto')).toHaveValue('Fundo Amazônia'); await expect(linhas(page)).toHaveCount(2)
    await page.selectOption('#re-projeto', '-'); await expect.poll(async () => (await chamadas(page)).pop()).toMatchObject({ p_projeto: '' })
  })
  test('escolher as datas começa pelo período que estava na tela', async ({ page }) => {
    await mesa(page); await page.selectOption('#re-per', 'datas'); await expect(page.locator('#re-per')).toBeFocused(); await expect(page.locator('#re-de')).toHaveValue('2026-01-01'); await expect(page.locator('#re-ate')).toHaveValue('2026-12-28')
    await page.fill('#re-de', '2026-05-01'); await page.fill('#re-ate', '2026-05-31'); await expect(linhas(page)).toHaveCount(2); await expect(corpo(page)).not.toContainText('Reuniões por mês')   // um mês só: não há o que comparar
    await page.fill('#re-ate', '2026-05-02'); await expect(corpo(page)).toContainText('Nenhuma reunião com estes filtros'); await page.getByRole('button', { name: 'Limpar filtros' }).click(); await expect(page.locator('#re-per')).toHaveValue('12m'); await expect(linhas(page)).toHaveCount(10); expect(new URL(page.url()).search).toBe('?ver=reunioes')
  })
  test('clique no setor filtra; a comparação continua com todos', async ({ page }) => {
    await mesa(page); const b = page.locator('#re-s-' + DEUC); await b.click(); await expect(page.locator('#re-setor')).toHaveValue(DEUC); await expect(b).toBeFocused(); await expect(page.locator('.re-cliques li')).toHaveCount(3)
    await expect(page.locator('.re-kpis .kpi-valor').first()).toHaveText('8'); await expect(page.locator('#re-publico')).toContainText('72 respostas'); await expect(page.locator('#re-genero li').filter({ hasText: 'DEBIO' })).toHaveCount(1)
    await page.locator('#re-m-comparecimento').click(); await expect(page.locator('#re-m-comparecimento')).toBeFocused(); await expect(b).toContainText('%'); await b.click(); await expect(page.locator('#re-setor')).toHaveValue('')
  })
  test('quem não é chefia vê o setor, sem o público nem a comparação, e nem pede', async ({ page }) => {
    await mesa(page, { quem: 'tecnica' }); await expect(page.locator('.re-frase')).toHaveText('As reuniões do seu setor.'); await expect(linhas(page)).toHaveCount(5); await expect(page.locator('#re-setor')).toHaveCount(0)
    for (const t of ['Quem participou', 'Gênero', 'Por setor que organizou']) await expect(corpo(page)).not.toContainText(t)
    expect(await chamadas(page)).toEqual([])
  })
  test('menos de 5 respostas: diz por quê e não desenha', async ({ page }) => {
    await mesa(page, { respostas: { reunioes_publico: { n: 4, fora: 2, presencas: 9, sem_pergunta: 0, por_setor: [{ setor: DEUC, n: 4 }] } } }); const p = page.locator('#re-publico')
    await expect(p).toContainText('Há só 4 respostas com estes filtros. Os gráficos aparecem com 5 ou mais.'); await expect(p).toContainText('2 respostas de quem não autorizou ficam de fora'); await expect(p.locator('.re-barras')).toHaveCount(0); await expect(page.locator('#re-genero')).toBeHidden()
  })
  test('resposta de um filtro antigo não aparece no novo', async ({ page }) => {
    await mesa(page); await expect(page.locator('#re-publico')).toContainText('119 respostas')
    await page.evaluate(() => { const antes = db.rpc.bind(db); reRpcLento = reRpc; window.__solta = null; const p = new Promise(r => { window.__solta = r }); db = new Proxy(db, { get: (o, k) => k !== 'rpc' ? o[k] : async (n, a) => { if (a && a.p_projeto === 'ASL Fase 2') await p; return antes(n, a) } }) }).catch(() => {})
    await page.selectOption('#re-projeto', 'ASL Fase 2'); await page.selectOption('#re-projeto', 'Fundo Amazônia'); await expect(page.locator('#re-publico')).toContainText('13 respostas'); await page.evaluate(() => window.__solta && window.__solta()); await page.waitForTimeout(150); await expect(page.locator('#re-publico')).toContainText('13 respostas')
  })
  test('nada ainda, sem setor, sem acesso e sem conexão', async ({ page }) => {
    await mesa(page, { quem: 'sem_nada' }); await expect(page.locator('.re-frase')).toContainText('Você ainda não tem setor'); await expect(corpo(page)).toContainText('Marque a primeira'); await expect(page.locator('[data-re="baixar"], .re-filtros')).toHaveCount(0)
    const outra = async o => { await page.unrouteAll({ behavior: 'ignoreErrors' }); const p = await page.context().newPage(); await mesa(p, o); return p }
    let p = await outra({ nivel: 'sem_acesso' }); await expect(p.locator('.fade-in')).toContainText('não inclui o Painel de Tarefas'); expect(await p.evaluate(() => window.__RPC)).toEqual([])
    p = await outra({ respostas: { reunioes_painel: { erro: 'tarefa: Falhou a rede' } } }); await expect(p.locator('#re-corpo')).toContainText('O painel não carregou: Falhou a rede'); await expect(p.getByRole('button', { name: 'Tentar de novo' })).toBeVisible()
    p = await outra({ respostas: { reunioes_publico: { erro: 'tarefa: Falhou a rede' } } }); await expect(p.locator('#re-publico')).toContainText('Esta parte não carregou'); await expect(p.locator('.re-kpis')).toContainText('14')
  })
  test('assunto com código não vira código; só marcada, sem número inventado', async ({ page }) => {
    const mal = '<img src=x onerror="window.__mal=1">'
    await mesa(page, { dados: { reunioes: [reuniao({ estado: 'marcada', decidida: false, sem_resposta: 2, titulo: mal, dia: '2027-01-10' })], origens: [] } })
    await expect(linhas(page).locator('a')).toHaveText(mal); await expect(corpo(page)).toContainText('Nenhuma reunião aconteceu ainda neste período.'); await expect(page.locator('.re-kpis')).toHaveCount(0); expect(await page.evaluate(() => window.__mal)).toBeUndefined()
  })
})

test.describe('Junto com as tarefas', () => {
  // a 1ª reunião do painel passa a ser uma das que estão na lista de tarefas (18, já realizada)
  const comFicha = { reunioes: D.reunioes.map(r => r.titulo === 'Capacitação de monitores' ? { ...r, id: T.ID(18) } : r) }, leituras = page => page.evaluate(() => window.__RPC.filter(x => x[0] === 'reunioes_painel').length)
  test('o nome abre a ficha ali mesmo; voltar para a aba mantém o filtro e não relê à toa', async ({ page }) => {
    await mesa(page, { dados: comFicha, busca: '?setor=' + setor('DEBIO') }); await expect(linhas(page)).toHaveCount(5); await linhas(page).getByRole('link', { name: 'Capacitação de monitores' }).click()
    await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText(T.COM_REUNIOES.detalhes[T.ID(18)].titulo); await expect(page.locator('[data-modo="tarefas"]')).toHaveAttribute('aria-selected', 'true'); await expect(page.locator('#tar-grupos [aria-current="true"]')).toHaveCount(1); expect(page.url()).toContain('tarefas.html')
    await page.locator('[data-modo="reunioes"]').click(); await expect(page.locator('#re-setor')).toHaveValue(setor('DEBIO')); await expect(linhas(page)).toHaveCount(5); expect(await leituras(page)).toBe(1)
  })
  test('mudou uma tarefa: o painel relê quando a aba abre de novo', async ({ page }) => {
    await mesa(page, { dados: comFicha }); await expect(linhas(page)).toHaveCount(10); await page.locator('[data-modo="tarefas"]').click(); await page.evaluate(id => tfReler(id), T.ID(18)); await page.locator('[data-modo="reunioes"]').click()
    await expect.poll(() => leituras(page)).toBe(2); await expect(linhas(page)).toHaveCount(10); await page.locator('[data-modo="agenda"]').click(); await page.locator('[data-modo="reunioes"]').click(); expect(await leituras(page)).toBe(2)
  })
  test('Nova reunião abre o formulário sem sair do painel; quem só vê não tem o botão', async ({ page }) => {
    await mesa(page); await page.locator('[data-re="nova"]').click(); await expect(page.locator('.imt-janela .modal-title')).toHaveText('Nova reunião'); await expect(page.locator('#tf-d-dia')).toBeVisible()
    await page.unrouteAll({ behavior: 'ignoreErrors' }); const p = await page.context().newPage(); await mesa(p, { dados: { cria: false } }); await expect(linhas(p)).toHaveCount(10); await expect(p.locator('[data-re="nova"]')).toHaveCount(0)
  })
})

test.describe('Relatório', () => {
  const baixar = async (page, formato) => { await page.locator('[data-re="baixar"]').click(); await page.check(`[name="re-formato"][value="${formato}"]`); const [b] = await Promise.all([page.waitForEvent('download'), page.locator('.imt-janela [data-ok]').click()]); await expect(page.locator('.imt-janela')).toHaveCount(0); return [b.suggestedFilename(), await b.path()] }
  const restrita = { reunioes: D.reunioes.map(r => r.titulo === 'Capacitação de monitores' ? { ...r, restrita: true } : r) }
  test('PDF com os filtros, os números e as reuniões', async ({ page }) => {
    await mesa(page, { dados: restrita }); const [nome, arquivo] = await baixar(page, 'pdf'); expect(nome).toBe('sigabio-reunioes-2026-12-28.pdf')
    if (process.env.REUNIOES_SAIDA) fs.copyFileSync(arquivo, process.env.REUNIOES_SAIDA + '/reunioes.pdf')
    const { PDFParse } = require('pdf-parse'), p = new PDFParse({ data: fs.readFileSync(arquivo) }), { text } = await p.getText(), t = text.replace(/\s+/g, ' '); await p.destroy()
    for (const x of ['Período: de 01/01/2026 a 28/12/2026. Setores: DEBIO, DEUC, DIMA. Projeto: todos.', '119 respostas em 136 presenças', 'Comunidade Barra', 'Gênero em cada setor', 'Oficina do plano de manejo', 'Reunião restrita', 'Pessoa de Teste']) expect(t).toContain(x)
    expect(t).not.toContain('Capacitação de monitores'); expect(t).not.toMatch(/Pessoa Exemplo|\bcis\b|\btrans\b/)
  })
  test('Excel com o filtro de setor', async ({ page }) => {
    await mesa(page, { dados: restrita, busca: '?setor=' + DEUC }); const [nome, arquivo] = await baixar(page, 'xlsx'); expect(nome).toMatch(/\.xlsx$/)
    const abas = await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); return Object.fromEntries(wb.worksheets.map(w => [w.name, w.getSheetValues().slice(1).map(l => l.slice(1))])) }, fs.readFileSync(arquivo).toString('base64'))
    expect(Object.keys(abas)).toEqual(['Resumo', 'Reuniões', 'Por mês', 'Por setor', 'De onde são', 'Público']); expect(abas['Reuniões'].length).toBe(1 + D.reunioes.filter(r => r.setor === DEUC).length); expect(abas['Por setor'].slice(1).map(l => l[0])).toEqual(['DEUC'])
    expect(abas.Resumo[2]).toEqual(['Reuniões realizadas', 8]); expect(JSON.stringify(abas)).not.toContain('Pessoa Exemplo')
  })
  test('sem reunião realizada, avisa em vez de baixar vazio', async ({ page }) => {
    await mesa(page, { dados: { reunioes: [reuniao({ estado: 'marcada', dia: '2027-01-10' })] } }); await page.locator('[data-re="baixar"]').click(); await expect(page.locator('body')).toContainText('Não há reunião realizada'); await expect(page.locator('.imt-janela')).toHaveCount(0)
  })
})

for (const tema of ['claro', 'escuro']) for (const largura of [320, 390, 768, 1366]) test(`${largura} ${tema}: contraste, letra, toque e nada de lado`, async ({ page }) => {
  await mesa(page, { tema, largura, busca: '?per=datas&de=2026-01-01&ate=2026-12-28&setor=' + DEUC }); await expect(page.locator('#re-publico')).toContainText('72 respostas')
  await page.locator('[data-re="baixar"]').click(); await page.locator('.imt-janela [data-ok]').waitFor(); await page.waitForTimeout(200)
  expect(await textosRuins(page, ':is(.re, .imt-janela) *:not(:disabled, :disabled *)')).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  // número ou nome que não cabe na própria caixa
  expect(await page.locator('.re :is(b, .re-nome, .re-colunas span, .re-pilha i, button)').evaluateAll(l => l.filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.outerHTML.slice(0, 80)))).toEqual([])
  const minimo = largura < 700 ? 40 : 24
  expect(await page.locator('.re :is(button, select, input, .btn), .imt-janela button').evaluateAll((l, m) => l.filter(b => b.offsetParent && b.getBoundingClientRect().height < m).map(b => b.outerHTML.slice(0, 80)), minimo)).toEqual([])
})
