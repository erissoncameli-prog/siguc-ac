// Contratos (pages/contratos.html): frases, quem vê o quê, entrega, cadastro, planilha e o que vai para o banco. Dados inventados, gerados pelas funções do banco.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { contratos, DADOS, id } = require('./fixtures/contratos.js')
const aparencia = require('./fixtures/aparencia.js')
const C = require('../js/contratos.js')
const SQL = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/484_contratos.sql'), 'utf8')
const HOJE = '2027-01-02'
const AGUA = id('010/2026'), LIMPEZA = id('002/2025'), CAMINHONETE = id('031/2026'), INTERNET = id('044/2026'), PAPEL = id('021/2026'), IMPRESSORA = id('007/2024')
const pedidos = (page, fn) => page.evaluate(f => window.__RPC.filter(r => r[0] === f).map(r => r[1]), fn)
const toast = page => page.locator('body > div[style*="z-index:9999"], body > div[style*="z-index: 9999"]').last()
const ficha = page => page.locator('#ctr-ficha')
const abrir = async (page, x, op = {}) => { await contratos(page, { ...op, busca: '?item=' + x }); await expect(ficha(page).locator('.imt-det-topo')).toBeVisible() }
const acao = (page, a) => ficha(page).locator(`[data-imt-acao="${a}"]`).first()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).click()

