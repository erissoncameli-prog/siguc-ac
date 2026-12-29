// Patrimônio (migrations 463 e 467): Controle de bens, Meus bens, bens no Fundo Amazônia e no ASL.
// Dados inventados, feitos pelas funções do banco (tests/fixtures/patrimonio.js). As regras do banco têm teste próprio: supabase/tests/patrimonio/local/rodar.sh.
// PATRIMONIO_SAIDA=<pasta> guarda os PDF, o Excel e as etiquetas.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const { abrir, pedidos, DADOS, BEM } = require('./fixtures/patrimonio.js')
const aparencia = require('./fixtures/aparencia.js')
const P = require('../js/patrimonio.js')
const HOJE = '2026-12-16', FOTO = 'tests/fixtures/agua-teste.jpg'
const plano = DADOS.gestora.dados.plano, item = i => plano.find(p => p.item === i)
const grupo = (page, g) => page.locator(`[data-imt-grupo="${g}"]`)
const abreItem = (page, n) => page.locator(`#patl-grupos [data-imt-abrir="${BEM(n).id}"]`).click()
const acao = (page, a) => page.locator(`[data-imt-acao="${a}"]`).filter({ visible: true }).first().click()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).last().click()
const senha = async (page, s = 'senha-certa') => { await page.fill('#reaut-senha', s); await page.click('#reaut-btn-confirmar') }
const erros = page => page.__erros

test.describe('regras (sem tela)', () => {
  test('cada bem cai em um grupo só, pelo que falta fazer', () => {
    const vez = n => P.patVez(BEM(n), HOJE)
    expect([1, 2, 3, 4, 6, 8, 10].map(vez)).toEqual(['uso', 'aceite', 'sem', 'guardado', 'pedido', 'atrasado', 'anulado'])
    expect(P.patVez(BEM(8), '2026-12-10')).toBe('uso')   // no próprio dia ainda não atrasou
  })
  test('quanto falta de cada compra', () => {
    expect([P.patFalta(item('1.13')), P.patFalta(item('11.13')), P.patFalta(item('11.14')), P.patFalta(item('1.14'))]).toEqual([2, 0, 2, 0])   // 1.14 ainda não foi comprado
    expect(P.patFalta({ comprado: true, quantidade: null, com_ficha: 3 })).toBe(1)   // ASL: falta até alguém dizer que acabou
    expect(P.patFalta({ comprado: true, quantidade: 5, com_ficha: 1, fechado: 'era consumo' })).toBe(0)
    expect(P.patDica(item('11.14'), plano)).toContain('11.13 Notebook intermediário')
    expect(P.patDica(item('1.13'), plano)).toBe('')
  })
  test('o total de um projeto não conta o que outro pagou', () => {
    const t = P.patSoma(DADOS.relacao['fundo-amazonia'])
    expect([t.n, t.outros, t.valor]).toEqual([7, 1, 38100])   // o drone é do ASL
    expect(t.tambem).toContain('1 bem de outra origem')
    expect([P.patSoma(DADOS.relacao.tudo).n, P.patSoma(DADOS.relacao.tudo).baixados]).toEqual([15, 1])
  })
  test('valor escrito de vários jeitos; número da etiqueta; item sugerido só sem dúvida', () => {
    expect(['1.234,56', 'R$ 10', '1234.5', '0,99'].map(P.patNumero)).toEqual([1234.56, 10, 1234.5, 0.99])
    expect([P.patNumero(''), P.patNumero('dez')].every(Number.isNaN)).toBe(true)
    expect(P.patCodigo('https://x/pages/patrimonio.html?bem=SEMA-000012')).toBe('SEMA-000012')
    expect(P.patSugerir({ descricao: 'NOTEBOOK AVANÇADO 16GB', quantidade: 2 }, plano)?.item).toBe('11.14')
    expect(P.patSugerir({ descricao: 'Cadeira presidente', quantidade: 1 }, plano)?.item).toBe('1.13')
    expect(P.patSugerir({ descricao: 'Mouse', quantidade: 2 }, plano)).toBe(null)
  })
})

