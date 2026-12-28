// ── Pulso da Equipe: tela da mesa e página do QR (migrations 447 e 449; js/pulso*.js) ──
// Executar: npx playwright test tests/pulso.test.js   (servidor estático na raiz, porta 5500)
//
// Páginas REAIS, com os dados de tests/fixtures/pulso.json, que saem das funções de verdade
// (supabase/tests/pulso/local/rodar.sh --exemplo). Quem pode o quê, a contagem e o anonimato são testados no banco (10_pulso.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. Leitura do resultado, partes da nota e alerta de pergunta que identifica (funções puras).
// 2. Cada situação oferece só o próximo passo certo; pergunta e título não mudam depois da 1ª resposta; resultado aberto não reabre.
// 3. Criar, repetir, mudar perguntas, convidar e encerrar mandam ao banco exatamente o que a tela mostra.
// 4. O resultado mostra os números do banco; quem só visualiza não cria; sem acesso não consulta nada.
// 5. O QR Code é lido por uma câmera (jsQR na foto da tela) e leva à página de responder; Esc fecha.
// 6. PDF, PowerPoint e Excel saem de pulso_exportar (que registra o download), sem código do questionário dentro.
// 7. Celular: responde tudo com um toque por pergunta, envia só setor e respostas, sem rede não perde nada, e nada fica guardado no aparelho.
// 8. Contraste, letra, alvo de toque e nada rolando de lado, no claro e no escuro.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { DADOS, ID, EU, mesa, responder } = require('./fixtures/pulso.js')
const textosRuins = require('./fixtures/contraste.js')
const P = require('../js/pulso.js')
const RAIZ = path.join(__dirname, '..')

const chamadas = (page, nome) => page.evaluate(n => window.__RPC.filter(x => x[0] === 'pulso_' + n).map(x => x[1]), nome)
const passo = page => page.locator('#pul-passo')
const acao = (page, a) => page.locator(`#pu-ficha [data-imt-acao="${a}"]`)
const naoRolaDeLado = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

test.describe('Regras puras', () => {
  test('leitura do resultado: nível, sintonia, ponto mais baixo e divisão', () => {
    const d = (comprometimento, sintonia, q = {}) => ({ geral: { comprometimento, sintonia, por_pergunta: { a: { n: 9, media: 4, media_ajustada: 4, dispersao: .5 }, b: { n: 9, media: 3.9, media_ajustada: 2.1, dispersao: 1.3 }, ...q } },
      perguntas: [{ chave: 'a', tipo: 'escala', tema: 'Propósito' }, { chave: 'b', tipo: 'escala', tema: 'Sobrecarga', invertida: true }] })
    expect(P.pulLeitura(d(70, 60)).titulo).toBe('Comprometimento alto, e a equipe pensa parecido')
    expect(P.pulLeitura(d(69, 59)).titulo).toBe('Comprometimento médio, com visões diferentes')
    expect(P.pulLeitura(d(49, 60)).titulo).toBe('Comprometimento baixo, e a equipe pensa parecido')
    // onde concordar é ruim, o ponto mais baixo é decidido pela média ajustada, e a frase explica a média mostrada
    expect(P.pulLeitura(d(70, 60)).pontos).toBe('Ponto mais baixo: Sobrecarga (média 3,9, e ali concordar é ruim). Opiniões mais divididas: Sobrecarga.')
    expect(P.pulLeitura({ geral: { comprometimento: null }, perguntas: [] })).toBeNull()
    expect(P.pulLeitura({ geral: null, perguntas: [] })).toBeNull()
  })
  test('nota em três partes, sinal e setor', () => {
    expect(P.pulPartesNota([1, 0, 0, 0, 0, 0, 2, 3, 4, 5, 6]).map(p => p[1])).toEqual([3, 7, 11])
    expect([31, 0, -58, null].map(P.pulSinal)).toEqual(['+31', '0', '−58', '—'])
    expect(P.pulSetor({ setores: [] }, '_demais').curto).toBe('Demais setores')
  })
  test('pergunta de escolha sobre a pessoa é avisada; sobre o trabalho, não', () => {
    const q = (texto, opcoes = ['A', 'B'], tipo = 'escolha') => P.pulRisco({ tipo, texto, opcoes })
    for (const t of ['Qual a sua idade?', 'Qual o seu cargo?', 'Há quanto tempo de serviço?', 'Gênero', 'Qual a sua raça ou cor?']) expect(q(t), t).toBe(true)
    for (const t of ['Qual o melhor dia para a reunião?', 'O que mais atrapalha o trabalho?', 'Como prefere receber avisos?']) expect(q(t), t).toBe(false)
    expect(q('Fale da sua idade', [], 'texto')).toBe(false)
  })
  test('rótulos da escala iguais na tela e no celular', () => {
    const js = fs.readFileSync(path.join(RAIZ, 'js/pulso-responder.js'), 'utf8')
    expect(js).toContain(`const PR_ESCALA = [${P.PUL_ESCALA.map(t => `'${t}'`).join(', ')}]`)
  })
})

