// Contratos, etapa 4: combustível da Frota, bens do Patrimônio que nascem da entrega, contratos do projeto e relatório em PDF e planilha. Dados inventados, gerados pelas funções do banco.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { contratos, LIGACOES, id: idDe } = require('./fixtures/contratos.js')
const pat = require('./fixtures/patrimonio.js')
const { projetos } = require('./fixtures/projetos.js')
const aparencia = require('./fixtures/aparencia.js')
const C = require('../js/contratos.js')
const R = require('../js/contratos-relatorio.js')
const P = require('../js/patrimonio.js')
const RAIZ = path.join(__dirname, '..')
const SQL = fs.readFileSync(path.join(RAIZ, 'supabase/migrations/487_contratos_ligacoes.sql'), 'utf8')
const HOJE = '2027-01-02'
const id = n => LIGACOES.gere.dados.contratos.find(c => c.numero === n).id
const POSTO = id('060/2026'), PCS = id('070/2026')
const abre = (page, op = {}) => contratos(page, { ligacoes: true, ...op })
const pedidos = (page, fn) => page.evaluate(f => window.__RPC.filter(r => r[0] === f).map(r => r[1]), fn)
const toast = page => page.locator('body > div[style*="z-index:9999"], body > div[style*="z-index: 9999"]').last()
const ficha = page => page.locator('#ctr-ficha')
const abrir = async (page, x, op = {}) => { await abre(page, { ...op, busca: '?item=' + x }); await expect(ficha(page).locator('.imt-det-topo')).toBeVisible() }
const acao = (page, a) => ficha(page).locator(`[data-imt-acao="${a}"]`)
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).click()
const sec = (page, t) => ficha(page).locator('.imt-sec', { has: page.locator('h4', { hasText: new RegExp(`^${t}$`) }) })

