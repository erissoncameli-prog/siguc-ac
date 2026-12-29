// ── Chamados de TI: o painel de quem atende (migration 472; js/chamados-painel*.js) ──
// Executar: npx playwright test tests/chamados-painel.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL (aba Painel de pages/chamados.html) com um ano de chamados inventados que saem das funções do banco (tests/fixtures/chamados.json, chave painel).
// O tempo medido no expediente, a reabertura, o corte por data e quem pode ler são testados no banco (supabase/tests/chamados/local/40_painel.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. As contas batem com a soma feita à mão em todo filtro: "chegaram" pelo dia do pedido; prazo, tempo e nota pelo dia em que ficou pronto.
// 2. O número de "Pede atenção" = linhas depois do clique, e não depende do período.
// 3. Filtro no endereço volta igual; valor estranho é ignorado; só vai ao banco de novo para um período mais antigo do que o que já veio.
// 4. Com menos de 5, "3 de 4", nunca porcentagem.
// 5. O relatório não leva o título do chamado nem quem pediu. Quem não atende não vê a aba nem pede os dados.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
test.use({ timezoneId: 'America/Rio_Branco' })
const { DADOS, EQ, P, chamados } = require('./fixtures/chamados.js')
const textosRuins = require('./fixtures/contraste.js')
Object.assign(global, require('../js/reunioes.js'))
const C = require('../js/chamados-painel.js')

const D = DADOS.painel.tudo, f = (x = {}) => C.chpFiltro(x, D), corpo = page => page.locator('#chp-corpo'), linhas = page => page.locator('#chp-lista tbody tr')
const abrir = (page, busca = '', op = {}) => chamados(page, { busca: '?ver=painel' + busca, ...op })
const pedidos = page => page.evaluate(() => window.__RPC.filter(x => x[0] === 'chamados_painel').map(x => x[1].p_de))
const um = x => ({ id: 'x', codigo: 'TI-0900', titulo: 'X', dia: '2026-12-10', fim: null, situacao: 'recebido', parado: null, parado_dias: null, cat: 'rede', pri: 'normal', setor: 'DEUC', quem: '', origem: 'conta', nota: null, reaberto: false, resposta: null, resposta_ok: null, solucao: null, solucao_ok: null, eq: [], venceu: false, ...x })
const pronto = x => um({ situacao: 'encerrado', fim: '2026-12-11', quem: P(15), resposta: 10, resposta_ok: true, solucao: 100, solucao_ok: true, ...x })
const com = l => ({ ...D, chamados: l })