test.describe('Controle de bens', () => {
  test('a lista abre pelo que precisa de alguém, e o número de cada grupo é o das linhas', async ({ page }) => {
    await abrir(page, 'patrimonio')
    await expect(page.locator('#pat-frase')).toHaveText('1 baixa para a chefia decidir, 3 ocorrências abertas, 5 unidades compradas e sem ficha, 2 cadastros de outros módulos sem ficha, 3 bens sem responsável, 1 empréstimo atrasado.')
    expect(await page.locator('[data-imt-grupo]').evaluateAll(l => l.map(b => b.dataset.imtGrupo))).toEqual(['baixa', 'ocorrencia', 'pedido', 'atrasado', 'aceite', 'conserto', 'sem', 'plano', 'avulso', 'uso', 'guardado'])
    await expect(page.locator('#patl-grupos .imt-linha')).toHaveCount(20)   // 14 bens, 4 compras e 2 cadastros de módulos; o anulado, o que teve baixa e a lanterna ficam escondidos
    await expect(page.locator('#pat-ficha')).toContainText('Paula Patrimônio pediu a baixa BX-0002')
    expect(erros(page)).toEqual([])
  })
  test('o QR da etiqueta abre a ficha, com quem pagou, com quem está, valor e nota', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?bem=SEMA-000001' })
    const f = page.locator('#pat-ficha')
    for (const t of ['SEMA-000001', 'Notebook intermediário Marca A NX-15', '11.13 Notebook intermediário', 'A confirmar no contrato', 'Tiago Melo', 'R$ 10.166,6', '1234 de 02/05/2026', 'SEMA-000001 a SEMA-000003', '5 anos (a conferir com a contabilidade)']) await expect(f).toContainText(t)
    await expect(page).toHaveURL(new RegExp('item=' + BEM(1).id))
    await page.locator('.pat-historico summary').click()
    await expect(page.locator('.pat-historico')).toContainText('Tiago Melo')
  })
  test('link de bem anulado abre; link desconhecido avisa', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?item=' + BEM(10).id })
    await expect(page.locator('#pat-ficha')).toContainText('Este cadastro foi anulado')
    await abrir(page, 'patrimonio', { busca: '?bem=SEMA-009999' })
    await expect(page.locator('#pat-ficha')).toContainText('fora do seu acesso')
  })
  test('compra sem ficha: explica onde a nota pode estar e leva ao cadastro já preenchido', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?item=plano:fundo-amazonia:11.14' })
    await expect(page.locator('.pat-dica')).toContainText('11.13 Notebook intermediário')
    await acao(page, 'cadastrar')
    await expect(page.locator('#pl-destino-0')).toHaveValue('fundo-amazonia|11.14')
    await expect(page.locator('#pl-quantidade-0')).toHaveValue('2')
    await page.locator('.imt-janela .modal-close').click()
    await acao(page, 'fechar-item')
    await page.fill('[data-cad="motivo"]', 'Era só o suporte'); await salvar(page)
    await expect.poll(() => pedidos(page, 'pat_item_fechar')).toEqual([{ fn: 'pat_item_fechar', args: { p_projeto: 'fundo-amazonia', p_item: '11.14', p_motivo: 'Era só o suporte' } }])
  })
  test('entregar: empréstimo pede a data; vão juntos os que forem marcados', async ({ page }) => {
    await abrir(page, 'patrimonio')
    await abreItem(page, 3)
    await acao(page, 'entregar')
    await expect(page.locator('[data-cad="pessoa"]')).not.toContainText('Bruno Brigadista')
    await page.selectOption('[data-cad="pessoa"]', { label: 'Gilda Rocha (DEUC)' })
    await page.selectOption('[data-cad="tipo"]', 'emprestimo')
    await salvar(page)
    expect(await pedidos(page, 'pat_termo_criar')).toEqual([])   // falta a data
    await page.fill('[data-cad="devolver_ate"]', '2027-01-10')
    await page.getByLabel('Cadeira giratória, SEMA-000007').check()
    await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_termo_criar')).map(r => r.args.p)).toEqual([{ bens: [BEM(3).id, BEM(7).id], pessoa: DADOS.pessoas.find(x => x.nome === 'Gilda Rocha').id, tipo: 'emprestimo', devolver_ate: '2027-01-10', local_id: null, observacao: null }])
  })
  test('receber de volta pede a senha toda vez; senha errada ou desistência não grava', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?bem=SEMA-000006' })
    await page.evaluate(() => sessionStorage.setItem(REAUT_CHAVE, JSON.stringify({ uid: appState.usuario.id, ate: Date.now() + 1e7 })))   // a senha da sessão não basta
    await acao(page, 'receber')
    await page.selectOption('[data-cad="condicao"]', 'regular')
    await page.fill('[data-cad="local"]', 'depósito da sede')   // o mesmo lugar, escrito diferente: não cria outro
    await salvar(page)
    await senha(page, 'errada')
    await expect(page.locator('#reaut-erro')).toBeVisible()
    await page.locator('#reaut-overlay .btn-secondary').click()
    expect(await pedidos(page, 'pat_devolver')).toEqual([])
    await salvar(page); await senha(page)
    await expect.poll(async () => (await pedidos(page, 'pat_devolver')).map(r => r.args.p)).toEqual([{ bens: [{ id: BEM(6).id, condicao: 'regular' }], local_id: DADOS.gestora.dados.locais.find(l => l.nome === 'Depósito da sede').id, observacao: null }])
    expect(await pedidos(page, 'pat_local_salvar')).toEqual([])
  })
  test('editar manda só o que mudou, com a versão da ficha; recusa do banco aparece e o formulário fica', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?bem=SEMA-000003', erros: { pat_bem_editar: 'patrimonio: Este bem mudou enquanto você editava. Abra de novo.' } })
    await acao(page, 'editar')
    await page.fill('[data-cad="serie"]', 'SN-003'); await salvar(page)
    await expect(page.locator('body')).toContainText('Este bem mudou enquanto você editava')
    await expect(page.locator('body')).not.toContainText('patrimonio:')
    await expect(page.locator('[data-cad="serie"]')).toHaveValue('SN-003')
    await page.evaluate(() => { window.__ERROS = {} }); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_bem_editar')).at(-1).args).toEqual({ p_bem: BEM(3).id, p: { serie: 'SN-003' }, p_motivo: null, p_versao: DADOS.gestora.detalhes[BEM(3).id].versao })
  })
  test('ligar e corrigir projeto; quem pagou só a chefia corrige', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?bem=SEMA-000009' })
    await expect(page.locator('#pat-ficha')).toContainText('Doação')
    await acao(page, 'ligar')
    await page.selectOption('[data-cad="alvo"]', 'asl-fase-2|0007'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_projeto_ligar')).map(r => r.args)).toEqual([{ p_bem: BEM(9).id, p_projeto: 'asl-fase-2', p_item: '0007', p_desde: HOJE }])
    await expect(page.locator('[data-imt-acao="corrigir-projeto"], [data-imt-acao="corrigir"], [data-imt-acao="anular"]')).toHaveCount(0)
    await abrir(page, 'patrimonio', { quem: 'chefia', busca: '?bem=SEMA-000003' })
    await acao(page, 'corrigir-projeto')
    await page.selectOption('[data-cad="alvo"]', 'fundo-amazonia|11.14'); await page.fill('[data-cad="motivo"]', 'Era o avançado'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_projeto_corrigir')).map(r => r.args)).toEqual([{ p_bem: BEM(3).id, p_projeto: 'fundo-amazonia', p_item: '11.14', p_motivo: 'Era o avançado' }])
  })
  test('técnico vê só os bens do setor, sem valor nem botão de gestor', async ({ page }) => {
    await abrir(page, 'patrimonio', { quem: 'tecnico' })
    await expect(page.locator('#patl-grupos .imt-linha')).toHaveCount(DADOS.tecnico.dados.bens.length)
    await expect(page.locator('.imt-modo')).toHaveCount(1)
    await expect(page.locator('[data-pat="novo"], [data-imt-acao="editar"], [data-imt-acao="receber"], [data-imt-acao="entregar"]')).toHaveCount(0)
    await expect(page.locator('#pat-ficha')).not.toContainText('R$')
    await abrir(page, 'patrimonio', { quem: 'fundo', busca: '?ver=projetos' })   // quem cuida do Fundo Amazônia: só o projeto dele, com valor
    await expect(page.locator('.pat-proj')).toHaveCount(1)
    await expect(page.locator('.pat-proj')).toContainText('R$ 38.100,00')
    await expect(page.locator('[data-pat="projeto"]')).toHaveCount(0)
  })
  test('projetos, lugares e categorias', async ({ page }) => {
    await abrir(page, 'patrimonio', { quem: 'chefia', busca: '?ver=projetos' })
    await expect(page.locator('.pat-proj').first()).toContainText('7 de 12 unidades compradas têm ficha')
    await page.locator('[data-pat="projeto"][data-v="asl-fase-2"]').click()
    await page.selectOption('[data-cad="titularidade"]', 'sema'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_projeto_salvar')).map(r => [r.args.p_codigo, r.args.p.titularidade])).toEqual([['asl-fase-2', 'sema']])
    await page.locator('.imt-modo[data-modo="listas"]').click()
    await page.locator('[data-pat="categoria"]').first().click()
    await page.getByLabel('A contabilidade confirmou').check(); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_categoria_salvar')).map(r => [r.args.p_vida, r.args.p_conferida])).toEqual([[60, true]])
    await page.locator('.imt-modo[data-modo="projetos"]').click()
    await page.locator('[data-pat="ver-projeto"][data-v="asl-fase-2"]').click()
    await expect(page.locator('#patl-grupos .imt-linha')).toHaveCount(2)   // o drone e a compra ainda aberta
  })
})