test.describe('contas e frases', () => {
  const rem = LIGACOES.exportar_rem, todos = LIGACOES.exportar
  test('pago por um projeto: só o que é dele, e o que não diz de quem é fica de fora e é dito', () => {
    const p = R.crlPagamentos(rem.contratos, { projeto: 'rem' }), c = R.crlContas(rem, { projeto: 'rem' })
    expect([p.linhas.map(x => x.valor), p.total, p.sem_dono]).toEqual([[13500], 13500, 1])
    expect([c.n, c.valor, c.pago, c.parcial, c.divididos]).toEqual([2, 261000, 13500, true, 2])
    const n = R.crlNotas(rem, { projeto: 'rem' }, c, p).join(' ')
    expect(n).toContain('(*) 1 pagamento não diz qual dos recursos pagou'); expect(n).toContain('2 contratos também são pagos por outro recurso')
    expect(R.crlPagamentos(rem.contratos, { projeto: 'sema' }).linhas).toEqual([])
  })
  test('o período recorta entrega, mês, abastecimento e pagamento; a conta do contrato inteiro não muda', () => {
    const f = { de: '2026-12-01', ate: '2026-12-15' }, rec = R.crlRecebidos(todos.contratos, f)
    expect(rec.map(x => [x.c.numero, x.quando])).toEqual([['060/2026', 'Dezembro de 2026'], ['010/2026', '10/12/2026'], ['070/2026', '15/12/2026']])
    expect(rec[2]).toMatchObject({ nota: '8801', valor: 17600 }); expect(rec[2].oque).toBe('Notebook: 3 unidades; Projetor: 1 unidade; Mochila: 3 unidades')
    expect(R.crlPagamentos(todos.contratos, f).linhas).toEqual([]); expect(R.crlContas(todos, f).pago).toBe(R.crlContas(todos, {}).pago)
    expect(R.crlPagamentos(todos.contratos, {}).total).toBe(61000)
  })
  test('o pago do relatório fecha com o do banco: lista, mais o que é de antes', () => {
    for (const c of todos.contratos) { const p = R.crlPagamentos([c], {}); expect(Math.round((p.total + Number(c.pago_antes || 0)) * 100), c.numero).toBe(Math.round(c.dinheiro.pago * 100)) }
  })
  test('recebido que não cobre o contrato inteiro é marcado', () => {
    const c = R.crlContas(todos, {}); expect(c.recebido_parcial).toBe(true); expect(R.crlNotas(todos, {}, c, R.crlPagamentos(todos.contratos, {})).join(' ')).toContain('(**) O recebido está incompleto')
    expect(R.crlPeriodo({ de: '2026-01-01', ate: '2026-12-31' })).toBe('de 01/01/2026 a 31/12/2026'); expect(R.crlPeriodo({})).toBe('desde o começo de cada contrato')
  })
  test('a entrega diz o que deve ao Patrimônio', () => {
    expect([C.ctrBens(null), C.ctrBens({ falta: 1, com_ficha: 2 }), C.ctrBens({ falta: 4 }), C.ctrBens({ falta: 0, com_ficha: 1 }), C.ctrBens({ falta: 0, com_ficha: 0, fora: 'Consumo' })]).toEqual([null, ['Falta 1 ficha no Patrimônio', 'alerta'], ['Faltam 4 fichas no Patrimônio', 'alerta'], ['1 bem com ficha no Patrimônio', 'feito'], ['Não vira ficha no Patrimônio: Consumo', 'neutro']])
  })
  test('no Patrimônio, uma linha por entrega, no grupo do que falta cadastrar', () => {
    const [l] = P.patLinhasEntregas(LIGACOES.entregas, [{ codigo: 'rem', nome: 'REM' }])
    expect(l).toMatchObject({ tipo: 'entrega', nome: 'Notebook e mais 1 item', falta: 4, compra: null, contrato: { numero: '070/2026' } })
    expect(P.patVez(l, HOJE)).toBe('plano'); expect(P.patSit(l, HOJE).rotulo).toBe('4 unidades sem ficha')
    expect(P.patPasso(l, true)).toEqual({ texto: 'Chegou em 15/12/2026 pelo contrato 070/2026. Faltam as fichas de 4 unidades.', acao: 'cadastrar', rotulo: 'Cadastrar os bens' }); expect(P.patPasso(l, false).acao).toBeUndefined()
    expect(P.patLinhasEntregas([{ ...LIGACOES.entregas[0], quem_paga: ['rem'] }], [{ codigo: 'rem', nome: 'REM' }])[0].compra).toEqual({ projeto: 'rem', nome: 'REM' })
    expect(P.patLinhasEntregas(undefined, [])).toEqual([])
  })
  test('o aviso de bem que chegou leva ao Patrimônio, e nada de valor real na migration', () => {
    expect(fs.readFileSync(path.join(RAIZ, 'js/sino.js'), 'utf8')).toContain("sub === 'patrimonio_contrato'"); expect(SQL).toContain("''patrimonio_contrato''")
    expect(SQL).not.toMatch(/\d{2}\.\d{3}\.\d{3}\/\d{4}|\b\d{14}\b/)
  })
})

