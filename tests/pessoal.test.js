// Quadro de pessoal (pages/quadro-pessoal.html): lista, ficha, formulários por vínculo, contratos, planilha, fotos, organograma e Meus dados.
// Dados inventados, no formato do banco (tests/fixtures/pessoal.json). Quem vê o quê é testado no banco: bash supabase/tests/pessoal/local/rodar.sh
const { test, expect } = require('@playwright/test')
const fs = require('node:fs'), path = require('node:path')
const P = require('./fixtures/pessoal.js'), O = require('./fixtures/organograma.js')
const textosRuins = require('./fixtures/contraste.js'), aparencia = require('./fixtures/aparencia.js')
const jpg = fs.readFileSync(path.join(__dirname, 'fixtures/agua-teste.jpg'))
const quadro = P.DADOS.admin.quadro, pes = n => quadro.pessoas.find(p => p.nome === n).id, uni = s => quadro.setores.find(x => x.sigla === s).id, con = n => P.DADOS.admin.contratos.find(c => c.numero === n)
const abrir = (page, nome, op = {}) => P.abrir(page, { ...op, busca: nome ? '?item=' + pes(nome) : op.busca || '' })
const args = async (page, fn) => (await P.pedidos(page, fn)).map(r => r.args)
const ficha = page => page.locator('#pesl-ficha'), acao = (page, a) => ficha(page).locator(`[data-imt-acao="${a}"]`).first()
const acao2 = (page, a) => page.locator(`#pec-ficha [data-imt-acao="${a}"]`).first()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').first().click()
const grupos = (page, id = 'pesl') => page.locator(`#${id}-grupos`).evaluate(e => [...e.querySelectorAll('.imt-grupo, .imt-linha')].length && e.innerText)
const planilha = async (page, texto, nome = 'lista.csv') => { await page.locator('[data-srv="planilha"]:visible').first().click(); await page.setInputFiles('#srv-arq', { name: nome, mimeType: 'text/csv', buffer: Buffer.isBuffer(texto) ? texto : Buffer.from(texto) }) }
const linhas = page => page.locator('.srv-tab tbody tr').evaluateAll(l => Object.fromEntries(l.map(e => [...e.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim())).map(c => [c[0], c[3]])))
const imagens = async (page, ...nomes) => { await page.locator('[data-srv="fotos"]:visible').first().click(); await page.setInputFiles('#srv-fotos', nomes.map(name => ({ name, mimeType: 'image/jpeg', buffer: /heic/.test(name) ? Buffer.from('x') : jpg }))) }

// ── Regras ──────────────────────────────────────────────────────────
test('regras: valor em reais, CPF e a ordem do que falta', () => {
  const { pesValor, pesCpfOk, pesSit } = require('../js/pessoal.js')
  expect(['1.650,50', 'R$ 1650,5', '1650.50', '1.650', '', '12a', '-3', '1,234,5', '2000000'].map(pesValor)).toEqual(['1650.50', '1650.50', '1650.50', '1650.00', null, NaN, NaN, NaN, NaN])
  expect(['123.456.789-09', '12345678900', '11111111111', '123'].map(pesCpfOk)).toEqual([true, false, false, false])
  const f = (...c) => c.map(x => ({ c: x }))
  expect([pesSit({ ativo: true, falta: f('vinculo', 'setor', 'portaria') }), pesSit({ ativo: true, falta: [], parecida: {} }), pesSit({ ativo: true, falta: [] }), pesSit({ ativo: false, falta: [] }), pesSit({ ativo: false, falta: f('saida') })]).toEqual(['portaria', 'conta', 'ok', 'saiu', 'saida'])
})

test('regras da planilha: títulos, vínculo, data, posto e quem fica de fora', async ({ page }) => {
  await abrir(page)
  const r = await page.evaluate(() => ({
    nomes: ['MARIA DA SILVA E SOUZA', "joão d'ávila", 'TÉCNICO DE TI'].map(srvNome),
    titulos: [['Nº', 'Nome do Servidor', 'Matrícula', 'Cargo/Função', 'Lotação', 'Cargo de chefia'], ['Nome', 'Cargo efetivo', 'Função', 'Setor', 'Regime', 'Nome da empresa', 'Nº do contrato', 'Posto', 'Data de admissão'], ['Nome', 'CPF']].map(srvTitulos),
    vinculos: ['EFETIVO(A)', 'Cargo em comissão', 'terceirizada', 'Cedido de outro órgão', 'Estágio', 'Voluntário', 'PJ', '', 'Empregada pública (CLT)', 'Empregado da empresa'].map(srvVinculo),
    datas: ['02/03/2026', '2026-03-02', '31/02/2026', 'ontem', new Date(Date.UTC(2026, 2, 2))].map(srvData),
    setor: ['dep', "DEP - Departamento d'Água", 'DEBIO', 'Setor Antigo', 'Compras'].map(t => srvSetor(t, [{ id: 'a', sigla: 'DEP', nome: "Departamento d'Água", tipo: 'departamento', ativo: true, anteriores: ['DEBIO'] }, { id: 'b', sigla: 'OLD', nome: 'Setor Antigo', tipo: 'setor', ativo: false }])),
    csv: srvCsv('Nome;Setor\r\n"Silva; Ana";DEP\r\n"Diz ""oi""";"linha\r\nquebrada"\r\n;;\r\n'),
    fotos: ['Maria Silva Costa.jpg', 'maria_silva.jpg', 'Foto - JOAO SA (SEMA) 2.JPG', 'IMG_2034.jpg'].map(a => (srvFotoDe(a, ['Maria da Silva Costa', 'Maria da Silva Rios', 'João Sá'].map(nome => ({ nome }))) || {}).nome || null),
  }))
  expect(r.nomes).toEqual(['Maria da Silva e Souza', "João D'Ávila", 'Técnico de TI'])
  expect(r.titulos).toEqual([{ nome: 1, matricula: 2, cargo: 3, funcao: 3, setor: 4, chefia: 5 }, { nome: 0, cargo: 1, funcao: 2, setor: 3, vinculo: 4, empresa: 5, contrato: 6, posto: 7, desde: 8 }, null])
  expect(r.vinculos).toEqual(['efetivo', 'comissionado', 'terceirizado', 'cedido', 'estagiario', 'outro', null, null, 'empregado', null])
  expect(r.datas).toEqual(['2026-03-02', '2026-03-02', '', '', '2026-03-02'])
  expect(r.setor).toEqual(['a', 'a', 'a', null, null])
  expect(r.csv).toEqual([['Nome', 'Setor'], ['Silva; Ana', 'DEP'], ['Diz "oi"', 'linha\r\nquebrada']])
  expect(r.fotos).toEqual(['Maria da Silva Costa', null, 'João Sá', null])
})

// As duas tabelas numa aba só, como o setor de contratos manda: empresa e valores só na primeira linha de cada contrato
const DUAS = ['TABELA CONTRATO', 'ITEM;EMPRESA;FONTE;Nº CONTRATO;VALOR GLOBAL;VALOR MENSAL;DATA INÍCIO;DATA TÉRMINO;POSTO;VALOR MENSAL POR POSTO;SALÁRIO;QUANTIDADE DE POSTO',
  '1;SERVIÇOS EXEMPLO;FUNDO 200;015/2024;120000;9.000,00;23/10/2026;23/10/2027;Técnico em Geodesia e Cartografia;4.000,00;2.000,00;1', ';;;;;;;;Assistente Técnico Administrativo;2.500,00;1.200,00;2',
  '2;OUTRA EXEMPLO;;77/2024 (em substituição) - SEDES;;4.000,00;;;Supervisor e Programador de Informática.;4.000,00;2.000,00;1', ';;;;;;;;Gerente;4.000,00;1.000,00;1', ';;;;TABELA PESSOAL;;;;;;;',
  'ITEM;N° CONTRATO;Coluna1;NOME;CPF;POSTO;MUNICIPIO;LOTAÇÃO;INDICAÇÃO', '1;15/2024;;ANA EXEMPLO;123.456.789-09;TÉC. EM GEODESIA E CARTOGRAFIA;RIO BRANCO;DIMA/DUC;Fulano de Tal', '2;015/2024;;BRUNO EXEMPLO;111.444.777-35;ASSISTENTE TÉCNICO ADM;RIO BRANCO;SEDE;Fulano de Tal',
  '3;015/2024;;CAIO EXEMPLO;111.444.777-35;ASSISTENTE TÉCNICO ADM;RIO BRANCO;SEDE;', '4;77/2024;;DORA EXEMPLO;;SUPERVISOR DE TI;FEIJÓ;SEDE;', '5;77/2024;;EVA EXEMPLO;;RECEPCIONISTA;FEIJÓ;SEDE;'].join('\n')

