// Patrimônio, etapa 4 (migration 470, e o que a 474 dos Chamados de TI mudou): ocorrência, conserto e baixa em Controle de bens, em Meus bens e nas telas dos módulos.
// Dados inventados, feitos pelas funções do banco: 11 furtada sem boletim · 12 com defeito, na garantia · 13 no conserto, atrasado · 14 baixa pedida · 15 com baixa · 16 sem conserto.
// As regras do banco têm teste próprio: supabase/tests/patrimonio/local/40_ocorrencia.sql. PATRIMONIO_SAIDA=<pasta> guarda os PDF.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const { abrir, pedidos, DADOS, BEM } = require('./fixtures/patrimonio.js')
const aparencia = require('./fixtures/aparencia.js')
const { veiculos } = require('./fixtures/frota-cadastros.js')
const { equipamentos } = require('./fixtures/validacoes.js')
const { brigadas } = require('./fixtures/cadastros.js')
const { pontos } = require('./fixtures/agua-cadastros.js')
const P = require('../js/patrimonio.js')
const HOJE = '2026-12-16', FOTO = 'tests/fixtures/agua-teste.jpg', PDF = { name: 'boletim.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 teste') }
const b = n => '?item=' + BEM(n).id, det = (n, q = 'gestora') => DADOS[q].detalhes[BEM(n).id]
const ficha = page => page.locator('.imt-det').filter({ visible: true }).first()
const acao = (page, a) => page.locator(`[data-imt-acao="${a}"]`).filter({ visible: true }).first().click()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).last().click()
const senha = async (page, s = 'senha-certa') => { await page.fill('#reaut-senha', s); await page.click('#reaut-btn-confirmar') }
const args = async (page, fn, k) => (await pedidos(page, fn)).map(r => k ? r.args[k] : r.args)
const anexo = (n, rotulo, nome, ext) => ({ nome, rotulo, caminho: expect.stringMatching(new RegExp(`^${BEM(n).id}/[0-9a-f-]{36}\\.(${ext})$`)) })
const avisou = (page, t) => expect(page.getByText(t).last()).toBeVisible()   // o aviso do canto (toast)
const UUID = expect.stringMatching(/^[0-9a-f-]{36}$/)

test.describe('regras (sem tela)', () => {
  test('cada caso cai no seu grupo, com a palavra certa', () => {
    expect([11, 12, 13, 14, 15, 16].map(n => P.patVez(BEM(n), HOJE))).toEqual(['ocorrencia', 'ocorrencia', 'conserto', 'baixa', 'baixado', 'ocorrencia'])
    expect([11, 12, 13, 14, 15, 16].map(n => P.patSit(BEM(n), HOJE).rotulo)).toEqual(['Furtado', 'Com defeito', 'Conserto atrasado', 'Baixa pedida', 'Com baixa', 'Acidente'])
    expect(P.patSit(BEM(13), '2026-12-11').rotulo).toBe('No conserto')   // no próprio dia ainda não atrasou
  })
  test('o próximo passo: boletim, conserto, baixa', () => {
    const passo = n => { const p = P.patPasso(det(n), true); return [p.acao, p.outra && p.outra[0]] }
    expect([11, 12, 13, 14, 15, 16].map(passo)).toEqual([['completar', 'encerrar'], ['consertar', 'encerrar'], ['voltar', undefined], [undefined, 'retirar-baixa'], ['termo-baixa', undefined], ['pedir-baixa', 'encerrar']])
    expect(P.patPasso(det(14, 'chefia'), true).acao).toBe('decidir')
    const furto = { ...det(11), ocorrencia: { ...det(11).ocorrencia, boletim_ok: true } }
    expect(P.patPasso({ ...furto, pode: { ...furto.pode, pedir_baixa: true } }, true).acao).toBe('pedir-baixa')
  })
  test('motivo da baixa segue a ocorrência; com alguém, o bem volta antes', () => {
    expect([11, 16, 4, 1].map(n => P.patMotivosBaixa(BEM(n)))).toEqual([['furto'], ['acidente', 'inservivel', 'doacao', 'leilao', 'devolvido'], ['inservivel', 'doacao', 'leilao', 'devolvido'], []])
    expect([1, 11, 12, 13, 14, 15].map(n => P.patSolto(BEM(n)))).toEqual([true, false, true, false, false, false])
  })
  test('data com hora é a do Acre, não a de Londres', () => {
    expect([P.patDia('2026-12-30T02:30:00+00:00'), P.patDia('2026-12-30'), P.patDia(null)]).toEqual(['29/12/2026', '30/12/2026', ''])
  })
})