test.describe('Contas', () => {
  test('a soma à mão dá o mesmo, em cada filtro e período', () => {
    for (const x of [{}, { setor: 'DEUC' }, { cat: 'computador', pri: 'normal' }, { quem: P(16) }, { quem: '-' }, { origem: 'qr' }, { per: '3m' }, { per: 'datas', de: '2026-03-01', ate: '2026-06-30' }]) {
      const de = { '3m': '2026-10-01', datas: x.de }[x.per] || '2026-01-01', ate = x.ate || '2026-12-31'
      let chegaram = 0, prontos = 0, noPrazo = 0, reabertos = 0; const tempos = [], notas = []
      for (const r of D.chamados) {
        if (['setor', 'cat', 'pri', 'quem', 'origem'].some(k => x[k] && r[k] !== (x[k] === '-' ? '' : x[k]))) continue
        if (r.dia >= de && r.dia <= ate) chegaram++
        if (r.solucao == null || r.fim < de || r.fim > ate) continue
        prontos++; tempos.push(r.solucao); if (r.solucao_ok) noPrazo++; if (r.reaberto) reabertos++; if (r.nota) notas.push(r.nota)
      }
      const c = C.chpContas(D, f(x)), nome = JSON.stringify(x)
      expect(chegaram, nome).toBeGreaterThan(0)
      expect(c, nome).toMatchObject({ chegaram, resolvidos: prontos, prazo: [noPrazo, prontos], reabertos: [reabertos, prontos] })
      expect(c.notas.reduce((a, b) => a + b, 0), nome).toBe(notas.length)
      if (notas.length) expect(c.nota, nome).toBeCloseTo(notas.reduce((a, b) => a + b, 0) / notas.length, 9); else expect(c.nota).toBeNull()
      const t = tempos.sort((a, b) => a - b), n = t.length
      if (n) { expect(t.filter(v => v <= c.tempo).length, nome).toBeGreaterThanOrEqual(n / 2); expect(t.filter(v => v >= c.tempo).length, nome).toBeGreaterThanOrEqual(Math.floor(n / 2)) } else expect(c.tempo).toBeNull()
      // toda comparação e os meses somam o mesmo total
      for (const k of Object.keys(C.CHP_COMPARA)) if (!x[k]) { const s = C.chpCompara(D, f(x), k); expect([s.reduce((a, b) => a + b.chegaram, 0), s.reduce((a, b) => a + b.resolvidos, 0)], nome + k).toEqual([chegaram, prontos]) }
      const m = C.chpMeses(D, f(x)); expect([m.reduce((a, b) => a + b.chegaram, 0), m.reduce((a, b) => a + b.resolvidos, 0)], nome).toEqual([chegaram, prontos])
    }
  })
  test('chegou num mês e ficou pronto no outro: cada número no seu dia', () => {
    const d = com([pronto({ dia: '2026-11-30', fim: '2026-12-02' })]), nov = f({ per: 'datas', de: '2026-11-01', ate: '2026-11-30' }), dez = f({ per: 'mes' })
    expect(C.chpContas(d, nov)).toMatchObject({ chegaram: 1, resolvidos: 0, tempo: null, prazo: [0, 0] }); expect(C.chpContas(d, dez)).toMatchObject({ chegaram: 0, resolvidos: 1, tempo: 100, prazo: [1, 1] })
  })
  test('cancelado não entra em tempo, prazo nem defeito de equipamento; aberto não tem tempo', () => {
    const d = com([um({ situacao: 'cancelado', eq: [EQ(1)] }), um({ situacao: 'analise', eq: [EQ(1)] }), pronto({ eq: [EQ(1)] })])
    expect(C.chpContas(d, f())).toMatchObject({ chegaram: 3, cancelados: 1, abertos: 1, resolvidos: 1 })
    expect(C.chpEquipamentos(d, f())).toMatchObject([{ id: EQ(1), n: 2, abertos: 1 }]); expect(C.chpEquipamentos(com([pronto({ eq: [EQ(1)] })]), f())).toEqual([])
  })
  test('como se escreve: tempo em dias de expediente, parte e nota', () => {
    const t = (m, d) => C.chpTempo(m, d).replace(/\u00a0/g, ' ')
    expect([null, 0, 45, 60, 200, 480, 540, 1355, 4850].map(m => t(m, 480))).toEqual(['—', 'menos de 1 min', '45 min', '1 h', '3 h 20 min', '1 dia', '1 dia e 1 h', '2 dias e 6 h', '10 dias'])
    expect(t(480, 360)).toBe('1 dia e 2 h'); expect([[0, 0], [3, 4], [0, 4], [4, 5], [28, 53]].map(C.chpParte)).toEqual(['—', '3 de 4', '0 de 4', '80%', '53%'])
    expect([null, 3, 3.14, 4.95].map(C.chpNota)).toEqual(['—', '3,0', '3,1', '5,0']); expect([[], [5], [1, 9], [3, 1, 2]].map(C.chpMediana)).toEqual([null, 5, 5, 2])
  })
  test('pede atenção: sem dono, vencido, parado há 5 dias e à espera de confirmar', () => {
    const l = [um({ venceu: true }), um({ situacao: 'analise', venceu: true }), um({ situacao: 'analise' }), um({ situacao: 'atendimento', parado: 'peca', parado_dias: 5 }), um({ situacao: 'atendimento', parado: 'peca', parado_dias: 4 }), pronto({ situacao: 'resolvido' }), pronto()]
    expect(Object.values(C.CHP_ATENCAO).map(a => l.filter(a.vale).length)).toEqual([1, 1, 1, 1])
  })
  test('desde quando pedir ao banco; valor estranho no endereço é ignorado', () => {
    const h = '2026-12-28', d = x => C.chpDesde({ per: '12m', de: '', ate: '', ...x }, h)
    expect([d(), d({ per: 'passado' }), d({ per: 'datas', de: '2025-01-01' }), d({ per: 'datas', de: '2024-12-31' }), d({ per: 'datas', ate: '2025-01-01' }), d({ per: 'tudo' })]).toEqual(['2025-01-01', '2025-01-01', '2025-01-01', null, null, null])
    expect(f({ per: 'x', setor: 'APAGADO', cat: 'nada', quem: 'z', pede: 'y', de: '1' })).toEqual({ per: '12m', de: '', ate: '', pede: '', cat: '', setor: '', pri: '', quem: '', origem: '' })
    expect(f({ quem: '-', setor: '-' })).toMatchObject({ quem: '-', setor: '' })   // há chamado sem ninguém; nenhum sem setor
  })
  test('período longo vira por ano; mês sem chamado aparece com zero', () => {
    expect(C.chpMeses(com([um({ dia: '2026-09-02' }), um({ dia: '2026-12-02' })]), f()).map(m => m.rotulo + m.ano + m.chegaram)).toEqual(['set20261', 'out0', 'nov0', 'dez1'])
    expect(C.chpMeses(com([um({ dia: '2024-09-02' }), um({ dia: '2026-12-02' })]), f({ per: 'tudo' })).map(m => [m.rotulo, m.chegaram])).toEqual([['2024', 1], ['2025', 0], ['2026', 1]])
  })
})