test('regras dos contratos: lê as duas tabelas da mesma aba, número, posto abreviado, setor de dentro e o que conferir', async ({ page }) => {
  await abrir(page)
  const r = await page.evaluate(csv => {
    const x = srvLer([srvCsv(csv.replace(/^TABELA CONTRATO\n/, 'TABELA CONTRATO;;;;;;;;;;;\n'))]), setores = [{ id: 's', sigla: 'SEC', nome: 'Secretaria', tipo: 'secretaria', ativo: true }, { id: 'c', sigla: 'CEN', nome: 'Centro', tipo: 'centro', ativo: true, pai_id: 's' }, { id: 'u', sigla: 'GEO', nome: 'Unidade', tipo: 'setor', ativo: true, pai_id: 'c' }, { id: 'o', sigla: 'OUT', nome: 'Outro', tipo: 'setor', ativo: true, pai_id: 's' }]
    const c = { postos: ['Nível Superior I', 'Nível Superior II', 'Assistente administrativo', 'Assistente Técnico Administrativo', 'Motorista de Automóveis Oficial', 'Assistente de suporte Técnico de T.I'].map(nome => ({ id: nome, nome })) }
    return { contratos: x.contratos, pessoas: x.pessoas.map(p => [p.nome, p.funcao, p.setor, p.vinculo, p.dados.municipio].join(' | ')), tudo: JSON.stringify(x), avisos: x.contratos.map(y => srvContratoAvisos(y, x.pessoas)), numeros: ['015/2024', 'Nº 15/2024', '77/2024 (em substituição)', 'CT-5'].map(srvNumero),
      setor: ['CEN/GEO', 'GEO/CEN', 'SEC - SEDE', 'CEN/OUT', 'SEC'].map(t => srvSetor(t, setores)), posto: ['NIVEL SUPERIOR I', 'NÍVEL SUPERIOR', 'ASSISTENTE TEC. ADM', 'MOTORISTA', 'ASSIST. SUPORTE TÉC. TI', 'ASSISTENTE', 'SUPERVISOR'].map(posto => (srvPostoDe({ posto }, c) || {}).id || null) }
  }, DUAS)
  expect(r.contratos[0]).toEqual({ empresa: 'Serviços Exemplo', numero: '015/2024', observacao: null, fonte: 'FUNDO 200', valor_global: '120000.00', valor_mensal: '9000.00', inicio: '2026-10-23', fim: '2027-10-23', postos: [{ nome: 'Técnico em Geodesia e Cartografia', salario: '2000.00', custo: '4000.00', quantidade: 1 }, { nome: 'Assistente Técnico Administrativo', salario: '1200.00', custo: '2500.00', quantidade: 2 }] })
  expect([r.contratos.length, r.contratos[1].numero, r.contratos[1].observacao, r.contratos[1].postos.map(p => p.nome)]).toEqual([2, '77/2024', '(em substituição) - SEDES', ['Supervisor e Programador de Informática', 'Gerente']])
  expect(r.pessoas[0]).toBe('Ana Exemplo | Téc. em Geodesia e Cartografia | DIMA/DUC | Terceirizado | Rio Branco'); expect(r.pessoas.length).toBe(5); expect(r.tudo).not.toContain('Fulano')   // quem indicou a pessoa não é lido
  expect(r.avisos).toEqual([[], ['o valor mensal é o de quem está na lista; todos os postos somam R$ 8.000,00', 'custo alto para o salário: Gerente']].map(l => l.map(t => t.replace('R$ ', 'R$\u00a0'))))
  expect(r.numeros).toEqual(['15/2024', '15/2024', '77/2024', 'ct 5']); expect(r.setor).toEqual(['u', 'u', null, null, 's'])
  expect(r.posto).toEqual(['Nível Superior I', null, 'Assistente Técnico Administrativo', 'Motorista de Automóveis Oficial', 'Assistente de suporte Técnico de T.I', null, null])
})

// ── Lista e ficha ───────────────────────────────────────────────────
test('lista: chefia sem portaria vem no alto, quem saiu fica escondido, e o número do filtro bate', async ({ page }) => {
  await abrir(page)
  expect(await grupos(page)).toMatch(/^Falta a portaria\s*4/)
  await expect(page.locator('#pes-frase')).toContainText('18 pessoas · 4 sem portaria · 12 sem vínculo')
  await expect(page.locator('#pesl-grupos')).not.toContainText('Zilda Antiga')
  await page.getByRole('button', { name: 'Mostrar quem saiu (1)' }).click(); await expect(page.locator('#pesl-grupos')).toContainText('Zilda Antiga')
  await page.locator('#pesl-filtros').getByText('Terceirizado', { exact: true }).click(); await expect(page.locator('#pesl-grupos .imt-linha')).toHaveCount(2)
  await page.fill('#pesl-busca', 'asseio'); await expect(page.locator('#pesl-grupos .imt-linha')).toHaveCount(1); await expect(page.locator('#pesl-grupos')).toContainText('Nélio Sá')
  expect(page.__erros).toEqual([])
})

test('ficha: separa o que todos veem do que é fechado; CPF só em parte; o Super Admin vê quem abriu', async ({ page }) => {
  await abrir(page, 'Marta Rios')
  await expect(ficha(page).locator('.pes-parte').first()).toContainText('Todos veem no organograma'); await expect(ficha(page).locator('.pes-parte').first()).not.toContainText(/Terceirizado|R\$/)
  const f = ficha(page).locator('.pes-parte.fechado')
  for (const t of ['Terceirizado', 'Limpa Tudo Ltda.', 'R$ 1.650,50', 'R$ 4.510,00', '***.456.789-**', 'Asseio Bom', '01/06/2024 a 31/12/2024']) await expect(f).toContainText(t)
  await abrir(page, 'Tiago Melo'); await expect(ficha(page)).toContainText('Quem abriu esta ficha'); await expect(ficha(page)).toContainText('Diana Prado')
})

test('diretora: só lê, sem contratos, sem botão de mudar e sem ver quem abriu', async ({ page }) => {
  await P.abrir(page, { visao: 'diretora', busca: '?item=' + pes('Tiago Melo') })
  await expect(ficha(page)).toContainText('Função gratificada'); await expect(page.locator('#pes-frase')).toContainText('Você vê as pessoas da sua diretoria')
  await expect(page.locator('[data-modo="contratos"], [data-cad-novo], [data-srv], .imt-passo button')).toHaveCount(0)
  await expect(ficha(page).locator('[data-imt-acao]')).toHaveCount(0); await expect(ficha(page)).not.toContainText('Quem abriu')
  expect((await P.pedidos(page)).map(r => r.fn).filter(f => /contrato|salvar/.test(f))).toEqual([])
})

test('sem acesso: a tela diz, e não mostra nada', async ({ page }) => {
  await P.abrir(page, { visao: 'diretora', erros: { pessoal_quadro: 'pessoal: Seu acesso não inclui o Quadro de pessoal.' } })
  await expect(page.locator('.alert')).toHaveText('Seu acesso não inclui o Quadro de pessoal.'); await expect(page.locator('.imt-modos')).toHaveCount(0)
})

test('falha ao carregar: é dita, e não parece lista vazia', async ({ page }) => {
  await P.abrir(page, { erros: { pessoal_quadro: 'sem rede' } })
  await expect(page.locator('#cad-falha')).toContainText('As pessoas não carregaram')
})