test.describe('combustível', () => {
  test('a ficha mostra os abastecimentos no lugar das entregas, e nada se digita', async ({ page }) => {
    await abrir(page, POSTO)
    await expect(sec(page, 'Abastecimentos')).toContainText('Dezembro de 2026'); await expect(sec(page, 'Abastecimentos')).toContainText('R$ 4.970,00 · 2 abastecimentos · 710 litros'); await expect(sec(page, 'Abastecimentos')).toContainText('Fundo de exemplo')
    await expect(sec(page, 'Entregas')).toHaveCount(0); await expect(ficha(page)).toContainText('R$ 28.243,50 de R$ 90.000,00, restam R$ 61.756,50')
    for (const a of ['entregar', 'novo-item', 'colar', 'frota']) await expect(acao(page, a)).toHaveCount(0)   // quem cuida dos contratos não abre a Frota
    await acao(page, 'item').click(); await expect(page.locator('.imt-form [data-cad]')).toHaveCount(2)
    await page.fill('#cti-usado_antes', '13.000'); await page.fill('#cti-motivo', 'Nota que faltava'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'ct_item_salvar'))[0].p).toEqual({ usado_antes: 13000, motivo: 'Nota que faltava' })
  })
  test('quem cuida da Frota lê o contrato e vai aos abastecimentos', async ({ page }) => {
    await abrir(page, POSTO, { quem: 'frota' })
    await expect(acao(page, 'frota')).toHaveText('Ver os abastecimentos'); await expect(acao(page, 'editar')).toHaveCount(0); await expect(acao(page, 'baixar-ficha')).toHaveCount(1)
    await page.route('**/frota-administrar.html*', r => r.fulfill({ body: 'ok' })); await acao(page, 'frota').click(); await page.waitForURL(/frota-administrar\.html#abastecimentos$/)
  })
  test('cadastrar: só o que vai sendo usado pode ser de combustível', async ({ page }) => {
    await abre(page); await page.click('[data-cad-novo="ctr"]')
    await expect(page.locator('[data-cad-caixa]', { has: page.locator('#ctn-combustivel') })).toBeHidden()
    await page.fill('#ctn-numero', '99/2026'); await page.fill('#ctn-empresa', 'Posto Novo'); await page.selectOption('#ctn-tipo', 'consumo'); await page.check('#ctn-combustivel'); await page.fill('#ctn-inicio', '2027-01-01'); await page.fill('#ctn-fim', '2027-12-31'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'ct_salvar'))[0].p).toMatchObject({ tipo: 'consumo', combustivel: true, inicio: '2027-01-01' })
  })
  test('gasto acima do contratado é dito, não escondido', async ({ page }) => {
    await abrir(page, POSTO, { mudar: v => { const i = v.fichas[POSTO].lista[0]; i.usado = 91000; i.saldo = -1000 } })
    await expect(ficha(page)).toContainText('passou R$ 1.000,00 do contratado')
  })
})