test.describe('ocorrência', () => {
  test('furto sem boletim: o botão pede o boletim e manda número e arquivo', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(11) })
    await expect(ficha(page)).toContainText('Falta o boletim de ocorrência')
    await expect(ficha(page)).toContainText('Quebraram o vidro durante a noite.')
    await acao(page, 'completar')
    await page.fill('#pk-boletim', '99/2026'); await page.setInputFiles('[data-pav="boletim"] input', PDF); await expect(page.locator('[data-pav="boletim"] p')).toHaveText('boletim.pdf')
    await salvar(page)
    await expect.poll(() => args(page, 'pat_ocorrencia_completar')).toEqual([{ p_ocorrencia: det(11).ocorrencia.id, p: { boletim: '99/2026', texto: null, arquivos: [anexo(11, 'boletim', 'boletim.pdf', 'pdf')] } }])
    expect(page.__erros).toEqual([])
  })
  test('registrar: só pede o que cabe no caso; se o banco recusa, tenta de novo com o mesmo registro e sem reenviar a foto', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(1), erros: { pat_ocorrencia_registrar: 'patrimonio: Sem resposta agora.' } })
    await acao(page, 'avisar')
    const boletim = page.locator('#po-boletim'), arq = page.locator('[data-pav="boletim"]')
    await expect(boletim).toBeHidden(); await page.selectOption('#po-tipo', 'furto'); await expect(boletim).toBeVisible(); await expect(arq).toBeVisible(); await expect(page.locator('#po-condicao')).toBeHidden()
    await page.selectOption('#po-tipo', 'defeito'); await expect(arq).toBeHidden(); await page.selectOption('#po-condicao', 'ruim')
    await page.fill('#po-ocorrido_em', '2026-12-17'); await page.fill('#po-relato', 'A tela apagou no meio da reunião'); await salvar(page); await avisou(page, 'não pode ser depois de hoje')
    await page.fill('#po-ocorrido_em', '2026-12-15'); await page.setInputFiles('[data-pav="foto"] input', FOTO); await salvar(page)
    await avisou(page, 'Não foi salvo: Sem resposta agora.')
    await page.evaluate(() => { window.__ERROS.pat_ocorrencia_registrar = null }); await salvar(page)
    await expect.poll(async () => (await args(page, 'pat_ocorrencia_registrar', 'p')).length).toBe(2)
    const [um, dois] = await args(page, 'pat_ocorrencia_registrar', 'p')
    expect(dois).toEqual({ id: UUID, bem: BEM(1).id, tipo: 'defeito', ocorrido_em: '2026-12-15', lugar: null, condicao: 'ruim', relato: 'A tela apagou no meio da reunião', boletim: null, arquivos: [anexo(1, 'foto', 'agua-teste.jpg', 'jpg|webp')] })
    expect([um.id, um.arquivos[0].caminho]).toEqual([dois.id, dois.arquivos[0].caminho]); expect(await pedidos(page, 'storage.upload')).toHaveLength(1)
  })
  test('encerrar: bem furtado só encerra se apareceu', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(11) })
    await acao(page, 'encerrar'); expect(await page.locator('#pb-desfecho option').evaluateAll(l => l.map(o => o.value))).toEqual(['encontrado', 'engano'])
    await page.fill('#pb-texto', 'A polícia devolveu'); await salvar(page)
    await expect.poll(() => args(page, 'pat_ocorrencia_encerrar')).toEqual([{ p_ocorrencia: det(11).ocorrencia.id, p_desfecho: 'encontrado', p_texto: 'A polícia devolveu', p_condicao: 'bom' }])
    await abrir(page, 'patrimonio', { busca: b(12) }); await acao(page, 'encerrar'); expect(await page.locator('#pb-desfecho option').evaluateAll(l => l.map(o => o.value))).toEqual(['', 'resolvido', 'continua', 'engano'])
  })
  test('quem só responde pelo bem vê o andamento e o boletim, sem os botões do gestor', async ({ page }) => {
    await abrir(page, 'patrimonio', { quem: 'tecnico', busca: b(11) })
    await expect(ficha(page)).toContainText('Furtado')
    await expect(page.locator('[data-imt-acao="completar"]').first()).toBeVisible()
    for (const a of ['encerrar', 'pedir-baixa', 'consertar', 'decidir', 'editar']) await expect(page.locator(`[data-imt-acao="${a}"]`)).toHaveCount(0)
  })
})