// Nota fictícia
const det = (n, d, ncm, q, vu, vp, info) => `<det nItem="${n}"><prod><cProd>${n}</cProd><xProd>${d}</xProd><NCM>${ncm}</NCM><uCom>UN</uCom><qCom>${q}</qCom><vUnCom>${vu}</vUnCom><vProd>${vp}</vProd></prod>${info ? `<infAdProd>${info}</infAdProd>` : ''}</det>`
const xml = (chave = '2'.repeat(44)) => ({ name: 'nota.xml', mimeType: 'text/xml', buffer: Buffer.from(`<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${chave}" versao="4.00"><ide><serie>1</serie><nNF>777</nNF><dhEmi>2026-11-05T10:00:00-05:00</dhEmi></ide><emit><CNPJ>00000000000191</CNPJ><xNome>LOJA &amp; TESTE</xNome></emit>`
  + det(1, 'NOTEBOOK AVANCADO 16GB', '84713012', '2.0000', '8000.0000', '16000.00', 'SN: NB123456; SN: NB123457') + det(2, 'PILHA AA', '85061019', '10.0000', '3.0000', '30.00') + '<total><ICMSTot><vProd>16030.00</vProd><vNF>16030.00</vNF></ICMSTot></total></infNFe></NFe></nfeProc>') })

