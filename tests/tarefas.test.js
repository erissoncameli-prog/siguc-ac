// ── Painel de Tarefas: tela da mesa (migrations 448 e 449; js/tarefas*.js) ──
// Executar: npx playwright test tests/tarefas.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL, com os dados de tests/fixtures/tarefas.json, que saem das funções de verdade
// (supabase/tests/tarefas/local/rodar.sh --exemplo). Quem vê, quem passa e quem aprova são testados no banco (10_tarefas.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. Frases, prazos, ordem e próximo passo de cada situação (funções puras).
// 2. A lista começa pelo que espera pela pessoa; cada tarefa tem um só botão principal e nunca oferece o que não vale.
// 3. Criar, editar, mudar prazo, entregar, devolver e subtarefas mandam ao banco exatamente o que a tela mostra.
// 4. Arquivo recusado não grava nada; arquivo que falhou depois de gravar é avisado; o tipo sai do nome.
// 5. O que foi digitado não se perde: comentário começado volta, erro do banco mantém o formulário.
// 6. O quadro usa as mesmas tarefas e filtros; quem só visualiza não cria; sem acesso não consulta nada.
// 7. Contraste, letra, alvo de toque e nada rolando de lado, no claro e no escuro.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { DADOS, ID, EU, mesa } = require('./fixtures/tarefas.js')
const textosRuins = require('./fixtures/contraste.js')
const T = require('../js/tarefas.js')
const RAIZ = path.join(__dirname, '..')

const chamadas = (page, nome) => page.evaluate(n => window.__RPC.filter(x => x[0] === n).map(x => x[1]), nome)
const ultima = async (page, nome) => (await chamadas(page, nome)).pop()
const passo = page => page.locator('#tar-passo')
const acao = (page, a) => page.locator(`#tf-ficha [data-imt-acao="${a}"]`)
const aviso = (page, texto) => expect(page.locator('body')).toContainText(texto)
const naoRolaDeLado = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
const TIAGO = '00000000-0000-0000-0000-000000000003', GILDA = '00000000-0000-0000-0000-000000000004', BIA = '00000000-0000-0000-0000-000000000006'
const pdf = (name = 'laudo.pdf', tamanho = 20) => ({ name, mimeType: 'application/pdf', buffer: Buffer.alloc(tamanho, 'a') })
const muda = (n, x) => ({ ...DADOS, detalhes: { ...DADOS.detalhes, [ID(n)]: { ...DADOS.detalhes[ID(n)], ...x } } })

test.describe('Regras puras', () => {
  const HOJE = '2026-12-28', d = x => ({ vez: 'sua', situacao: 'a_fazer', responsaveis: [], ...x })
  test('prazo: faixa e frase, com o ano só quando muda', () => {
    const casos = [['2026-12-27', 'venceu', 'venceu em 27/12'], ['2026-12-28', 'semana', 'vence hoje'], ['2026-12-29', 'semana', 'vence amanhã'], ['2027-01-04', 'semana', 'vence em 04/01/2027'], ['2027-01-05', 'depois', 'vence em 05/01/2027'], [null, 'sem', 'sem prazo']]
    for (const [prazo, faixa, texto] of casos) { expect(T.tarFaixa(d({ prazo }), HOJE), prazo).toBe(faixa); expect(T.tarPrazoTexto(d({ prazo }), HOJE)).toBe(texto) }
    // entregue não está atrasada: a vez é de quem aprova
    const entregue = d({ situacao: 'revisao', prazo: '2026-12-01', entregue_em: '2026-12-22T12:00:00Z' })
    expect([T.tarFaixa(entregue, HOJE), T.tarPrazoTexto(entregue, HOJE)]).toEqual(['entregue', 'entregue em 22/12'])
  })
  test('ordem: urgente, prazo mais perto, sem prazo no fim', () => {
    const l = [['c', null, 'normal'], ['b', '2027-01-01', 'normal'], ['a', '2026-12-30', 'normal'], ['u', null, 'urgente']].map(([id, prazo, prioridade], i) => ({ id, prazo, prioridade, vez: 'sua', criado_em: `2026-12-0${i + 1}` }))
    expect(T.tarDef(() => HOJE).ordenar(l).map(x => x.id)).toEqual(['u', 'a', 'b', 'c'])
  })
  test('nomes: "você", dois com e, muitos encurtados', () => {
    const p = (id, nome) => ({ id, nome }), l = [p('1', 'Ana'), p('2', 'Bia'), p('3', 'Caio')]
    expect([T.tarNomes(l, '2'), T.tarCurto(l, '2'), T.tarCurto(l.slice(0, 2)), T.tarNomes([])]).toEqual(['Ana, você e Caio', 'Ana e mais 2', 'Ana e Bia', 'ninguém'])
  })
  test('arquivo: a lista da tela é a do bucket', () => {
    const sql = fs.readFileSync(path.join(RAIZ, 'supabase/migrations/448_tarefas.sql'), 'utf8'), bucket = sql.match(/15728640, ARRAY\[([\s\S]*?)\]\)/)[1].match(/'[^']+'/g).map(x => x.slice(1, -1)).sort()
    expect([...new Set(Object.values(T.TAR_ARQUIVOS))].sort()).toEqual(bucket)
    expect(['Laudo.PDF', 'a.b.kml', 'semponto', 'x.html'].map(T.tarExt)).toEqual(['pdf', 'kml', '', 'html'])
  })
})