test.describe('conserto', () => {
  test('sair: lembra da garantia, não aceita volta antes da saída, traz o relato como serviço', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(12) })
    await expect(page.locator('#patl-passo')).toContainText('Ainda está na garantia, até 30/06/2027')
    await acao(page, 'consertar')
    await expect(page.locator('.imt-form')).toContainText('procure antes Loja Exemplo Ltda'); await expect(page.locator('#ph-servico')).toHaveValue('Liga e apaga sozinho depois de alguns minutos.')
    expect(await page.locator('#ph-oficina-sug option').evaluateAll(l => l.map(o => o.value))).toEqual(['Assistência Exemplo', 'Eletrônica Exemplo'])
    await page.fill('#ph-oficina', 'Loja Exemplo'); await page.fill('#ph-previsto_para', '2026-12-10'); await salvar(page); await avisou(page, 'antes da saída')
    await page.fill('#ph-previsto_para', '2027-01-08'); await salvar(page)
    await expect.poll(() => args(page, 'pat_conserto_sair', 'p')).toEqual([{ bem: BEM(12).id, oficina: 'Loja Exemplo', servico: 'Liga e apaga sozinho depois de alguns minutos.', saiu_em: HOJE, previsto_para: '2027-01-08', arquivos: [] }])
  })
  test('voltar: resultado, estado, custo e laudo', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(13) })
    await expect(page.locator('#patl-passo')).toContainText('A volta era para 11/12/2026')
    await acao(page, 'voltar'); await page.selectOption('#pm-resultado', 'consertado'); await page.selectOption('#pm-condicao', 'bom'); await page.fill('#pm-custo', '180.5'); await page.setInputFiles('[data-pav="laudo"] input', { ...PDF, name: 'nota.pdf' }); await salvar(page)
    await expect.poll(() => args(page, 'pat_conserto_voltar', 'p')).toEqual([{ bem: BEM(13).id, resultado: 'consertado', voltou_em: HOJE, condicao: 'bom', custo: 180.5, texto: null, local_id: null, arquivos: [anexo(13, 'laudo', 'nota.pdf', 'pdf')] }])
  })
})