test.describe('Mesa', () => {
  test('lista agrupa por situação e abre o mais urgente', async ({ page }) => {
    await mesa(page)
    await expect(page.locator('#pul-grupos .imt-linha')).toHaveCount(6)
    for (const [t, n] of [['Recebendo respostas', 2], ['Com resultado', 3], ['Encerrados sem resultado', 1]]) await expect(page.locator('#pul-grupos')).toContainText(new RegExp(`${t}\\s*${n}`))
    await expect(page.locator('.nav-item.ativo', { hasText: 'Pulso da Equipe' })).toBeVisible()
    await expect(page.locator('#pu-frase')).toHaveText('2 questionários recebendo respostas agora.')
  })

  const SITUACOES = [
    [6, 'Mostrar o QR Code', ['link', 'perguntas', 'editar', 'expectativa', 'editores', 'repetir', 'descartar'], ['encerrar']],
    [5, 'Encerrar e ver o resultado', ['qr', 'link', 'expectativa', 'editores', 'repetir'], ['perguntas', 'editar', 'descartar']],
    [4, 'Baixar o resultado', ['editores', 'repetir'], ['qr', 'link', 'perguntas', 'editar', 'expectativa', 'encerrar', 'reabrir', 'descartar']],
    [3, 'Reabrir', ['editores', 'repetir'], ['qr', 'link', 'perguntas', 'editar', 'encerrar', 'descartar']],
  ]
  for (const [n, ouro, tem, naoTem] of SITUACOES) test(`questionário ${n}: um botão principal (${ouro}) e só as opções que valem`, async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(n) })
    await expect(page.locator('#pu-ficha .imt-btn-ouro')).toHaveText([ouro])
    for (const a of tem) await expect(page.locator(`#pu-ficha .pu-opcoes [data-imt-acao="${a}"]`), a).toHaveCount(1)
    for (const a of naoTem) await expect(acao(page, a), a).toHaveCount(0)
  })

  test('de outra pessoa (Super Admin): vê e encerra, mas não muda perguntas nem título', async ({ page }) => {
    const item = { ...DADOS.detalhes[ID(6)], papel: 'admin' }
    await mesa(page, { busca: '?item=' + ID(6), dados: { ...DADOS, lista: DADOS.lista.map(d => d.id === item.id ? { ...d, papel: 'admin' } : d), detalhes: { ...DADOS.detalhes, [item.id]: item } } })
    await expect(acao(page, 'editores')).toBeVisible()
    await expect(acao(page, 'perguntas')).toHaveCount(0)
    await expect(acao(page, 'editar')).toHaveCount(0)
  })

  // quem é só do setor: olha, mostra o QR, baixa e repete; não mexe
  const COLEGA = { ...DADOS, lista: DADOS.lista.map(d => DADOS.colega[d.id] ? { ...d, papel: 'setor' } : d), detalhes: { ...DADOS.detalhes, ...DADOS.colega } }
  for (const [n, ouro, texto, opcoes] of [[5, 'Mostrar o QR Code', 'O resultado aparece quando Pessoa de Teste encerrar.', ['link', 'repetir']], [4, 'Baixar o resultado', 'É o resultado do seu setor', ['repetir']], [3, null, 'O resultado precisa de 5 respostas', ['repetir']]]) test(`do setor, questionário ${n}: vê sem poder mudar`, async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(n), dados: COLEGA })
    await expect(passo(page)).toContainText(texto)
    if (ouro) await expect(page.locator('#pu-ficha .imt-btn-ouro')).toHaveText([ouro]); else await expect(page.locator('#pu-ficha .imt-btn-ouro')).toHaveCount(0)
    expect(await page.locator('#pu-ficha .pu-opcoes [data-imt-acao]').evaluateAll(l => l.map(b => b.dataset.imtAcao))).toEqual(opcoes)
    await expect(page.locator('#pu-ficha .imt-lado')).toContainText(n === 4 ? 'O setor DEUC, Técnica Um e o Super Admin' : 'O setor DEUC e o Super Admin')
    if (n === 4) await expect(page.locator('.pu-coment li')).toHaveCount(DADOS.detalhes[ID(4)].textos.texto.length)
  })

  test('aberto não mostra resultado nenhum, só quantas pessoas responderam', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(5) })
    await expect(passo(page)).toContainText('12 pessoas já responderam. O resultado aparece quando você encerrar.')
    await expect(page.locator('#pu-ficha')).not.toContainText(/Comprometimento|Média|%.*concord/)
    await expect(page.locator('.pu-pilha, .pu-kpis, .pu-tab')).toHaveCount(0)
  })

  test('resultado mostra os números do banco', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4) })
    const d = DADOS.detalhes[ID(4)]
    await expect(page.locator('.pu-kpis .kpi-valor')).toHaveText([String(d.geral.comprometimento), String(d.geral.sintonia), P.pulSinal(d.geral.enps), String(d.n)])
    await expect(page.locator('.pu-q')).toHaveCount(d.perguntas.length)
    await expect(page.locator('.pu-pilha').first()).toHaveAttribute('aria-label', /Concordo totalmente: \d+ \(\d+%\)/)
    await expect(page.locator('#pu-ficha .pu-tab tbody tr')).toHaveCount(d.por_setor.length)
    await expect(page.locator('#pu-ficha .pu-tab')).toContainText('Demais setores')
    await expect(page.locator('.pu-coment li')).toHaveCount(d.textos.texto.length)
  })

  test('criar manda título, setor, quantidade, prazo e de onde copiar', async ({ page }) => {
    await mesa(page)
    await page.locator('.btn[data-pu="novo"]').click()
    await expect(page.locator('#pu-titulo')).toHaveValue(/^Pulso de \S+ de \d{4}$/)
    await page.fill('#pu-titulo', '  Reunião de janeiro ')
    await page.selectOption('#pu-copiar', ID(4))
    await page.fill('#pu-esperados', '25')
    await page.fill('#pu-prazo', '2099-01-10T18:00')
    await page.uncheck('#pu-setor')
    await page.locator('.imt-janela [data-ok]').click()
    await expect(page.locator('.imt-janela')).toHaveCount(0)
    const [c] = await chamadas(page, 'criar')
    expect(c).toEqual({ p_titulo: 'Reunião de janeiro', p_setor: false, p_esperados: 25, p_fecha_em: expect.stringMatching(/^2099-01-1[01]T/), p_copiar_de: ID(4) })
    await expect(page.locator('#pu-ficha .imt-det-tit')).toHaveText('Pulso de janeiro de 2027')   // abre o que acabou de criar
  })

  test('erro do banco aparece e nada se perde', async ({ page }) => {
    await mesa(page, { respostas: { pulso_criar: { erro: 'pulso: Escreva um título.' } } })
    await page.locator('.btn[data-pu="novo"]').click()
    await page.fill('#pu-titulo', 'Meu título')
    await page.locator('.imt-janela [data-ok]').click()
    await expect(page.locator('body')).toContainText('Escreva um título.')
    await expect(page.locator('body')).not.toContainText('pulso:')
    await expect(page.locator('#pu-titulo')).toHaveValue('Meu título')
  })

  test('perguntas: mover, trocar o tipo, avisar do risco, tirar e salvar', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(6) })
    await acao(page, 'perguntas').click()
    const cartao = i => page.locator(`#pu-ed [data-i="${i}"]`)
    await expect(page.locator('#pu-ed fieldset')).toHaveCount(7)
    const primeira = await page.locator('#pu-t0').inputValue()
    await cartao(0).locator('[data-ed="descer"]').click()
    await expect(page.locator('#pu-t1')).toHaveValue(primeira)
    await cartao(6).locator('[data-ed="tirar"]').click()
    await page.locator('[data-ed="mais"]').click()
    await page.fill('#pu-t6', 'Qual a sua idade?')
    await page.fill('#pu-m6', 'Idade')
    await page.selectOption('#pu-k6', 'escolha')
    await expect(cartao(6).locator('[data-risco]')).toBeVisible()
    await page.fill('#pu-t6', 'Qual o melhor dia?')
    await expect(cartao(6).locator('[data-risco]')).toBeHidden()
    await page.fill('#pu-o6', 'Segunda\n\n Sexta ')
    await passo(page).locator('.imt-btn-ouro').click()
    await expect.poll(() => chamadas(page, 'salvar_perguntas').then(l => l.length)).toBe(1)
    const [c] = await chamadas(page, 'salvar_perguntas')
    expect(c.p_ciclo).toBe(ID(6))
    expect(c.p_perguntas).toHaveLength(7)
    expect(c.p_perguntas[1].chave).toBe('q1')   // mover não troca a chave: é ela que liga a mesma pergunta de um mês ao outro
    expect(c.p_perguntas[6]).toEqual({ chave: expect.stringMatching(/^p[a-z0-9]+$/), tipo: 'escolha', tema: 'Idade', texto: 'Qual o melhor dia?', obrigatoria: true, opcoes: ['Segunda', 'Sexta'] })
  })

  test('sair das perguntas sem salvar pergunta antes', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(6) })
    await acao(page, 'perguntas').click()
    await page.fill('#pu-t0', 'Mudei')
    await page.locator('#pul-grupos .imt-abre').nth(1).click()
    await expect(page.locator('[role="dialog"], [role="alertdialog"]').filter({ hasText: /descart|não salv|perder/i }).first()).toBeVisible()
    expect(await chamadas(page, 'salvar_perguntas')).toHaveLength(0)
  })

  test('quem pode mudar: no máximo 5, e manda a lista inteira', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4) })
    await acao(page, 'editores').click()
    const caixas = page.locator('.pu-pessoas input')
    await expect(caixas.first()).toBeChecked()   // quem já pode vem primeiro
    await expect(page.locator('.pu-pessoas')).not.toContainText('Pessoa de Teste')   // quem criou não se convida
    for (let i = 1; i < 5; i++) await caixas.nth(i).check()
    await expect(page.locator('#pu-quantas')).toHaveText('5 de 5')
    await expect(caixas.nth(5)).toBeDisabled()
    await passo(page).locator('.imt-btn-ouro').click()
    await expect.poll(() => chamadas(page, 'editores_salvar').then(l => l[0]?.p_pessoas.length)).toBe(5)
  })

  test('o que eu espero vai só com o que foi escolhido', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(5) })
    await acao(page, 'expectativa').click()
    await page.selectOption('#pu-e0', '4.5')
    await passo(page).locator('.imt-btn-ouro').click()
    await expect.poll(() => chamadas(page, 'salvar_expectativa')).toEqual([{ p_ciclo: ID(5), p_valores: { q1: 4.5 } }])
  })

  test('encerrar explica que não reabre e só grava depois do sim', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(5) })
    await passo(page).locator('.imt-btn-ouro').click()
    const j = page.locator('[role="dialog"], [role="alertdialog"]').filter({ hasText: 'Encerrar e ver o resultado?' })
    await expect(j).toContainText('não reabre')
    await j.getByRole('button', { name: 'Voltar' }).click()
    expect(await chamadas(page, 'situacao')).toHaveLength(0)
    await passo(page).locator('.imt-btn-ouro').click()
    await j.getByRole('button', { name: 'Encerrar' }).click()
    await expect.poll(() => chamadas(page, 'situacao')).toEqual([{ p_ciclo: ID(5), p_acao: 'encerrar' }])
  })

  test('evolução em ordem de data, com tabela, e abre o questionário', async ({ page }) => {
    await mesa(page, { busca: '?ver=evolucao' })
    await expect(page.locator('#pu-graf svg circle')).toHaveCount(6)
    await expect(page.locator('#pu-evolucao tbody tr')).toHaveCount(3)
    await page.locator('.pu-abre', { hasText: 'outubro' }).click()
    await expect(page.locator('#pu-ficha .imt-det-tit')).toHaveText('Pulso de outubro de 2026')
  })
  test('evolução com mais de um setor mostra um por vez', async ({ page }) => {
    const outro = { sigla: 'DEBIO', nome: 'Departamento de Biodiversidade' }
    await mesa(page, { busca: '?ver=evolucao', dados: { ...DADOS, lista: DADOS.lista.map(d => d.id === ID(1) ? { ...d, papel: 'admin', do_setor: outro } : d) } })
    await expect(page.locator('#pu-evol-setor')).toHaveValue('DEUC')   // o do resultado mais novo
    await expect(page.locator('#pu-evolucao tbody tr')).toHaveCount(2)
    await page.selectOption('#pu-evol-setor', 'DEBIO')
    await expect(page.locator('#pu-evolucao')).toContainText('Neste setor há 1.')
    await expect(page.locator('#pu-evol-setor')).toBeFocused()
    await page.selectOption('#pu-evol-setor', 'DEUC')
    await expect(page.locator('#pu-graf svg circle')).toHaveCount(4)
    await mesa(page, { busca: '?ver=evolucao' })
    await expect(page.locator('#pu-graf svg circle')).toHaveCount(6)
    await expect(page.locator('#pu-evol-setor')).toHaveCount(0)   // um setor só: nada a escolher
  })
  test('evolução com um só resultado explica o que falta', async ({ page }) => {
    await mesa(page, { busca: '?ver=evolucao', dados: { ...DADOS, lista: DADOS.lista.filter(d => d.id === ID(4)) } })
    await expect(page.locator('#pu-evolucao')).toContainText('Hoje há 1.')
  })

  test('quem só visualiza não cria; sem acesso não consulta nada', async ({ page, browser }) => {
    await mesa(page, { nivel: 'visualizar', busca: '?item=' + ID(4) })
    await expect(page.locator('#pu-ficha .imt-det-tit')).toBeVisible()
    await expect(page.locator('[data-pu="novo"], [data-imt-acao="repetir"]')).toHaveCount(0)
    const outra = await (await browser.newContext()).newPage()
    await mesa(outra, { nivel: 'sem_acesso' })
    await expect(outra.locator('.alert')).toContainText('use o QR Code')
    expect(await outra.evaluate(() => window.__RPC)).toEqual([])
    await outra.context().close()
  })

  test('título e comentário com código não viram código', async ({ page }) => {
    const mal = '<img src=x onerror="window.__mal=1">', d = { ...DADOS.detalhes[ID(4)], titulo: mal, textos: { texto: [mal] } }
    await mesa(page, { busca: '?item=' + ID(4), dados: { ...DADOS, lista: DADOS.lista.map(x => x.id === d.id ? { ...x, titulo: mal } : x), detalhes: { ...DADOS.detalhes, [d.id]: d } } })
    await expect(page.locator('.pu-coment li')).toHaveText(mal)
    expect(await page.evaluate(() => window.__mal)).toBeUndefined()
  })
})