test.describe('cadastrar pela nota', () => {
  test('lê o XML, sugere o item, separa o consumo e grava tudo de uma vez', async ({ page }) => {
    await abrir(page, 'patrimonio')
    await page.locator('[data-pat="novo"]').click()
    await page.setInputFiles('#pe-arq', xml())
    await expect(page.locator('#pe-lida')).toContainText('Nota 777, 2 linhas, R$ 16.030,00')
    await expect(page.locator('#pl-destino-0')).toHaveValue('fundo-amazonia|11.14')
    await expect(page.locator('#pl-destino-1')).toHaveValue('consumo')
    await expect(page.locator('#pl-series-0')).toHaveValue('NB123456\nNB123457')
    await expect(page.locator('#pe-fornecedor')).toHaveValue('LOJA & TESTE')
    await salvar(page)
    await expect(page.locator('body')).toContainText('falta a foto de frente')
    await page.setInputFiles('#pl-foto-frente-0', FOTO)
    await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Cadastrar 2 bens')
    await page.fill('#pe-local', 'Sala nova'); await page.fill('#pe-uso', '2026-11-20')
    // o envio da foto cai no meio: tentar de novo não manda a nota outra vez nem muda o número da entrada
    await page.evaluate(() => { const o = db.storage.from; let n = 0; window.__quebra = true; patSubirOrig = patSubir; patSubir = async (...a) => { if (a[2] && window.__quebra) throw new Error('sem sinal'); return patSubirOrig(...a) } })
    await salvar(page)
    await expect(page.locator('body')).toContainText('sem sinal')
    await page.evaluate(() => { window.__quebra = false }); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_entrada')).length).toBe(1)
    const p = (await pedidos(page, 'pat_entrada'))[0].args.p, envios = await pedidos(page, 'storage.upload')
    expect(envios).toHaveLength(2)
    expect(p).toMatchObject({ origem: 'projeto', fornecedor: 'LOJA & TESTE', adquirido_em: '2026-11-05', uso_desde: '2026-11-20', local_id: 'lugar-novo', nota: { numero: '777', data: '2026-11-05', chave: '2'.repeat(44), nome: 'nota.xml' }, leitura: { origem: 'xml', consumo: [{ descricao: 'PILHA AA', valor: 30 }] } })
    expect(p.linhas).toEqual([expect.objectContaining({ descricao: 'NOTEBOOK AVANCADO 16GB', categoria: 'informatica', quantidade: 2, valor: 16000, projeto: 'fundo-amazonia', item: '11.14', series: ['NB123456', 'NB123457'] })])
    expect([p.nota.caminho, p.linhas[0].fotos.frente].every(c => c.startsWith(p.id + '/'))).toBe(true)
    expect(p.nota.caminho).toMatch(/\.xml$/)
    expect(erros(page)).toEqual([])
  })
  test('lê o DANFE em PDF com o mesmo leitor da tela', async ({ page }) => {
    await abrir(page, 'patrimonio')
    await page.addScriptTag({ url: '/js/vendor/jspdf-2.5.2.umd.min.js' })
    const L = (y, ...c) => c.map(([x, s]) => [x, y, s])
    const pedacos = [...L(40, [400, 'NF-e Nº 000.000.778'], [600, 'Série 001']), ...L(60, [20, 'Emissão: 05/11/2026 Valor Total: 3.330,00']), ...L(80, [380, 'CHAVE DE ACESSO']), ...L(90, [380, '3333 3333 3333 3333 3333 3333 3333 3333 3333 3333 3333']),
      ...L(170, [20, 'BASE DE CÁLCULO DO ICMS'], [600, 'VALOR TOTAL DOS PRODUTOS']), ...L(180, [100, '0,00'], [680, '3.330,00']), ...L(200, [20, 'DADOS DOS PRODUTOS / SERVIÇOS']),
      ...L(218, [20, 'CÓDIGO'], [80, 'DESCRIÇÃO DO PRODUTO / SERVIÇO'], [300, 'NCM/SH'], [360, 'CST'], [390, 'CFOP'], [420, 'UNID.'], [450, 'QTDE.']),
      ...L(240, [20, '1001'], [80, 'NOTEBOOK TESTE S/N: PF4ABC12'], [300, '84713012'], [360, '0102'], [390, '6102'], [420, 'UN'], [450, '1,00'], [480, '3.000,00'], [560, '3.000,00']),
      ...L(250, [20, '1002'], [80, 'CABO HDMI 2 METROS'], [300, '85444200'], [360, '0102'], [390, '6102'], [420, 'UN'], [450, '2,00'], [480, '15,00'], [560, '30,00']),
      ...L(260, [20, '1003'], [80, 'CADEIRA FIXA'], [300, '94017100'], [360, '0102'], [390, '6102'], [420, 'UN'], [450, '2,00'], [480, '150,00'], [560, '300,00']), ...L(290, [20, 'DADOS ADICIONAIS'])]
    const b64 = await page.evaluate(l => { const d = new jspdf.jsPDF({ unit: 'pt', format: [842, 595], orientation: 'landscape' }); d.setFontSize(7); l.forEach(([x, y, s]) => d.text(s, x, y)); return d.output('datauristring').split(',')[1] }, pedacos)
    await page.locator('[data-pat="novo"]').click()
    await page.setInputFiles('#pe-arq', { name: 'danfe.pdf', mimeType: 'application/pdf', buffer: Buffer.from(b64, 'base64') })
    await expect(page.locator('#pe-lida')).toContainText('Nota 778, 3 linhas, R$ 3.330,00')
    await expect(page.locator('.pat-linha')).toHaveCount(3)
    await expect(page.locator('#pl-destino-2')).toHaveValue('fundo-amazonia|1.13')
    await expect(page.locator('#pl-series-0')).toHaveValue('PF4ABC12')
  })
  test('nota já usada é acusada; nota ilegível segue à mão; nada digitado se perde sem perguntar', async ({ page }) => {
    await abrir(page, 'patrimonio')
    await page.locator('[data-pat="novo"]').click()
    await page.setInputFiles('#pe-arq', xml('1'.repeat(44)))
    await expect(page.locator('#pe-lida')).toContainText('Esta nota já foi cadastrada: SEMA-000001 a SEMA-000003')
    await page.setInputFiles('#pe-arq', { name: 'ruim.xml', mimeType: 'text/xml', buffer: Buffer.from('<a/>') })
    await expect(page.locator('#pe-lida')).toContainText('preencha as linhas à mão')
    await expect(page.locator('#pe-lida')).not.toContainText(/SEM_TEXTO|undefined/)
    await page.fill('#pl-descricao-0', 'Rádio')
    await page.locator('.imt-janela .modal-close').click()
    await expect(page.locator('.jan-dialogo')).toBeVisible()
  })
  test('doação pede quem doou e não pede projeto', async ({ page }) => {
    await abrir(page, 'patrimonio')
    await page.locator('[data-pat="novo"]').click()
    await page.selectOption('#pe-origem', 'doacao')
    await expect(page.locator('#pl-destino-0')).toHaveValue('bem')
    await page.fill('#pl-descricao-0', 'GPS'); await page.fill('#pl-quantidade-0', '1'); await page.fill('#pl-valor-0', '900'); await page.selectOption('#pl-categoria-0', 'comunicacao')
    await page.setInputFiles('#pl-foto-frente-0', FOTO); await page.fill('#pe-local', 'Sala 3, sede'); await page.fill('#pe-chegada', '2026-12-01')
    await salvar(page)
    await expect(page.locator('body')).toContainText('quem doou ou cedeu')
    await page.fill('#pe-detalhe', 'Instituto Exemplo, termo 9'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_entrada')).map(r => [r.args.p.origem, r.args.p.linhas[0].projeto ?? null, r.args.p.leitura])).toEqual([['doacao', null, null]])
  })
})

test.describe('Meus bens', () => {
  test('aceitar pede a senha e manda a impressão digital do que foi lido', async ({ page }) => {
    await abrir(page, 'meus-bens', { quem: 'tecnico' })
    const t = DADOS.tecnico.meus.termos[0]
    await expect(page.locator('.pam-termo')).toContainText('Vai com carregador e mochila')
    await page.locator('[data-pam="aceitar"]').click()
    await expect(page.locator('#reaut-dica')).toHaveText('A senha vale como a sua assinatura.')
    await senha(page)
    await expect.poll(async () => (await pedidos(page, 'pat_termo_decidir')).map(r => r.args)).toEqual([{ p_termo: t.id, p_aceita: true, p_motivo: null, p_hash: t.hash }])
  })
  test('recusar e querer devolver pedem o texto', async ({ page }) => {
    await abrir(page, 'meus-bens', { quem: 'tecnico', busca: '?termo=' + DADOS.tecnico.meus.termos[0].id })
    await page.locator('[data-pam="recusar"]').click(); await page.fill('#pam-texto', 'Não recebi'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_termo_decidir')).map(r => [r.args.p_aceita, r.args.p_motivo])).toEqual([[false, 'Não recebi']])
    await expect(page.locator('.pam-bem', { hasText: 'Cadeira' }).locator('[data-pam="devolver"]')).toHaveCount(0)   // já avisou
    await page.locator('.pam-bem', { hasText: 'Notebook' }).locator('[data-pam="devolver"]').click(); await page.fill('#pam-texto', 'Na sexta, à tarde'); await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'pat_pedir')).map(r => r.args)).toEqual([{ p_bem: BEM(1).id, p_tipo: 'devolver', p_texto: 'Na sexta, à tarde' }])
    expect(erros(page)).toEqual([])
  })
  test('conserto de informática leva ao chamado da TI, com o número do bem; móvel não', async ({ page }) => {
    const b = DADOS.tecnico.meus.bens.find(x => x.categoria === 'informatica')
    await abrir(page, 'meus-bens', { quem: 'tecnico' })
    await expect(page.locator('.pam-bem').first()).toBeVisible()
    await expect(page.locator('a[href^="chamados.html"]')).toHaveCount(0)   // sem acesso aos chamados, o botão não aparece
    await page.evaluate(() => { appState.permissoes = { ...appState.permissoes, chamados: 'visualizar' }; return pamCarregar() })
    await expect(page.locator('.pam-bem', { hasText: b.codigo }).getByRole('link', { name: 'Pedir conserto à TI' })).toHaveAttribute('href', 'chamados.html?abrir=1&numero=' + b.codigo)
    await expect(page.locator('.pam-bem', { hasText: 'Cadeira' }).locator('a[href^="chamados.html"]')).toHaveCount(0)
  })
  test('quem não tem nada lê o que fazer', async ({ page }) => {
    await abrir(page, 'meus-bens', { quem: 'tecnico', mudar: D => { D.tecnico.meus = { gere: false, termos: [], bens: [], devolvidos: [] } } })
    await expect(page.locator('#pam')).toContainText('Nenhum bem no seu nome')
  })
})