test.describe('baixa', () => {
  test('pedir: sem foto nem laudo não sai; os que podem ir juntos aparecem, iguais e ruins primeiro', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(16) })
    await expect(ficha(page)).toContainText('sem conserto possível')
    await acao(page, 'pedir-baixa')
    expect((await page.locator('.cad-marcas .imt-check').allTextContents())[0].trim()).toBe('Projetor, SEMA-000012')
    await page.selectOption('#pi-motivo', 'inservivel'); await page.fill('#pi-justificativa', 'curta'); await salvar(page); await avisou(page, 'Explique um pouco mais')
    await page.fill('#pi-justificativa', 'A placa queimou e não há peça à venda.'); await salvar(page); await avisou(page, 'falta uma foto do bem ou um laudo'); expect(await pedidos(page, 'pat_baixa_pedir')).toEqual([])
    await page.locator('.cad-marcas').getByText('Projetor, SEMA-000012').click(); await page.setInputFiles('[data-pav="foto"] input', FOTO); await salvar(page)
    await expect.poll(() => args(page, 'pat_baixa_pedir', 'p')).toEqual([{ id: UUID, bens: [BEM(16).id, BEM(12).id], motivo: 'inservivel', destino: null, justificativa: 'A placa queimou e não há peça à venda.', processo: null, arquivos: [anexo(16, 'foto', 'agua-teste.jpg', 'jpg|webp')] }])
  })
  test('doação pede para quem vai; bem de projeto lembra do financiador; com alguém, diz para receber antes', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(4) })
    await acao(page, 'pedir-baixa'); await expect(page.locator('.imt-form')).toContainText('Comprado pelo projeto Fundo Amazônia. Ainda falta conferir no contrato de quem é o bem')
    await expect(page.locator('#pi-destino')).toBeHidden(); await page.selectOption('#pi-motivo', 'doacao'); await expect(page.locator('#pi-destino')).toBeVisible()
    await salvar(page); await avisou(page, 'Falta preencher: Para quem vai')
    await abrir(page, 'patrimonio', { busca: b(1) }); await acao(page, 'pedir-baixa'); await avisou(page, 'Está com Tiago Melo. Receba de volta antes'); await expect(page.locator('.imt-form')).toHaveCount(0)
  })
  // 474: computador, celular e servidor esperam a TI confirmar que os dados foram apagados. 3 = notebook guardado, sem ninguém
  test('computador: antes da baixa, o pedido vai à TI; pedido feito, leva ao chamado; o que sumiu não espera', async ({ page }) => {
    const falta = (x, dados) => D => { for (const v of [D.gestora.detalhes[BEM(x).id], D.gestora.dados.bens.find(z => z.id === BEM(x).id)]) v.dados = dados }
    await abrir(page, 'patrimonio', { busca: b(16), mudar: falta(16, { guarda: true, falta: true, chamado: null }) })
    await acao(page, 'pedir-baixa'); await expect(page.locator('.imt-form')).toContainText('A baixa só anda depois que a TI confirmar'); await expect(page.locator('#pi-motivo')).toHaveCount(0)
    await salvar(page); await expect.poll(() => args(page, 'pat_dados_pedir', 'p_bem')).toEqual([BEM(16).id])
    await abrir(page, 'patrimonio', { busca: b(16), mudar: falta(16, { guarda: true, falta: true, chamado: { id: 'c1', codigo: 'TI-0007' } }) })
    await expect(ficha(page)).toContainText('Pedido à TI, no chamado TI-0007'); await acao(page, 'pedir-baixa'); await expect(page.locator('.imt-form a')).toHaveAttribute('href', 'chamados.html?item=c1'); await expect(page.locator('.imt-form [data-ok]')).toHaveCount(0)
    await abrir(page, 'patrimonio', { busca: b(16), mudar: falta(16, { guarda: true, falta: false, por: 'Téo Técnico', em: '2026-12-14T10:00:00-05:00', como: 'disco', chamado: null }) })
    await expect(ficha(page)).toContainText('Disco retirado ou destruído, confirmado por Téo Técnico em 14/12/2026'); await acao(page, 'pedir-baixa'); await expect(page.locator('#pi-motivo')).toBeVisible()
    // o projetor que ainda guarda dados não entra junto no pedido de outro
    await abrir(page, 'patrimonio', { busca: b(16), mudar: falta(12, { guarda: true, falta: true, chamado: null }) }); await acao(page, 'pedir-baixa'); await expect(page.locator('#pi-motivo')).toBeVisible(); await expect(page.locator('.cad-marcas')).not.toContainText('Projetor')
    expect(P.patFaltaTI({ ...det(11), dados: { guarda: true, falta: true } })).toBe(false)
  })
  test('a TI separou para alguém: o botão manda o termo, já com o nome', async ({ page }) => {
    const pessoa = DADOS.pessoas[1], n = DADOS.gestora.dados.bens.find(x => DADOS.gestora.detalhes[x.id].pode.entregar && !x.recusa)
    await abrir(page, 'patrimonio', { busca: '?item=' + n.id, mudar: D => { for (const v of [D.gestora.detalhes[n.id], D.gestora.dados.bens.find(z => z.id === n.id)]) v.separado = { pessoa_id: pessoa.id, pessoa: pessoa.nome, chamado: 'TI-0004' } } })
    await expect(ficha(page)).toContainText(`A TI separou para ${pessoa.nome}, no chamado TI-0004.`); await acao(page, 'entregar'); await expect(page.locator('#pt-pessoa')).toHaveValue(pessoa.id); await salvar(page)
    await expect.poll(async () => (await args(page, 'pat_termo_criar', 'p')).map(x => [x.pessoa, x.bens])).toEqual([[pessoa.id, [n.id]]])
  })
  test('a chefia lê o pedido, com as provas, e aprova com a senha; quem pediu só pode retirar', async ({ page }) => {
    await abrir(page, 'patrimonio', { quem: 'chefia', busca: b(14) })
    await acao(page, 'decidir')
    for (const t of ['Paula Patrimônio, em 15/12/2026', 'O tanque furou', '1 bem, R$ 700,00 na compra', 'Bebedouro', 'estado: sem uso possível']) await expect(page.locator('.imt-form')).toContainText(t)
    await expect(page.locator('.imt-form [data-pat="abrir"]')).toHaveCount(2)
    await page.selectOption('#pj-aprova', 'nao'); await salvar(page); await avisou(page, 'Diga por que está recusando')
    await page.selectOption('#pj-aprova', 'sim'); await salvar(page); await page.locator('#reaut-overlay .btn-secondary').click(); expect(await pedidos(page, 'pat_baixa_decidir')).toEqual([])
    await salvar(page); await senha(page)
    const x = det(14, 'chefia').baixas[0]
    await expect.poll(() => args(page, 'pat_baixa_decidir')).toEqual([{ p_baixa: x.id, p_aprova: true, p_texto: null, p_hash: x.hash }])
    await abrir(page, 'patrimonio', { busca: b(14) })
    await expect(page.locator('#patl-passo')).toContainText('Quem decide é outra pessoa da chefia'); await expect(page.locator('[data-imt-acao="decidir"]')).toHaveCount(0)
    await acao(page, 'retirar-baixa'); await page.fill('#pn-texto', 'Vamos tentar a peça'); await salvar(page)
    await expect.poll(() => args(page, 'pat_baixa_cancelar')).toEqual([{ p_baixa: x.id, p_texto: 'Vamos tentar a peça' }])
  })
  test('bem com baixa: escondido na lista, abre pelo QR, não se edita; só a chefia traz de volta, com a senha', async ({ page }) => {
    await abrir(page, 'patrimonio'); await expect(page.locator('#patl-grupos')).not.toContainText('Celular')
    await abrir(page, 'patrimonio', { busca: '?bem=SEMA-000015' })
    await expect(ficha(page)).toContainText('Baixa BX-0001 em 10/12/2026: furto ou roubo'); await expect(ficha(page)).toContainText('Boletim 4567/2026'); await expect(ficha(page)).toContainText('R$ 0,00')
    for (const a of ['editar', 'etiqueta', 'avisar', 'pedir-baixa', 'reaver', 'corrigir']) await expect(page.locator(`[data-imt-acao="${a}"]`)).toHaveCount(0)
    await abrir(page, 'patrimonio', { quem: 'chefia', busca: b(15) }); await acao(page, 'reaver')
    await page.fill('#pl-motivo', 'A polícia recuperou'); await page.selectOption('#pl-condicao', 'bom'); await page.fill('#pl-local', 'Depósito da sede'); await salvar(page); await senha(page)
    await expect.poll(() => args(page, 'pat_bem_reaver', 'p')).toEqual([{ bem: BEM(15).id, local_id: DADOS.chefia.dados.locais.find(l => l.nome === 'Depósito da sede').id, condicao: 'bom', motivo: 'A polícia recuperou' }])
  })
})