test.describe('bens', () => {
  test('a entrega diz quantas fichas faltam, e só o gestor do patrimônio cadastra dali', async ({ page }) => {
    await abrir(page, PCS, { quem: 'super' })
    const e = sec(page, 'Entregas'); await expect(e).toContainText('2 bens com ficha no Patrimônio'); await expect(e).toContainText('Faltam 4 fichas no Patrimônio')
    await expect(e.getByRole('link', { name: 'Cadastrar os bens' })).toHaveAttribute('href', `patrimonio.html?entrega=${LIGACOES.entregas[0].entrega}`)
    await expect(sec(page, 'Patrimônio')).toContainText('2 bens cadastrados por este contrato, no valor de R$ 7.000,00.'); await expect(sec(page, 'Patrimônio').getByRole('link')).toHaveAttribute('href', `patrimonio.html?contrato=${PCS}`)
    await abrir(page, PCS); await expect(ficha(page).getByRole('link', { name: 'Cadastrar os bens' })).toHaveCount(0)
  })
  test('item novo de entrega única já nasce marcado como bem; por valor, a pergunta some', async ({ page }) => {
    await abrir(page, PCS); await acao(page, 'novo-item').click(); await expect(page.locator('#cti-vira_bem')).toBeChecked()
    await page.selectOption('#cti-mede', 'valor'); await expect(page.locator('#cti-vira_bem')).toBeHidden(); await page.selectOption('#cti-mede', 'quantidade')
    await page.fill('#cti-descricao', 'Cabo'); await page.fill('#cti-quantidade', '5'); await page.uncheck('#cti-vira_bem'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'ct_item_salvar'))[0].p).toMatchObject({ descricao: 'Cabo', quantidade: 5, vira_bem: false, por_valor: false })
  })
  const comEntrega = (mais = {}) => D => { D.gestora.dados.entregas = [{ ...LIGACOES.entregas[0], ...mais }]; D.gestora.dados.contratos = [{ id: PCS, numero: '070/2026', empresa: 'Computadores Exemplo' }]; D.gestora.dados.bens[0].contrato = { id: PCS, numero: '070/2026', empresa: 'Computadores Exemplo' } }
  const foto = { name: 'frente.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(path.join(__dirname, 'fixtures/agua-teste.jpg')) }
  test('a ficha do bem já nasce com nota, fornecedor, quantidade, valor e quem paga', async ({ page }) => {
    await pat.abrir(page, 'patrimonio', { busca: '?entrega=' + LIGACOES.entregas[0].entrega, mudar: comEntrega({ quem_paga: ['fundo-amazonia'], empenhos: [{ empenho: '9900010901/2026', paga: 'fundo-amazonia' }], arquivo: null }) })
    await expect(page.locator('#pe-lida')).toContainText('Entrega de 15/12/2026, contrato 070/2026, Computadores Exemplo.')
    for (const [k, v] of Object.entries({ numero: '8801', fornecedor: 'Computadores Exemplo', empenho: '9900010901/2026', chegada: '2026-12-15', origem: 'projeto' })) await expect(page.locator('#pe-' + k)).toHaveValue(v)
    await expect(page.locator('.pat-linha')).toHaveCount(2); await expect(page.locator('#pl-quantidade-0')).toHaveValue('3'); await expect(page.locator('#pl-valor-0')).toHaveValue('13.500,00'); await expect(page.locator('#pl-descricao-1')).toHaveValue('Projetor'); await expect(page.locator('#pe-contrato')).toHaveCount(0)
    const destino = page.locator('#pl-destino-0'); if (!await destino.inputValue()) await destino.selectOption('fundo-amazonia|11.13')
    await page.selectOption('#pl-destino-1', 'consumo'); await page.selectOption('#pl-categoria-0', 'informatica'); await page.setInputFiles('#pl-foto-frente-0', foto); await page.fill('#pe-local', 'Sala 3')
    await expect(page.locator('.pat-linha img')).toHaveCount(1); await salvar(page)
    await expect.poll(async () => (await pat.pedidos(page, 'pat_entrada')).length).toBe(1)
    const { p } = (await pat.pedidos(page, 'pat_entrada'))[0].args; expect(p).toMatchObject({ entrega: LIGACOES.entregas[0].entrega, origem: 'projeto', fornecedor: 'Computadores Exemplo', nota: { numero: '8801' } }); expect(p.linhas).toHaveLength(1); expect(p.linhas[0]).toMatchObject({ contrato_item: LIGACOES.entregas[0].itens[0].item, quantidade: 3, valor: 13500, projeto: 'fundo-amazonia' })
  })
  test('pago por dois recursos: a pessoa escolhe em cada linha, e os empenhos aparecem para escolher', async ({ page }) => {
    await pat.abrir(page, 'patrimonio', { busca: '?entrega=' + LIGACOES.entregas[0].entrega, mudar: comEntrega({ arquivo: null }) })
    await expect(page.locator('#pe-lida')).toContainText('mais de um empenho: 9900010901/2026, 9900010902/2026'); await expect(page.locator('#pe-empenho')).toHaveValue(''); await expect(page.locator('#pl-destino-0')).toHaveValue('')
  })
  test('na lista, abre a entrega, explica e deixa tirar com motivo', async ({ page }) => {
    await pat.abrir(page, 'patrimonio', { busca: '?contrato=' + PCS, mudar: comEntrega() })
    await expect(page.locator('#pat-frase')).toContainText('1 entrega de contrato sem ficha')
    await page.locator('.imt-linha', { hasText: 'Notebook e mais 1 item' }).locator('.imt-abre').click()
    const f = page.locator('#pat-ficha'); await expect(f).toContainText('0 de 3 com ficha'); await expect(f.getByRole('link', { name: 'Abrir o contrato' })).toHaveAttribute('href', `contratos.html?item=${PCS}`)
    await f.locator('[data-imt-acao="entrega-fora"]').click(); await page.fill('[data-cad="motivo"]', 'Voltou para a empresa'); await salvar(page)
    await expect.poll(() => pat.pedidos(page, 'pat_entrega_fora')).toEqual([{ fn: 'pat_entrega_fora', args: { p_entrega: LIGACOES.entregas[0].entrega, p_motivo: 'Voltou para a empresa' } }])
  })
  test('sem entrega registrada, dá para dizer o contrato, e o fornecedor vem dele', async ({ page }) => {
    await pat.abrir(page, 'patrimonio', { mudar: comEntrega() }); await page.locator('[data-pat="novo"]').click()
    await page.selectOption('#pe-contrato', PCS); await expect(page.locator('#pe-fornecedor')).toHaveValue('Computadores Exemplo')
  })
  test('quem já não deve nada recebe a resposta certa', async ({ page }) => {
    await pat.abrir(page, 'patrimonio', { busca: '?entrega=nao-existe' }); await expect(toast(page)).toContainText('já têm ficha'); await expect(page.locator('.imt-janela')).toHaveCount(0)
  })
})