test.describe('leitura e frases', () => {
  const base = { id: 'x', numero: '1/2026', empresa: 'X', tipo: 'consumo', papel: 'gere', fim: '2028-01-01', itens: 1, zerados: 0, sem_usado: 0, pct: 40, um: { saldo: 60, quantidade: 100, unidade: 'galões' }, acaba: null, faltas: [], fiscais: ['A'], gestores: ['B'], pode: { gerir: true, registrar: true } }
  test('número escrito como no Brasil', () => {
    expect(['1.200', '1.234,50', 'R$ 12.000,00', '12,5', '12.5', '1234567', '', null, 7].map(C.ctrLer)).toEqual([1200, 1234.5, 12000, 12.5, 12.5, 1234567, null, null, 7])
    for (const x of ['abc', '-3', '1,2,3', '12 galões']) expect(C.ctrLer(x), x).toBeNaN()
  })
  test('a unidade acompanha a quantidade', () => {
    expect(['galões', 'unidades', 'litros', 'meses', 'pares', 'resmas', 'metros cúbicos', 'kits', 'ônibus'].map(u => C.ctrQtd({ unidade: u }, 1))).toEqual(['1 galão', '1 unidade', '1 litro', '1 mês', '1 par', '1 resma', '1 metro cúbico', '1 kit', '1 ônibus'])
    expect(C.ctrQtd({ unidade: 'galões' }, 1200)).toBe('1.200 galões')
    expect(C.ctrQtd({ por_valor: true, unidade: 'R$' }, 1500)).toBe('R$ 1.500,00')
  })
  test('cada contrato fica num grupo só, no mais urgente', () => {
    const v = m => C.ctrVez({ ...base, ...m }, HOJE)
    expect(v({ fim: '2027-01-01', faltas: ['fiscal'] })).toBe('vencido')
    expect(v({ fim: '2027-01-02' })).toBe('vence')
    expect(v({ tipo: 'unica', entrega_ate: '2027-01-01' })).toBe('atraso')
    expect(v({ tipo: 'unica', entrega_ate: '2027-01-01', pct: 100 })).toBe('ok')
    expect(v({ acaba: { em: '2027-05-01' }, faltas: ['fiscal'] })).toBe('saldo')
    expect(v({ acaba: { em: '2027-12-20' } })).toBe('ok')
    expect(v({ zerados: 1, itens: 2 })).toBe('saldo')
    expect([v({ fim: '2027-05-02' }), v({ fim: '2027-05-03' })]).toEqual(['vence', 'ok'])
    expect([v({ faltas: ['fiscal', 'valor'] }), v({ faltas: ['valor'] })]).toEqual(['fiscal', 'falta'])
    expect([v({ encerrado_em: '2027-01-02', fim: '2026-01-01' }), v({ encerrado_em: '2027-03-01' })]).toEqual(['encerrado', 'ok'])
  })
  test('o próximo passo só oferece o que a pessoa pode fazer', () => {
    const p = m => C.ctrPasso({ ...base, ...m }, HOJE)
    expect(p({ sem_usado: 1, faltas: ['usado'] })).toMatchObject({ acao: 'usado' })
    expect(p({ fim: '2026-12-01' })).toMatchObject({ acao: 'termo', rotulo: 'Registrar o termo' })
    expect(p({ fim: '2026-12-01', pode: { registrar: true } })).toEqual({ texto: 'Venceu em 01/12/2026.' })
    expect(p({ fim: '2027-02-12', tipo: 'mensal', itens: 0 })).toEqual({ texto: 'Vence em 41 dias, 12/02/2027. Falta decidir se ele continua.', acao: 'decidir', rotulo: 'Decidir o que fazer' })
    expect(p({ zerados: 1 })).toMatchObject({ acao: 'termo', rotulo: 'Registrar termo aditivo' })
    expect(p({ faltas: ['valor', 'itens'], itens: 0 })).toEqual({ texto: 'Falta dizer o valor e os itens.', acao: 'novo-item', rotulo: 'Cadastrar o item' })
    expect(p({})).toEqual({ texto: 'Restam 60 galões.', acao: 'entregar', rotulo: 'Registrar entrega' })
    expect(p({ papel: 'resumo', pode: {} })).toBeNull()
    expect(p({ papel: 'ler', pode: {}, acaba: { em: '2027-03-01', item: 'Galão' } })).toEqual({ texto: 'Neste ritmo, o saldo acaba por volta de 01/03/2027, e o contrato vai até 01/01/2028.' })
  })
  test('sem saber o que já foi usado, a lista não afirma saldo', () => {
    expect(C.ctrResta({ ...base, sem_usado: 1 })).toBe('Saldo a confirmar')
    expect(C.ctrResta({ ...base, um: { por_valor: true } })).toBe('Resta 60%')
  })
  test('itens colados do Excel: com e sem título, e a linha errada é dita', () => {
    expect(C.ctrColar('Item\tUnidade\tQuantidade\tPreço\nResma A4\tresmas\t500\t25,50\nCaneta;unidades;1.000')).toEqual({ itens: [{ descricao: 'Resma A4', unidade: 'resmas', quantidade: 500, preco: 25.5, usado_antes: null }, { descricao: 'Caneta', unidade: 'unidades', quantidade: 1000, preco: null, usado_antes: null }], erros: [] })
    expect(C.ctrColar('Copo;100').itens[0]).toMatchObject({ descricao: 'Copo', quantidade: 100, unidade: null })
    expect(C.ctrColar('Resma;resmas;500\nCaneta;unidades;muitas').erros).toEqual(['Linha 2: não achei a quantidade de "Caneta".'])
  })
  test('o que a tela repete é igual ao banco', () => {
    const b = SQL.match(/VALUES \('contratos', 'contratos', false, (\d+), ARRAY\[([^\]]+)\]/), lista = re => [...SQL.match(re)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort()
    expect(Number(b[1])).toBe(25 * 1048576)
    expect([...new Set(Object.values(C.CTR_ARQUIVOS))].sort()).toEqual([...b[2].matchAll(/'([^']+)'/g)].map(m => m[1]).sort())
    expect(Object.keys(C.CTR_TIPO).sort()).toEqual(lista(/c\.tipo NOT IN \(([^)]+)\)/))
    expect(Number(SQL.match(/_ct_marca\(d, ARRAY\[30, 60, (\d+)\]\)/)[1])).toBe(C.CTR_JANELA)
    for (const f of [...SQL.slice(SQL.indexOf("'faltas'"), SQL.indexOf('-- ── Ler')).matchAll(/THEN '(\w+)' END/g)].map(m => m[1])) expect(C.CTR_FALTA[f], f).toBeTruthy()
  })
})

test.describe('a lista', () => {
  test('vem na ordem do que pede atenção, com o resumo no alto', async ({ page }) => {
    await contratos(page)
    await expect(page.locator('#ctr-frase')).toHaveText('7 contratos: 1 vencido, 1 com entrega atrasada, 1 com saldo acabando, 1 vence em até 120 dias e 1 sem fiscal.')
    await expect(page.locator('#ctr-grupos .imt-linha')).toHaveCount(7)
    await expect(page.locator('#ctr-grupos')).toContainText('Água mineral em galões de 20 litros')
    await expect(page.locator('.imt-linha', { hasText: 'Água mineral' })).toContainText('Restam 240 galões')
    await page.getByRole('button', { name: 'Mostrar 1 encerrado' }).click()
    await expect(page.locator('.imt-linha', { hasText: 'Gás de cozinha' })).toContainText('Encerrado em 09/01/2026')
  })
  test('busca pelo fiscal, e o link do projeto já filtra', async ({ page }) => {
    await contratos(page)
    await page.locator('#ctr-lista input[type=search]').first().fill('fabio fiscal')
    await expect(page.locator('#ctr-grupos .imt-linha')).toHaveCount(4)
    await contratos(page, { busca: '?projeto=rem' })
    await expect(page.locator('#ctr-grupos .imt-linha')).toHaveCount(1)
    await expect(page.locator('#ctr-grupos')).toContainText('Passagens aéreas')
  })
  test('lista vazia diz o que fazer', async ({ page }) => {
    await contratos(page, { mudar: v => { v.dados.contratos = []; v.dados.portal = 0 } })
    await expect(page.locator('#ctr-lista')).toContainText('Nenhum contrato ainda. Traga a planilha dos que estão valendo ou cadastre o primeiro')
  })
  test('sem acesso, a tela diz a frase do banco', async ({ page }) => {
    await contratos(page, { respostas: { ct_dados: { erro: 'contratos: Seu acesso não inclui os contratos.' } } })
    await expect(page.locator('.alert-danger')).toHaveText('Seu acesso não inclui os contratos.')
  })
})

test.describe('quem vê o quê', () => {
  test('toda a equipe: lista, vigência e saldo; valor, entregas e documentos não', async ({ page }) => {
    await abrir(page, AGUA, { quem: 'resumo' })
    await expect(ficha(page)).toContainText('960 de 1.200 galões, restam 240 galões')
    await expect(ficha(page)).toContainText('Fábio Fiscal')
    await expect(ficha(page)).not.toContainText('12.000,00')
    await expect(ficha(page).locator('h4', { hasText: /^(Entregas|Documentos|Histórico)$/ })).toHaveCount(0)
    await expect(ficha(page).locator('.imt-btn-ouro')).toHaveCount(0)
    await expect(page.locator('[data-ctr], [data-cad-novo]')).toHaveCount(0)
    await expect(page.locator('.imt-linha', { hasText: 'Caminhonete' })).toContainText('Atrasada há 5 dias')
  })
  test('item controlado em reais aparece só em porcentagem para quem não cuida', async ({ page }) => {
    await abrir(page, id('050/2026'), { quem: 'resumo' })
    await expect(ficha(page)).toContainText('31% usado')
    await expect(ficha(page)).not.toContainText('R$')
    await abrir(page, id('050/2026'))
    await expect(ficha(page)).toContainText('R$ 62.000,00 de R$ 200.000,00, restam R$ 138.000,00')
  })
  test('o fiscal registra, anula o que é dele e não muda o cadastro', async ({ page }) => {
    await abrir(page, AGUA, { quem: 'fiscal' })
    await expect(ficha(page).locator('.imt-btn-ouro')).toHaveText('Registrar entrega')
    await expect(ficha(page).locator('[data-imt-acao="anular"]')).toHaveCount(2)
    await expect(ficha(page).locator('[data-imt-acao="editar"], [data-imt-acao="item"], [data-imt-acao="pessoa"], [data-imt-acao="encerrar"], [data-imt-acao="tirar-doc"]')).toHaveCount(0)
  })
  test('o setor do contrato lê tudo e não muda nada', async ({ page }) => {
    await abrir(page, AGUA, { quem: 'setor' })
    await expect(ficha(page)).toContainText('R$ 12.000,00')
    await expect(ficha(page).locator('[data-imt-acao="entregar"], [data-imt-acao="editar"], [data-imt-acao="anular"]')).toHaveCount(0)
  })
  test('só o Super Admin escolhe quem cuida', async ({ page }) => {
    await contratos(page, { quem: 'super' })
    await page.click('[data-ctr="cuida"]')
    await expect(page.locator('.imt-janela')).toContainText('Lia Contratos')
    await page.selectOption('#ctr-cuida', { index: 1 }); await salvar(page)
    expect((await pedidos(page, 'ct_cuidador'))[0]).toMatchObject({ p_cuida: true })
  })
})

test.describe('registrar o que chegou', () => {
  test('vai só o que foi preenchido, com o mesmo número se tocar de novo', async ({ page }) => {
    await abrir(page, AGUA, { quem: 'fiscal', respostas: { ct_entregar: { erro: 'contratos: sem sinal' } } })
    await acao(page, 'entregar').click()
    await page.locator('.imt-form [data-cad^="i"]').first().fill('1.5x'); await salvar(page)
    await expect(toast(page)).toContainText('Confira o número')
    await page.locator('.imt-form [data-cad^="i"]').first().fill('241'); await salvar(page)
    await expect(toast(page)).toContainText('o máximo é 240 galões')
    await page.locator('.imt-form [data-cad^="i"]').first().fill('40'); await page.fill('#cte-nota', '4701'); await salvar(page)
    await expect(toast(page)).toContainText('sem sinal')
    await salvar(page)
    await expect.poll(async () => (await pedidos(page, 'ct_entregar')).length).toBe(2)
    const [a, b] = await pedidos(page, 'ct_entregar'), item = DADOS.fiscal.fichas[AGUA].lista[0].id
    expect(a.p_id).toBe(b.p_id)
    expect(a.p).toMatchObject({ data: HOJE, nota: '4701', itens: { [item]: 40 } })
  })
  test('a foto sobe depois da entrega, ligada a ela; se falhar, a entrega fica e a tela avisa', async ({ page }) => {
    const foto = { name: 'galoes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x'.repeat(50)) }
    await abrir(page, AGUA, { quem: 'fiscal' })
    await acao(page, 'entregar').click(); await page.locator('.imt-form [data-cad^="i"]').first().fill('40'); await page.setInputFiles('#ctr-nota', foto); await salvar(page)
    await expect(toast(page)).toContainText('Entrega registrada. O saldo já mudou.')
    const ent = (await pedidos(page, 'ct_entregar'))[0].p_id, g = (await pedidos(page, 'ct_arquivo_guardar'))[0]
    expect(g).toMatchObject({ p_contrato: AGUA, p_tipo: 'foto', p_nome: 'galoes.jpg', p_entrega: ent })
    expect(g.p_caminho).toMatch(new RegExp(`^${AGUA}/[0-9a-f-]{36}\\.jpg$`))
    await abrir(page, AGUA, { quem: 'fiscal', falhaArquivo: true })
    await acao(page, 'entregar').click(); await page.locator('.imt-form [data-cad^="i"]').first().fill('40'); await page.setInputFiles('#ctr-nota', foto); await salvar(page)
    await expect(toast(page)).toContainText('Entrega registrada, mas o arquivo não foi enviado')
  })
  test('contrato que já vinha andando pergunta o já usado, e branco não vira zero', async ({ page }) => {
    await abrir(page, PAPEL, { quem: 'fiscal' })
    await expect(ficha(page)).toContainText('restam no máximo 300 resmas')
    await expect(ficha(page).locator('.imt-btn-ouro')).toHaveText('Dizer o já usado')
    await acao(page, 'usado').click(); await page.locator('.imt-form [data-cad^="i"]').first().fill('120'); await salvar(page)
    const p = (await pedidos(page, 'ct_usado_antes'))[0]
    expect(Object.values(p.p)).toEqual([120])
  })
  test('anular pede o motivo', async ({ page }) => {
    await abrir(page, AGUA, { quem: 'fiscal' })
    await acao(page, 'anular').click(); await salvar(page)
    expect(await pedidos(page, 'ct_entrega_anular')).toEqual([])
    await page.fill('#ctm-motivo', 'Contei duas vezes'); await salvar(page)
    expect((await pedidos(page, 'ct_entrega_anular'))[0].p_motivo).toBe('Contei duas vezes')
  })
})