test.describe('Meus bens', () => {
  test('avisar um furto pelo celular, com o boletim depois; o que teve baixa mostra o termo', async ({ page }) => {
    await abrir(page, 'meus-bens', { quem: 'tecnico', largura: 390 })
    const camera = page.locator('.pam-bem', { hasText: 'Câmera' })
    await expect(camera).toContainText('Falta o boletim de ocorrência'); await expect(camera.locator('[data-pam="devolver"], [data-pam="problema"]')).toHaveCount(0)
    await camera.locator('[data-pam="completar"]').click(); await page.fill('#pk-boletim', '7/2026'); await salvar(page)
    await expect.poll(() => args(page, 'pat_ocorrencia_completar')).toEqual([{ p_ocorrencia: det(11).ocorrencia.id, p: { boletim: '7/2026', texto: null, arquivos: [] } }])
    await page.locator('.pam-bem', { hasText: 'Notebook' }).locator('[data-pam="problema"]').click(); await page.selectOption('#po-tipo', 'furto'); await page.fill('#po-relato', 'Levaram da minha mesa'); await salvar(page)
    await expect.poll(async () => (await args(page, 'pat_ocorrencia_registrar', 'p')).map(p => [p.bem, p.tipo, p.condicao])).toEqual([[BEM(1).id, 'furto', null]])
    await expect(page.locator('#pam')).toContainText('Você não responde mais por ele.')
    expect(page.__erros).toEqual([])
  })
})

