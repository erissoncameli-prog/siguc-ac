// ── Primeiros cadastros: o roteiro que pergunta o que falta e some quando está feito ──
// Executar: npx playwright test tests/roteiro.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL com um banco falso que guarda o que a tela grava (tests/fixtures/roteiro.js). A regra de verdade, no banco, é testada em
// supabase/tests/roteiro/local/rodar.sh.
//
// O QUE ESTE TESTE TRAVA
// 1. Os passos do banco (_rot_catalogo), os textos (ROT_PASSOS) e o que a tela sabe fazer (ROT_FAZER) são a mesma lista.
// 2. Feito é o que o banco diz: gravou e o passo terminou, some e abre o próximo; não terminou, continua com o que falta.
// 3. O roteiro grava com os campos e a função da tela de origem (nada de formulário próprio), e nunca um cadastro pela metade.
// 4. Cada pessoa vê só o que é dela; quem não tem nada não vê item no menu, aviso nem faixa, e não pergunta ao banco a cada página.
// 5. A pergunta de um grupo pode esperar a de outro: quem não vê a primeira não fica esperando para sempre.
// 6. Deixar para depois, não se aplica, passar adiante e perguntar de novo.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { roteiro, dados, ID, EU } = require('./fixtures/roteiro.js')
const { pedidos } = require('./fixtures/banco-falso.js')
const { contratos } = require('./fixtures/contratos.js')
const textosRuins = require('./fixtures/contraste.js')
const { ROT_PASSOS, ROT_GRUPO, rotNome, rotGrupos, rotProximo, rotNota, rotFrase } = require('../js/roteiro.js')

const feitos = (...l) => l.map(passo => ({ passo, como: 'dado', em: '2026-12-10T12:00:00Z' }))
const SUPER = ['setor', 'chefia-transporte', 'chefia-ti', 'gestor-patrimonio', 'chefias', 'servidores']
const TRANSPORTE = { eu: [{ super: false, quem: ['frota'] }], feitos: feitos(...SUPER) }
const COMPLETO = dados().usuarios.map(u => ({ ...u, foto_url: 'x', telefone: '1' }))   // foto e telefone já informados
const passo = (page, k) => page.locator(`.rot-item[data-p="${k}"]`), tit = page => page.locator('#rot-tit'), aviso = page => page.locator('.rot-ult'), acao = (page, a) => page.locator(`#rot-passo [data-rot="${a}"]`)
const campo = (page, k) => page.locator(`#ro-${k}`), avisou = page => page.locator('body > div[style*="z-index:9999"], body > div[style*="z-index: 9999"]').last(), noMenu = page => page.locator('#sidebar .nav-item[href$="/primeiros-cadastros.html"]')
const abre = async (page, k, espera) => { await passo(page, k).click(); await page.locator(espera).first().waitFor() }
const semErro = page => expect(page.__erros).toEqual([])