test.describe('QR Code', () => {
  for (const tema of ['claro', 'escuro']) test(`a câmera lê o código projetado (${tema}) e Esc fecha`, async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(6), tema })
    await passo(page).locator('.imt-btn-ouro').click()
    await expect(page.locator('.pu-qr-n')).toContainText('de 30 pessoas já responderam')
    const foto = (await page.screenshot()).toString('base64')
    await page.addScriptTag({ url: '/js/vendor/jsqr-1.4.0.js' })
    const lido = await page.evaluate(async b => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode()
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height
      const x = c.getContext('2d'); x.drawImage(im, 0, 0)
      return (jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height) || {}).data
    }, foto)
    expect(lido).toMatch(/\/pages\/pulso-responder\.html\?c=exemplo6$/)
    expect(await textosRuins(page, '.pu-qr *')).toEqual([])
    await page.keyboard.press('Escape')
    await expect(page.locator('.pu-qr')).toHaveCount(0)
  })
  test('o contador anda sozinho', async ({ page }) => {
    await page.clock.install()
    await mesa(page, { busca: '?item=' + ID(6) })
    await passo(page).locator('.imt-btn-ouro').click()
    await expect(page.locator('.pu-qr-n b')).toHaveText('0')
    await page.clock.runFor(5500)
    await expect(page.locator('.pu-qr-n b')).toHaveText('13')
  })
})