test.describe('quem cuida dos contratos', () => {
  test('cadastra com número, empresa e tipo; o resto é opcional', async ({ page }) => {
    await contratos(page, { busca: '' })
    await page.click('[data-cad-novo="ctr"]')
    await page.fill('#ctn-numero', '70/2027'); await page.fill('#ctn-empresa', 'Nova Exemplo'); await salvar(page)
    await expect(toast(page)).toContainText('Falta preencher: Como ele funciona')
    await page.selectOption('#ctn-tipo', 'unica'); await expect(page.locator('#ctn-entrega_ate')).toBeVisible(); await expect(page.locator('#ctn-terceirizado')).toBeHidden()
    await page.fill('#ctn-valor', '240.000,00'); await page.check('#ctn-quem_paga input[value="asl-fase-2"]'); await page.fill('#ctn-cnpj', '11.222.333/0001-44'); await salvar(page)
    expect((await pedidos(page, 'ct_salvar'))[0]).toMatchObject({ p_id: null, p: { numero: '70/2027', empresa: 'Nova Exemplo', tipo: 'unica', valor: 240000, quem_paga: ['asl-fase-2'], cnpj: '11222333000144' } })
  })
  test('mudar só uma coisa manda só ela, com a versão da ficha aberta', async ({ page }) => {
    await abrir(page, AGUA)
    await acao(page, 'editar').click(); await salvar(page)
    await expect(toast(page)).toContainText('Nada foi mudado')
    await acao(page, 'editar').click(); await page.fill('#ctc-objeto', 'Água mineral, galão de 20 litros'); await salvar(page)
    expect((await pedidos(page, 'ct_salvar'))[0]).toEqual({ p_id: AGUA, p: { objeto: 'Água mineral, galão de 20 litros' }, p_versao: DADOS.gere.fichas[AGUA].versao })
  })
  test('corrigir a vigência pede o motivo e manda registrar o termo quando é prorrogação', async ({ page }) => {
    await abrir(page, LIMPEZA); await acao(page, 'vigencia').click()
    await expect(page.locator('.imt-form')).toContainText('Se o contrato foi prorrogado, registre o termo')
    await page.fill('#ctg-fim', '2027-02-13'); await salvar(page); await expect(toast(page)).toContainText('Falta preencher: O que estava errado')
    await page.fill('#ctg-motivo', 'Erro de digitação'); await salvar(page)
    expect((await pedidos(page, 'ct_salvar'))[0].p).toEqual({ fim: '2027-02-13', motivo: 'Erro de digitação' })
  })
  test('com entrega registrada, quantidade e preço ficam travados para quem não é chefia', async ({ page }) => {
    await abrir(page, AGUA)
    await acao(page, 'item').click()
    await expect(page.locator('#cti-quantidade')).toBeDisabled(); await expect(page.locator('.imt-form')).toContainText('só a DAF, a chefia da Secretaria ou o Super Admin')
    await abrir(page, AGUA, { quem: 'super' })
    await acao(page, 'item').click(); await page.fill('#cti-quantidade', '1.500'); await page.fill('#cti-motivo', '1º aditivo'); await salvar(page)
    expect((await pedidos(page, 'ct_item_salvar'))[0].p).toEqual({ quantidade: 1500, motivo: '1º aditivo' })
  })
  test('item por valor não pede unidade nem preço', async ({ page }) => {
    await abrir(page, CAMINHONETE)
    await acao(page, 'novo-item').click(); await page.fill('#cti-descricao', 'Revisões'); await page.selectOption('#cti-mede', 'valor')
    await expect(page.locator('#cti-unidade')).toBeHidden(); await expect(page.locator('#cti-preco')).toBeHidden()
    await page.fill('#cti-quantidade', '8.000,00'); await salvar(page)
    expect((await pedidos(page, 'ct_item_salvar'))[0].p).toMatchObject({ descricao: 'Revisões', por_valor: true, quantidade: 8000 })
  })
  test('vários itens: linha errada não grava nenhum', async ({ page }) => {
    await abrir(page, CAMINHONETE)
    await acao(page, 'colar').click(); await page.fill('#ctv-linhas', 'Tapete;unidades;4\nEngate;unidades;dois'); await salvar(page)
    await expect(toast(page)).toContainText('Linha 2'); expect(await pedidos(page, 'ct_itens_varios')).toEqual([])
    await page.fill('#ctv-linhas', 'Tapete;unidades;4;50,00'); await salvar(page)
    expect((await pedidos(page, 'ct_itens_varios'))[0].p).toEqual([{ descricao: 'Tapete', unidade: 'unidades', quantidade: 4, preco: 50, usado_antes: null }])
  })
  test('indica fiscal com conta ou só pelo nome', async ({ page }) => {
    await abrir(page, INTERNET)
    await expect(ficha(page).locator('.imt-btn-ouro')).toHaveText('Indicar fiscal')
    await ficha(page).locator('.imt-btn-ouro').click(); await salvar(page)
    await expect(toast(page)).toContainText('Escolha a pessoa ou escreva o nome')
    await page.fill('#ctp-nome', 'Ivo Infraestrutura'); await page.fill('#ctp-portaria', 'Portaria nº 9/2027'); await salvar(page)
    expect((await pedidos(page, 'ct_pessoa_incluir'))[0].p).toMatchObject({ papel: 'fiscal', usuario_id: null, nome: 'Ivo Infraestrutura', portaria: 'Portaria nº 9/2027' })
  })
  test('encerrar mostra o resumo e o que ficou pendente, e leva a avaliação da empresa', async ({ page }) => {
    await abrir(page, LIMPEZA, { mudar: v => { v.fichas[LIMPEZA].equipe = { pessoas: 4, abre: true } } })
    await expect(ficha(page)).toContainText('4 pessoas trabalham por este contrato')
    await expect(ficha(page).locator('a', { hasText: 'Ver no Quadro de pessoal' })).toHaveAttribute('href', `quadro-pessoal.html?ver=contratos&item=${LIMPEZA}`)
    await acao(page, 'encerrar').click(); await expect(page.locator('.imt-form')).toContainText('Ainda há 1 problema em aberto, 1 mês por conferir e 4 pessoas ligadas a ele no Quadro de pessoal')
    await page.fill('#cxf-motivo', 'Empresa desistiu'); await page.selectOption('#cxf-avaliacao', 'ruim'); await salvar(page)
    await expect(toast(page)).toContainText('Conte o que não foi bem'); await page.fill('#cxf-texto', 'Faltava gente toda semana.'); await salvar(page)
    expect((await pedidos(page, 'ct_encerrar'))[0]).toEqual({ p_id: LIMPEZA, p_em: HOJE, p_motivo: 'Empresa desistiu', p_avaliacao: 'ruim', p_texto: 'Faltava gente toda semana.' })
  })
  test('texto do banco aparece escapado', async ({ page }) => {
    await abrir(page, AGUA, { mudar: v => { const f = v.fichas[AGUA]; f.objeto = '<img src=x onerror=window.__XSS=1>'; f.lista[0].descricao = f.objeto; f.entregas[0].observacao = f.objeto; f.pessoas[0].nome = f.objeto; v.dados.contratos.forEach(c => { c.empresa = f.objeto }) } })
    await expect(ficha(page).locator('.imt-det-tit')).toContainText('<img')
    expect(await page.evaluate(() => window.__XSS)).toBeUndefined()
  })
})