test.describe('Regras', () => {
  test('banco, textos e tela têm os mesmos passos, na mesma ordem', () => {
    // A 480 tem o catálogo inteiro; as seguintes trocam o trecho da função (lá a aspa pode vir dobrada): de cada passo, vale a última linha escrita
    const dir = path.join(__dirname, '../supabase/migrations'), sql = fs.readdirSync(dir).filter(f => parseInt(f) >= 480).sort().map(f => fs.readFileSync(path.join(dir, f), 'utf8')).map((t, i) => i ? t.replace(/''/g, "'") : t).join('\n')
    const l = [...new Map([...sql.matchAll(/\('([a-z-]+)', (\d+), '([a-z-]+)', (true|false), (NULL|'[a-z-]+')\)/g)].map(m => [m[1], { passo: m[1], ordem: +m[2], quem: m[3], depende: m[5].replace(/'/g, '') }])).values()].sort((a, b) => a.ordem - b.ordem)
    expect(l.map(p => p.passo)).toEqual(Object.keys(ROT_PASSOS)); expect(l.map(p => p.ordem)).toEqual([...l.map(p => p.ordem)].sort((a, b) => a - b))
    for (const p of l) { expect(ROT_GRUPO[p.quem], p.passo).toBeTruthy(); if (p.quem !== 'todos') expect(sql, p.passo).toContain(`WHEN '${p.passo}' THEN`); if (p.depende !== 'NULL') expect(l.findIndex(x => x.passo === p.depende)).toBeLessThan(l.indexOf(p)) }
    expect(l.find(p => p.passo === 'servidores').quem).toBe('pessoal')
    const tela = fs.readFileSync(path.join(__dirname, '../js/roteiro-tela.js'), 'utf8'), fazer = tela.slice(tela.indexOf('const ROT_FAZER'), tela.indexOf('// ── Página'))
    const setores = fs.readFileSync(path.join(__dirname, '../js/roteiro-setores.js'), 'utf8'), nomes = t => [...t.matchAll(/^  '?([a-z-]+)'?: (?:\{|_rotChefia|_rotUnidade|_rotContratos)/gm)].map(m => m[1])
    expect([...nomes(fazer), ...nomes(setores.slice(setores.indexOf('Object.assign(ROT_FAZER')))]).toEqual(Object.keys(ROT_PASSOS))
  })
  const p = (passo, x = {}) => ({ passo, quem: 'super', trava: false, feito: false, espera: null, adiado: null, meu: true, lembrar: true, gente: [], falta: 1, ...x })
  test('o próximo: o que trava, depois o que lembra, por fim o adiado; nunca o que espera nem o de outra pessoa', () => {
    const l = [p('chefias'), p('fonte', { trava: true }), p('contrato', { espera: 'fonte', lembrar: false })]
    expect(rotProximo(l).passo).toBe('fonte'); expect(rotProximo(l.slice(0, 1)).passo).toBe('chefias'); expect(rotProximo([p('chefias', { adiado: '2026-12-23', lembrar: false })]).passo).toBe('chefias')
    expect(rotProximo([l[2], p('veiculo', { meu: false, lembrar: false })])).toBe(null)
  })
  test('grupos, notas e frase do aviso', () => {
    const l = [p('setor', { trava: true, falta: 4 }), p('chefias', { falta: 1 }), p('fonte', { meu: false, gente: [{ nome: 'Ana' }] }), p('servidores', { feito: true })]
    expect(rotGrupos(l).map(([t, x]) => [t, x.length])).toEqual([['Para começar', 1], ['Pode esperar', 1], ['Com quem cuida do setor', 1]]); expect(l.map(rotNome)).toEqual(['Setor de 4 pessoas', 'Chefia de 1 setor', 'Fonte de recurso', 'Servidores sem conta'])
    expect(rotNota(l[2])).toBe('com Ana'); expect(rotNota(p('contrato', { espera: 'fonte' }))).toBe('depois de fonte de recurso'); expect(rotNota(p('chefias', { adiado: '2026-12-23' }), d => d)).toBe('para depois, até 2026-12-23')
    expect(rotFrase({ n: 0, proximo: null })).toBe(null); expect(rotFrase({ n: 1, feitos: 1, total: 2, proximo: { passo: 'setor', falta: 2 } })).toEqual({ titulo: 'Falta 1 cadastro seu', texto: '1 de 2 já feito. O próximo: setor de 2 pessoas.', botao: 'Continuar' })
  })
})

test.describe('Tela', () => {
  test('abre no primeiro; várias linhas de uma vez, salvando só as preenchidas', async ({ page }) => {
    await roteiro(page); await expect(tit(page)).toHaveText('Em que setor trabalha cada pessoa?'); await expect(page.locator('.rot-l b')).toHaveText(['Ana Lima', 'Bruno Reis'])   // brigadista e quem já tem setor ficam de fora
    await expect(page.locator('.rot-frase')).toHaveText('1 de 41 feitos, contando os de todos os setores'); await expect(noMenu(page).locator('.nav-n')).toHaveText('40')
    await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Preencha pelo menos uma linha'); expect(await pedidos(page, 'usuario_lotacoes.insert')).toEqual([])
    await page.getByLabel('Setor de Ana Lima').selectOption(ID(100)); await acao(page, 'salvar').click()
    await expect(aviso(page)).toHaveText('Salvo. Ainda falta: setor de 1 pessoa.'); await expect(page.locator('.rot-l b')).toHaveText(['Bruno Reis']); await expect(passo(page, 'setor')).toHaveAttribute('aria-current', 'true')
    expect((await pedidos(page, 'usuario_lotacoes.insert'))[0].args).toEqual({ usuario_id: ID(2), unidade_org_id: ID(100), principal: true, data_inicio: '2026-12-16', criado_por: EU })
    await page.getByLabel('Setor de Bruno Reis').selectOption(ID(101)); await acao(page, 'salvar').click()
    await expect(aviso(page)).toHaveText('Setor de cada pessoa: feito. O Sigabio não pergunta mais.'); await expect(tit(page)).toHaveText('Quem chefia o setor de transporte?'); await expect(tit(page)).toBeFocused(); await expect(passo(page, 'setor')).toHaveCount(0)
    await expect(page.locator('.rot-frase b')).toHaveText('2 de 41'); await expect(noMenu(page).locator('.nav-n')).toHaveText('39'); semErro(page)
  })
  test('linha recusada pelo banco fica na tela com o motivo; as outras não se perdem', async ({ page }) => {
    await roteiro(page, { falha: { 'usuario_lotacoes.insert': 'duplicate key value' } }); await page.getByLabel('Setor de Ana Lima').selectOption(ID(100)); await acao(page, 'salvar').click()
    await expect(page.locator('.rot-l-erro').first()).toHaveText(/Não foi salvo: esta pessoa já trabalha neste setor/); await expect(page.getByLabel('Setor de Ana Lima')).toHaveValue(ID(100)); await expect(passo(page, 'setor')).toHaveAttribute('aria-current', 'true')
    // só uma recusada: a que entrou sai da tela, e o segundo clique não a grava de novo
    await page.evaluate(() => { window.__FALHA = {}; const de = estLotarGravar; let n = 0; window.estLotarGravar = (id, v) => n++ ? de(id, v) : Promise.resolve({ error: { message: 'recusada' } }) })
    await page.getByLabel('Setor de Bruno Reis').selectOption(ID(100)); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('1 linha salva e 1 recusada'); await expect(page.locator('.rot-l b')).toHaveText(['Ana Lima'])
    await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('feito'); expect((await page.evaluate(() => window.__TAB.lotacoes)).filter(l => l.usuario_id === ID(3))).toHaveLength(1)
  })
  test('chefia: grava no cargo do setor dono; conta que só consulta é avisada e o passo não termina', async ({ page }) => {
    await roteiro(page); await abre(page, 'chefia-transporte', '#ro-usuario_id'); await expect(page.locator('#rot-passo')).toContainText('Setorial de Transporte e Logística (SETLOG)'); await expect(campo(page, 'usuario_id').locator('option', { hasText: 'Carla Consulta (a conta só consulta)' })).toHaveCount(1)
    await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Falta preencher: Quem chefia')
    await campo(page, 'usuario_id').selectOption(ID(4)); await campo(page, 'data_inicio').fill('2026-12-01'); await acao(page, 'salvar').click()
    await expect(page.locator('#rot-passo')).toContainText('Carla Consulta já está na chefia, mas a conta só consulta'); await expect(page.locator('#rot-passo a.btn-primary')).toHaveAttribute('href', `usuarios.html?item=${ID(4)}&roteiro=1`)
    expect((await pedidos(page, 'cargo_ocupacoes.insert'))[0].args).toEqual({ cargo_id: ID(300), usuario_id: ID(4), data_inicio: '2026-12-01' }); await expect(page.locator('.rot-frase b')).toHaveText('1 de 41'); semErro(page)
  })
  test('sem conta: cria ali mesmo, com os campos de Usuários, e a pessoa nova já vem escolhida', async ({ page }) => {
    await roteiro(page); await page.route('**/functions/v1/admin-criar-usuario', async r => { await page.evaluate(id => window.__TAB.usuarios.push({ id, nome_completo: 'Nova Pessoa', email: 'n@exemplo.invalid', perfil: 'tecnico', ativo: true }), ID(9)); r.fulfill({ json: { id: ID(9) }, headers: { 'access-control-allow-origin': '*' } }) })
    await abre(page, 'chefia-ti', '#ro-usuario_id'); await acao(page, 'conta').click(); await page.locator('#us-nome_completo').fill('Nova Pessoa'); await page.locator('#us-email').fill('n@exemplo.invalid'); await page.locator('#us-perfil').selectOption('tecnico'); await page.locator('#us-senha').fill('provisoria1')
    await page.locator('.imt-janela [data-ok]').click(); await expect(page.locator('.imt-janela')).toHaveCount(0); await expect(campo(page, 'usuario_id')).toHaveValue(ID(9)); semErro(page)
  })
  test('patrimônio: credencia para editar, por 180 dias, com o motivo já escrito', async ({ page }) => {
    await roteiro(page); await abre(page, 'gestor-patrimonio', '#ro-usuario_id'); await campo(page, 'usuario_id').selectOption(ID(2)); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('Quem cuida do patrimônio: feito')
    expect((await pedidos(page, 'credenciamentos.insert'))[0].args).toMatchObject({ usuario_id: ID(2), modulo_id: ID(400), nivel: 'editar', data_fim: '2027-06-14', concedido_por: EU, justificativa: 'Cuida do patrimônio da Secretaria: cadastra, entrega e recebe os bens.' })
  })
  test('Frota: o contrato espera a fonte e abre sozinho depois dela', async ({ page }) => {
    await roteiro(page, { x: TRANSPORTE, perfil: 'gestor' }); await expect(tit(page)).toHaveText('De onde sai o dinheiro do combustível?'); await expect(passo(page, 'contrato')).toBeDisabled(); await expect(passo(page, 'contrato')).toContainText('depois de fonte de recurso')
    await campo(page, 'codigo').fill('FR-1'); await campo(page, 'descricao').fill('Fundo de teste'); await acao(page, 'salvar').click(); await expect(tit(page)).toHaveText('Qual é o contrato de combustível?')
    await campo(page, 'numero').fill('012/2026'); await campo(page, 'fornecedor').fill('Posto de Teste'); await campo(page, 'fonte_recurso_id').selectOption({ index: 1 }); await campo(page, 'vigencia_inicio').fill('2026-12-01'); await campo(page, 'vigencia_fim').fill('2026-11-01'); await acao(page, 'salvar').click()
    await expect(avisou(page)).toContainText('vem antes do início'); expect(await pedidos(page, 'frota_contratos_combustivel.insert')).toEqual([])
    // o contrato costuma já estar em uso: o gasto de antes é perguntado aqui, à vista, e não pode passar do valor
    await campo(page, 'vigencia_fim').fill('2027-11-30'); await expect(campo(page, 'usado_antes')).toBeVisible(); await campo(page, 'valor_global').fill('1000'); await campo(page, 'usado_antes').fill('1200'); await acao(page, 'salvar').click()
    await expect(avisou(page)).toContainText('Passa do valor do contrato'); expect(await pedidos(page, 'frota_contratos_combustivel.insert')).toEqual([])
    await campo(page, 'usado_antes').fill('200'); await acao(page, 'salvar').click(); await expect(tit(page)).toHaveText('Qual é o primeiro veículo?')
    expect((await pedidos(page, 'frota_contratos_combustivel.insert'))[0].args).toMatchObject({ numero: '012/2026', fonte_recurso_id: 'novo1', vigencia_fim: '2027-11-30', valor_global: 1000, usado_antes: 200 }); semErro(page)
  })
  test('veículos: "Salvar e cadastrar outro" continua na pergunta; o licenciamento aparece depois, um por linha', async ({ page }) => {
    await roteiro(page, { x: TRANSPORTE, perfil: 'gestor' }); await abre(page, 'veiculo', '#ro-placa'); await campo(page, 'placa').fill('abc1d23'); await campo(page, 'modelo').fill('Hilux'); await acao(page, 'salvar-outro').click(); await expect(avisou(page)).toContainText('Falta preencher: Hodômetro'); await campo(page, 'hodometro_km').fill('0'); await page.locator('.rot-mais summary').click(); await campo(page, 'ano_modelo').fill('1800'); await page.locator('.rot-mais summary').click()
    await acao(page, 'salvar-outro').click(); await expect(avisou(page)).toContainText('Confira o ano'); await expect(page.locator('.rot-mais')).toHaveAttribute('open', ''); await campo(page, 'ano_modelo').fill('2024'); await acao(page, 'salvar-outro').click()
    await expect(tit(page)).toHaveText('Quer cadastrar outro?'); await expect(campo(page, 'placa')).toHaveValue(''); expect((await pedidos(page, 'frota_veiculos.insert'))[0].args).toMatchObject({ placa: 'ABC1D23', modelo: 'Hilux', ano_modelo: 2024, status: 'disponivel', medidor: 'hodometro', hodometro_km: 0 })
    await campo(page, 'placa').fill('ABC-1D23'); await campo(page, 'modelo').fill('Outro'); await campo(page, 'hodometro_km').fill('10'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Já existe um veículo com essa placa')
    await campo(page, 'placa').fill('BAR001'); await campo(page, 'tipo').selectOption('embarcacao'); await expect(campo(page, 'horimetro_horas')).toBeVisible(); await expect(campo(page, 'hodometro_km')).toBeHidden(); await campo(page, 'horimetro_horas').fill('12.5'); await acao(page, 'salvar').click(); await expect(tit(page)).not.toHaveText('Quer cadastrar outro?')
    await abre(page, 'licenciamento', '.rot-l'); await expect(page.locator('.rot-l')).toHaveCount(2); await page.getByLabel('Vencimento do licenciamento, ABC1D23').fill('2027-08-31'); await acao(page, 'salvar').click(); await expect(page.locator('.rot-l')).toHaveCount(1)
    expect((await pedidos(page, 'frota_veiculo_documentos.insert'))[0].args).toEqual({ data_vencimento: '2027-08-31', veiculo_id: 'novo1', tipo: 'crlv' }); semErro(page)
  })
  test('motorista: cria o acesso junto e mostra a senha provisória uma vez', async ({ page }) => {
    await roteiro(page, { x: TRANSPORTE, perfil: 'gestor' }); await page.route('**/functions/v1/gerar-login-motorista', r => r.fulfill({ json: { nome: 'Zeca', login: '00000000191', login_por_cpf: true, senha_temp: 'prov-123' }, headers: { 'access-control-allow-origin': '*' } }))
    await abre(page, 'motorista', '#ro-nome'); await campo(page, 'nome').fill('Zeca'); await campo(page, 'cpf').fill('000.000.001-91'); await acao(page, 'salvar').click(); await expect(page.locator('.imt-janela')).toContainText('prov-123'); await expect(page.locator('.rot-item[data-p="motorista"]')).toHaveCount(0)
  })
  test('patrimônio e TI: compras levam à nota, projetos vão inteiros, só a categoria marcada, horário conferido ou corrigido', async ({ page }) => {
    await roteiro(page, { x: { feitos: feitos(...SUPER) } }); await abre(page, 'compras', '.cad-itens'); await expect(page.locator('#rot-passo .cad-itens li')).toHaveCount(2); await expect(page.getByRole('link', { name: 'Cadastrar: Cadeira giratória' })).toHaveAttribute('href', 'patrimonio.html?roteiro=1&cadastrar=fundo-amazonia%3A1.13')
    await abre(page, 'donos', '.rot-l'); await page.locator('.rot-l').first().locator('select').selectOption('sema'); await page.locator('.rot-l').first().locator('input').fill('BNDES 1'); await acao(page, 'salvar').click(); await expect(page.locator('.rot-l')).toHaveCount(1)
    expect((await pedidos(page, 'pat_projeto_salvar'))[0].args).toMatchObject({ p_codigo: 'fundo-amazonia', p: { nome: 'Fundo Amazônia', financiador: 'Banco Exemplo', frase_etiqueta: 'Comprado com recursos do projeto', ativo: true, titularidade: 'sema', contrato: 'BNDES 1' } })
    await abre(page, 'vida-util', '[data-rot-todas]'); await page.locator('.rot-l').nth(1).getByLabel('A contabilidade confirmou').check(); await acao(page, 'salvar').click(); await expect(page.locator('.rot-l b')).toHaveText(['Computadores e informática'])
    expect(await pedidos(page, 'pat_categoria_salvar')).toEqual([{ fn: 'pat_categoria_salvar', args: { p_codigo: 'moveis', p_vida: 120, p_residual: 10, p_conferida: true } }])
    await abre(page, 'expediente', '#rot-valor'); await expect(page.locator('#rot-valor')).toHaveText('Segunda a sexta, das 8h às 12h e das 14h às 18h'); await acao(page, 'corrigir').click(); await campo(page, 'tarde_fim').fill('17:30'); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('Horário de atendimento da TI: feito')
    expect((await pedidos(page, 'chamado_expediente_salvar'))[0].args).toEqual({ p: { manha_ini: '08:00', manha_fim: '12:00', tarde_ini: '14:00', tarde_fim: '17:30' } }); semErro(page)
  })
  test('todo passo abre sem erro, com o botão que resolve', async ({ page }) => {
    const JA = ['fonte', 'veiculo', 'temporada', 'contratos-brigada', 'contratos-monitor', 'questionario', 'campanha-socio', 'cuida-contratos']
    await roteiro(page, { x: { leituras: 1, feitos: feitos(...JA), fontes: [{ id: 'f1', codigo: 'F', descricao: 'Fonte', tipo: 'orcamentaria', ativo: true }], veiculos: [{ id: 'v1', placa: 'AAA1A11', modelo: 'Hilux', ativo: true, status: 'disponivel' }] } })
    for (const k of Object.keys(ROT_PASSOS).filter(k => !JA.includes(k))) {
      await passo(page, k).click(); await expect(page.locator('#rot-passo .rot-acoes .btn-primary'), k).toBeVisible(); await expect(tit(page), k).toHaveText(ROT_PASSOS[k].pergunta); await expect(page.locator('#rot-passo .alert'), k).toHaveCount(0); expect(new URL(page.url()).searchParams.get('passo')).toBe(k)
    }
    semErro(page)
  })
})

test.describe('Depois, não se aplica, passar adiante', () => {
  test('deixar para depois: sai do aviso por 7 dias e continua na lista', async ({ page }) => {
    await roteiro(page); await acao(page, 'adiar').click(); await expect(aviso(page)).toHaveText('Setor de 2 pessoas: fica para depois. Volta a ser lembrado em 23/12/2026.'); await expect(tit(page)).toHaveText('Quem chefia o setor de transporte?')
    await expect(passo(page, 'setor')).toContainText('para depois, até 23/12/2026'); await expect(noMenu(page).locator('.nav-n')).toHaveText('39'); await passo(page, 'setor').click(); await expect(page.locator('.rot-l')).toHaveCount(2); await expect(acao(page, 'adiar')).toHaveCount(0)
  })
  test('não se aplica pede o motivo, vale como feito, e o Super Admin pode perguntar de novo', async ({ page }) => {
    await roteiro(page); await passo(page, 'servidores').click(); await acao(page, 'nao').click(); await page.locator('#rn-motivo').fill('abc'); await page.locator('.imt-janela [data-ok]').click(); await expect(avisou(page)).toContainText('de 5 a 300 letras')
    await page.locator('#rn-motivo').fill('A lista já está em outro sistema'); await page.locator('.imt-janela [data-ok]').click(); await expect(passo(page, 'servidores')).toHaveCount(0); await page.locator('.rot-feitos summary').click(); await expect(page.locator('.rot-feitos')).toContainText('Não se aplica: A lista já está em outro sistema (Pessoa de Teste, 16/12/2026)')
    await page.getByRole('button', { name: 'Perguntar de novo: Servidores sem conta' }).click(); await expect(passo(page, 'servidores')).toHaveAttribute('aria-current', 'true')
  })
  test('passar para outra pessoa: vira tarefa para quem já pode fazer; sem ninguém, o botão não existe', async ({ page }) => {
    await roteiro(page, { x: { ...TRANSPORTE, gente: [{ quem: 'frota', id: ID(3), nome: 'Bruno Reis' }] }, perfil: 'gestor' }); await acao(page, 'passar').click(); await expect(page.locator('#rp-pessoa')).toHaveValue(ID(3)); await page.locator('#rp-prazo').fill('2026-12-20'); await page.locator('.imt-janela [data-ok]').click()
    await expect(aviso(page)).toHaveText('Fonte de recurso: passado adiante.'); expect((await pedidos(page, 'tarefa_criar'))[0].args.p).toMatchObject({ titulo: 'Cadastro: Fonte de recurso', responsaveis: [ID(3)], prazo: '2026-12-20', tipo: 'administrativa' }); expect(await pedidos(page, 'roteiro_adiar')).toHaveLength(1)
    await roteiro(page); await expect(acao(page, 'nao')).toBeVisible(); await expect(acao(page, 'passar')).toHaveCount(0)
  })
  test('trocar de passo com algo digitado pergunta antes', async ({ page }) => {
    await roteiro(page); await page.getByLabel('Setor de Ana Lima').selectOption(ID(100)); await passo(page, 'chefias').click(); await page.getByRole('button', { name: 'Continuar digitando' }).click(); await expect(page.getByLabel('Setor de Ana Lima')).toHaveValue(ID(100))
    await passo(page, 'chefias').click(); await page.getByRole('button', { name: 'Descartar' }).click(); await expect(tit(page)).toHaveText('Quem chefia os outros setores?')
  })
})

test.describe('Quem vê e onde aparece', () => {
  test('chefia do transporte só vê a Frota; o Super Admin vê com quem está e não é cobrado por isso', async ({ page }) => {
    await roteiro(page, { x: TRANSPORTE, perfil: 'gestor' }); await expect(page.locator('.rot-item')).toHaveCount(7); await expect(page.locator('.rot-frase')).toHaveText('0 de 7 feitos')
    await roteiro(page, { x: { gente: [{ quem: 'frota', id: ID(3), nome: 'Bruno Reis' }] } }); await expect(passo(page, 'fonte')).toContainText('com Bruno Reis'); await expect(noMenu(page).locator('.nav-n')).toHaveText('34'); await abre(page, 'fonte', '#ro-codigo'); await expect(page.locator('#rot-passo')).toContainText('Está com Bruno Reis. Você também pode fazer.'); await expect(acao(page, 'passar')).toHaveText('Lembrar quem cuida')
  })
  test('terminou tudo: a tela diz, e o aviso, o item do menu e a faixa somem', async ({ page }) => {
    const tudo = { feitos: feitos(...Object.keys(ROT_PASSOS)), usuarios: COMPLETO }
    await roteiro(page, { x: tudo }); await expect(tit(page)).toHaveText('Tudo pronto'); await expect(page.locator('.rot-cols')).toHaveCount(0)
    await roteiro(page, { x: tudo, tela: 'dashboard' }); await expect(page.locator('#vg-kpis .kpi-valor').first()).not.toHaveText('—'); await expect(noMenu(page)).toBeHidden(); await expect(page.locator('.vg-rot')).toHaveCount(0)
    await roteiro(page, { x: tudo, tela: 'patrimonio' }); await expect(page.locator('#sidebar')).toBeVisible(); await expect(page.locator('#rot-faixa')).toHaveCount(0)
  })
  test('quem não tem nada: a página diz que está pronto, e a página seguinte nem pergunta ao banco', async ({ page }) => {
    const nada = { x: { eu: [{ super: false, quem: [] }], usuarios: COMPLETO }, perfil: 'tecnico' }
    await roteiro(page, nada); await expect(tit(page)).toHaveText('Tudo pronto')
    await roteiro(page, { ...nada, tela: 'chamados' }); await expect(page.locator('#sidebar')).toBeVisible(); await page.waitForTimeout(400); expect(await pedidos(page, 'roteiro_passos')).toEqual([]); await expect(noMenu(page)).toBeHidden()
  })
  test('Visão Geral mostra o aviso e leva ao roteiro', async ({ page }) => {
    await roteiro(page, { tela: 'dashboard' }); await expect(page.locator('.vg-rot')).toContainText('Faltam 40 cadastros seus'); await expect(page.locator('.vg-rot')).toContainText('O próximo: setor de 2 pessoas.'); await expect(noMenu(page)).toBeVisible(); await expect(page.locator('.vg-rot a')).toHaveAttribute('href', 'primeiros-cadastros.html')
  })
  test('faixa no módulo que ainda não dá para usar: avisa, não bloqueia, e "Agora não" fecha', async ({ page }) => {
    await roteiro(page, { tela: 'frota-administrar', x: { feitos: feitos(...SUPER) } }); await expect(page.locator('#rot-faixa')).toContainText('Frota: faltam 4 cadastros para usar tudo.'); await page.locator('#fa-tab-contratos').click(); await expect(page.locator('#fa-tab-contratos')).toHaveAttribute('aria-selected', 'true')
    await page.locator('#rot-faixa button').click(); await expect(page.locator('#rot-faixa')).toHaveCount(0)
  })
  test('passo pausado: ninguém é cobrado, o motivo aparece e o Super Admin volta a perguntar', async ({ page }) => {
    const x = { feitos: [{ passo: 'chefias', como: 'pausado', motivo: 'Espera as portarias.', em: '2026-12-15T12:00:00Z' }] }
    await roteiro(page, { x }); await expect(passo(page, 'chefias')).toHaveCount(0); await expect(page.locator('.rot-frase b')).toHaveText('1 de 40')   // sai do total, e não entra nos feitos
    await expect(page.locator('.rot-feitos:not(.rot-pausados) summary')).toHaveText('Feitos (1)'); const r = JSON.parse(await page.evaluate(() => localStorage.getItem('siguc_roteiro'))); expect([r.feitos, r.abertos + r.feitos === r.total]).toEqual([1, true])
    await page.locator('.rot-pausados summary').click(); await expect(page.locator('.rot-pausados')).toContainText('Espera as portarias. Pausado em 15/12/2026.')
    await page.getByRole('button', { name: 'Perguntar de novo: Chefia dos outros setores' }).click(); await expect(passo(page, 'chefias')).toHaveAttribute('aria-current', 'true'); await expect(page.locator('.rot-pausados')).toHaveCount(0); semErro(page)
    const t = { eu: [{ super: false, quem: ['frota'] }], feitos: [{ passo: 'fonte', como: 'pausado', motivo: 'Espera o edital.', em: '2026-12-15T12:00:00Z' }] }
    await roteiro(page, { x: t }); await page.locator('.rot-pausados summary').click(); await expect(page.locator('.rot-pausados')).toContainText('Espera o edital.'); await expect(page.locator('.rot-pausados button')).toHaveCount(0)
  })
  test('contratos: o Super Admin diz quem cuida, e a pergunta seguinte abre', async ({ page }) => {
    await roteiro(page, { x: { feitos: feitos('setor', 'chefia-transporte', 'chefia-ti', 'gestor-patrimonio') } }); await expect(tit(page)).toHaveText('Quem vai cuidar dos contratos?'); await expect(passo(page, 'contratos-vigentes')).toBeDisabled(); await expect(passo(page, 'contratos-vigentes')).toContainText('depois de quem cuida dos contratos')
    await expect(campo(page, 'usuario_id').locator('option')).toHaveText(['Escolha…', 'Ana Lima', 'Bruno Reis', 'Carla Consulta'])   // sem a própria pessoa, que já pode tudo
    await acao(page, 'salvar').click(); expect(await pedidos(page, 'ct_cuidador')).toEqual([]); await campo(page, 'usuario_id').selectOption(ID(2)); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('Quem cuida dos contratos: feito')
    expect(await pedidos(page, 'ct_cuidador')).toEqual([{ fn: 'ct_cuidador', args: { p_usuario: ID(2), p_cuida: true } }]); await abre(page, 'contratos-vigentes', '.rot-acoes'); await expect(page.getByRole('link', { name: 'Abrir Contratos' })).toHaveAttribute('href', 'contratos.html?roteiro=1'); semErro(page)
  })
  test('contratos: quem cuida não vê a escolha, e a pergunta já vem aberta', async ({ page }) => {
    await roteiro(page, { perfil: 'tecnico', x: { eu: [{ super: false, quem: ['contratos'] }], usuarios: COMPLETO, cuida: [EU] } }); await expect(tit(page)).toHaveText('Quais contratos estão valendo hoje?'); await expect(passo(page, 'cuida-contratos')).toHaveCount(0); await expect(passo(page, 'contratos-vigentes')).not.toContainText('depois de')
    await expect(page.locator('#rot-passo')).toContainText('O de combustível da frota e os de terceirização também aparecem nessa lista, mas não terminam este passo.')
  })
  test('contratos: com contrato esperando no portal nacional, o passo diz quantos e abre a lista de lá', async ({ page }) => {
    const x = { eu: [{ super: false, quem: ['contratos'] }], usuarios: COMPLETO, cuida: [EU] }, p = page.locator('#rot-passo'), vai = p.locator('.rot-acoes a.btn-primary')
    await roteiro(page, { perfil: 'tecnico', x: { ...x, portal: 24 } }); await expect(p).toContainText('O Sigabio achou 24 contratos da Secretaria valendo no portal nacional de contratações. Confira o nome de cada um e traga com um clique'); await expect(p).toContainText('Contrato prorrogado aparece lá como vencido')
    await expect(vai).toHaveText('Abrir a lista do portal'); await expect(vai).toHaveAttribute('href', 'contratos.html?roteiro=1&portal=1'); await expect(p).not.toContainText('não terminam este passo'); semErro(page)
    await roteiro(page, { perfil: 'tecnico', x: { ...x, portal: 1 } }); await expect(p).toContainText('achou 1 contrato da Secretaria valendo no portal nacional de contratações. Confira o nome dele')
    // nada esperando lá, ou a leitura falhou: o caminho de antes, sem falar do portal
    for (const o of [{ x: { ...x, portal: 0 } }, { x: { ...x, portal: 24 }, erros: { ct_dados: 'contratos: fora do ar' } }]) { await roteiro(page, { perfil: 'tecnico', ...o }); await expect(vai).toHaveText('Abrir Contratos'); await expect(vai).toHaveAttribute('href', 'contratos.html?roteiro=1'); await expect(p).toContainText('Use Trazer planilha'); await expect(p).not.toContainText('portal'); await expect(p.locator('.alert')).toHaveCount(0) }
  })
  test('contratos: do passo para a lista do portal, com a volta no alto da tela', async ({ page }) => {
    await contratos(page, { busca: '?roteiro=1&portal=1' }); await expect(page.locator('#cpo .ctp-resumo')).toContainText('valendo que ainda não estão aqui'); await expect(page).toHaveURL(/contratos\.html\?roteiro=1$/)
    await page.locator('.imt-janela .modal-close').click(); await expect(page.locator('#cpo')).toHaveCount(0); await expect(page.locator('#rot-faixa a')).toHaveText('Voltar ao roteiro'); await expect(page.locator('#rot-faixa a')).toHaveAttribute('href', 'primeiros-cadastros.html')
  })
  test('conta criada na hora entra na lista de quem pode cuidar dos contratos', async ({ page }) => {
    await roteiro(page, { x: { feitos: feitos('setor', 'chefia-transporte', 'chefia-ti', 'gestor-patrimonio') } }); await page.route('**/functions/v1/admin-criar-usuario', async r => { await page.evaluate(id => window.__TAB.usuarios.push({ id, nome_completo: 'Nina Nova', email: 'n@exemplo.invalid', perfil: 'visualizador', ativo: true }), ID(9)); r.fulfill({ json: { id: ID(9) }, headers: { 'access-control-allow-origin': '*' } }) })
    await campo(page, 'usuario_id').waitFor(); await acao(page, 'conta').click(); await page.locator('#us-nome_completo').fill('Nina Nova'); await page.locator('#us-email').fill('n@exemplo.invalid'); await page.locator('#us-perfil').selectOption('visualizador'); await page.locator('#us-senha').fill('provisoria1'); await page.locator('.imt-janela [data-ok]').click()
    await expect(campo(page, 'usuario_id')).toHaveValue(ID(9)); await expect(campo(page, 'usuario_id').locator('option:checked')).toHaveText('Nina Nova'); await expect(campo(page, 'usuario_id').locator('option', { hasText: 'Pessoa de Teste' })).toHaveCount(0)
  })
  test('projetos: um responsável por projeto, sem os que têm tela própria nem os encerrados', async ({ page }) => {
    await roteiro(page); await abre(page, 'responsavel-projeto', '.rot-l'); await expect(page.locator('.rot-l b')).toHaveText(['Projeto Um', 'Projeto Dois']); await expect(page.locator('.rot-l').first()).toContainText('Banco Exemplo'); await expect(page.locator('#rot-passo').getByRole('link', { name: 'Todos os projetos' })).toHaveAttribute('href', 'projetos.html?roteiro=1')
    await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Escolha a pessoa em pelo menos um projeto'); await expect(page.getByLabel('Quem responde por Projeto Um').locator('option')).toContainText(['Ainda não sei', 'Pessoa de Teste', 'Ana Lima, DEUC'])
    await page.getByLabel('Quem responde por Projeto Um').selectOption(ID(2)); await acao(page, 'salvar').click(); await expect(aviso(page)).toHaveText('Salvo. Ainda falta: responsável por 1 projeto.'); await expect(page.locator('.rot-l b')).toHaveText(['Projeto Dois'])
    await page.getByLabel('Quem responde por Projeto Dois').selectOption(EU); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('Responsável por cada projeto: feito')
    expect(await pedidos(page, 'prj_salvar')).toEqual([{ fn: 'prj_salvar', args: { p_codigo: 'rem', p: { responsavel_id: ID(2) } } }, { fn: 'prj_salvar', args: { p_codigo: 'fc', p: { responsavel_id: EU } } }]); semErro(page)
  })
  test('donos: projeto que ainda não comprou nada não é perguntado', async ({ page }) => {
    await roteiro(page, { x: { projetos: [...dados().projetos, { codigo: 'novo', nome: 'Projeto Sem Compra', titularidade: 'a_confirmar', ativo: true }] } }); await abre(page, 'donos', '.rot-l'); await expect(page.locator('.rot-l b')).toHaveText(['Fundo Amazônia', 'ASL Fase 2'])
  })
  test('em Contratos, a faixa diz o que falta para usar', async ({ page }) => {
    await roteiro(page, { tela: 'contratos', erros: { ct_dados: 'contratos: x' } }); await expect(page.locator('#rot-faixa')).toContainText('Contratos: faltam 2 cadastros para usar tudo'); await expect(page.locator('#rot-faixa a')).toHaveText('Continuar')
  })
  test('veio do roteiro: a faixa leva de volta', async ({ page }) => { await roteiro(page, { tela: 'chamados', busca: '?roteiro=1', x: { feitos: feitos('chefia-ti') } }); await expect(page.locator('#rot-faixa')).toContainText('Você veio de Primeiros cadastros'); await expect(page.locator('#rot-faixa a')).toHaveText('Voltar ao roteiro') })
  test('banco fora do ar: a tela diz, e as outras seguem sem aviso', async ({ page }) => {
    await roteiro(page, { erros: { roteiro_passos: 'roteiro: fora do ar' } }); await expect(page.locator('#rot .alert')).toContainText('Não foi possível ver o que falta. Atualize a página. fora do ar')
    await roteiro(page, { tela: 'dashboard', erros: { roteiro_passos: 'x' } }); await expect(page.locator('#vg-kpis .kpi-valor').first()).not.toHaveText('—'); await expect(page.locator('.vg-rot')).toHaveCount(0); semErro(page)
  })
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 768, 320]) test(`aparência ${tema} ${largura}px: contraste, largura e alvo de toque`, async ({ page }) => {
  await roteiro(page, { tema, largura, x: { gente: [{ quem: 'ti', id: ID(3), nome: 'Bruno Reis' }], feitos: [{ passo: 'donos', como: 'nao_se_aplica', motivo: 'Teste', por: 'Pessoa', em: '2026-12-10T12:00:00Z' }, { passo: 'chefias', como: 'pausado', motivo: 'Espera as portarias.', em: '2026-12-15T12:00:00Z' }] } })
  for (const d of await page.locator('.rot-feitos summary').all()) await d.click()
  for (const k of ['setor', 'chefia-transporte', 'cuida-contratos', 'responsavel-projeto', 'servidores', 'veiculo', 'compras', 'vida-util', 'expediente']) {
    await passo(page, k).click(); await page.locator('#rot-passo .rot-acoes').waitFor(); const m = page.locator('.rot-mais summary'); if (await m.count()) await m.click(); await page.waitForTimeout(280)
    expect.soft(await textosRuins(page, '.fade-in *:not(:disabled, :disabled *)'), k).toEqual([]); expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${k} rola de lado`).toBeLessThanOrEqual(0)
    const baixos = await page.locator('.rot :is(button, summary, select, input:not([type=checkbox]), a.btn)').evaluateAll(l => l.filter(e => e.getClientRects().length && !e.classList.contains('rot-lk')).map(e => [e.textContent.trim().slice(0, 30) || e.id, Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 28))
    expect.soft(baixos, `${k}: baixo demais`).toEqual([])
  }
})