test.describe('Lista e próximo passo', () => {
  test('começa pelo que espera pela pessoa; encerradas só a pedido', async ({ page }) => {
    await mesa(page)
    await expect(page.locator('#tar-grupos .imt-linha')).toHaveCount(11)
    expect(await page.locator('#tar-grupos .imt-grupo-h button span:nth-of-type(1)').allTextContents()).toEqual(['Sua vez', 'Para você aprovar', 'Esperando outra pessoa', 'Você só acompanha', 'Outras tarefas'])
    await expect(page.locator('#tf-frase')).toHaveText('5 tarefas na sua vez (1 vencida) e 1 para você aprovar.')
    await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText('Revisar o relatório da temporada de quelônios')   // a vencida, sozinha
    await expect(page.locator('.nav-item.ativo', { hasText: 'Tarefas' })).toBeVisible()
    await page.getByRole('button', { name: 'Mostrar as 2 encerradas' }).click()
    await expect(page.locator('#tar-grupos .imt-linha')).toHaveCount(13)
  })

  // tarefa, botão amarelo (null = nenhum), o que tem de haver, o que não pode haver
  const SITUACOES = [
    [2, 'Começar', ['editar', 'prazo', 'bloquear', 'entregar', 'link', 'cancelar'], ['aprovar', 'devolver', 'concluir', 'reabrir', 'retomar']],
    [1, null, ['editar', 'prazo', 'bloquear', 'link'], ['entregar', 'concluir', 'aprovar']],                 // falta subtarefa
    [3, 'Aprovar', ['devolver', 'link', 'cancelar'], ['editar', 'prazo', 'bloquear', 'concluir', 'entregar']],
    [4, 'Cobrar por comentário', ['editar', 'prazo', 'cancelar'], ['comecar', 'bloquear', 'entregar', 'concluir']],   // concluir: falta subtarefa
    [5, 'Retomar', ['editar', 'concluir', 'cancelar'], ['bloquear', 'entregar', 'aprovar']],
    [6, 'Concluir', ['editar', 'bloquear', 'cancelar'], ['entregar', 'aprovar', 'comecar']],                   // só minha: não passa por revisão
    [7, null, ['editar', 'cancelar', 'link'], ['cobrar', 'comecar', 'aprovar', 'concluir']],                   // chefia
    [8, null, ['link'], ['editar', 'prazo', 'cancelar', 'cobrar']],                                            // só acompanho
    [9, null, ['reabrir', 'link'], ['editar', 'prazo', 'cancelar', 'bloquear']],
    [11, 'Cobrar por comentário', ['link'], ['editar', 'aprovar', 'devolver', 'entregar']],                    // entreguei há 3 dias úteis
    [13, 'Marcar como feita', ['link'], ['editar', 'comecar', 'entregar', 'cancelar']],                        // só uma parte é minha
  ]
  for (const [n, ouro, tem, naoTem] of SITUACOES) test(`tarefa ${n}: botão principal ${ouro || 'nenhum'} e só as opções que valem`, async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(n) })
    await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText(DADOS.detalhes[ID(n)].titulo)
    await expect(page.locator('#tar-grupos .imt-linha.sel')).toHaveCount(1)
    if (ouro) await expect(passo(page).locator('.imt-btn-ouro')).toHaveText(ouro); else await expect(passo(page).locator('.imt-btn-ouro')).toHaveCount(0)
    for (const a of tem) await expect(acao(page, a), a).toHaveCount(1)
    for (const a of naoTem) await expect(acao(page, a), a).toHaveCount(0)
  })
  test('quem aprova lê a entrega; quem faz lê o motivo da parada; o Super Admin sabe por que chegou nele', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(3) })
    await expect(passo(page)).toContainText('Tiago Melo entregou: “Placas trocadas nos dois lados. As fotos estão aqui.”')
    const texto = (d, eu) => T.tarPasso(d, eu).texto
    expect(texto(DADOS.detalhes[ID(5)], EU)).toBe('Tiago Melo parou: “Não há veículo livre até quarta.” Resolva ou responda, e retome.')   // são dois na tarefa; só ele avisou
    expect(texto(DADOS.outros.tecnico5, TIAGO)).toBe('Esperando Pessoa de Teste. Se já se resolveu, retome.')
    expect(texto(DADOS.outros.tecnico3, TIAGO)).toBe('Enviada. Agora Pessoa de Teste confere. Já são 3 dias úteis.')
    expect(texto(DADOS.outros.admin12, 'x')).toMatch(/Pessoa de Teste não respondeu em \d+ dias úteis, por isso a decisão passou para o Super Admin\./)
  })
  // o colega do setor e o Super Admin leem e comentam; o banco não deixa mudar, e a tela não oferece
  for (const [quem, chave, n, porque, veem] of [['colega do setor', 'colega3', 3, 'porque é do seu setor. A vez é de Pessoa de Teste', 'Quem está nela, o setor DEUC, a chefia dele e o Super Admin'], ['Super Admin', 'super6', 6, 'por ser Super Admin. A vez é de Pessoa de Teste', 'o Super Admin']]) test(`${quem}: lê e comenta, sem nenhum botão de mudar`, async ({ page }) => {
    const d = DADOS.outros[chave]
    await mesa(page, { eu: 'x', busca: '?item=' + ID(n), dados: { ...DADOS, lista: DADOS.lista.map(x => x.id === d.id ? { ...x, papel: d.papel, vez: d.vez } : x), detalhes: { ...DADOS.detalhes, [d.id]: d } } })
    await expect(passo(page)).toContainText(porque)
    await expect(passo(page).locator('.imt-btn-ouro')).toHaveCount(0)
    expect(await page.locator('#tf-ficha .tf-opcoes [data-imt-acao]').evaluateAll(l => l.map(b => b.dataset.imtAcao))).toEqual(['gerar-reuniao', 'gerar-tarefa', 'link'])   // criar outra a partir desta não muda esta
    await expect(page.locator('#tf-ficha [data-tf-form="comentar"]')).toHaveCount(1)
    await expect(page.locator('#tf-ficha [data-tf-form="item"], #tf-ficha [data-tf-mudar], #tf-ficha [data-tf-tirar], #tf-ficha [data-tf-item]:not(:disabled)')).toHaveCount(0)
    await expect(page.locator('#tf-ficha .imt-lado')).toContainText(veem)
  })
  test('restrita: a ficha diz que só quem está nela e o Super Admin veem', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(12) })
    await expect(page.locator('#tf-ficha .imt-lado')).toContainText('Só quem está nela e o Super Admin')
  })
  test('ficha: assunto só com o título que a pessoa pode ler, conversa em ordem, arquivos e histórico', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(1) })
    await expect(page.locator('#tf-ficha .imt-lado a')).toHaveAttribute('href', `painel-gestor.html?visao=imac&demanda=${ID(901)}`)
    await expect(page.locator('#tf-ficha .imt-lado')).toContainText('IMAC-2026-0004')
    await mesa(page, { busca: '?item=' + ID(1), respostas: { tarefa_assuntos: [] } })
    await expect(page.locator('#tf-ficha .imt-lado')).toContainText('Demanda ao IMAC (fora do seu acesso)')
    await mesa(page, { busca: '?item=' + ID(3) })
    await expect(page.locator('.tf-conversa li')).toHaveCount(2)
    await expect(page.locator('.tf-conversa li').last()).toContainText('Enviou para revisão')
    await expect(page.locator('.tf-arquivos li')).toHaveCount(2)
    await page.locator('.tf-historico summary').click()
    await expect(page.locator('.tf-historico li').first()).toContainText('Tiago Melo anexou "Modelo da placa.pdf"')
  })
  test('busca e filtros', async ({ page }) => {
    await mesa(page)
    await page.fill('#tar-busca', 'gilda')
    await expect(page.locator('#tar-grupos .imt-linha')).toHaveCount(3)
    await page.fill('#tar-busca', '')
    await page.getByRole('button', { name: 'Filtros', exact: true }).click()
    await page.locator('[data-imt-op="prazo"][data-v="venceu"]').click()
    await expect(page.locator('#tar-grupos .imt-linha')).toHaveCount(1)
    await page.locator('[data-k="limpar"]').click()
    await page.locator('[data-imt-marca="criei"]').check()
    await expect(page.locator('#tar-grupos .imt-linha')).toHaveCount(5)
    await page.locator('[data-imt-marca="criei"]').uncheck()
    await page.locator('[data-imt-marca="minhas"]').check()   // some a que ela só vê por ser chefia
    await expect(page.locator('#tar-grupos .imt-linha')).toHaveCount(10)
    await expect(page.locator('#tar-grupos')).not.toContainText('Outras tarefas')
  })
  test('texto com código não vira código', async ({ page }) => {
    const mal = '<img src=x onerror="window.__mal=1">', c = DADOS.detalhes[ID(3)]
    const dados = muda(3, { titulo: mal, descricao: mal, uc: mal, subtarefas: [{ ...c.subtarefas[0], texto: mal }], conversa: [{ ...c.conversa[0], texto: mal, autor: mal }], anexos: [{ ...c.anexos[0], nome: mal }], historico: [{ texto: mal, autor: mal, motivo: mal, criado_em: c.criado_em }] })
    await mesa(page, { busca: '?item=' + ID(3), dados: { ...dados, lista: dados.lista.map(d => ({ ...d, titulo: mal })), apoio: { ...DADOS.apoio, pessoas: DADOS.apoio.pessoas.map(p => ({ ...p, nome: mal, setor: mal })) } } })
    await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText(mal)
    await page.locator('[data-tf="nova"]').first().click()
    await page.selectOption('#tf-resp-sel', TIAGO)
    await expect(page.locator('.tf-escolhidas li')).toContainText('<img')
    expect(await page.evaluate(() => window.__mal)).toBeUndefined()
  })
})