// ── Cadastro e vínculo ──────────────────────────────────────────────
test('nova pessoa: o formulário pede só o que o vínculo exige, e grava a pessoa e o vínculo', async ({ page }) => {
  await abrir(page); await page.locator('[data-cad-novo="pesl"]').click()
  const campo = k => page.locator(`#pes-${k}`)
  await expect(campo('efetivo__cargo')).toBeHidden(); await page.selectOption('#pes-tipo', 'efetivo'); await expect(campo('efetivo__cargo')).toBeVisible(); await expect(campo('posto')).toBeHidden()
  await page.selectOption('#pes-tipo', 'estagiario'); await expect(campo('efetivo__cargo')).toBeHidden()
  await campo('nome').fill('LÚCIA  PRADO'); await campo('unidade_id').selectOption(uni('DAF')); await campo('cpf').fill('123.456.789-00'); await salvar(page)
  await expect(page.getByText('O CPF não confere.').last()).toBeVisible(); await campo('cpf').fill('123.456.789-09'); await salvar(page)
  await expect(page.getByText('Falta preencher: Instituição de ensino').last()).toBeVisible()
  await campo('estagiario__instituicao').fill('Faculdade de Teste'); await campo('estagiario__bolsa').fill('mil'); await salvar(page); await expect(page.getByText('Confira o valor em Bolsa por mês').last()).toBeVisible()
  await campo('estagiario__bolsa').fill('1.200,50'); await campo('desde').fill('2026-05-04'); await campo('estagiario__prazo').fill('2026-04-01'); await salvar(page); await expect(page.getByText('é antes do começo').last()).toBeVisible()
  await campo('estagiario__prazo').fill('2027-04-30'); await salvar(page); await expect(page.locator('.imt-janela')).toHaveCount(0)
  expect((await args(page, 'pessoal_salvar'))[0].p).toEqual({ nome: 'Lúcia Prado', funcao: null, unidade_id: uni('DAF'), chefia: false, cpf: '123.456.789-09' })
  expect((await args(page, 'pessoal_vinculo'))[0].p).toEqual({ servidor: 'nova1', tipo: 'estagiario', desde: '2026-05-04', previsto_ate: '2027-04-30', posto_id: null, observacao: null, dados: { instituicao: 'Faculdade de Teste', bolsa: '1200.50' } })
  await expect(ficha(page).locator('.imt-det-tit')).toHaveText('Lúcia Prado')
})

test('nova pessoa: nome repetido pergunta; vínculo que falha não perde a pessoa', async ({ page }) => {
  await abrir(page, null, { erros: { pessoal_vinculo: 'pessoal: Escolha um posto do contrato.' } }); await page.locator('[data-cad-novo="pesl"]').click()
  await page.fill('#pes-nome', 'marta rios'); await page.selectOption('#pes-unidade_id', uni('DAF')); await page.selectOption('#pes-tipo', 'terceirizado'); await salvar(page)
  await expect(page.locator('.jan-dialogo')).toContainText('Marta Rios, DAF, já está no quadro'); await page.locator('.jan-dialogo').getByRole('button', { name: 'Cancelar' }).click()
  expect(await args(page, 'pessoal_salvar')).toEqual([]); await expect(page.locator('.imt-janela')).toHaveCount(1)
  await salvar(page); await page.getByRole('button', { name: 'É outra pessoa' }).click()
  await expect(page.getByText('A pessoa foi cadastrada, mas o vínculo não: Escolha um posto do contrato.')).toBeVisible()
})

test('mudar de vínculo pede a data e guarda o de hoje; corrigir leva o mesmo registro', async ({ page }) => {
  await abrir(page, 'Marta Rios'); await acao(page, 'novo-vinculo').click()
  await expect(ficha(page)).toContainText('Esse vínculo termina na véspera do novo e fica guardado'); await page.selectOption('#vin-tipo', 'efetivo'); await salvar(page)
  await expect(page.getByText('Falta preencher: Começou em').last()).toBeVisible(); await page.fill('#vin-desde', '2026-12-01'); await page.fill('#vin-efetivo__cargo', 'Auxiliar'); await salvar(page)
  await expect.poll(async () => (await args(page, 'pessoal_vinculo')).length).toBe(1)
  expect((await args(page, 'pessoal_vinculo'))[0].p).toMatchObject({ servidor: pes('Marta Rios'), tipo: 'efetivo', desde: '2026-12-01', dados: { cargo: 'Auxiliar' } }); expect((await args(page, 'pessoal_vinculo'))[0].p.id).toBeUndefined()
  await abrir(page, 'Caio Sul'); await ficha(page).locator('.imt-passo [data-imt-acao="corrigir"]').click()
  await expect(page.locator('#vin-estagiario__bolsa')).toHaveValue('900,00'); await page.fill('#vin-estagiario__prazo', '2027-06-30'); await salvar(page)
  await expect.poll(async () => (await args(page, 'pessoal_vinculo')).length).toBe(1)
  expect((await args(page, 'pessoal_vinculo'))[0].p).toMatchObject({ id: P.DADOS.admin.fichas[pes('Caio Sul')].vinculo.id, tipo: 'estagiario', previsto_ate: '2027-06-30', dados: { instituicao: 'Faculdade de Teste', curso: 'Biologia', bolsa: '900.00' } })
})

test('chefia: a portaria salva sem arquivo, com arquivo vai antes a impressão digital, e a recusa não apaga o escrito', async ({ page }) => {
  await abrir(page, 'Carlos Lima'); await ficha(page).getByRole('button', { name: 'Informar a portaria' }).first().click()
  await page.fill('#ato-portaria', 'Portaria nº 30/2026'); await page.fill('#ato-portaria_data', '2026-12-10')
  await page.setInputFiles('#ato-arq', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await salvar(page); await expect(page.getByText('a portaria precisa ser PDF, JPG ou PNG')).toBeVisible()
  await page.setInputFiles('#ato-arq', { name: 'portaria.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 teste') })
  await page.evaluate(() => { window.__ERROS.pessoal_funcao = 'pessoal: Recusado no teste.' }); await salvar(page); await expect(page.getByText('Não foi salvo: Recusado no teste.')).toBeVisible(); await expect(page.locator('#ato-portaria')).toHaveValue('Portaria nº 30/2026')
  await page.evaluate(() => { window.__ERROS.pessoal_funcao = '' }); await salvar(page); await expect(page.locator('#ato-portaria')).toHaveCount(0)
  const p = (await args(page, 'pessoal_funcao')).pop().p, up = (await args(page, 'storage.upload')).pop()
  expect(p).toMatchObject({ servidor: pes('Carlos Lima'), especie: 'chefia', unidade_id: uni('DEUC'), portaria: 'Portaria nº 30/2026', portaria_data: '2026-12-10' })
  expect(up).toMatchObject({ balde: 'pessoal', caminho: p.arquivo, upsert: false }); expect(p.arquivo).toMatch(new RegExp(`^${pes('Carlos Lima')}/[0-9a-f-]{36}\\.pdf$`)); expect(p.sha256).toBe(require('node:crypto').createHash('sha256').update('%PDF-1.4 teste').digest('hex'))
})

test('gratificação: existe sem chefia, com valor, e termina com data', async ({ page }) => {
  await abrir(page, 'Tiago Melo'); await acao(page, 'gratificacao').click(); await salvar(page); await expect(page.getByText('Falta preencher: Qual gratificação').last()).toBeVisible()
  await expect(page.locator('#ato-nome')).toBeHidden(); await page.selectOption('#ato-qual', 'outra'); await page.fill('#ato-nome', 'Adicional de teste'); await page.fill('#ato-valor', '1.050'); await salvar(page)
  await expect.poll(async () => (await args(page, 'pessoal_funcao')).length).toBe(1); expect((await args(page, 'pessoal_funcao'))[0].p).toMatchObject({ especie: 'gratificacao', nome: 'Adicional de teste', valor: '1050.00', portaria: null })
  await acao(page, 'grat-fim').click(); await page.fill('#fim-ate', '2026-01-01'); await salvar(page); await expect(page.getByText('O último dia é antes do começo').last()).toBeVisible()
  await page.fill('#fim-ate', '2026-12-15'); await salvar(page); await expect.poll(async () => (await args(page, 'pessoal_gratificacao_fim')).length).toBe(1)
})

test('auxílio da lei: escolhe a faixa, e o nome e o valor ficam por conta da tabela', async ({ page }) => {
  await abrir(page, 'Rosa Pio'); await expect(ficha(page)).toContainText(/R\$\s848,97 pela tabela da lei(?!, a conferir)/)
  await acao(page, 'grat-editar').click(); await expect(page.locator('#ato-qual')).toHaveValue('ASE-3'); await expect(page.locator('#ato-valor')).toBeHidden()
  const ops = (await page.locator('#ato-qual option').allInnerTexts()).map(t => t.replace(/\u00a0/g, ' ')); expect(ops).toContain('ASE-8 · R$ 4.812,80 · concede: Governo do Estado'); expect(ops).toContain('ASE-7 · R$ 3.329,58 · concede: Governo do Estado'); expect(ops).toContain('FCPE-11 · R$ 2.500,00'); expect(ops.pop()).toBe('Outra')
  await page.selectOption('#ato-qual', 'ASE-4'); await salvar(page); await expect.poll(async () => (await args(page, 'pessoal_funcao')).length).toBe(1)
  expect((await args(page, 'pessoal_funcao'))[0].p).toMatchObject({ especie: 'gratificacao', simbolo: 'ASE-4', nome: null, valor: null, id: P.DADOS.admin.fichas[pes('Rosa Pio')].gratificacoes[0].id })
})