test.describe('arquivos', () => {
  const baixar = async (page, fn) => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const c = await d.path(); if (process.env.PATRIMONIO_SAIDA) fs.copyFileSync(c, `${process.env.PATRIMONIO_SAIDA}/${d.suggestedFilename()}`); return [d.suggestedFilename(), c] }
  const texto = async c => { const { PDFParse } = require('pdf-parse'), p = new PDFParse({ data: fs.readFileSync(c) }), r = await p.getText(); await p.destroy(); return r.text.replace(/\s+/g, ' ') }
  test('termo de baixa: motivo, quem pediu, quem aprovou, boletim e código; quem respondia recebe sem valor', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(15) })
    const [nome, c] = await baixar(page, () => acao(page, 'termo-baixa')), t = await texto(c)
    expect(nome).toBe('sigabio-baixa-bx-0001.pdf')
    for (const s of ['Termo de baixa BX-0001', 'Motivo: furto ou roubo', 'Processo: 0000.000000.00001/2026-00', 'Celular', '4567/2026', 'Tiago Melo', 'Paula Patrimônio', 'Dora da DAF', 'Aprovou com a senha em 10/12/2026', 'O código de verificação confere', 'R$ 1.500,00', 'ele não o substitui']) expect(t).toContain(s)
    await abrir(page, 'patrimonio', { mudar: D => { for (const x of Object.values(D.documentos)) if (x.codigo === 'BX-0001') { x.integro = false; x.bens.forEach(i => { i.valor = null; i.valor_hoje = null }) } } })
    const [, d] = await baixar(page, () => page.evaluate(id => patDocumento('baixa', id, document.querySelector('[data-pat="baixar"]')), DADOS.gestora.detalhes[BEM(15).id].baixa.id)), u = await texto(d)
    expect(u).toContain('ATENÇÃO: o código de verificação não confere'); expect(u).not.toContain('R$')
  })
  test('a relação mostra a baixa, e o que valia zero não some do total da compra', async ({ page }) => {
    await abrir(page, 'patrimonio', { busca: b(15) });
    const r = DADOS.relacao.tudo, alvo = r.bens.find(x => x.codigo === 'SEMA-000015')
    expect([alvo.situacao, alvo.valor, alvo.valor_hoje]).toEqual(['baixado', 1500, 0])
    const [, c] = await baixar(page, () => page.evaluate(async r => { await arqLibs('pdf'); await patRelacaoPdf(r) }, r)), t = await texto(c)
    expect(t).toContain('1 já teve baixa'); expect(t).toContain('Com baixa em 10/12/2026, furto ou roubo (BX-0001)'); expect(t).toContain('Conserto atrasado')
    const [, x] = await baixar(page, () => page.evaluate(async r => { await arqLibs('xlsx'); await patRelacaoXlsx(r) }, r))
    const l = await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); const w = wb.getWorksheet('Bens'), h = w.getRow(1).values; let v; w.eachRow(q => { if (q.getCell(1).value === 'SEMA-000015') v = [q.getCell(h.indexOf('Baixa')).value, q.getCell(h.indexOf('Hoje vale (R$)')).numFmt] }); return v }, fs.readFileSync(x, 'base64'))
    expect(l).toEqual(['BX-0001, 10/12/2026: furto ou roubo', '#,##0.00'])
  })
})