test.describe('Criar e editar', () => {
  const abrirNova = async (page, op) => { await mesa(page, op); await page.locator('[data-tf="nova"]').first().click(); await expect(page.locator('#tf-titulo')).toBeVisible() }
  test('o essencial: título e quem faz', async ({ page }) => {
    await abrirNova(page)
    await page.fill('#tf-titulo', 'Conferir as placas')
    await page.selectOption('#tf-resp-sel', { label: 'Tiago Melo' })
    await page.locator('.imt-janela [data-ok]').click()
    await aviso(page, 'Tarefa criada.')
    expect((await ultima(page, 'tarefa_criar')).p).toEqual({ titulo: 'Conferir as placas', dados: {}, responsaveis: [TIAGO], observadores: [], descricao: '', prioridade: 'normal', tipo: 'geral', uc_id: null, assunto_tipo: null, assunto_id: null, restrita: false, prazo: null, subtarefas: [] })
    await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText(DADOS.detalhes[ID(4)].titulo)   // abriu a tarefa que o banco devolveu
    expect(await page.evaluate(() => new URLSearchParams(location.search).get('item'))).toBe(ID(4))
  })
  test('completo: pessoas, prazo, assunto que traz a unidade, subtarefas, restrita e arquivo', async ({ page }) => {
    await abrirNova(page)
    await page.fill('#tf-titulo', 'Ver o ramal')
    await page.selectOption('#tf-resp-sel', { label: 'Gilda Rocha' }); await page.selectOption('#tf-resp-sel', { label: 'Tiago Melo' }); await page.selectOption('#tf-resp-sel', { label: 'Eu mesmo' })
    await page.getByRole('button', { name: 'Tirar Tiago Melo' }).click()
    await page.fill('#tf-prazo', '2027-01-20'); await page.check('#tf-urgente'); await page.locator('.tf-mais summary').click()
    await page.selectOption('#tf-tipo', 'campo'); await page.selectOption('#tf-assunto-tipo', 'projeto'); await page.selectOption('#tf-assunto', ID(902))
    await expect(page.locator('#tf-uc')).toHaveValue(ID(801))
    await page.selectOption('#tf-obs-sel', { label: 'Bia Castro' }); await page.fill('#tf-itens', 'Ir até lá\n\n  Tirar fotos  '); await page.check('#tf-restrita')
    await page.setInputFiles('#tf-novo-arq', pdf())
    await expect(page.locator('.imt-janela .tf-anexar')).toContainText('laudo.pdf')
    await page.locator('.imt-janela [data-ok]').click()
    await aviso(page, 'Tarefa criada.')
    expect((await ultima(page, 'tarefa_criar')).p).toEqual({ titulo: 'Ver o ramal', dados: {}, responsaveis: [GILDA, EU], observadores: [BIA], descricao: '', prioridade: 'urgente', tipo: 'campo', uc_id: ID(801), assunto_tipo: 'projeto', assunto_id: ID(902), restrita: true, prazo: '2027-01-20', subtarefas: ['Ir até lá', 'Tirar fotos'] })
    const [[bucket, caminho, , tipo]] = await page.evaluate(() => window.__SUBIU)
    expect([bucket, tipo]).toEqual(['tarefas-anexos', 'application/pdf']); expect(caminho).toMatch(new RegExp(`^${ID(4)}/[0-9a-f-]{36}\\.pdf$`))
    expect(await ultima(page, 'tarefa_anexar')).toEqual({ p_tarefa: ID(4), p_caminho: caminho, p_nome: 'laudo.pdf', p_comentario: null })
  })
  test('recusa do banco mantém o que foi escrito; assunto pela metade não grava; fechar pergunta antes', async ({ page }) => {
    await abrirNova(page, { respostas: { tarefa_criar: { erro: 'tarefa: Escolha quem vai fazer.' } } })
    await page.fill('#tf-titulo', 'Conferir as placas'); await page.locator('.imt-janela [data-ok]').click()
    await aviso(page, 'Não foi salvo: Escolha quem vai fazer.')
    await expect(page.locator('#tf-titulo')).toHaveValue('Conferir as placas')
    await page.locator('.tf-mais summary').click(); await page.selectOption('#tf-assunto-tipo', 'imac'); await expect(page.locator('#tf-assunto')).toBeVisible()
    await page.locator('.imt-janela [data-ok]').click()
    await aviso(page, 'Escolha o assunto, ou deixe em "Nenhum".')
    expect(await chamadas(page, 'tarefa_criar')).toHaveLength(1)
    await page.keyboard.press('Escape')
    await aviso(page, 'Descartar o que foi digitado?')
  })
  test('quem não é chefia só vê o próprio setor; sem setor, só a si, já escolhido', async ({ page }) => {
    const pessoas = DADOS.apoio.pessoas
    await abrirNova(page, { eu: TIAGO, dados: { ...DADOS, apoio: { ...DADOS.apoio, chefia: false, pessoas: pessoas.map(p => ({ ...p, passa: p.setor === 'DEUC' })) } } })
    expect(await page.locator('#tf-resp-sel optgroup').evaluateAll(l => l.map(o => o.label))).toEqual(['DEUC'])
    await expect(page.locator('.imt-janela')).toContainText('Para outro setor, peça à chefia.')
    expect(await page.locator('#tf-obs-sel optgroup').count()).toBeGreaterThan(1)   // acompanhar, qualquer um
    await abrirNova(page, { eu: TIAGO, dados: { ...DADOS, apoio: { ...DADOS.apoio, chefia: false, tem_setor: false, pessoas: pessoas.map(p => ({ ...p, passa: p.id === TIAGO })) } } })
    await expect(page.locator('#tf-resp .tf-escolhidas li')).toContainText('Tiago Melo')
    await expect(page.locator('.imt-janela')).toContainText('ainda não tem setor')
  })
  test('editar parte do que está gravado e manda a versão lida', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(1) })
    await acao(page, 'editar').click()
    await expect(page.locator('#tf-assunto')).toHaveValue(ID(901))
    await expect(page.locator('#tf-restrita')).toHaveCount(0)   // só quem criou
    await expect(page.locator('#tf-prazo')).toHaveCount(0)      // prazo muda com motivo, em ação própria
    await page.fill('#tf-titulo', 'Conferir a resposta do IMAC'); await page.locator('#tf-ficha [data-ok]').click()
    await aviso(page, 'Salvo.')
    const x = await ultima(page, 'tarefa_editar'), d = DADOS.detalhes[ID(1)]
    expect(x).toEqual({ p_tarefa: ID(1), p_motivo: null, p_versao: d.versao, p: { titulo: 'Conferir a resposta do IMAC', dados: {}, responsaveis: [EU], observadores: [], descricao: d.descricao, prioridade: 'normal', tipo: 'documento', uc_id: null, assunto_tipo: 'imac', assunto_id: ID(901) } })
  })
  test('mudar o prazo pede motivo e não grava prazo igual', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4) })
    await acao(page, 'prazo').click(); await page.locator('#tf-ficha [data-ok]').click()
    await aviso(page, 'O prazo é o mesmo de antes.')
    await page.fill('#tf-prazo', '2027-01-15'); await page.fill('#tf-motivo', 'A campanha atrasou'); await page.locator('#tf-ficha [data-ok]').click()
    await aviso(page, 'Prazo mudado.')
    expect(await ultima(page, 'tarefa_editar')).toEqual({ p_tarefa: ID(4), p: { prazo: '2027-01-15' }, p_motivo: 'A campanha atrasou', p_versao: DADOS.detalhes[ID(4)].versao })
  })
})