test.describe('arquivos', () => {
  const baixar = async (page, fn) => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const c = await d.path(); if (process.env.PATRIMONIO_SAIDA) fs.copyFileSync(c, `${process.env.PATRIMONIO_SAIDA}/${d.suggestedFilename()}`); return [d.suggestedFilename(), c] }
  const texto = async c => { const { PDFParse } = require('pdf-parse'), p = new PDFParse({ data: fs.readFileSync(c) }), r = await p.getText(); await p.destroy(); return r.text.replace(/\s+/g, ' ') }
  const escolher = async (page, v) => { await page.check(`[name="pat-op"][value="${v}"]`); return baixar(page, () => salvar(page)) }

  test('relação do projeto: Excel e PDF, sem nome de pessoa', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: '?ver=projetos' })
    const abre = () => page.locator('[data-pat="relacao"][data-v="fundo-amazonia"]').click()
    await abre(); const [nome, x] = await escolher(page, 'xlsx')
    expect(nome).toBe('sigabio-relacao-de-bens-fundo-amazonia.xlsx')
    const abas = await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); return Object.fromEntries(wb.worksheets.map(w => [w.name, w.getSheetValues().slice(1).map(l => l.slice(1))])) }, fs.readFileSync(x, 'base64'))
    expect(abas.Bens).toHaveLength(1 + DADOS.relacao['fundo-amazonia'].bens.length)
    expect(abas.Bens[1][abas.Bens[0].indexOf('Valor (R$)')]).toBeCloseTo(10166.66, 1)
    expect(JSON.stringify(abas)).not.toMatch(/Tiago|Bia Castro|Mario Monitor|Com quem/)
    const drone = abas.Bens.find(l => l[0] === 'SEMA-000008'); expect(drone[abas.Bens[0].indexOf('Usado em')]).toBe('Brigadas, falta completar lá')
    expect(await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); const w = wb.getWorksheet('Bens'), h = w.getRow(1).values; return ['Valor (R$)', 'Hoje vale (R$)'].map(n => w.getRow(2).getCell(h.indexOf(n)).numFmt) }, fs.readFileSync(x, 'base64'))).toEqual(['#,##0.00', '#,##0.00'])
    expect(abas.Plano.find(l => l[0] === '11.14').slice(2, 5)).toEqual([2, 0, 2])
    await abre(); const [, p] = await escolher(page, 'pdf'), t = await texto(p)
    for (const s of ['Relação de bens: Fundo Amazônia', '7 bens comprados pelo projeto, por R$ 38.100,00', '16/12/2026', 'SEMA-000001', 'CT-000/2025', 'Comprado e ainda sem ficha'.toUpperCase(), 'Notebook avançado', 'Patrimônio']) expect(t).toContain(s)
    expect(t).not.toMatch(/Tiago|Bia Castro|Qualidade da Água/)
  })
  test('termo aceito, termo à espera e comprovante de devolução dizem se valem', async ({ page }) => {
    await abrir(page, 'meus-bens', { quem: 'tecnico' })
    const [, a] = await baixar(page, () => page.locator('.pam-bem', { hasText: 'Notebook' }).locator('[data-pam="pdf"]').click()), t = await texto(a)
    for (const s of ['Termo de responsabilidade TR-0001', 'Tiago Melo', 'Aceitou com a senha em 03/12/2026', 'O código de verificação confere', 'Paula Patrimônio']) expect(t).toContain(s)
    const [, d] = await baixar(page, () => page.getByRole('button', { name: 'Comprovante' }).click()), v = await texto(d)
    for (const s of ['Comprovante de devolução TD-0001', 'Cadeira giratória', 'Assinou com a senha', 'Sem marcas']) expect(v).toContain(s)
    await abrir(page, 'patrimonio', { busca: '?bem=SEMA-000002' })
    const [, e] = await baixar(page, () => acao(page, 'termo'))
    expect(await texto(e)).toContain('AINDA NÃO VALE')
  })
  test('etiquetas: número e QR, sem nome nem valor, na posição pedida', async ({ page }) => {
    await abrir(page, 'patrimonio')
    for (const [m, folhas] of [['placa', 2], ['media', 2], ['pequena', 1]]) {
      await page.locator('[data-pat="baixar"]').click(); await page.check('[name="pat-op"][value="etiquetas"]'); await salvar(page)
      await page.fill('#etb-pular', m === 'placa' ? '3' : '1')
      await page.check(`[name="etb-tamanho"][value="${m}"]`)
      const [, c] = await baixar(page, () => salvar(page)), t = await texto(c)
      expect((t.match(/SEMA-0000\d\d/g) || []).length, m).toBe(14)
      expect((t.match(/-- \d+ of \d+ --/g) || []).length, m).toBe(folhas)
      expect(t).toContain('Adquirido com recursos do Fundo Amazônia')
      expect(t).not.toMatch(/Tiago|Bia|R\$/)
    }
  })
})

