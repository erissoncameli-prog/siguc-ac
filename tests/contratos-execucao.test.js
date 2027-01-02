// Contratos, etapa 3: mês a mês, problema, recebido e pago, leitura do SICAF, termo aditivo, prorrogação, regras e encerramento. Dados inventados, gerados pelas funções do banco.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { contratos, DADOS, id } = require('./fixtures/contratos.js')
const aparencia = require('./fixtures/aparencia.js')
const C = require('../js/contratos.js')
const SQL = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/485_contratos_execucao.sql'), 'utf8')
const HOJE = '2027-01-02'
const AGUA = id('010/2026'), LIMPEZA = id('002/2025'), CAMINHONETE = id('031/2026'), INTERNET = id('044/2026'), PAPEL = id('021/2026'), IMPRESSORA = id('007/2024'), GAS = id('001/2025')
const pedidos = (page, fn) => page.evaluate(f => window.__RPC.filter(r => r[0] === f).map(r => r[1]), fn)
const toast = page => page.locator('body > div[style*="z-index:9999"], body > div[style*="z-index: 9999"]').last()
const ficha = page => page.locator('#ctr-ficha')
const abrir = async (page, x, op = {}) => { await contratos(page, { ...op, busca: '?item=' + x }); await expect(ficha(page).locator('.imt-det-topo')).toBeVisible() }
const acao = (page, a) => ficha(page).locator(`[data-imt-acao="${a}"]`).first()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).click()
const sec = (page, t) => ficha(page).locator('.imt-sec', { has: page.locator('h4', { hasText: new RegExp(`^${t}$`) }) })