test.describe('Andamento', () => {
  test('começar grava num clique', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(2) })
    await acao(page, 'comecar').click(); await aviso(page, 'Tarefa começada.')
    expect(await ultima(page, 'tarefa_situacao')).toEqual({ p_tarefa: ID(2), p_acao: 'comecar' })
  })
  test('devolver, aprovar e cancelar mandam o texto escrito', async ({ page }) => {
    for (const [a, texto, certo] of [['devolver', 'Falta a foto da margem esquerda', 'Devolvida para ajuste.'], ['aprovar', '', 'Aprovada.'], ['cancelar', 'Mudou o plano', 'Tarefa cancelada.']]) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await mesa(page, { busca: '?item=' + ID(3) })
      await acao(page, a).click(); await page.fill('#tf-texto', texto); await page.locator('#tf-ficha [data-ok]').click(); await aviso(page, certo)
      expect(await ultima(page, 'tarefa_situacao')).toEqual({ p_tarefa: ID(3), p_acao: a, p_texto: texto })
    }
  })
  test('entregar com foto: liga o arquivo ao que foi escrito', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(6) })
    await acao(page, 'concluir').click(); await page.fill('#tf-texto', 'Pasta organizada')
    await page.setInputFiles('#tf-ac-arq', [pdf('Índice.pdf'), { name: 'lista.csv', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('a;b') }])
    await page.locator('#tf-ficha [data-ok]').click(); await aviso(page, 'Tarefa concluída.')
    expect((await page.evaluate(() => window.__SUBIU)).map(x => x[3])).toEqual(['application/pdf', 'text/csv'])
    expect((await chamadas(page, 'tarefa_anexar')).map(x => [x.p_nome, x.p_comentario])).toEqual([['Índice.pdf', 'comentario-novo'], ['lista.csv', 'comentario-novo']])
  })
  test('subtarefas: marcar, incluir com Enter, mudar quem faz e tirar', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(1) })
    const it = DADOS.detalhes[ID(1)].subtarefas
    await page.locator(`[data-tf-item="${it[1].id}"]`).click()
    await expect.poll(() => ultima(page, 'tarefa_item_marcar')).toEqual({ p_item: it[1].id, p_acao: 'feita' })
    await expect(page.locator(`[data-tf-item="${it[1].id}"]`)).toBeFocused()   // releu a ficha sem perder o lugar do teclado
    await page.fill('#tf-item-novo', 'Escrever o parecer'); await page.keyboard.press('Enter'); await aviso(page, 'Subtarefa incluída.')
    expect(await ultima(page, 'tarefa_item_salvar')).toEqual({ p_tarefa: ID(1), p_item: null, p_texto: 'Escrever o parecer', p_responsavel: null, p_prazo: null })
    await page.getByRole('button', { name: 'Mudar a subtarefa: Ler o ofício' }).click()
    await page.selectOption('#tf-i-resp', TIAGO); await page.fill('#tf-i-prazo', '2026-12-30'); await page.locator('#tf-ficha [data-ok]').click(); await aviso(page, 'Salvo.')
    expect(await ultima(page, 'tarefa_item_salvar')).toEqual({ p_tarefa: ID(1), p_item: it[0].id, p_texto: 'Ler o ofício', p_responsavel: TIAGO, p_prazo: '2026-12-30' })
    await page.getByRole('button', { name: 'Mudar a subtarefa: Ler o ofício' }).click(); await page.locator('#tf-i-tirar').click(); await aviso(page, 'Subtarefa tirada.')
    expect(await ultima(page, 'tarefa_item_marcar')).toEqual({ p_item: it[0].id, p_acao: 'tirar' })
  })
  test('subtarefa recusada volta a como estava', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(1), respostas: { tarefa_item_marcar: { erro: 'tarefa: Esta subtarefa é de outra pessoa.' } } })
    const c = page.locator('.tf-itens input').nth(1)
    await c.click(); await aviso(page, 'Esta subtarefa é de outra pessoa.')
    await expect(c).not.toBeChecked(); await expect(c).toBeEnabled()
  })
  test('minha parte de uma tarefa alheia', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(13) })
    await expect(passo(page)).toContainText('Uma parte é com você: Mandar as datas do DEUC')
    await acao(page, 'minha-parte').click()
    await expect.poll(() => ultima(page, 'tarefa_item_marcar')).toEqual({ p_item: DADOS.detalhes[ID(13)].subtarefas[0].id, p_acao: 'feita' })
  })
})