test.describe('Baixar', () => {
  for (const [f, assinatura] of [['pdf', '%PDF'], ['pptx', 'PK'], ['xlsx', 'PK']]) test(`resultado em ${f}`, async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4) })
    await passo(page).locator('.imt-btn-ouro').click()
    await page.check(`input[name="pu-formato"][value="${f}"]`)
    const [baixado] = await Promise.all([page.waitForEvent('download'), passo(page).locator('.imt-btn-ouro').click()])
    expect(baixado.suggestedFilename()).toBe(`sigabio-pulso-de-dezembro-de-2026.${f}`)
    const b = fs.readFileSync(await baixado.path())
    expect(b.subarray(0, assinatura.length).toString()).toBe(assinatura)
    expect(b.length).toBeGreaterThan(5000)
    expect(b.includes('exemplo4')).toBe(false)
    expect(await chamadas(page, 'exportar')).toEqual([{ p_ciclo: ID(4), p_formato: f }])
  })
  test('se o banco recusa, nenhum arquivo sai', async ({ page }) => {
    await mesa(page, { busca: '?item=' + ID(4), respostas: { pulso_exportar: { erro: 'pulso: Sem resultado para baixar.' } } })
    let saiu = 0
    page.on('download', () => saiu++)
    await passo(page).locator('.imt-btn-ouro').click()
    await passo(page).locator('.imt-btn-ouro').click()
    await expect(page.locator('body')).toContainText('Sem resultado para baixar.')
    expect(saiu).toBe(0)
  })
  test('lista em planilha', async ({ page }) => {
    await mesa(page)
    const [b] = await Promise.all([page.waitForEvent('download'), page.locator('[data-pu="planilha"]').click()])
    expect(b.suggestedFilename()).toMatch(/^sigabio-pulso-lista-\d{4}-\d{2}-\d{2}\.xlsx$/)
  })
})