// ── Módulos ──
const doModulo = (registro, x = {}) => ({ gere: false, edita: true, espera: [], ligados: { [registro]: { id: 'bem1', codigo: 'SEMA-000021', situacao: 'em_uso', setor: 'DEP', responsavel: 'Rita Responsável', ve: false, agora: { ocorrencia: null, conserto: null, baixa: null }, ...x } } })
const MOD = {
  frota: (page, x, o = {}) => veiculos(page, { ...o, busca: '?item=v1', tab: { patModulo: doModulo('v1', x) } }),
  bio: (page, x, o = {}) => equipamentos(page, { ...o, busca: '?item=0005', tab: { patModulo: doModulo('0005', x) } }),
  agua: (page, x, o = {}) => pontos(page, { ...o, busca: '?ver=sondas&item=s1', mudar: t => { t.patModulo = doModulo('s1', x); if (o.muda) o.muda(t) } }),
}
test.describe('nas telas dos módulos', () => {
  test('Frota: com ficha, não há "Baixado" nem "Retirar do cadastro"; o aviso de problema vai para o Patrimônio', async ({ page }) => {
    await MOD.frota(page)
    await expect(page.locator('[data-imt-acao="retirar"]')).toHaveCount(0); await expect(ficha(page)).toContainText('A baixa deste cadastro é pedida no Patrimônio.')
    await acao(page, 'pmo-avisar'); await page.selectOption('#po-tipo', 'acidente'); await page.selectOption('#po-condicao', 'inservivel'); await page.fill('#po-relato', 'Capotou na estrada'); await salvar(page)
    await expect.poll(async () => (await args(page, 'pat_ocorrencia_registrar', 'p')).map(p => [p.bem, p.tipo])).toEqual([['bem1', 'acidente']])
    await MOD.frota(page); await acao(page, 'editar'); expect(await page.locator('[data-cad="status"] option').evaluateAll(l => l.map(o => o.value))).not.toContain('baixado')
  })
  test('sem ficha no Patrimônio, a Frota continua como era', async ({ page }) => {
    await veiculos(page, { busca: '?item=v1', tab: { patModulo: { gere: false, edita: true, espera: [], ligados: {} } } })
    await expect(page.locator('[data-imt-acao="retirar"]').first()).toBeVisible(); await acao(page, 'editar'); expect(await page.locator('[data-cad="status"] option').evaluateAll(l => l.map(o => o.value))).toContain('baixado')
  })
  test('Água: no conserto pelo Patrimônio, a sonda não volta a ser usada por aqui', async ({ page }) => {
    await MOD.agua(page, { agora: { ocorrencia: null, conserto: { oficina: 'Oficina Exemplo', desde: '2026-12-10', ate: '2026-12-20' }, baixa: null } }, { muda: t => { t.sondas ? t.sondas.forEach(s => { if (s.id === 's1') s.status = 'manutencao' }) : 0 } })
    await expect(ficha(page)).toContainText('No conserto em Oficina Exemplo, volta prevista para 20/12/2026')
    for (const k of ['ativo', 'baixado']) await expect(page.locator(`[data-imt-acao="situacao"][data-para="${k}"]`)).toHaveCount(0)
  })
  test('Brigadas: o que teve baixa sai da lista e diz por quê; o furto aparece na ficha', async ({ page }) => {
    await brigadas(page, { busca: '?ver=equipamentos&item=q2', tab: { patModulo: doModulo('q2', { agora: { ocorrencia: { tipo: 'furto', codigo: 'OC-0009' }, conserto: null, baixa: null } }) } })
    await expect(ficha(page)).toContainText('Furto ou roubo (OC-0009)'); await expect(page.locator('[data-imt-acao="pmo-avisar"]')).toHaveCount(0)
  })
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 768, 390]) {
  test(`aparência ${tema} ${largura}`, async ({ page }) => {
    test.setTimeout(90000)
    const V = { patrimonio: (p, o) => abrir(p, 'patrimonio', o), chefia: (p, o) => abrir(p, 'patrimonio', { ...o, quem: 'chefia' }) }
    await aparencia(page, V, [['patrimonio', b(11), 'completar'], ['patrimonio', b(11), 'encerrar'], ['patrimonio', b(12), 'consertar'], ['patrimonio', b(13), 'voltar'], ['patrimonio', b(16), 'pedir-baixa'], ['patrimonio', b(15)], ['patrimonio', b(1), 'avisar'], ['chefia', b(14), 'decidir'], ['chefia', b(15), 'reaver']], { tema, largura })
  })
}