test.describe('Conversa e arquivos', () => {
  test('comentário começado não se perde ao trocar de tarefa; enviado, some', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4) })
    await page.fill('#tf-comentario', 'Vou pedir o gelo')
    await page.locator(`[data-imt-abrir="${ID(5)}"]`).click(); await expect(page.locator('#tf-comentario')).toHaveValue('')
    await page.locator(`[data-imt-abrir="${ID(4)}"]`).click(); await expect(page.locator('#tf-comentario')).toHaveValue('Vou pedir o gelo')
    await page.getByRole('button', { name: 'Comentar', exact: true }).click(); await aviso(page, 'Comentário enviado.')
    expect(await ultima(page, 'tarefa_comentar')).toEqual({ p_tarefa: ID(4), p_texto: 'Vou pedir o gelo' })
    await expect(page.locator('#tf-comentario')).toHaveValue('')
  })
  test('cobrar leva ao comentário com uma frase pronta, sem apagar o que já havia', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4) })
    await acao(page, 'cobrar').click()
    await expect(page.locator('#tf-comentario')).toBeFocused(); await expect(page.locator('#tf-comentario')).toHaveValue('Como está esta tarefa? ')
    await page.fill('#tf-comentario', 'Já pediu o gelo?'); await acao(page, 'cobrar').click()
    await expect(page.locator('#tf-comentario')).toHaveValue('Já pediu o gelo?')
    expect(await chamadas(page, 'tarefa_comentar')).toEqual([])
  })
  test('arquivo recusado: nada é gravado', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4) })
    for (const [arq, msg] of [[{ name: 'virus.html', mimeType: 'text/html', buffer: Buffer.from('x') }, 'não é um tipo aceito'], [pdf('grande.pdf', 15 * 1048576 + 1), 'passa de 15 MB'], [pdf('vazio.pdf', 0), 'está vazio']]) {
      await page.fill('#tf-comentario', 'Segue'); await page.setInputFiles('#tf-com-arq', arq)
      await page.getByRole('button', { name: 'Comentar', exact: true }).click(); await aviso(page, msg)
    }
    expect(await chamadas(page, 'tarefa_comentar')).toEqual([])
    await expect(page.locator('#tf-comentario')).toHaveValue('Segue')
  })
  test('texto salvo e arquivo que falhou: a pessoa fica sabendo', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4), falhaArquivo: true })
    await page.fill('#tf-comentario', 'Segue'); await page.setInputFiles('#tf-com-arq', pdf()); await page.getByRole('button', { name: 'Comentar', exact: true }).click()
    await aviso(page, 'O texto foi salvo, mas o arquivo não foi enviado: laudo.pdf (sem rede)')
    expect(await chamadas(page, 'tarefa_anexar')).toEqual([])
  })
  test('foto sai menor e com o tipo certo; anexar solto e tirar', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(3) })
    const foto = path.join(RAIZ, 'data/tela-inicial/sagui-imperador.webp')
    await page.setInputFiles('#tf-arq', { name: 'placa.webp', mimeType: 'image/webp', buffer: fs.readFileSync(foto) }); await aviso(page, 'Arquivo anexado.')
    const [[, caminho, tamanho, tipo]] = await page.evaluate(() => window.__SUBIU)
    expect(caminho).toMatch(/\.webp$/); expect(tipo).toBe('image/webp'); expect(tamanho).toBeLessThanOrEqual(fs.statSync(foto).size)
    await page.getByRole('button', { name: 'Tirar o arquivo Modelo da placa.pdf' }).click()
    await page.getByRole('button', { name: 'Tirar', exact: true }).click(); await aviso(page, 'Arquivo tirado.')
    expect(await ultima(page, 'tarefa_anexo_tirar')).toEqual({ p_anexo: DADOS.detalhes[ID(3)].anexos[1].id })
  })
  test('abrir arquivo usa endereço assinado, em outra aba', async ({ page, context }) => {
    await mesa(page, { busca: '?item=' + ID(3) })
    const [aba] = await Promise.all([context.waitForEvent('page'), page.locator('.tf-arquivos [data-tf-arquivo]').first().click()])
    await aba.waitForURL(/\/assinado\//)
    expect(aba.url()).toContain(`/assinado/${ID(3)}/`)
  })
})