test.describe('frases e contas', () => {
  const base = { id: 'x', numero: '1/2026', empresa: 'X', tipo: 'mensal', papel: 'gere', fim: '2028-01-01', itens: 0, zerados: 0, sem_usado: 0, pct: null, faltas: [], fiscais: [], gestores: [], quem_paga: [], pode: { gerir: true, registrar: true } }
  test('mês por conferir e problema vencido entram na ordem do que pede atenção', () => {
    const v = m => C.ctrVez({ ...base, ...m }, HOJE)
    expect([v({ meses_falta: 1, mes_falta: '2026-12-01' }), v({ meses_falta: 1, faltas: ['valor'] }), v({ meses_falta: 1, faltas: ['fiscal'] })]).toEqual(['mes', 'mes', 'fiscal'])
    expect([v({ problema_prazo: '2027-01-01', problemas: 1 }), v({ problema_prazo: HOJE, problemas: 1 }), v({ problema_prazo: '2027-01-01', fim: '2027-01-01' })]).toEqual(['problema', 'ok', 'vencido'])
    expect(C.ctrSelo({ ...base, meses_falta: 1, mes_falta: '2026-12-01' }, HOJE)).toEqual(['Falta conferir dezembro', 'alerta'])
    expect(C.ctrSelo({ ...base, meses_falta: 3, mes_falta: '2026-10-01' }, HOJE)[0]).toBe('3 meses por conferir')
  })
  test('perto de vencer: primeiro a decisão, depois os passos, por último o termo', () => {
    const p = m => C.ctrPasso({ ...base, fim: '2027-02-12', ...m }, HOJE)
    expect(p({})).toMatchObject({ acao: 'decidir' })
    expect(p({ prorroga: { decisao: 'prorrogar', faltam: 1 } })).toEqual({ texto: 'Vence em 41 dias, 12/02/2027. Para prorrogar, falta 1 passo e o termo assinado antes de vencer.', acao: 'termo', rotulo: 'Registrar o termo' })
    expect(p({ prorroga: { decisao: 'prorrogar', faltam: 0 } }).texto).toContain('Os passos estão cumpridos')
    expect(p({ prorroga: { decisao: 'acabar', faltam: 6 } })).toEqual({ texto: 'Vence em 41 dias, 12/02/2027. Foi decidido deixar acabar.' })
    expect(p({ pode: { registrar: true }, meses_falta: 1, mes_falta: '2026-12-01' })).toEqual({ texto: 'Vence em 41 dias, 12/02/2027. Antes, falta conferir dezembro de 2026.', acao: 'mes', rotulo: 'Conferir dezembro de 2026' })
    expect(p({ papel: 'resumo', pode: {} })).toEqual({ texto: 'Vence em 41 dias, 12/02/2027.' })
  })
  test('meses acabados e meses entre duas datas', () => {
    expect(C.ctrMesesAcabados({ inicio: '2026-09-15', fim: '2027-09-14' }, HOJE)).toEqual(['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01'])
    expect(C.ctrMesesAcabados({ inicio: '2026-09-15', fim: '2027-09-14' }, '2026-12-31')[0]).toBe('2026-11-01')
    expect(C.ctrMesesAcabados({ inicio: '2026-11-15', fim: '2026-12-20' }, '2026-12-21')[0]).toBe('2026-12-01')
    expect([C.ctrMesesEntre('2027-02-12', '2028-02-12'), C.ctrMesesEntre('2026-12-31', '2027-06-30'), C.ctrMesesEntre('2027-01-31', '2027-02-28')]).toEqual([12, 6, 1])
  })
  test('recebido e pago: nunca compara pela metade', () => {
    const f = (m, d = {}) => C.ctrDinheiro({ ...base, valor: 1000, tipo: 'consumo', itens: 1, ...d, dinheiro: { pago: 0, recebido: 0, a_pagar: null, sabe_antes: true, inteiro: true, ...m } })
    expect(f({ a_pagar: 0 })).toEqual(['Tudo que foi recebido está pago.', '']); expect(f({ a_pagar: 250 })).toEqual(['R$ 250,00 recebidos e ainda não pagos.', 'alerta']); expect(f({ a_pagar: -50 })[1]).toBe('erro')
    expect(f({ pago: 1200, a_pagar: 0 })[0]).toContain('O pago passa do valor do contrato em R$ 200,00')
    expect(f({ sabe_antes: false, inteiro: false }, { sem_usado: 1 })[0]).toBe('Para comparar recebido com pago, falta quanto já tinha sido pago antes e quanto já foi usado.')
    expect(f({ inteiro: false }, { tipo: 'mensal' })[0]).toContain('só aparece com todos os meses conferidos')
  })
  test('o que a tela repete é igual ao banco', () => {
    expect(Object.keys(C.CTR_PASSOS)).toEqual([...SQL.match(/_ct_passos\(\) RETURNS text\[\][^[]+\[([^\]]+)\]/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]))
    const lista = re => [...SQL.match(re)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort()
    expect(Object.keys(C.CTR_MES).sort()).toEqual(lista(/situacao\s+text NOT NULL CHECK \(situacao IN \(([^)]+)\)/)); expect(Object.keys(C.CTR_PROBLEMA).sort()).toEqual(lista(/tipo\s+text NOT NULL CHECK \(tipo IN \(([^)]+)\)/))
    expect(Object.keys(C.CTR_DECISAO).sort()).toEqual(lista(/decisao\s+text NOT NULL CHECK \(decisao IN \(([^)]+)\)/)); expect(Object.keys(C.CTR_FORA).sort()).toEqual([...new Set([...SQL.matchAll(/t\.fora \|\| '(\w+)'::text/g)].map(m => m[1]))].sort())
  })
})

test.describe('mês a mês', () => {
  test('o fiscal confere o mês, com o valor do contrato já escrito', async ({ page }) => {
    await abrir(page, LIMPEZA, { quem: 'fiscal' })
    await expect(ficha(page).locator('.imt-btn-ouro')).toHaveText('Conferir dezembro de 2026')
    await expect(sec(page, 'Mês a mês')).toContainText('Dezembro de 2026 Falta conferir'); await expect(sec(page, 'Mês a mês')).toContainText('Faltou uma pessoa por cinco dias.')
    await ficha(page).locator('.imt-btn-ouro').click()
    await expect(page.locator('#cxm-valor')).toHaveValue('18.000'); await expect(page.locator('#cxm-observacao')).toBeHidden()
    await salvar(page); await expect(toast(page)).toContainText('Falta preencher: O serviço foi feito?')
    await page.selectOption('#cxm-situacao', 'ressalva'); await salvar(page); await expect(toast(page)).toContainText('Falta preencher: O que faltou')
    await page.fill('#cxm-observacao', 'Dois dias sem servente'); await page.fill('#cxm-valor', '17.500,50'); await page.fill('#cxm-nota', '250'); await salvar(page)
    expect((await pedidos(page, 'ct_mes'))[0]).toEqual({ p_contrato: LIMPEZA, p_mes: '2026-12-01', p: { situacao: 'ressalva', valor: 17500.5, nota: '250', observacao: 'Dois dias sem servente' } })
  })
  test('corrigir abre com o que estava e pede o porquê', async ({ page }) => {
    await abrir(page, LIMPEZA)
    await acao(page, 'mes-corrigir').click()
    await expect(page.locator('#cxm-situacao')).toHaveValue('ressalva'); await expect(page.locator('#cxm-observacao')).toBeVisible()
    await page.selectOption('#cxm-situacao', 'ok'); await page.fill('#cxm-motivo', 'A empresa repôs os dias'); await salvar(page)
    expect((await pedidos(page, 'ct_mes'))[0]).toEqual({ p_contrato: LIMPEZA, p_mes: '2026-11-01', p: { situacao: 'ok', valor: 17100, nota: '231', observacao: null, motivo: 'A empresa repôs os dias' } })
  })
  test('meses de antes de entrar no Sigabio não são cobrados, mas dá para conferir', async ({ page }) => {
    await abrir(page, LIMPEZA); await acao(page, 'mes-antigo').click()
    const ops = await page.locator('#cxm-mes option').allTextContents()
    expect(ops).toContain('fevereiro de 2025'); expect(ops).not.toContain('novembro de 2026'); expect(ops).not.toContain('janeiro de 2027')
  })
  test('a nota fiscal sobe ligada ao mês; se falhar, a conferência vale e a tela avisa', async ({ page }) => {
    const nota = { name: 'nota.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }, ID = '99999999-0000-4000-8000-000000000001'
    for (const falhaArquivo of [false, true]) {
      await abrir(page, LIMPEZA, { quem: 'fiscal', respostas: { ct_mes: ID }, falhaArquivo })
      await ficha(page).locator('.imt-btn-ouro').click(); await page.selectOption('#cxm-situacao', 'ok'); await page.locator('#cex-arq').setInputFiles(nota); await salvar(page)
      if (falhaArquivo) { await expect(toast(page)).toContainText('o arquivo não foi enviado'); expect(await pedidos(page, 'ct_arquivo_guardar')).toEqual([]) } else { await expect(toast(page)).toContainText('Mês conferido'); expect((await pedidos(page, 'ct_arquivo_guardar'))[0]).toMatchObject({ p_contrato: LIMPEZA, p_tipo: 'nota', p_entrega: ID }) }
    }
  })
})

test.describe('problemas', () => {
  test('registra com providência e prazo', async ({ page }) => {
    await abrir(page, LIMPEZA, { quem: 'fiscal' }); await acao(page, 'problema').click()
    await page.selectOption('#cxp-tipo', 'qualidade'); await page.fill('#cxp-descricao', 'Banheiro do térreo sem limpeza'); await page.fill('#cxp-prazo', '2027-01-10'); await salvar(page)
    const p = (await pedidos(page, 'ct_ocorrencia'))[0]
    expect(p.p).toEqual({ tipo: 'qualidade', data: HOJE, descricao: 'Banheiro do térreo sem limpeza', providencia: null, prazo: '2027-01-10' }); expect(p.p_id).toMatch(/^[0-9a-f-]{36}$/)
  })
  test('resolve, muda a providência e reabre', async ({ page }) => {
    await abrir(page, LIMPEZA, { quem: 'fiscal' })
    await expect(sec(page, 'Problemas')).toContainText('Resolvido em 17/11/2026: A empresa mandou substituta')
    await acao(page, 'resolver').click(); await page.fill('#cxs-resolucao', 'Guia entregue'); await salvar(page)
    const o = DADOS.fiscal.fichas[LIMPEZA].ocorrencias
    expect((await pedidos(page, 'ct_ocorrencia_andar'))[0]).toEqual({ p_id: o.find(x => !x.resolvida_em).id, p: { resolvida_em: HOJE, resolucao: 'Guia entregue' } })
    await abrir(page, LIMPEZA, { quem: 'fiscal' }); await acao(page, 'providencia').click(); await expect(page.locator('#cxv-providencia')).toHaveValue('Pedida por e-mail'); await page.fill('#cxv-prazo', '2027-01-20'); await salvar(page)
    expect((await pedidos(page, 'ct_ocorrencia_andar'))[0].p).toEqual({ providencia: 'Pedida por e-mail', prazo: '2027-01-20' })
    await abrir(page, LIMPEZA, { quem: 'fiscal' }); await acao(page, 'reabrir-problema').click(); await page.fill('#ctm-motivo', 'Faltou de novo'); await salvar(page)
    expect((await pedidos(page, 'ct_ocorrencia_andar'))[0].p).toEqual({ reabrir: 'Faltou de novo' })
  })
  test('prazo vencido vai para o alto, e o botão abre o problema certo', async ({ page }) => {
    const mudar = v => { const f = v.fichas[INTERNET], c = v.dados.contratos.find(x => x.id === INTERNET); f.ocorrencias = [{ id: 'aaaaaaaa-0000-4000-8000-000000000001', data: '2026-12-01', tipo: 'qualidade', descricao: 'Sem sinal', prazo: '2026-12-20' }, { id: 'aaaaaaaa-0000-4000-8000-000000000002', data: '2026-12-02', tipo: 'outro', descricao: 'Sem prazo' }]; for (const x of [f, c]) Object.assign(x, { problemas: 2, problema_prazo: '2026-12-20' }) }
    await abrir(page, INTERNET, { mudar }); await expect(page.locator('#ctr-frase')).toContainText('1 com problema fora do prazo'); await expect(sec(page, 'Problemas')).toContainText('Prazo 20/12/2026, vencido')
    await ficha(page).locator('.imt-btn-ouro').click(); await expect(page.locator('.imt-form')).toContainText('Sem sinal')
  })
})

test.describe('recebido e pago', () => {
  test('mostra os três números e o que falta pagar', async ({ page }) => {
    await abrir(page, AGUA); const s = sec(page, 'Recebido e pago')
    await expect(s).toContainText('R$ 9.600,00'); await expect(s).toContainText('R$ 1.600,00 recebidos e ainda não pagos.')
    await abrir(page, LIMPEZA); await expect(s).toContainText('Só os meses conferidos aqui.'); await expect(s).toContainText('Parece o mesmo que veio do SICAF'); await expect(s).toContainText('Já está no que foi pago até 30/09/2026'); await expect(s).toContainText('SICAF lido até 20/12/2026.')
  })
  test('quem só vê o resumo não recebe mês, problema, pagamento nem termo; o fiscal vê e não mexe em pagamento', async ({ page }) => {
    await abrir(page, LIMPEZA, { quem: 'resumo' })
    for (const t of ['Mês a mês', 'Recebido e pago', 'Problemas', 'Termos aditivos', 'Prorrogação']) await expect(sec(page, t)).toHaveCount(0)
    await abrir(page, LIMPEZA, { quem: 'fiscal' }); await expect(sec(page, 'Recebido e pago')).toBeVisible()
    for (const a of ['empenho', 'pagamento', 'termo', 'anular-pago', 'tirar-empenho', 'encerrar']) await expect(ficha(page).locator(`[data-imt-acao="${a}"]`)).toHaveCount(0)
  })
  test('liga o empenho e registra pagamento à mão', async ({ page }) => {
    await abrir(page, AGUA); await acao(page, 'empenho').click(); await page.fill('#cxe-empenho', '9900010802'); await salvar(page); await expect(toast(page)).toContainText('10 números, barra e o ano')
    await page.fill('#cxe-empenho', '9900010802/2026'); await salvar(page); expect((await pedidos(page, 'ct_empenho'))[0]).toEqual({ p_contrato: AGUA, p: { empenho: '9900010802/2026', valor: null, paga: null } })
    await abrir(page, AGUA); await acao(page, 'pagamento').click(); await page.fill('#cxg-valor', '1.600,00'); await salvar(page)
    expect((await pedidos(page, 'ct_pagamento'))[0]).toMatchObject({ p_contrato: AGUA, p: { data: HOJE, valor: 1600 } })
  })
  test('contrato em andamento pergunta quanto já foi pago e até que dia', async ({ page }) => {
    await abrir(page, PAPEL); await expect(sec(page, 'Recebido e pago')).toContainText('falta quanto já tinha sido pago antes')
    await acao(page, 'pago-antes').click(); await page.fill('#cxo-pago_antes', '2.000'); await salvar(page)
    expect((await pedidos(page, 'ct_salvar'))[0].p).toEqual({ pago_antes: 2000, pago_ate: HOJE })
  })
})

test.describe('leitura do SICAF', () => {
  const S = require('../js/contratos-sicaf.js')
  const pg = (empenho, credor, valor, n = 1, valor_anulado = 0) => ({ nota: `990001${String(n).padStart(4, '0')}/2026`, data: '2026-12-10', empenho, credor, valor, valor_anulado, programa: 'x', despesa: 'y', fonte: '15000000', historico: 'DIARIA PARA FULANO' })
  const REL = { exercicio: 2026, fonte: '15000000', periodo_fim: '2026-12-31', arquivo: 'dez.pdf', total_liquido: 3450.1, pagamentos: [pg('9900010801/2026', 'LIMPA EXEMPLO SERVICOS', 1000, 1), pg('9900010802/2026', 'AGUAS DO EXEMPLO LTDA', 1600.1, 2, 100), pg('9900010802/2026', 'AGUAS DO EXEMPLO LTDA', 500, 3), pg('9900010803/2026', 'PESSOA QUE VIAJOU', 450, 4)] }
  test.beforeAll(() => { global.imtNorm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); global.ctrEncerrado = (d, h) => !!d.encerrado_em && d.encerrado_em <= h })
  const ler = async page => { await page.click('[data-ctr="sicaf"]'); await page.locator('#cts-arq').waitFor({ state: 'attached' }); await page.evaluate(r => { window.famLerSicafPdf = async () => r }, REL); await page.locator('#cts-arq').setInputFiles({ name: 'dez.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }) }
  test('reconhece a empresa pelo começo do nome, mesmo cortado', () => {
    expect([S.ctsParece('AGUAS DO EXEMPLO', 'Águas do Exemplo Ltda.'), S.ctsParece('VEICULOS EXEMPLO S.A.', 'Veículos Exemplo S/A'), S.ctsParece('LIMPA', 'Limpa Exemplo Serviços'), S.ctsParece('PESSOA QUE VIAJOU', 'Papelaria Exemplo')]).toEqual([true, true, false, false])
  })
  test('mais de um contrato com a mesma empresa: não escolhe pela pessoa', () => {
    const c = (id, mais) => ({ id, empresa: 'Águas do Exemplo', empenhos: [], ...mais })
    expect(S.ctsGrupos(REL.pagamentos, [c('a'), c('b')], HOJE).find(g => g.empenho === '9900010802/2026')).toMatchObject({ situacao: 'sugerido', contrato: '', varios: true, n: 2, valor: 2000.1 })
    expect(S.ctsGrupos(REL.pagamentos, [c('a'), c('b', { encerrado_em: '2026-01-01' })], HOJE).find(g => g.empenho === '9900010802/2026').contrato).toBe('a')
  })
  test('só o que é de contrato vai para o banco, sem nome nem histórico', async ({ page }) => {
    await contratos(page, { respostas: { ct_sicaf: { pagamentos: 3, novos: 2, mudaram: 1, contratos: 2, fora: [] } } }); await ler(page)
    const l = page.locator('.ctp-tab').first().locator('tbody tr')
    await expect(l).toHaveCount(2); await expect(l.nth(0)).toContainText('Já ligado'); await expect(l.nth(1)).toContainText('Sugerido pelo nome da empresa'); await expect(page.locator('#cts-previa')).toContainText('A soma bate com a do relatório')
    await expect(page.locator('#cts-outros summary')).toHaveText('Outros empenhos do relatório (1)'); await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Gravar 3 pagamentos'); await salvar(page)
    const p = (await pedidos(page, 'ct_sicaf'))[0].p
    expect(p).toMatchObject({ exercicio: 2026, fonte: '15000000', lidos: 4, ligar: { '9900010802/2026': AGUA } }); expect(p.pagamentos).toHaveLength(3); expect(Object.keys(p.pagamentos[0]).sort()).toEqual(['data', 'empenho', 'nota', 'valor', 'valor_anulado'])
    expect(JSON.stringify(p)).not.toMatch(/PESSOA|FULANO|credor|historico/); await expect(toast(page)).toContainText('SICAF lido: 2 pagamentos novos e 1 corrigido.')
  })
  test('dá para recusar a sugestão e achar outro empenho pelo nome', async ({ page }) => {
    await contratos(page); await ler(page)
    await page.selectOption('#cts-9900010802-2026', ''); await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Gravar 1 pagamento')
    await page.locator('#cts-outros summary').click(); await page.fill('#cts-busca', 'nada disso'); await expect(page.locator('#cts-lista')).toHaveText('Nada com esse nome.')
    await page.fill('#cts-busca', 'viajou'); await page.selectOption('#cts-9900010803-2026', PAPEL); await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Gravar 2 pagamentos')
  })
  test('relatório que não fecha não grava, e nota que sumiu é avisada', async ({ page }) => {
    await contratos(page, { respostas: { ct_sicaf: { pagamentos: 1, novos: 0, mudaram: 0, contratos: 1, fora: ['9900010009/2026'] } } }); await page.click('[data-ctr="sicaf"]'); await page.locator('#cts-arq').waitFor({ state: 'attached' })
    await page.evaluate(() => { window.famLerSicafPdf = async () => { throw new Error('A leitura não fechou com os totais do relatório.') } }); await page.locator('#cts-arq').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
    await expect(page.locator('#cts-previa')).toContainText('não fechou'); await expect(page.locator('.imt-janela [data-ok]')).toBeDisabled()
    await page.evaluate(r => { window.famLerSicafPdf = async () => r }, REL); await page.locator('#cts-arq').setInputFiles({ name: 'y.pdf', mimeType: 'application/pdf', buffer: Buffer.from('y') }); await salvar(page)
    await expect(page.locator('body')).toContainText('1 nota estava aqui e não veio desta vez: 9900010009/2026')
  })
})

test.describe('termo aditivo', () => {
  const marcar = (page, ...x) => Promise.all(x.map(v => page.check(`.imt-form input[value="${v}"]`)))
  test('cada escolha abre só os campos dela; o prazo do mensal calcula o valor', async ({ page }) => {
    await abrir(page, LIMPEZA); await ficha(page).locator('.imt-btn-ouro').click()
    await expect(page.locator('#cxt-numero')).toHaveValue('1º termo aditivo'); for (const c of ['fim', 'sentido', 'valor', 'reajuste', 'valor_mensal']) await expect(page.locator('#cxt-' + c), c).toBeHidden()
    await marcar(page, 'prazo'); await expect(page.locator('#cxt-fim')).toBeVisible(); await page.fill('#cxt-data', '2026-12-30'); await page.fill('#cxt-fim', '2028-02-12'); await salvar(page)
    expect((await pedidos(page, 'ct_termo'))[0]).toMatchObject({ p_contrato: LIMPEZA, p: { numero: '1º termo aditivo', data: '2026-12-30', fim: '2028-02-12', valor_prazo: 216000 } })
  })
  test('aumento de quantidade diz quanto cabe e manda só o que mudou', async ({ page }) => {
    await abrir(page, AGUA); await expect(ficha(page)).toContainText('Dá para acrescentar até 175 galões, por termo aditivo.'); await acao(page, 'termo').click()
    await expect(page.locator('#cxt-numero')).toHaveValue('2º termo aditivo'); await page.fill('#cxt-data', '2027-01-02'); await marcar(page, 'quantidade')
    const item = DADOS.gere.fichas[AGUA].lista[0].id; await expect(page.locator(`#cxt-i${item}-dica`)).toHaveText('Contratado: 1.200 galões. Cabe de acréscimo: 175 galões.'); await expect(page.locator('#cxt-periodo_novo')).toBeHidden()
    await salvar(page); await expect(toast(page)).toContainText('diga quanto muda em pelo menos um item'); await page.fill(`#cxt-i${item}`, '150'); await salvar(page)
    const p = (await pedidos(page, 'ct_termo'))[0].p; expect(p).toMatchObject({ itens: { [item]: 150 }, sentido: 'aumenta', valor: null, periodo_novo: false }); expect(p).not.toHaveProperty('fim')
  })
  test('a recusa por passar do limite aparece com o que fazer', async ({ page }) => {
    await abrir(page, AGUA, { respostas: { ct_termo: { erro: 'contratos: Fora da referência da lei: o acréscimo passa de 25%. Se foi autorizado, escreva a justificativa, com o parecer.' } } }); await acao(page, 'termo').click()
    await page.fill('#cxt-data', '2027-01-02'); await marcar(page, 'valor'); await page.fill('#cxt-valor', '9.000'); await salvar(page); await expect(toast(page)).toContainText('o acréscimo passa de 25%'); await expect(page.locator('#cxt-justificativa')).toBeVisible()
  })
  test('só o último termo se anula, e a ficha diz o que ele mudou', async ({ page }) => {
    await abrir(page, AGUA); await expect(sec(page, 'Termos aditivos')).toContainText('Galão de 20 litros: mais 100 galões; acréscimo de R$ 1.000,00'); await expect(sec(page, 'Termos aditivos')).toContainText('ainda não conferida pela área')
    await acao(page, 'anular-termo').click(); await page.fill('#ctm-motivo', 'Não foi publicado'); await salvar(page); expect(await pedidos(page, 'ct_termo_anular')).toHaveLength(1)
  })
  test('só quem está à frente confere as regras da lei', async ({ page }) => {
    await abrir(page, AGUA); await expect(acao(page, 'regras')).toHaveCount(0)
    await abrir(page, AGUA, { quem: 'super' }); await acao(page, 'regras').click(); await expect(page.locator('.cex-regras li')).toHaveCount(5); await expect(page.locator('#cxr-cresce')).toHaveValue('25')
    await page.click('[data-cxr="cresce"]'); await expect.poll(() => pedidos(page, 'ct_regra_conferir')).toEqual([{ p_codigo: 'cresce', p_valor: 25 }])
  })
})

test.describe('prorrogação e encerramento', () => {
  test('decide, cumpre um passo com a anotação e desmarca', async ({ page }) => {
    await abrir(page, LIMPEZA); const s = sec(page, 'Prorrogação')
    await expect(s.locator('li')).toHaveCount(6); await expect(s).toContainText('Cumprido em 02/01/2027 · Lia Contratos · Cláusula 5ª')
    await acao(page, 'passo').click(); await page.fill('#cxq-nota', 'Pesquisa de preço, SEI 123'); await salvar(page); expect((await pedidos(page, 'ct_prorroga_passo'))[0]).toEqual({ p_contrato: LIMPEZA, p_passo: 'preco', p_feito: true, p_nota: 'Pesquisa de preço, SEI 123' })
    await abrir(page, LIMPEZA); await acao(page, 'desfazer-passo').click(); await page.getByRole('button', { name: 'Desmarcar', exact: true }).last().click(); await expect.poll(async () => (await pedidos(page, 'ct_prorroga_passo'))[0]).toMatchObject({ p_passo: 'edital', p_feito: false })
  })
  test('mudar a decisão pede o porquê', async ({ page }) => {
    await abrir(page, LIMPEZA); await acao(page, 'decidir').click(); expect(await page.locator('#cxd-decisao option').allTextContents()).toEqual(['Escolha…', 'Fazer nova compra', 'Deixar acabar'])
    await page.selectOption('#cxd-decisao', 'comprar'); await salvar(page); await expect(toast(page)).toContainText('Falta preencher: Por que mudou'); await page.fill('#cxd-motivo', 'Preço subiu muito'); await salvar(page)
    expect((await pedidos(page, 'ct_prorrogar'))[0]).toEqual({ p_contrato: LIMPEZA, p_decisao: 'comprar', p_motivo: 'Preço subiu muito' })
  })
  test('encerrado mostra como terminou e a avaliação da empresa', async ({ page }) => {
    await abrir(page, GAS); await expect(sec(page, 'Como terminou')).toContainText('Entregou sempre no dia.'); await expect(sec(page, 'Como terminou')).toContainText('Boa')
    await expect(acao(page, 'termo')).toHaveCount(0)
  })
  test('texto do banco aparece escapado', async ({ page }) => {
    const X = '<img src=x onerror=window.__XSS=1>'
    await abrir(page, LIMPEZA, { mudar: v => { const f = v.fichas[LIMPEZA]; f.meses[0].observacao = X; f.meses[0].nota = X; f.ocorrencias.forEach(o => { o.descricao = X; o.providencia = X; o.resolucao = X }); f.pagamentos[0].observacao = X; f.prorrogacao.passos.edital.nota = X; f.termos = [{ id: 'z', numero: X, data: '2026-01-01', fora: ['cresce'], justificativa: X, observacao: X, itens: [{ item: X, quantidade: 1, unidade: X }], acrescimo: 1, supressao: 0, valor_prazo: 0, reajuste: 0 }] } })
    await expect(sec(page, 'Termos aditivos')).toContainText('<img'); expect(await page.evaluate(() => window.__XSS)).toBeUndefined()
  })
})

test('planilha: lê empenho, lei, valor inicial e o já pago', async ({ page }) => {
  await contratos(page); await page.click('[data-ctr="planilha"]'); await page.locator('#ctp-arq').waitFor({ state: 'attached' })
  const r = await page.evaluate(() => ctpLer([[['Contrato', 'Empresa', 'Valor inicial', 'Valor total', 'Já pago', 'Notas de empenho', 'Lei'], ['1/2026', 'Empresa A', '10.000,00', '12.000,00', '4.500,00', '9900010801/2026; 9900010802 / 2026', 'Lei 8.666/93']]])[0])
  expect(r).toMatchObject({ valor: 12000, valor_inicial: 10000, pago_antes: 4500, empenhos: ['9900010801/2026', '9900010802/2026'], lei: '8666' })
})

for (const [tema, largura] of [['claro', 1366], ['escuro', 1366], ['claro', 390], ['escuro', 390]]) for (const [parte, casos] of Object.entries({
  ficha: [['c', '?item=' + LIMPEZA], ['c', '?item=' + AGUA, 'termo'], ['c', '?item=' + LIMPEZA, 'mes-corrigir'], ['c', '?item=' + GAS]], acoes: [['c', '?item=' + LIMPEZA, 'problema'], ['c', '?item=' + AGUA, 'empenho'], ['c', '?item=' + LIMPEZA, 'passo'], ['c', '?item=' + CAMINHONETE, 'encerrar'], ['c', '?item=' + INTERNET, 'mes']] })) {
  test(`aparência: ${tema}, ${largura} px, ${parte}`, async ({ page }) => { test.setTimeout(60000); await aparencia(page, { c: contratos }, casos, { tema, largura }) })
}