test.describe('Tela', () => {
  test('os números, as comparações e os equipamentos são os das contas', async ({ page }) => {
    await abrir(page); const c = C.chpContas(D, f())
    await expect(page.locator('.re-kpis')).toContainText(`${c.chegaram}chamados chegaram`); await expect(page.locator('.re-kpis')).toContainText(`${C.chpParte(c.prazo)}resolvidos no prazo${c.prazo[0]} de ${c.prazo[1]}`)
    await expect(page.locator('.re-kpis')).toContainText('2 dias e 6 h'); expect(await pedidos(page)).toEqual(['2025-01-01'])
    await expect(page.locator('.chp-comp tbody tr')).toHaveCount(C.chpCompara(D, f(), 'cat').length); await expect(page.locator('.chp-comp tbody tr').first()).toContainText('Computador')
    await expect(page.locator('.chp-equips li').first()).toContainText('Plaqueta 000451'); await expect(linhas(page)).toHaveCount(10)
    await page.locator('[data-chp="todas"]').click(); await expect(linhas(page)).toHaveCount(c.chegaram)
  })
  test('pede atenção: o número é o de linhas depois do clique, em qualquer período', async ({ page }) => {
    await abrir(page, '&per=passado')
    await expect(corpo(page)).toContainText('Nenhum chamado neste período')   // o que pede atenção continua à vista
    expect(Object.values(C.CHP_ATENCAO).filter(a => D.chamados.some(a.vale)).length).toBeGreaterThan(1)
    for (const k of Object.keys(C.CHP_ATENCAO)) {
      const b = page.locator('#chp-ver-' + k), n = D.chamados.filter(C.CHP_ATENCAO[k].vale).length; await expect(b.locator('b')).toHaveText(String(n)); if (!n) { await expect(b).toBeDisabled(); continue }
      await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true'); await expect(b).toBeFocused(); await expect(linhas(page)).toHaveCount(n); await b.click(); await expect(page.locator('#chp-lista tbody')).toHaveCount(0)
    }
  })
  test('filtrar: por cima, pelo nome na comparação, e pelo endereço', async ({ page }) => {
    await abrir(page); const n = x => C.chpContas(D, f(x)).chegaram
    await page.selectOption('#chp-f-setor', 'DEUC'); await expect(page.locator('.re-kpis')).toContainText(`${n({ setor: 'DEUC' })}chamados chegaram`); await expect(page).toHaveURL(/setor=DEUC/); await expect(page.locator('#chp-f-setor')).toBeFocused()
    await page.locator('#chp-por-pri').click(); await page.locator('.chp-comp').getByRole('button', { name: 'Alta' }).click(); await expect(page).toHaveURL(/pri=alta/)
    const x = { setor: 'DEUC', pri: 'alta' }; await expect(page.locator('.re-kpis')).toContainText(`${n(x)}chamados chegaram`); await expect(page.locator('#chp-f-pri')).toHaveValue('alta')
    await expect(page.locator('.chp-comp tbody tr.fraco')).toHaveCount(C.chpCompara(D, f(x), 'pri').length - 1)   // as outras prioridades continuam para comparar
    await page.reload(); await expect(page.locator('.re-kpis')).toContainText(`${n(x)}chamados chegaram`)
    await page.locator('#chp-por-pri').click(); await page.locator('.chp-comp [aria-pressed="true"]').click(); await expect(page).not.toHaveURL(/pri=/); expect((await pedidos(page)).length).toBe(1)
  })
  test('período mais antigo volta ao banco; o de dentro, não', async ({ page }) => {
    await abrir(page); await page.selectOption('#chp-f-per', 'passado'); await page.selectOption('#chp-f-per', 'datas'); await expect(page.locator('#chp-f-de')).toHaveValue('2025-01-01')
    expect(await pedidos(page)).toEqual(['2025-01-01']); await page.selectOption('#chp-f-per', 'tudo'); await expect(page.locator('.re-kpis')).toContainText('64'); expect(await pedidos(page)).toEqual(['2025-01-01', null])
  })
  test('o nome abre a ficha do chamado e a do equipamento; a volta mantém o filtro', async ({ page }) => {
    await abrir(page, '&setor=DEUC'); await page.locator('.chp-equips a').first().click(); await expect(page.locator('#chm-equipamentos')).toBeVisible(); await expect(page.locator('#chm-equipamentos .imt-det-topo')).toContainText('Computador Dell')
    await page.locator('[data-modo="painel"]').click(); await expect(page.locator('#chp-f-setor')).toHaveValue('DEUC'); expect((await pedidos(page)).length).toBe(1)
    await page.locator('#chp-lista a', { hasText: 'O computador não liga' }).click(); await expect(page.locator('#chm-chamados')).toBeVisible(); await expect(page.locator('#chm-chamados .imt-det-topo')).toContainText('O computador não liga')
  })
  test('mudou um chamado: relê ao abrir a aba', async ({ page }) => {
    await abrir(page); await expect(page.locator('.re-kpis')).toBeVisible(); await page.locator('[data-modo="chamados"]').click(); await page.locator('.imt-grupo:has([data-imt-grupo="chegou"]) .imt-abre').first().click()
    await page.locator('#chml-passo').getByRole('button', { name: 'Assumir' }).click(); await expect.poll(async () => page.evaluate(() => window.__RPC.some(x => x[0] === 'chamado_acao'))).toBe(true)
    await page.waitForTimeout(300); await page.locator('[data-modo="painel"]').click(); await expect.poll(async () => (await pedidos(page)).length).toBe(2)
  })
  test('nada ainda, um só, erro e quem não atende', async ({ page }) => {
    await abrir(page, '', { respostas: { chamados_painel: com([]) } }); await expect(corpo(page)).toContainText('Ainda não há chamados'); await expect(page.locator('#chp-topo')).toBeEmpty()
    await abrir(page, '', { respostas: { chamados_painel: com([pronto({ titulo: '<img src=x onerror=alert(1)>', nota: 5 })]) } }); await expect(page.locator('.re-kpis')).toContainText('1 de 1resolvidos no prazo'); await expect(page.locator('.re-kpis')).toContainText('1chamado chegou'); await expect(page.locator('.re-colunas')).toHaveCount(0); expect(await page.locator('#chp-corpo img').count()).toBe(0)
    await abrir(page, '', { respostas: { chamados_painel: { fila: [{ erro: 'chamado: Só a TI faz isso.' }, D] } } }); await expect(corpo(page)).toContainText('O painel não carregou: Só a TI faz isso.'); await page.locator('[data-chp="de-novo"]').click(); await expect(page.locator('.re-kpis')).toBeVisible()
  })
  test('quem pede não tem a aba, nem pelo endereço, e nada é pedido', async ({ page }) => {
    await abrir(page, '', { quem: 'pessoa' }); await expect(page.locator('#chm-chamados')).toBeVisible(); await page.waitForTimeout(400); await expect(page.locator('[data-modo="painel"]')).toHaveCount(0); expect(await pedidos(page)).toEqual([])
  })
})