test('efetivo em cargo em comissão: continua efetivo, escolhe o símbolo da lei e como recebe; quem é comissionado não tem o botão', async ({ page }) => {
  await abrir(page, 'Rosa Pio'); const s = ficha(page).locator('.imt-sec', { hasText: 'Assessora técnica' })
  await expect(ficha(page).locator('.pes-parte.fechado')).toContainText('Efetivo'); for (const x of ['CDAS-1', 'Pelos vencimentos do cargo de origem', 'Decreto nº 31/2026']) await expect(s).toContainText(x)
  await expect(s).not.toContainText('R$')   // o salário do cargo não é mostrado
  await acao(page, 'comissao').click(); await page.fill('#ato-nome', 'Chefe de divisão'); expect(await page.locator('#ato-simbolo option').count()).toBe(14); await expect(page.locator('#ato-simbolo option[value="CDAE-3"]')).toHaveText(/^CDAE-3 · Diretoria · R\$\s20\.586,35$/)
  await page.selectOption('#ato-simbolo', 'CDAS-2'); await page.selectOption('#ato-recebe', 'cargo'); await salvar(page); await expect.poll(async () => (await args(page, 'pessoal_funcao')).length).toBe(1)
  expect((await args(page, 'pessoal_funcao'))[0].p).toMatchObject({ especie: 'comissao', nome: 'Chefe de divisão', simbolo: 'CDAS-2', recebe: 'cargo', portaria: null })
  await abrir(page, 'Tiago Melo'); await expect(acao(page, 'gratificacao')).toBeVisible(); await expect(acao(page, 'comissao')).toHaveCount(0)
  await acao(page, 'corrigir').click(); await expect(page.locator('#vin-comissionado__simbolo')).toHaveValue('X-1')   // símbolo de antes da lei continua valendo
})

test('tabela da lei: avisa o que falta conferir, grava só o que mudou e pede a lei para marcar como conferido', async ({ page }) => {
  const abre = () => page.locator('[data-srv="tabela"]:visible').first().click(), j = page.locator('.imt-janela'), ok = j.locator('[data-ok]')
  await abrir(page); await abre(); await expect(j.locator('.alert')).toHaveCount(0); await expect(j.locator('.pcg-tab')).toContainText('Lei Complementar nº 528/2027'); await expect(j.getByText('Valores até 05/01/2027')).toHaveCount(1)   // tudo conferido: nada a avisar
  await abrir(page, null, { simbolos: s => ({ conferido: false }) }); await abre(); await expect(j.locator('.alert')).toHaveText('31 valores ainda não foram conferidos com a lei. 2 símbolos estão sem valor na lei: veja a nota do grupo.'); await expect(j.locator('.pcg-tab')).toContainText('90% da remuneração da governadora')
  await ok.click(); await expect(page.getByText('Nada foi mudado.').last()).toBeVisible(); await page.fill('[data-pcg="NES-1"]', 'mil'); await ok.click(); await expect(page.getByText('Confira o valor do NES-1.').last()).toBeVisible(); await page.fill('[data-pcg="NES-1"]', '21.000,00')
  await page.fill('[data-pcg="ASE-1"]', ''); await ok.click(); await expect(page.getByText('O valor do ASE-1 ficou em branco.').last()).toBeVisible(); await page.fill('[data-pcg="ASE-1"]', '433,15')
  await j.locator('summary').click(); await page.fill('#pcg-n-codigo', 'fg-1'); await ok.click(); await expect(page.getByText('Diga o nome do novo símbolo.').last()).toBeVisible(); await page.selectOption('#pcg-n-especie', 'efetivo'); await page.fill('#pcg-n-grupo', 'Função gratificada'); await page.fill('#pcg-n-valor', '300')
  await ok.click(); await expect(j).toHaveCount(0)
  expect((await args(page, 'pessoal_simbolos'))[0].p).toEqual({ desde: '2027-01-06', fonte: '', conferido: false, linhas: [{ codigo: 'NES-1', valor: '21000.00' }, { codigo: 'fg-1', especie: 'efetivo', grupo: 'Função gratificada', valor: '300.00' }] })
  await abre(); await page.check('#pcg-ok'); await ok.click(); await expect(page.getByText('Diga em qual lei ou decreto você conferiu.').last()).toBeVisible(); await page.fill('#pcg-fonte', 'Lei Complementar nº 0/2026'); await ok.click(); await expect(j).toHaveCount(0)
  const p = (await args(page, 'pessoal_simbolos'))[1].p; expect(p.conferido).toBe(true); expect(p.linhas.length).toBe(33)
  await P.abrir(page, { visao: 'diretora' }); await expect(page.locator('[data-srv="tabela"]')).toHaveCount(0)
})

test('função de confiança sem valor na lei: a tabela e a escolha dizem isso, e a ficha não inventa número', async ({ page }) => {
  const nota = 'A lei mantém a função, mas não diz mais o valor.', simbolos = s => /^FCPE/.test(s.codigo) ? { valor: null, conferido: false, nota } : {}
  await abrir(page, 'Rosa Pio', { simbolos }); await acao(page, 'grat-editar').click(); const ops = (await page.locator('#ato-qual option').allInnerTexts()); expect(ops).toContain('FCPE-11 · sem valor na lei'); expect(ops.filter(o => /^ASE/.test(o) && /R\$/.test(o)).length).toBe(9)
  await abrir(page, null, { simbolos }); await page.locator('[data-srv="tabela"]:visible').first().click(); const j = page.locator('.imt-janela')
  await expect(j.locator('.alert')).toHaveText('11 símbolos estão sem valor na lei: veja a nota do grupo.'); await expect(j.getByText(nota)).toHaveCount(1); await expect(j.locator('tr', { hasText: 'FCPE-11' })).toContainText('Sem valor na lei'); await expect(j.locator('tr', { hasText: 'NES-1' })).toContainText('Conferido')
  await page.check('#pcg-ok'); await page.fill('#pcg-fonte', 'Lei nova'); await j.locator('[data-ok]').click(); await expect.poll(async () => (await args(page, 'pessoal_simbolos')).length).toBe(1)
  expect((await args(page, 'pessoal_simbolos'))[0].p.linhas.some(l => /^FCPE|^NES/.test(l.codigo))).toBe(false)   // o que está sem valor não é dado como conferido
})

test('empregado público: pede o emprego, continua com o vínculo ao ocupar cargo em comissão e recebe o auxílio', async ({ page }) => {
  await abrir(page, 'Marta Rios'); await acao(page, 'novo-vinculo').click(); await page.selectOption('#vin-tipo', 'empregado'); await expect(page.locator('#vin-empregado__cargo')).toBeVisible(); await expect(page.locator('#vin-efetivo__cargo')).toBeHidden()
  await page.fill('#vin-empregado__cargo', 'Técnica em gestão ambiental'); await page.fill('#vin-desde', '2026-12-01'); await salvar(page); await expect.poll(async () => (await args(page, 'pessoal_vinculo')).length).toBe(1)
  expect((await args(page, 'pessoal_vinculo'))[0].p).toMatchObject({ tipo: 'empregado', dados: { cargo: 'Técnica em gestão ambiental' } })
  const t = P.tab(), f = t.v[0].fichas[pes('Tiago Melo')]; f.vinculo = { ...f.vinculo, tipo: 'empregado', nome: 'Empregado público' }
  await abrir(page, 'Tiago Melo', { tab: { v: t.v } }); await expect(ficha(page).locator('.pes-parte.fechado')).toContainText('Empregado público'); await expect(acao(page, 'gratificacao')).toBeVisible()
  await acao(page, 'comissao').click(); await expect(ficha(page)).toContainText('que não é o regime dele. Confirme com a DIGEP.')
})

test('saiu: pede data e motivo, avisa da conta ativa e diz ao Super Admin o que fazer', async ({ page }) => {
  await abrir(page, 'Tiago Melo'); await acao(page, 'saiu').click(); await expect(ficha(page)).toContainText('não é desativada sozinha'); await salvar(page); await expect(page.getByText('Falta preencher: Motivo').last()).toBeVisible()
  await page.fill('#sai-dia', '2026-12-20'); await page.fill('#sai-motivo', 'Exoneração'); await salvar(page); await expect(page.getByText('Registre a saída no dia ou depois dele').last()).toBeVisible()
  await page.fill('#sai-dia', '2026-12-15'); await salvar(page)
  await expect(page.getByText('Saída registrada. Falta desativar a conta, em Usuários.')).toBeVisible(); await expect(ficha(page).locator('.imt-det-sit')).toHaveText('Saiu, com a conta ativa')
  await expect(ficha(page).locator('.imt-passo a')).toHaveAttribute('href', /usuarios\.html\?item=/)
  expect(await args(page, 'pessoal_saiu')).toEqual([{ p_id: pes('Tiago Melo'), p_dia: '2026-12-15', p_motivo: 'Exoneração' }])
})