test.describe('projeto', () => {
  const com = v => { for (const f of Object.values(v.fichas)) if (f && f.id === 'rem') { f.lista_contratos = LIGACOES.lista_contratos; f.contratos = 2 } }
  test('a ficha do projeto traz os contratos que ele paga, e baixa para a prestação de contas', async ({ page }) => {
    await projetos(page, { busca: '?item=rem', mudar: com })
    const s = page.locator('#prjl-ficha .imt-sec', { has: page.locator('h4', { hasText: 'Contratos que ele paga' }) })
    await expect(s).toContainText('2 contratos, R$ 261.000,00 no total. Pagos R$ 13.500,00 até hoje, com pagamento que não diz quem pagou.'); await expect(s).toContainText('outro recurso também paga'); await expect(s).toContainText('O pago é só a parte deste projeto.')
    await expect(s.getByRole('link', { name: 'Notebooks e projetores' })).toHaveAttribute('href', `contratos.html?item=${PCS}`); await expect(s.getByRole('link', { name: 'Baixar para a prestação de contas' })).toHaveAttribute('href', 'contratos.html?projeto=rem&baixar=1')
  })
  test('sem direito ao valor, só a lista', async ({ page }) => {
    await projetos(page, { busca: '?item=rem', mudar: v => { com(v); for (const f of Object.values(v.fichas)) if (f && f.lista_contratos) f.lista_contratos = f.lista_contratos.map(({ valor, pago, recebido, parcial, ...c }) => c) } })
    const s = page.locator('#prjl-ficha .imt-sec', { has: page.locator('h4', { hasText: 'Contratos que ele paga' }) }); await expect(s).toContainText('Passagens aéreas'); await expect(s).not.toContainText('R$'); await expect(s.getByRole('link', { name: /Baixar/ })).toHaveCount(0)
  })
})