test.describe('Quadro, tipos e acesso', () => {
  test('quadro: quatro colunas, só as abertas; o cartão abre a tarefa na lista', async ({ page }) => {
    await mesa(page, { busca: '?ver=quadro' })
    expect((await page.locator('.tf-col-tit').allTextContents())).toEqual(['A fazer6', 'Em andamento2', 'Em revisão2', 'Bloqueada1'])
    await page.locator(`[data-tf-abrir="${ID(5)}"]`).click()
    await expect(page.locator('#tf-ficha .imt-det-tit')).toHaveText(DADOS.detalhes[ID(5)].titulo)
    await expect(page.locator('#tf-quadro')).toBeHidden(); expect(new URL(page.url()).search).toBe('?item=' + ID(5))
  })
  test('lista ou quadro: quatro abas, a escolha fica ao trocar de aba e vai para o endereço', async ({ page }) => {
    const modo = m => page.locator(`[data-tf-modo="${m}"]`), aba = a => page.locator(`[data-modo="${a}"]`), ver = () => new URL(page.url()).searchParams.get('ver')
    await mesa(page); expect(await page.locator('.imt-modo').evaluateAll(l => l.map(b => b.dataset.modo))).toEqual(['tarefas', 'agenda', 'reunioes', 'comunicados']); await expect(modo('lista')).toHaveAttribute('aria-pressed', 'true')
    await modo('quadro').click(); await expect(page.locator('#tf-quadro .tf-cartao').first()).toBeVisible(); await expect(page.locator('#tf-lista')).toBeHidden(); expect(ver()).toBe('quadro')
    await aba('agenda').click(); await expect(modo('quadro')).toBeHidden(); await expect(page.locator('#tf-quadro')).toBeHidden(); expect(ver()).toBe('agenda')
    await aba('tarefas').click(); await expect(page.locator('#tf-quadro')).toBeVisible(); expect(ver()).toBe('quadro')
    await modo('lista').click(); await expect(page.locator('#tar-grupos .imt-linha').first()).toBeVisible(); expect(ver()).toBe(null)
  })
  test('formulário começado: ir para o quadro pergunta antes', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(3) }); await page.locator('#tf-ficha [data-imt-acao="devolver"]').click(); await page.fill('#tf-texto', 'Falta a foto')
    await page.locator('[data-tf-modo="quadro"]').click(); await page.locator('.modal-overlay').getByRole('button', { name: /Continuar|Cancelar|Ficar/ }).click()
    await expect(page.locator('#tf-texto')).toHaveValue('Falta a foto'); await expect(page.locator('#tf-quadro')).toBeHidden(); await expect(page.locator('[data-tf-modo="lista"]')).toHaveAttribute('aria-pressed', 'true')
  })
  test('quadro obedece aos filtros da lista e diz isso', async ({ page }) => {
    await mesa(page)
    await page.fill('#tar-busca', 'gilda'); await expect(page.locator('#tar-grupos .imt-linha')).toHaveCount(3)
    await page.getByRole('button', { name: 'Quadro' }).click()
    await expect(page.locator('.tf-quadro-topo')).toContainText('3 de 11, com os filtros da lista')
    await page.getByRole('button', { name: 'Limpar filtros' }).last().click()
    await expect(page.locator('.tf-quadro-topo')).toContainText('11 tarefas abertas')
  })
  test('tipos: só o Super Admin; grava só o que mudou', async ({ page }) => {
    await mesa(page); await expect(page.locator('[data-tf="tipos"]')).toHaveCount(0)
    await mesa(page, { dados: { ...DADOS, apoio: { ...DADOS.apoio, tipos_edita: true } } })
    await page.locator('[data-tf="tipos"]').click()
    await expect(page.locator('.tf-tipos input[data-i]').filter({ visible: true })).toHaveCount(DADOS.apoio.tipos.length)   // sem Reunião, mais o campo do novo
    await page.locator('.tf-tipos li', { has: page.locator('[value="Compra ou contrato"]') }).locator('[data-uso]').uncheck(); await page.locator('[data-i="novo"]').fill('Vistoria'); await page.locator('.imt-janela [data-ok]').click(); await aviso(page, 'Tipos salvos.')
    expect(await chamadas(page, 'tarefa_tipo_salvar')).toEqual([{ p_codigo: 'compra', p_nome: 'Compra ou contrato', p_ativo: false }, { p_codigo: null, p_nome: 'Vistoria', p_ativo: true }])
  })
  test('sem acesso não consulta; quem só visualiza não cria; lista vazia explica', async ({ page }) => {
    await mesa(page, { nivel: 'sem_acesso' }); await aviso(page, 'Seu acesso ainda não inclui o Painel de Tarefas.')
    expect(await page.evaluate(() => window.__RPC)).toEqual([]); await expect(page.locator('.nav-item', { hasText: /^Tarefas$/ })).toHaveCount(0)
    await mesa(page, { nivel: 'visualizar', dados: { ...DADOS, lista: [], apoio: { ...DADOS.apoio, cria: false } } })
    await aviso(page, 'Elas aparecem quando alguém passa uma para você.'); await expect(page.locator('[data-tf="nova"]')).toHaveCount(0)
    await expect(page.locator('#tf-frase')).toHaveText('Nada esperando por você agora.')
  })
  test('banco fora do ar: diz o que houve', async ({ page }) => {
    await mesa(page, { respostas: { tarefas_lista: { erro: 'sem conexão' } } })
    await expect(page.locator('.imt-falha')).toHaveText('As tarefas não carregaram: sem conexão')
  })
})