test.describe('planilha', () => {
  const CSV = ['RELAÇÃO DE CONTRATOS VIGENTES', 'Nº DO CONTRATO;CONTRATADA;OBJETO DO CONTRATO;VIGÊNCIA;VALOR DO CONTRATO;FONTE DE RECURSO;FISCAL DO CONTRATO;GESTOR;ITEM;QUANT.;VALOR UNIT.', '10/2026;ÁGUAS DO EXEMPLO LTDA.;Água mineral;01/07/2026 a 30/06/2027;R$ 12.000,00;Tesouro;FÁBIO FISCAL;;;;',
    '060/2026;GRÁFICA EXEMPLO;Material gráfico;01/09/2026 a 31/08/2027;R$ 30.000,00;ASL Fase 2;JOSÉ NINGUÉM;GILDA SEM CONTA;Cartaz A3;2.000;5,00', ';;;;;;;;Folder;10.000;2,00', '061/2025;MANUTENÇÃO EXEMPLO;Manutenção predial;01/01/2025 a 31/12/2025;R$ 80.000,00;Tesouro;;;;;', '062/2026;LOCADORA EXEMPLO;Locação de veículos;15/03/2026 a 14/03/2027;;;FÁBIO FISCAL;;;;'].join('\n')
  const enviar = async (page, texto = CSV, nome = 'contratos.csv') => { await page.click('[data-ctr="planilha"]'); await page.locator('#ctp-arq').setInputFiles({ name: nome, mimeType: 'text/csv', buffer: Buffer.from(texto) }) }
  test('lê a planilha como ela vem e diz o que vai acontecer com cada contrato', async ({ page }) => {
    await contratos(page); await enviar(page)
    const l = page.locator('.ctp-tab tbody tr')
    await expect(l).toHaveCount(4)
    await expect(l.nth(0)).toContainText('recebe só o que falta'); await expect(l.nth(1)).toContainText('2 itens'); await expect(l.nth(1)).toContainText('José Ninguém, não tem conta'); await expect(l.nth(2)).toContainText('fica de fora')
    await expect(page.locator('.ctp-resumo')).toHaveText('2 contratos novos, 1 já está no cadastro, 1 já venceu e fica de fora. Confira o tipo de cada um.')
    await page.selectOption('#ctp-t-1', 'consumo'); await salvar(page)
    const p = (await pedidos(page, 'ct_importar'))[0].p, fab = DADOS.gere.contas.find(c => c.nome === 'Fábio Fiscal').id
    expect(p.map(c => c.numero)).toEqual(['10/2026', '060/2026', '062/2026'])
    expect(p[1]).toMatchObject({ empresa: 'Gráfica Exemplo', tipo: 'consumo', inicio: '2026-09-01', fim: '2027-08-31', valor: 30000, quem_paga: ['asl-fase-2'], fiscal: 'José Ninguém', gestor: 'Gilda Sem Conta', itens: [{ descricao: 'Cartaz A3', quantidade: 2000, preco: 5 }, { descricao: 'Folder', quantidade: 10000, preco: 2 }] })
    expect(p[2]).toMatchObject({ tipo: 'mensal', fiscal_id: fab }); expect(p[2]).not.toHaveProperty('valor')
  })
  test('os vencidos entram se a pessoa pedir; planilha com erro não grava', async ({ page }) => {
    await contratos(page); await enviar(page)
    await page.check('#ctp-venc'); await expect(page.locator('.imt-janela [data-ok]')).toHaveText('Gravar 4 contratos')
    await page.locator('#ctp-arq').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('Contrato;Empresa;Início;Término\n1/2026;Empresa A;01/05/2027;01/04/2027') })
    await expect(page.locator('.ctp-tab')).toContainText('O fim é antes do início'); await expect(page.locator('.imt-janela [data-ok]')).toBeDisabled()
  })
  test('arquivo sem as colunas ou em formato antigo é explicado', async ({ page }) => {
    await contratos(page); await enviar(page, 'a;b\n1;2')
    await expect(page.locator('#ctp-previa')).toContainText('Não achei as colunas')
    await page.locator('#ctp-arq').setInputFiles({ name: 'velho.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') })
    await expect(page.locator('#ctp-previa')).toContainText('formato antigo')
  })
  test('o modelo baixado é lido de volta', async ({ page }) => {
    await contratos(page); await page.click('[data-ctr="planilha"]')
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#ctp-modelo')])
    await page.locator('#ctp-arq').setInputFiles(await d.path().then(p => ({ name: 'modelo.xlsx', mimeType: 'application/octet-stream', buffer: fs.readFileSync(p) })))
    const l = page.locator('.ctp-tab tbody tr')
    await expect(l).toHaveCount(4); await expect(l.nth(1)).toContainText('2 itens'); await expect(page.locator('#ctp-t-3')).toHaveValue('unica')
  })
})

test('as outras telas levam ao contrato', async () => {
  const js = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')
  expect(js('sino.js')).toMatch(/indexOf\('ct_'\) === 0\) return p \+ 'contratos\.html' \+ \(n\.contrato_id/)
  expect(js('projetos-tela.js')).toContain('contratos.html?projeto=')
})

for (const [tema, largura] of [['claro', 1366], ['escuro', 1366], ['claro', 390], ['escuro', 390]]) {
  test(`aparência: ${tema}, ${largura} px`, async ({ page }) => {
    test.setTimeout(120000)
    const casos = [['c', ''], ['c', '', 'novo'], ...[AGUA, CAMINHONETE, PAPEL, IMPRESSORA].map(i => ['c', '?item=' + i]), ['c', '?item=' + AGUA, 'entregar'], ['c', '?item=' + AGUA, 'item'], ['c', '?item=' + INTERNET, 'pessoa'], ['c', '?item=' + LIMPEZA, 'encerrar'], ['c', '?item=' + PAPEL, 'usado'], ['c', '?item=' + CAMINHONETE, 'colar']]
    await aparencia(page, { c: contratos }, casos, { tema, largura })
  })
}