test('quem tem conta: nome e setor não se editam aqui; CPF, sim; e liga a conta de mesmo nome', async ({ page }) => {
  await abrir(page, 'Davi Alves'); await expect(ficha(page).locator('[data-imt-acao="editar"]')).toHaveCount(0); await acao(page, 'cpf').click(); await page.fill('#pes-cpf', '12345678909'); await salvar(page)
  await expect.poll(async () => (await args(page, 'pessoal_salvar')).length).toBe(1); expect((await args(page, 'pessoal_salvar'))[0]).toEqual({ p: { id: pes('Davi Alves'), cpf: '12345678909' } })
  await abrir(page, 'SARA DIAS'); await acao(page, 'ligar').click(); await expect.poll(async () => (await args(page, 'servidor_conta')).length).toBe(1)
  expect((await args(page, 'servidor_conta'))[0]).toEqual({ p_id: pes('SARA DIAS'), p_usuario: pes('Sara Dias') })
})

test('quem cuida: o Super Admin libera até duas pessoas; a da DIGEP não vê o botão', async ({ page }) => {
  await abrir(page); await page.locator('[data-srv="cuida"]').first().click()
  await expect(page.locator('.imt-janela')).toContainText('Paula Digep'); await page.selectOption('#pes-cuida', { label: 'Otto Digep' }); await page.locator('.imt-janela [data-ok]').click()
  await expect(page.locator('.imt-janela')).toContainText('Otto Digep'); await expect(page.locator('#pes-cuida')).toHaveCount(0)
  expect((await args(page, 'pessoal_cadastrador'))[0].p_cuida).toBe(true)
  await P.abrir(page, { visao: 'digep' }); await expect(page.locator('[data-cad-novo="pesl"]').first()).toBeVisible(); await expect(page.locator('[data-srv="cuida"]')).toHaveCount(0)
})

// ── Contratos ───────────────────────────────────────────────────────
test('contratos: vencido com gente vem primeiro; posto mostra salário, custo e a vaga; custo do mês só quando tudo tem custo', async ({ page }) => {
  await abrir(page, null, { busca: '?ver=contratos' }); expect(await grupos(page, 'pec')).toMatch(/^Terminou, com gente/)
  await expect(page.locator('#pec-ficha')).toContainText('R$ 7.800,00')
  await page.locator('#pec-grupos .imt-linha', { hasText: 'Limpa Tudo' }).locator('.imt-abre').click()
  const s = page.locator('.pec-posto', { hasText: 'Servente de limpeza' })
  await expect(s).toContainText('1 pessoa de 3 · falta 2'); await expect(s).toContainText('R$ 1.650,50'); await expect(page.locator('#pec-ficha .imt-sec').first()).not.toContainText('Custo por mês')
  await s.locator('summary').click(); await expect(s).toContainText('01/01/2025: salário R$ 1.500,00')
  await s.getByRole('button', { name: 'Marta Rios' }).click(); await expect(ficha(page).locator('.imt-det-tit')).toHaveText('Marta Rios')
})

test('contratos: posto novo com valores, reajuste com data e correção com motivo', async ({ page }) => {
  await abrir(page, null, { busca: '?ver=contratos&item=' + con('7/2026').id }); const f = page.locator('#pec-ficha'); await f.locator('.imt-passo [data-imt-acao="posto"]').click()
  await page.fill('#pos-nome', 'Vigia'); await page.fill('#pos-quantidade', '2'); await page.fill('#pos-salario', '2.000'); await page.fill('#pos-custo', '1.500'); await salvar(page); await expect(page.getByText('Diga desde quando valem o salário e o custo').last()).toBeVisible()
  await page.fill('#pos-desde', '2026-08-01'); await salvar(page); await expect(page.locator('.jan-dialogo')).toContainText('O custo é menor que o salário'); await page.locator('.jan-dialogo').getByRole('button', { name: 'Cancelar' }).click()
  await page.fill('#pos-custo', '5.500,00'); await salvar(page); await expect.poll(async () => (await args(page, 'pessoal_posto')).length).toBe(1)
  expect((await args(page, 'pessoal_posto'))[0].p).toEqual({ contrato: con('7/2026').id, nome: 'Vigia', jornada: null, quantidade: 2, salario: '2000.00', custo: '5500.00', desde: '2026-08-01' })
  await abrir(page, null, { busca: '?ver=contratos&item=' + con('10/2025').id }); await page.locator('.pec-posto', { hasText: 'Servente' }).getByRole('button', { name: 'Reajuste ou correção' }).click()
  await expect(page.locator('#val-salario')).toHaveValue('1.650,50'); await page.fill('#val-salario', '1.700'); await page.fill('#val-desde', '2026-05-01'); await salvar(page); await expect(page.getByText('Para corrigir, diga o motivo').last()).toBeVisible()
  await page.fill('#val-motivo', 'Digitei errado'); await salvar(page); await expect.poll(async () => (await args(page, 'pessoal_posto_valor')).length).toBe(1)
  expect((await args(page, 'pessoal_posto_valor'))[0].p).toMatchObject({ salario: '1700.00', custo: '4510.00', desde: '2026-05-01', motivo: 'Digitei errado' })
})

test('contratos: trocar de empresa já sugere o posto de mesmo nome', async ({ page }) => {
  await abrir(page, null, { busca: '?ver=contratos&item=' + con('4/2024').id }); await page.locator('#pec-ficha .imt-passo [data-imt-acao="trocar"]').click()
  await page.selectOption('#tro-para', con('10/2025').id); await page.fill('#tro-desde', '2026-11-01'); await salvar(page)
  await expect(page.getByText('1 pessoa passou para o novo contrato.')).toBeVisible()
  const posto = (c, n) => con(c).postos.find(p => p.nome === n).id
  expect((await args(page, 'pessoal_trocar_contrato'))[0]).toEqual({ p_de: con('4/2024').id, p_para: con('10/2025').id, p_desde: '2026-11-01', p_postos: { [posto('4/2024', 'Servente de limpeza')]: posto('10/2025', 'Servente de limpeza') } })
})

test('contratos: fonte, valor mensal e global; avisa quando o valor mensal não bate com os postos', async ({ page }) => {
  await abrir(page, null, { busca: '?ver=contratos&item=' + con('10/2025').id }); const f = page.locator('#pec-ficha')
  for (const x of ['Tesouro Estadual', 'R$ 13.530,00', 'R$ 350.000,00']) await expect(f).toContainText(x)
  await acao2(page, 'editar').click(); await expect(page.locator('#pec-valor_mensal')).toHaveValue('13.530,00'); await salvar(page); await expect(page.getByText('Nada foi mudado.').last()).toBeVisible()
  await acao2(page, 'editar').click(); await page.fill('#pec-valor_global', '5.077.223,64'); await salvar(page); await expect.poll(async () => (await args(page, 'pessoal_contrato')).length).toBe(1)
  expect((await args(page, 'pessoal_contrato'))[0].p).toEqual({ valor_global: '5077223.64', id: con('10/2025').id })
  const r = await page.evaluate(() => { const c = (valor_mensal, gente) => pecCorpo({ valor_mensal, postos: [{ id: 'a', nome: 'Vigia', quantidade: 2, custo: 100, salario: 50, ativo: true, valores: [], gente: Array(gente).fill({ id: 'x', nome: 'Y', setores: [] }) }] }); return [c(200, 1), c(100, 1), c(150, 1)].map(h => h.includes('não bate com a soma')) })
  expect(r).toEqual([false, false, true])   // todos os postos, só os ocupados, nenhum dos dois
})