test.describe('Conforto da tela', () => {
  for (const tema of ['claro', 'escuro']) for (const largura of [320, 390, 768, 1366]) test(`${largura} ${tema}: contraste, letra, toque e nada de lado`, async ({ page }) => {
    for (const [busca, abrir] of [['?item=' + ID(3)], ['?item=' + ID(1), 'editar'], ['?item=' + ID(4), 'mudar'], ['?ver=quadro'], ['', 'nova']]) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await mesa(page, { tema, largura, busca })
      await expect(page.locator(busca.includes('quadro') ? '.tf-cartao' : busca ? '#tf-ficha .imt-det-tit' : '#tar-grupos .imt-linha').first()).toBeVisible()
      if (abrir === 'editar') await acao(page, 'editar').click()
      if (abrir === 'mudar') { await page.locator('[data-tf-mudar]').first().click(); await page.locator('.tf-historico summary').click() }
      if (abrir === 'nova') { await page.locator('[data-tf="nova"]:visible').first().click(); await page.locator('.tf-mais summary').click(); await page.selectOption('#tf-resp-sel', TIAGO) }
      expect(await textosRuins(page, '.fade-in *, #tf-ficha *, .imt-janela *'), busca + (abrir || '')).toEqual([])
      await naoRolaDeLado(page)
      const minimo = largura < 700 ? 40 : 24
      expect(await page.locator('#tf-ficha button:visible, .imt-janela button:visible, #tf-quadro button:visible').evaluateAll((l, m) => l.filter(b => b.getBoundingClientRect().height < m).map(b => `${b.textContent || b.ariaLabel} ${b.getBoundingClientRect().height}`), minimo), busca).toEqual([])
    }
  })
})