test.describe('relatório', () => {
  const baixar = async page => { const [d] = await Promise.all([page.waitForEvent('download'), salvar(page)]); return [d.suggestedFilename(), fs.readFileSync(await d.path())] }
  const texto = async buf => { const { PDFParse } = require('pdf-parse'), l = new PDFParse({ data: buf }), t = (await l.getText()).text.replace(/\s+/g, ' '); await l.destroy(); return t }
  test('do projeto, em PDF: o que é dele, o que falta dizer e quem baixou', async ({ page }) => {
    await abre(page, { busca: '?projeto=rem&baixar=1' }); await expect(page.locator('#crl-projeto')).toHaveValue('rem'); expect(page.url()).not.toContain('baixar')
    const [nome, pdf] = await baixar(page); expect(nome).toBe('sigabio-contratos-rem-2027-01-02.pdf'); await expect(toast(page)).toContainText('Arquivo baixado')
    expect(await pedidos(page, 'ct_exportar')).toEqual([{ p_formato: 'pdf', p: { projeto: 'rem', situacao: 'todos' } }])
    const t = await texto(pdf); for (const x of ['Contratos: REM', '070/2026 · Computadores Exemplo', '13.500,00 *', '(*) 1 pagamento não diz', '9900010901/2026', 'prestação de contas', '2 bens do Patrimônio vieram']) expect(t).toContain(x)
    for (const x of ['undefined', 'NaN', 'Qualidade da Água', '3.500,00 28/12', '[object']) expect(t).not.toContain(x)
  })
  test('todos, em Excel: uma aba para cada assunto, com número de verdade', async ({ page }) => {
    await abre(page); await page.click('[data-ctr="relatorio"]'); await page.check('[name="crl-formato"][value="xlsx"]'); await page.fill('#crl-de', '2026-12-01'); await page.fill('#crl-ate', '2026-11-01'); await salvar(page); await expect(toast(page)).toContainText('A data final vem antes'); await page.fill('#crl-ate', '2026-12-31')
    const [nome, x] = await baixar(page); expect(nome).toBe('sigabio-contratos-2027-01-02.xlsx')
    const abas = await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); return Object.fromEntries(wb.worksheets.map(w => [w.name, w.getSheetValues().slice(1).map(l => l.slice(1))])) }, x.toString('base64'))
    expect(Object.keys(abas)).toEqual(['Resumo', 'Contratos', 'Itens', 'Recebidos', 'Pagamentos', 'Termos']); expect(abas.Contratos).toHaveLength(11)
    expect(abas.Pagamentos.slice(1).map(l => l[5])).toEqual([13500, 3500]); expect(abas.Recebidos.slice(1).map(l => l[1])).toEqual(['060/2026', '010/2026', '070/2026', '010/2026', '070/2026'])
    expect(JSON.stringify(abas)).not.toMatch(/undefined|NaN/); expect(Object.fromEntries(abas.Resumo.map(l => [l[0], l[1]])).Filtros).toContain('de 01/12/2026 a 31/12/2026')
  })
  test('a ficha de um contrato só', async ({ page }) => {
    await abrir(page, POSTO); const [d] = await Promise.all([page.waitForEvent('download'), acao(page, 'baixar-ficha').click()]); expect(d.suggestedFilename()).toBe('sigabio-contrato-060-2026-2027-01-02.pdf')
    expect(await pedidos(page, 'ct_exportar')).toEqual([{ p_formato: 'pdf', p: { contrato: POSTO } }])
    const t = await texto(fs.readFileSync(await d.path())); for (const x of ['Combustível para a frota', 'ficha do contrato', '2 abastecimentos, 1.000 litros', 'R$ 61.756,50', 'Gilda Sem Conta']) expect(t).toContain(x); expect(t).not.toMatch(/undefined|NaN/)
  })
  test('quem só vê o resumo não tem o que baixar; só o Super Admin vê quem baixou; recusa do banco aparece', async ({ page }) => {
    await contratos(page, { quem: 'resumo' }); await expect(page.locator('[data-ctr="relatorio"]')).toHaveCount(0)
    await abre(page, { quem: 'super' }); await page.click('[data-ctr="relatorio"]'); await page.locator('summary', { hasText: 'Quem baixou' }).click(); await expect(page.locator('.imt-janela .cad-itens')).toContainText('Excel')
    await abre(page, { respostas: { ct_exportar: { erro: 'contratos: Nenhum contrato para este relatório.' } } }); await page.click('[data-ctr="relatorio"]'); await expect(page.locator('summary', { hasText: 'Quem baixou' })).toHaveCount(0); await salvar(page); await expect(toast(page)).toContainText('Nenhum contrato para este relatório')
  })
})

const comContratos = v => { for (const f of Object.values(v.fichas)) if (f && f.id === 'rem') { f.lista_contratos = LIGACOES.lista_contratos; f.contratos = 2 } }
const comUma = D => { D.gestora.dados.entregas = [LIGACOES.entregas[0]] }
const V = { c: (p, op) => contratos(p, { ligacoes: true, quem: 'super', ...op }), pat: (p, op) => pat.abrir(p, 'patrimonio', { mudar: comUma, ...op }), prj: (p, op) => projetos(p, { mudar: comContratos, ...op }) }
const CASOS = [['c', '?item=' + POSTO], ['c', '?item=' + PCS], ['c', '?item=' + POSTO, 'item'], ['c', '?item=' + PCS, 'novo-item'], ['pat', '?item=entrega:' + LIGACOES.entregas[0].entrega], ['prj', '?item=rem']]
for (const [tema, largura] of [['claro', 1366], ['escuro', 1366], ['claro', 390], ['escuro', 390]]) {
  test(`aparência: ${tema}, ${largura} px`, async ({ page }) => { test.setTimeout(60000); await aparencia(page, V, CASOS, { tema, largura }) })
}