test.describe('Relatório', () => {
  const baixar = async (page, formato) => { await page.locator('[data-chp="baixar"]').click(); await page.check(`[name="chp-formato"][value="${formato}"]`); const [b] = await Promise.all([page.waitForEvent('download'), page.locator('.imt-janela [data-ok]').click()]); await expect(page.locator('.imt-janela')).toHaveCount(0); return [b.suggestedFilename(), await b.path()] }
  test('PDF: filtros, números e equipamentos, sem o que a pessoa escreveu', async ({ page }) => {
    await abrir(page); const [nome, arquivo] = await baixar(page, 'pdf'); expect(nome).toBe('sigabio-chamados-de-ti-2026-12-28.pdf')
    const { PDFParse } = require('pdf-parse'), p = new PDFParse({ data: fs.readFileSync(arquivo) }), { text } = await p.getText(), t = text.replace(/\s+/g, ' '); await p.destroy()
    for (const x of ['Período: de 01/01/2026 a 28/12/2026. Todos os assuntos e setores.', '2 dias e 6 h', 'POR ASSUNTO', 'QUEM ATENDEU', 'Plaqueta 000451', '9 de 20 (45%)', 'Chamados de TI', 'Pessoa de Teste']) expect(t).toContain(x)
    expect(t).not.toMatch(/Chamado antigo|O computador não liga|Visitante|Tiago|ramal|Qualidade da Água|Diretoria de Meio Ambiente/)
  })
  test('Excel: uma linha por chamado do filtro, com as abas', async ({ page }) => {
    await abrir(page, '&setor=DEUC'); const [, arquivo] = await baixar(page, 'xlsx')
    const abas = await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); return Object.fromEntries(wb.worksheets.map(w => [w.name, w.getSheetValues().slice(1).map(l => l.slice(1))])) }, fs.readFileSync(arquivo).toString('base64'))
    const c = C.chpContas(D, f({ setor: 'DEUC' })); expect(Object.keys(abas)).toEqual(['Resumo', 'Chamados', 'Por mês', 'Assunto', 'Prioridade', 'Quem atendeu', 'Como pediram', 'Equipamentos'])
    expect(abas.Chamados.length).toBe(1 + D.chamados.filter(r => r.setor === 'DEUC').length); expect(abas.Resumo.slice(1, 3)).toEqual([['Filtros', 'Período: de 01/01/2026 a 28/12/2026. Setor: DEUC.'], ['Chegaram', c.chegaram]]); expect(JSON.stringify(abas)).not.toMatch(/Chamado antigo|Visitante|ramal/)
  })
})