// ── Planilha e fotos ────────────────────────────────────────────────
test('planilha: mostra tudo antes, liga o posto, leva só vínculo e CPF de quem tem conta, e diz o que ficou de fora', async ({ page }) => {
  await abrir(page)
  await planilha(page, ['Nome;CPF;Função;Lotação;Chefia;Vínculo;Cargo efetivo;Empresa;Contrato;Posto;Desde', 'IRACEMA LUZ;123.456.789-09;SERVENTE;DAF;;Terceirizada;;Limpa Tudo;10/2025;Servente de limpeza;01/02/2026', 'Iracema Luz;;Servente;DAF;;;;;;;', 'João Sá;999;Motorista;DAF;;PJ;;;;;',
    'Davi Alves;;Outra função;DEUC;;Efetivo;Analista;;;;', 'Marta Rios;;Servente;DAF;;Efetivo;;;;;', 'Rosa Pio;;Engenheira;DUC;sim;Efetivo;;;;;', 'Lino Reis;;Vigia;Setor de Compras;;Cedido;;;;;'].join('\n'))
  await expect(page.locator('.srv-resumo')).toHaveText('2 pessoas novas · 1 muda · 2 já estão assim · 1 fica fora · 1 pessoa sem setor')
  const l = await linhas(page)
  expect(l['João Sá']).toBe('Entra o CPF não confere: entra sem ele; não reconheci o vínculo "PJ": entra sem ele')
  expect(l['Davi Alves']).toBe('Atualiza tem conta: efetivo'); expect(l['Marta Rios']).toContain('tem outro vínculo no cadastro: mude pela ficha')
  await page.selectOption('[data-srv-de]', uni('DAF')); expect((await linhas(page))['Lino Reis']).toBe('Entra falta órgão de origem: entra sem o vínculo')
  await page.locator('.imt-janela [data-ok]').click(); await expect(page.locator('.imt-janela')).toHaveCount(0)
  expect((await args(page, 'pessoal_importar'))[0].p_linhas).toEqual([
    { nome: 'Iracema Luz', funcao: 'Servente', unidade_id: uni('DAF'), chefia: false, cpf: '12345678909', vinculo: { tipo: 'terceirizado', desde: '2026-02-01', previsto_ate: null, posto_id: con('10/2025').postos.find(p => p.nome === 'Servente de limpeza').id, dados: {} } },
    { nome: 'João Sá', funcao: 'Motorista', unidade_id: uni('DAF'), chefia: false }, { id: pes('Davi Alves'), nome: 'Davi Alves', vinculo: { tipo: 'efetivo', desde: null, previsto_ate: null, posto_id: null, dados: { cargo: 'Analista' } } },
    { nome: 'Lino Reis', funcao: 'Vigia', unidade_id: uni('DAF'), chefia: false }])
})

test('planilha com contratos e pessoas: os contratos entram antes; setor pessoa por pessoa; posto que não achei eu pergunto', async ({ page }) => {
  await abrir(page, null, { busca: '?ver=contratos' }); await planilha(page, DUAS); const ok = page.locator('.imt-janela [data-ok]'), passo = page.locator('.srv-passo')
  await expect(passo).toHaveText('1 de 2 · Contratos'); await expect(page.locator('.srv-tab')).toContainText('Confira: custo alto para o salário: Gerente'); expect(await args(page, 'pessoal_importar_contratos')).toEqual([])
  await ok.click(); await expect(passo).toHaveText('2 de 2 · Pessoas'); const p = (await args(page, 'pessoal_importar_contratos'))[0].p; expect(p.map(c => [c.numero, c.postos.length])).toEqual([['015/2024', 2], ['77/2024', 2]])
  await expect(page.locator('.srv-resumo')).toHaveText('1 pessoa nova · 4 pessoas sem setor'); let l = await linhas(page); expect(l['Ana Exemplo']).toBe('Entra terceirizado, CPF')
  await page.selectOption('[data-srv-de]', uni('DAF')); l = await linhas(page); expect(l['Bruno Exemplo']).toBe('Entra terceirizado; o mesmo CPF está em 2 pessoas da planilha: entra sem ele'); expect(l['Eva Exemplo']).toContain('não achei o posto')
  await page.selectOption('[data-srv-po]', { label: 'Gerente' }); expect((await linhas(page))['Eva Exemplo']).toBe('Entra terceirizado')
  await page.getByLabel('Setor de Dora Exemplo').selectOption(uni('DUC')); await expect(page.getByLabel('Setor de Dora Exemplo')).toBeFocused(); await ok.click(); await expect(page.locator('.imt-janela')).toHaveCount(0)
  const g = (await args(page, 'pessoal_importar'))[0].p_linhas, d = n => g.find(x => x.nome === n)
  expect(d('Ana Exemplo')).toMatchObject({ funcao: 'Técnico em Geodesia e Cartografia', unidade_id: uni('DUC'), cpf: '12345678909', vinculo: { tipo: 'terceirizado', posto_id: 'imp0-0', dados: { municipio: 'Rio Branco' } } })
  expect(d('Dora Exemplo')).toMatchObject({ funcao: 'Supervisor e Programador de Informática', unidade_id: uni('DUC'), vinculo: { posto_id: 'imp1-0' } }); expect(d('Eva Exemplo')).toMatchObject({ unidade_id: uni('DAF'), vinculo: { posto_id: 'imp1-1' } }); expect(d('Bruno Exemplo').cpf).toBeUndefined(); expect(JSON.stringify(g)).not.toContain('Fulano')
  await planilha(page, DUAS); await expect(page.locator('.srv-passo')).toHaveText('2 de 2 · Pessoas')   // os contratos já estão lá, iguais
  expect(page.__erros).toEqual([])
})

test('planilha: o próprio modelo é lido de volta; CSV antigo e arquivo que não serve', async ({ page }) => {
  await abrir(page); await page.locator('[data-srv="planilha"]:visible').first().click()
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#srv-modelo')]); expect(d.suggestedFilename()).toBe('sigabio-modelo-pessoal.xlsx')
  await page.setInputFiles('#srv-arq', { name: 'modelo.xlsx', mimeType: 'application/octet-stream', buffer: fs.readFileSync(await d.path()) }); await expect(page.locator('.srv-passo')).toHaveText('1 de 2 · Contratos'); await expect(page.locator('.srv-tab small.imt-alerta')).toHaveCount(0); await page.locator('.imt-janela [data-ok]').click(); await expect(page.locator('.srv-tab tbody tr')).toHaveCount(3)
  const l = await linhas(page); expect(l['Exemplo da Silva']).toBe('Entra efetivo'); expect(l['Outro Exemplo']).toBe('Entra terceirizado'); expect(l['Terceiro Exemplo chefia']).toBe('Entra comissionado')
  await page.setInputFiles('#srv-arq', { name: 'antigo.csv', mimeType: 'text/csv', buffer: Buffer.from('Nome;Função;Setor\nJoão Conceição;Técnico;DAF', 'latin1') }); await expect(page.locator('.srv-tab tbody tr').first()).toContainText('João Conceição')
  for (const [name, t, frase] of [['x.csv', 'a;b\n1;2', 'Não achei os títulos Nome e Setor'], ['x.xls', 'x', 'formato antigo do Excel']]) { await page.setInputFiles('#srv-arq', { name, mimeType: 'text/csv', buffer: Buffer.from(t) }); await expect(page.locator('.imt-janela .alert')).toContainText(frase) }
  await expect(page.locator('.imt-janela [data-ok]')).toBeDisabled()
})

test('várias fotos: reconhece pelo nome e exige a autorização; sem ser Super Admin, só quem não tem conta', async ({ page }) => {
  await abrir(page); await imagens(page, 'Marta Rios.jpg', 'IMG_1.jpg', 'davi alves.jpg', 'ruim.heic')
  const f = i => page.locator(`[data-srv-foto="${i}"]`), ok = page.locator('.imt-janela [data-ok]')
  await expect(f(0).locator('p')).toHaveText('Reconheci pelo nome do arquivo'); await expect(f(1).locator('p')).toHaveText('De quem é esta foto?'); await expect(f(3).locator('p')).toContainText('Não abriu')
  await expect(ok).toHaveText('Enviar 2 fotos'); await expect(ok).toBeDisabled(); await page.check('#srv-f-ok'); await ok.click(); await expect(page.locator('.imt-janela')).toHaveCount(0)
  expect((await args(page, 'storage.upload')).map(u => u.balde + '/' + u.caminho.split('/')[0]).sort()).toEqual(['avatares/' + pes('Davi Alves'), 'avatares/' + pes('Davi Alves'), 'servidores/' + pes('Marta Rios'), 'servidores/' + pes('Marta Rios')])
  expect((await args(page, 'servidor_foto'))[0]).toMatchObject({ p_id: pes('Marta Rios'), p_autorizou: true })
  await P.abrir(page, { visao: 'digep' }); await imagens(page, 'davi alves.jpg'); await expect(f(0).locator('p')).toHaveText('De quem é esta foto?')
})