test.describe('nas telas dos projetos', () => {
  const FA = { pode_editar: true, produtos: [{ codigo: 'P11', ordem: 1, nome: 'Zoneamento', valor: 500000 }], itens: [{ codigo: '11.14', produto: 'P11', ordem: 1, rubrica: 'Tecnologia', descricao: 'Notebook avançado', quantidade: 2, unidade: 'un', valor: 16000, situacao: 'concluido', pago_anterior: 0, gera_bem: true }], processos: [], empenhos: [], pagamentos: [], importacoes: [], prazos: [], textos: [], evidencias: [] }
  const ASL = { pode_editar: true, nomes: {}, pendencias: [], anterior: null, planilha: { id: 'a', nome: 't.xlsx', enviada_em: '2026-01-01T12:00:00Z', demandas: [{ c: '0007', nome: 'COMBATE A INCÊNDIOS', atividade: 'Teste', planejado: 1000, realizado: 100, linha: '1', inicio: '', fim: '', situacao: 'Em andamento', docs: [], espera: '', itens: [] }] } }
  const extra = { mudar: D => { D.fa = FA; D.asl = ASL } }
  test('Fundo Amazônia: aba Bens, relação e bens na gaveta do item', async ({ page }) => {
    await abrir(page, 'fundo-amazonia', { ...extra, busca: '#aba=bens' })
    await expect(page.locator('#fam-bens')).toContainText('7 de 12 unidades compradas têm ficha')
    await expect(page.locator('#fam-bens')).toContainText('7 bens comprados pelo projeto, R$ 38.100,00')
    await expect(page.locator('#fam-bens tbody tr')).toHaveCount(DADOS.relacao['fundo-amazonia'].bens.length)
    const [d] = await Promise.all([page.waitForEvent('download'), page.locator('[data-relacao="xlsx"]').click()])
    expect(d.suggestedFilename()).toMatch(/fundo-amazonia\.xlsx$/)
    await page.locator('#fam-aba-painel').click()
    await page.evaluate(() => fapAbrirItem('11.14'))
    await expect(page.locator('#fam-gaveta')).toContainText('Bens (0 de 2)')
    await expect(page.locator('#fam-gaveta a', { hasText: 'Cadastrar os bens deste item' })).toHaveAttribute('href', 'patrimonio.html?cadastrar=fundo-amazonia%3A11.14')
    await page.evaluate(() => faEditarItem('11.14'))
    await expect(page.locator('[name="gera_bem"]')).toHaveValue('true')
    expect(erros(page)).toEqual([])
  })
  test('sem acesso ao Patrimônio, a tela do projeto continua inteira', async ({ page }) => {
    await abrir(page, 'fundo-amazonia', { ...extra, busca: '#aba=bens', erros: { pat_relacao: 'patrimonio: sem acesso' } })
    await expect(page.locator('#fam-bens')).toContainText('Os bens não carregaram')
    await page.evaluate(() => fapAbrirItem('11.14'))
    await expect(page.locator('#fam-gaveta')).toContainText('Notebook avançado')
    expect(erros(page)).toEqual([])
  })
  test('ASL: os bens aparecem na ficha da demanda; o link do cadastro abre preenchido', async ({ page }) => {
    await abrir(page, 'asl', extra)
    await page.waitForFunction(() => _asl.m)
    await page.evaluate(() => aslFicha('0007'))
    await expect(page.locator('#asl-bens')).toContainText('Drone com câmera térmica')
    await abrir(page, 'patrimonio', { busca: '?cadastrar=fundo-amazonia:11.14' })
    await expect(page.locator('#pl-destino-0')).toHaveValue('fundo-amazonia|11.14')
  })
})