test.describe('Página do QR', () => {
  // responde tudo pelo toque; devolve a posição da última tela
  async function ate(page, fim = 'Enviar respostas') {
    await page.getByRole('button', { name: 'Começar' }).click()
    await page.getByRole('button', { name: 'Brigadas' }).click()
    for (let i = 2; i <= 6; i++) { await expect(page.locator('.pr-passo')).toContainText(`${i} de 8`); await page.getByRole('button', { name: 'Concordo', exact: true }).click() }
    await expect(page.locator('.pr-passo')).toContainText('7 de 8')
    await page.getByRole('button', { name: '9', exact: true }).click()
    await expect(page.getByRole('button', { name: fim })).toBeVisible()
  }

  test('responde com um toque por pergunta e envia só o necessário', async ({ page }) => {
    const pedidos = await responder(page)
    await expect(page.locator('.pr-promessas')).toContainText('não guardamos nome, dia nem hora')
    await expect(page.locator('.pr-promessas')).toContainText('Quem vê o resultado: o setor que criou o questionário (Departamento de UCs), quem ele convidar e a administração do Sigabio.')
    await ate(page)
    await page.fill('#pr-texto', '  Mais visitas de campo. ')
    await page.getByRole('button', { name: 'Enviar respostas' }).click()
    await expect(page.locator('h1')).toHaveText('Resposta enviada')
    const [, corpo] = pedidos.find(p => p[0] === 'pulso_publico_responder')
    expect(corpo).toEqual({ p_token: 'exemplo5', p_aparelho: expect.stringMatching(/^[0-9a-f]{32}$/), p_setor: '_brigadas', p_respostas: { q1: 4, q2: 4, q3: 4, q4: 4, q5: 4, q6: 9, texto: 'Mais visitas de campo.' } })
    // no aparelho só fica o número sorteado e o tema
    expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['siguc_pulso_aparelho', 'siguc_tema'])
    expect(await page.evaluate(() => sessionStorage.length + document.cookie.length)).toBe(0)
  })

  test('comentário é opcional; voltar guarda o que foi marcado', async ({ page }) => {
    const pedidos = await responder(page)
    await ate(page)
    await page.getByRole('button', { name: 'Voltar' }).click()
    await expect(page.getByRole('button', { name: '9', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Seguinte' }).click()
    await page.getByRole('button', { name: 'Enviar respostas' }).click()
    await expect(page.locator('h1')).toHaveText('Resposta enviada')
    expect(pedidos.at(-1)[1].p_respostas).not.toHaveProperty('texto')
  })

  test('sem marcar, avisa e não passa', async ({ page }) => {
    await responder(page)
    await page.getByRole('button', { name: 'Começar' }).click()
    await page.getByRole('button', { name: 'Seguinte' }).click()
    await expect(page.locator('#pr-erro')).toHaveText('Escolha uma opção.')
    await expect(page.locator('.pr-passo')).toContainText('1 de 8')
  })

  test('caiu a internet no envio: nada se perde e dá para tentar de novo', async ({ page }) => {
    let n = 0
    await responder(page, { enviar: () => n++ ? { corpo: { ok: true } } : 'sem rede' })
    await ate(page)
    await page.fill('#pr-texto', 'Fica aqui')
    await page.getByRole('button', { name: 'Enviar respostas' }).click()
    await expect(page.locator('#pr-erro')).toContainText('Suas respostas continuam aqui')
    await expect(page.locator('#pr-texto')).toHaveValue('Fica aqui')
    await page.getByRole('button', { name: 'Enviar respostas' }).click()
    await expect(page.locator('h1')).toHaveText('Resposta enviada')
  })

  const recusa = hint => ({ status: 400, corpo: { code: 'P0001', message: 'pulso: recusado', hint } })
  test('encerrou no meio do caminho: diz que não chegou a tempo', async ({ page }) => {
    await responder(page, { enviar: () => recusa('encerrado') })
    await ate(page)
    await page.getByRole('button', { name: 'Enviar respostas' }).click()
    await expect(page.locator('.pr-fim')).toContainText('não chegou a tempo')
  })
  for (const [nome, ciclo, titulo] of [['encerrado', DADOS.publico_encerrado, 'Este questionário já foi encerrado'], ['já respondido', { ...DADOS.publico, ja_respondeu: true }, 'Este aparelho já respondeu'], ['código errado', { encontrado: false }, 'Questionário não encontrado']])
    test(`${nome}: explica em vez de abrir as perguntas`, async ({ page }) => {
      await responder(page, { ciclo })
      await expect(page.locator('h1')).toHaveText(titulo)
      await expect(page.getByRole('button')).toHaveCount(0)
    })
  test('sem conexão ao abrir: tenta de novo sem recarregar', async ({ page }) => {
    let n = 0
    await responder(page, { ciclo: (r, json) => n++ ? json(DADOS.publico) : r.abort() })
    await expect(page.locator('h1')).toHaveText('Sem conexão')
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.locator('h1')).toHaveText(DADOS.publico.titulo)
  })
  test('sem pergunta de setor começa direto; código no texto não vira código', async ({ page }) => {
    const mal = '<img src=x onerror="window.__mal=1">'
    await responder(page, { ciclo: { ...DADOS.publico, setores: [], perguntas: [{ chave: 'e', tipo: 'escolha', texto: mal, opcoes: [mal, 'B'], obrigatoria: true }] } })
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.locator('h1')).toHaveText(mal)
    await expect(page.locator('.pr-op').first()).toHaveText(mal)
    expect(await page.evaluate(() => window.__mal)).toBeUndefined()
  })
  test('a página não carrega a biblioteca do banco nem registro de uso', () => {
    const html = fs.readFileSync(path.join(RAIZ, 'pages/pulso-responder.html'), 'utf8')
    expect(html).not.toMatch(/supabase-js|observability|queryLogger/)
    expect(html).toMatch(/name="referrer" content="no-referrer"/)
  })

  for (const tema of ['claro', 'escuro']) for (const largura of [320, 390, 1280]) test(`celular ${largura} ${tema}: letra, contraste, toque e nada de lado`, async ({ page }) => {
    await responder(page, { tema, largura })
    const conferir = async () => {
      expect(await textosRuins(page, 'body *')).toEqual([])
      await naoRolaDeLado(page)
      expect(await page.locator('button:visible').evaluateAll(l => l.filter(b => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 40 }).map(b => b.textContent))).toEqual([])
    }
    await conferir()
    await page.getByRole('button', { name: 'Começar' }).click(); await conferir()
    await page.getByRole('button', { name: 'Brigadas' }).click(); await expect(page.locator('.pr-passo')).toContainText('2 de 8'); await conferir()
    await page.evaluate(() => prMostrar(6)); await conferir()
    await page.evaluate(() => prMostrar(7)); await conferir()
  })
})

test.describe('Conforto da tela', () => {
  for (const tema of ['claro', 'escuro']) for (const largura of [390, 768, 1366]) test(`${largura} ${tema}: contraste, letra e nada de lado`, async ({ page }) => {
    for (const busca of ['?item=' + ID(4), '?item=' + ID(6), '?ver=evolucao']) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await mesa(page, { tema, largura, busca })
      await expect(page.locator(busca.includes('ver') ? '#pu-graf svg' : '#pu-ficha .imt-det-tit')).toBeVisible()
      expect(await textosRuins(page, '.fade-in *, #pu-ficha *'), busca).toEqual([])
      await naoRolaDeLado(page)
    }
    if (largura > 760) return
    const curtos = await page.locator('.fade-in button:visible').evaluateAll(l => l.filter(b => b.getBoundingClientRect().height < 24).map(b => b.textContent))
    expect(curtos).toEqual([])
  })
  test('EU é quem está na sessão de teste', () => { expect(DADOS.lista.every(d => d.papel === 'criador')).toBe(true); expect(EU).toMatch(/1$/) })
})