// ── Organograma, Meus dados e o endereço antigo ─────────────────────
test('organograma: o detalhe só é pedido por quem pode, ao abrir a pessoa, e nunca vem na carga nem no PDF', async ({ page }) => {
  const perms = nivel => ({ fontes: { minhas_permissoes: 'perms' }, rpc: new Function('T', `return Object.assign((${O.rpc})(T), (${P.rpc})(T))`) }), tab = (v, nivel) => ({ org: [O.dados({ adm: false })], v: [{ quadro: { pessoas: [{ id: 'p2' }] }, fichas: { p2: { ...P.DADOS.admin.fichas[pes('Marta Rios')], id: 'p2' } } }], perms: [{ chave: 'pessoal', nivel }, { chave: 'organograma', nivel: 'visualizar' }] })
  const abrirPessoa = async () => { await page.goto(`${P.BASE}/pages/organograma.html?ver=pessoas`); await page.locator('[data-org-pessoa="p2"]').first().click(); await expect(page.locator('.org-ficha')).toBeVisible() }
  await P.abrir2(page, 'organograma', { ...perms(), perfil: 'gestor', tab: tab('v', 'visualizar') }); await abrirPessoa()
  await expect(page.locator('.pes-fechado')).toContainText('Limpa Tudo Ltda.'); await expect(page.locator('.pes-fechado')).toContainText('só Super Admin, secretário, diretores'); expect((await args(page, 'pessoal_ficha')).length).toBe(1)
})
test('organograma: quem não pode não vê nem pede nada', async ({ page }) => {
  await P.abrir2(page, 'organograma', { perfil: 'tecnico', fontes: { minhas_permissoes: 'perms' }, rpc: new Function('T', `return Object.assign((${O.rpc})(T), (${P.rpc})(T))`), busca: '?ver=pessoas', tab: { org: [O.dados()], v: [{ quadro: { pessoas: [] }, fichas: {} }], perms: [{ chave: 'pessoal', nivel: 'sem_acesso' }, { chave: 'organograma', nivel: 'visualizar' }] } })
  await page.locator('[data-org-pessoa="p2"]').first().click(); await expect(page.locator('.org-ficha')).toBeVisible(); await expect(page.locator('.pes-fechado')).toBeHidden()
  expect(await args(page, 'pessoal_ficha')).toEqual([]); await expect(page.locator('#sidebar a[href*="quadro-pessoal"]')).toHaveCount(0); await expect(page.locator('a[href*="quadro-pessoal"]')).toHaveCount(0)
  expect(fs.readFileSync(path.join(__dirname, '../js/organograma-pdf.js'), 'utf8')).not.toMatch(/pessoal_|pes[A-Z]/)
})
test('Meus dados: a própria ficha, sem botão de mudar e sem o custo; quem não está no quadro não vê nada', async ({ page }) => {
  const abre = minha => P.abrir2(page, 'meus-dados', { rpc: P.rpc, fontes: { minhas_permissoes: 'perms' }, perfil: 'tecnico', tab: { ...P.tab('diretora'), minha } })
  await abre([P.DADOS.minha]); await expect(page.locator('#md-pessoal')).toContainText('Comissionado'); await expect(page.locator('#md-pessoal')).toContainText('Função gratificada'); await expect(page.locator('#md-pessoal [data-imt-acao]')).toHaveCount(0); await expect(page.locator('#md-pessoal')).not.toContainText('Custo')
  await abre([]); await expect(page.locator('#lgpd-md-root')).toContainText('solicitação'); await expect(page.locator('#md-pessoal')).toBeHidden()
})
test('o endereço antigo da aba leva para cá', async ({ page }) => {
  await Promise.all([page.waitForRequest(/quadro-pessoal\.html\?item=x1/), require('./fixtures/cadastros.js').estrutura(page, { busca: '?ver=servidores&item=x1' })])
})

// ── Relatórios ──────────────────────────────────────────────────────
const kpis = page => page.locator('.prl .kpi-card').evaluateAll(l => l.map(e => e.innerText.replace(/\s+/g, ' ').trim()))
const celula = (page, linha, col) => page.locator('.prl-tab tbody tr', { hasText: linha }).first().locator(`td[data-r="${col}"]`).innerText()
const relatorio = async (page, op = {}) => { await P.abrir(page, { ...op, busca: '?ver=relatorio' + (op.busca || '') }); await page.locator('.prl .re-kpis').waitFor() }
const baixar = async (page, formato) => { await page.locator('[data-prl="baixar"]').click(); await page.check(`[name="prl-formato"][value="${formato}"]`); const [b] = await Promise.all([page.waitForEvent('download'), page.locator('.imt-janela [data-ok]').click()]); return [b.suggestedFilename(), fs.readFileSync(await b.path())] }

test('regras dos relatórios: a soma dos setores fecha, o setor leva o que está abaixo, e o que vence sai em ordem', async ({ page }) => {
  await relatorio(page)
  const r = await page.evaluate(() => {
    const S = [['r', null, 'SEC'], ['a', 'r', 'DAF'], ['b', 'r', 'DIMA'], ['b1', 'b', 'DEUC'], ['b2', 'b1', 'DUC']].map(([id, pai_id, sigla]) => ({ id, pai_id, sigla, nome: 'Setor ' + sigla })), q = { setores: S, meus: [], tipos: [{ codigo: 'efetivo', nome: 'Efetivo' }, { codigo: 'terceirizado', nome: 'Terceirizado' }, { codigo: 'cedido', nome: 'Cedido' }] }
    const p = (id, setor, tipo, x) => ({ id, setor, tipo, prazo: null, contrato: null, custo: null, em_dia: true, ...x }), R = { hoje: '2026-12-16', tudo: true, pessoas: [p(1, 'r', 'efetivo'), p(2, 'b', 'efetivo'), p(3, 'b2', 'terceirizado', { contrato: 'c1', custo: 4000 }), p(4, 'a', 'terceirizado', { contrato: 'c1', custo: 4100.5 }), p(5, 'a', 'terceirizado', { contrato: 'c2' }), p(6, 'b1', 'cedido', { prazo: '2027-04-15' }), p(7, 'a', 'cedido', { prazo: '2027-04-16' }), p(8, null, null, { em_dia: false })],
      contratos: [{ id: 'c1', numero: '1', empresa: 'A', fim: '2026-12-15', vagas: 3, valor_mensal: 12000, custo_previsto: 12100.5 }, { id: 'c2', numero: '2', empresa: 'B', fim: '2026-12-17', vagas: 1, valor_mensal: 10, custo_previsto: 10.01 }, { id: 'c3', numero: '3', empresa: 'C', fim: '2026-12-01', vagas: 1, valor_mensal: null, custo_previsto: null }] }
    const partes = (f, m) => prlContas(R, f, { ...q, meus: m || [] }).partes.map(x => x.sigla + ':' + x.gente.length).join(' '), c = prlContas(R, { setor: '', tipo: '' }, q), v = f => prlContas(R, f, q).vence
    return { raiz: partes({}), dima: partes({ setor: 'b' }), deuc: partes({ setor: 'b1' }), duc: partes({ setor: 'b2' }), soma: c.partes.reduce((t, x) => t + x.gente.length, 0), custo: c.custo, dif: c.contratos.map(x => x.diferenca), livres: c.contratos.map(x => x.livres),
      vence: c.vence.perto.map(x => (x.contrato ? 'c' + x.contrato.numero : 'p' + x.pessoa.id) + prlQuando(x.dias)), depois: c.vence.depois.pessoa.id, noSetor: v({ setor: 'b' }).perto.map(x => x.contrato ? 'c' + x.contrato.numero + ':' + x.n : 'p' + x.pessoa.id), cedidos: v({ tipo: 'cedido' }).perto.length,
      diretor: (() => { const d = { ...R, tudo: false, pessoas: R.pessoas.filter(p => ['b', 'b1', 'b2'].includes(p.setor)) }; return prlContas(d, {}, { ...q, meus: ['b', 'b1', 'b2'] }).partes.map(x => x.sigla + ':' + x.gente.length).join(' ') })() }
  })
  expect(r).toEqual({ raiz: 'SEC:1 DAF:3 DIMA:3 Sem setor:1', dima: 'DIMA:1 DEUC:2', deuc: 'DEUC:1 DUC:1', duc: 'DUC:1', soma: 8, custo: { total: 8100.5, sem: 1 }, dif: [100.5, null, null], livres: [1, 0, 1],
    vence: ['c1Venceu ontem', 'c2Vence amanhã', 'p6Faltam 120 dias'], depois: 7, noSetor: ['c1:1', 'p6'], cedidos: 1, diretor: 'DIMA:1 DEUC:2' })
})