test('menu: todos da mesa veem o grupo; brigadista não. O sino leva à tela certa', async ({ page }) => {
  await abrir(page, 'patrimonio', { quem: 'tecnico' })
  await expect(page.locator('#sidebar a[href$="/meus-bens.html"], #sidebar a[href$="/patrimonio.html"]')).toHaveCount(2)
  const l = await page.evaluate(() => ['termo', 'devolucao', 'prazo', 'atraso', 'pedido', 'recusa'].map(s => SigucSino.sinoLink({ tipo: 'sistema', subtipo: 'patrimonio_' + s, bem_id: 'b1', termo_id: s === 'termo' ? 't1' : null })))
  expect(l).toEqual(['../pages/meus-bens.html?termo=t1', '../pages/meus-bens.html', '../pages/meus-bens.html', '../pages/patrimonio.html?item=b1', '../pages/patrimonio.html?item=b1', '../pages/patrimonio.html?item=b1'])
  await abrir(page, 'meus-dados', { perfil: 'brigadista' })
  await expect(page.locator('#sidebar .nav-item').first()).toBeAttached()
  await expect(page.locator('#sidebar a[href$="/patrimonio.html"]')).toHaveCount(0)
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 768, 390]) {
  test(`aparência ${tema} ${largura}`, async ({ page }) => {
    test.setTimeout(90000)
    const V = { patrimonio: (p, o) => abrir(p, 'patrimonio', { ...o, quem: 'chefia' }), 'meus-bens': async (p, o) => { await abrir(p, 'meus-bens', { ...o, quem: 'tecnico' }); await p.locator('.pam-termo').waitFor() } }
    const b = n => '?item=' + BEM(n).id
    await aparencia(page, V, [['patrimonio', ''], ['patrimonio', b(1)], ['patrimonio', b(8), 'corrigir'], ['patrimonio', b(3), 'entregar'], ['patrimonio', b(6), 'receber'], ['patrimonio', '?item=plano:fundo-amazonia:1.13'], ['patrimonio', '?ver=projetos'], ['patrimonio', '?ver=listas'], ['patrimonio', '?cadastrar=fundo-amazonia:11.14'], ['meus-bens', '?termo=x']], { tema, largura, semLista: /ver=|cadastrar=|termo=/ })
  })
}