for (const tema of ['claro', 'escuro']) for (const largura of [320, 390, 768, 1366]) test(`${largura} ${tema}: contraste, letra, toque e nada de lado`, async ({ page }) => {
  await abrir(page, '&per=datas&de=2026-01-01&ate=2026-12-28&setor=DEUC&pri=alta', { tema, largura, altura: 900 }); await expect(page.locator('.re-kpis')).toBeVisible()
  await page.locator('[data-chp="baixar"]').click(); await page.locator('.imt-janela [data-ok]').waitFor(); await page.waitForTimeout(200)
  expect(await textosRuins(page, ':is(.re, .imt-janela) *:not(:disabled, :disabled *)')).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(await page.locator('.re :is(b, .re-nome, .re-colunas span, button, .kpi-valor, select)').evaluateAll(l => l.filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.outerHTML.slice(0, 80)))).toEqual([])
  const minimo = largura < 700 ? 40 : 24
  expect(await page.locator('.re :is(button:not(.chp-lk), select, input, .btn), .imt-janela button').evaluateAll((l, m) => l.filter(b => b.offsetParent && b.getBoundingClientRect().height < m).map(b => b.outerHTML.slice(0, 80)), minimo)).toEqual([]); expect(await page.locator('.chp-lk').evaluateAll(l => l.filter(b => b.getBoundingClientRect().height < 24).length)).toBe(0)
})