test('a janela de 120 dias da tela é a mesma do aviso do contrato', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/484_contratos.sql'), 'utf8')   // o aviso do contrato sai por ct_rotina
  expect(sql).toContain(`_ct_marca(d, ARRAY[30, 60, ${require('../js/pessoal-relatorio.js').PRL_JANELA}])`)
})

test('relatório: o número de cada linha é o total depois do clique, e a trilha volta', async ({ page }) => {
  await relatorio(page)
  expect(await kpis(page)).toEqual(['18 pessoas', '2 de 18 com a ficha completa o que falta está na aba Pessoas', 'R$ 8.410 por mês com terceirizados 2 pessoas', '2 vencidos ou a vencer em 120 dias 2 já venceram'])
  for (const t of ['efetivo', 'terceirizado', 'nenhum']) { const b = page.locator('#prl-t-' + t), n = await b.locator('b').innerText(); await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true'); await expect(b).toBeFocused(); expect((await kpis(page))[0]).toMatch(new RegExp(`^${n} pessoas?`)); await b.click() }
  const n = await celula(page, 'DIMA', 'Pessoas'); await page.getByRole('button', { name: 'DIMA', exact: true }).click()
  expect((await kpis(page))[0]).toBe(`${n} pessoas`); expect(page.url()).toContain('setor=DIMA'); await expect(page.locator('.prl-trilha')).toContainText('Toda a Secretaria')
  expect((await page.locator('.prl-tab').first().locator('td[data-r="Pessoas"]').allInnerTexts()).reduce((a, b) => a + +b, 0)).toBe(+n)
  await page.locator('.prl-trilha').getByRole('button', { name: 'Toda a Secretaria' }).click(); expect((await kpis(page))[0]).toBe('18 pessoas')
  expect(page.__erros).toEqual([])
})

test('relatório: contrato e pessoa levam à ficha; o endereço abre no mesmo filtro e se limpa ao sair', async ({ page }) => {
  await relatorio(page, { busca: '&setor=DAF&vinculo=terceirizado' }); expect((await kpis(page))[0]).toBe('2 pessoas Terceirizado'); await expect(page.locator('.prl-tab thead').nth(1)).not.toContainText('Vagas')
  await page.selectOption('#prl-f-setor', ''); await expect(page.locator('.prl-tab thead').nth(1)).toContainText('Vagas'); expect(await celula(page, '10/2025', 'Livres')).toBe('3')
  await page.locator('.prl-gente summary').click(); await expect(page.locator('.prl-gente li')).toHaveCount(2); await page.locator('.prl-gente').getByText('Marta Rios').click()
  await expect(ficha(page)).toContainText('Limpa Tudo Ltda.'); expect(page.url()).not.toMatch(/vinculo|setor=/)
  await page.locator('[data-modo="relatorio"]').click(); await page.locator('.prl-vence').getByRole('button', { name: 'Contrato 4/2024' }).click(); await expect(page.locator('#pec-ficha')).toContainText('Asseio Bom')
  expect((await P.pedidos(page, 'pessoal_relatorio')).length).toBe(1)
})

test('relatório da diretora: só a diretoria dela, sem contratos nem quem baixou; falha é dita', async ({ page }) => {
  await relatorio(page, { visao: 'diretora' })
  expect((await kpis(page))[0]).toBe('9 pessoas'); await expect(page.locator('#prl-f-setor')).toContainText('Toda a diretoria'); await expect(page.locator('#prl-f-setor')).not.toContainText('DAF')
  await expect(page.locator('#prl-corpo')).not.toContainText(/Valor mensal|Quem baixou/); await expect(page.locator('.prl-tab').first()).toContainText('direto no setor')
  await P.abrir(page, { visao: 'diretora', busca: '?ver=relatorio', erros: { pessoal_relatorio: 'pessoal: Tempo esgotado.' } }); await expect(page.locator('#prl-corpo')).toContainText('O relatório não carregou'); await expect(page.locator('#prl-corpo')).not.toContainText('0 pessoas')
})

test('arquivos: o PDF sai sem nome de ninguém; a planilha leva a relação, sem CPF nem salário, e o pedido diz o filtro', async ({ page }) => {
  await relatorio(page, { busca: '&setor=DAF' })
  const [nome, pdf] = await baixar(page, 'pdf'); expect(nome).toBe('sigabio-quadro-de-pessoal-2026-12-16.pdf')
  if (process.env.PDF_SAIDA) fs.writeFileSync(process.env.PDF_SAIDA, pdf)
  const { PDFParse } = require('pdf-parse'), leitor = new PDFParse({ data: pdf }), t = (await leitor.getText()).text.replace(/\s+/g, ' '); await leitor.destroy()
  for (const x of ['Quadro de pessoal', 'com tudo abaixo dele', 'POR VÍNCULO', 'POR SETOR', '10/2025 · Limpa Tudo Ltda.', 'O QUE VENCE', 'Contrato 4/2024, Asseio Bom 1 31/10/2026 Venceu há 46 dias']) expect(t).toContain(x)
  for (const p of quadro.pessoas) expect(t).not.toContain(p.nome); expect(t).not.toContain('Qualidade da Água')
  const [, xlsx] = await baixar(page, 'xlsx'), abas = await page.evaluate(async b64 => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); return Object.fromEntries(wb.worksheets.map(w => [w.name, w.getSheetValues().slice(1).map(l => l.slice(1))])) }, xlsx.toString('base64'))
  expect(Object.keys(abas)).toEqual(['Resumo', 'Pessoas', 'Por vínculo', 'Por setor', 'Contratos', 'O que vence'])
  const tudo = JSON.stringify(abas); expect(abas.Contratos.length).toBe(3); expect(tudo).toContain('Marta Rios'); expect(tudo).not.toMatch(/\*\*\*|1650|1\.650/)
  expect(await args(page, 'pessoal_exportar')).toEqual([{ p_formato: 'pdf', p_setor: uni('DAF'), p_tipo: null }, { p_formato: 'xlsx', p_setor: uni('DAF'), p_tipo: null }])
  expect(page.__erros).toEqual([])
})

// ── Aparência ───────────────────────────────────────────────────────
const JANELAS = { planilha: page => planilha(page, 'Nome;Setor;Vínculo\nMaria da Silva;DAF;Efetivo\nPedro Reis;Compras;PJ'), 'planilha de contratos': page => planilha(page, DUAS), fotos: page => imagens(page, 'Marta Rios.jpg', 'a.heic'), 'tabela da lei': page => page.locator('[data-srv="tabela"]:visible').first().click(), 'quem cuida': page => page.locator('[data-srv="cuida"]:visible').first().click() }
for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) {
  const i = n => '?item=' + pes(n), c = n => '?ver=contratos&item=' + con(n).id
  test(`aparência das fichas — ${largura}px ${tema}`, ({ page }) => aparencia(page, { q: P.abrir }, [['q', ''], ['q', i('Marta Rios')], ['q', i('Diana Prado')], ['q', i('Rosa Pio')], ['q', i('Tiago Melo')], ['q', c('10/2025')]], { tema, largura }))
  test(`aparência dos relatórios — ${largura}px ${tema}`, ({ page }) => aparencia(page, { q: P.abrir }, [['q', '?ver=relatorio'], ['q', '?ver=relatorio&setor=DIMA'], ['q', '?ver=relatorio&vinculo=terceirizado']], { tema, largura }))
  test(`aparência dos formulários — ${largura}px ${tema}`, ({ page }) => aparencia(page, { q: P.abrir }, [['q', i('Marta Rios'), 'corrigir'], ['q', i('Carlos Lima'), 'chefia'], ['q', i('Rosa Pio'), 'comissao'], ['q', i('Rosa Pio'), 'grat-editar'], ['q', '', 'novo'], ['q', c('10/2025'), 'valor'], ['q', c('4/2024'), 'trocar']], { tema, largura }))
  test(`aparência das janelas — ${largura}px ${tema}`, async ({ page }) => {
    for (const [caso, faz] of Object.entries(JANELAS)) {
      await P.abrir(page, { tema, largura, altura: 844 }); await page.locator('#pesl-grupos .imt-linha').first().waitFor(); await faz(page); await page.locator('.srv-tab, [data-srv-foto="1"], #pes-cuida').first().waitFor(); await page.waitForTimeout(250)
      expect.soft(await textosRuins(page, '.imt-ov *:not(.avatar-foto):not(:disabled, :disabled *)'), caso).toEqual([]); expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${caso} rola de lado`).toBeLessThanOrEqual(0)
    }
  })
}
