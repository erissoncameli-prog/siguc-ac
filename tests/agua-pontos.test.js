// ── SIGUC · Pontos e Laboratórios da Água (js/agua-pontos*.js) ──
// Executar: npx playwright test tests/agua-pontos.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE TESTE TRAVA
// 1. Criar é direto na tabela; mudar o que existe passa pela função do banco, com senha e motivo, e leva só o que mudou.
// 2. O lugar: clicar no mapa preenche, trocar um número só mantém o outro, fora do Acre avisa, e conferir em campo soma a anotação antiga.
// 3. Gabarito com campo que não existe ou quadro fora da página não é gravado (o leitor não acharia nada, em silêncio).
// 4. Quem só vê não recebe botão de mudar. Parte que não carregou é dita na tela.
// 5. Etiquetas e Capacitação. Letra, contraste, largura e alvo de toque.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
test.use({ timezoneId: 'America/Rio_Branco' })
const F = require('./fixtures/agua-cadastros.js')
const aparencia = require('./fixtures/aparencia.js')
const { pedidos } = F

const MOTIVO = 'O número antigo estava trocado no cadastro.'
const det = page => page.locator('.imt-det').filter({ visible: true })
const acao = (page, a) => det(page).locator(`[data-imt-acao="${a}"]`).click()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).click()
async function confirmar(page, { senha = true } = {}) {
  await expect(page.locator('#reaut-overlay')).toHaveClass(/aberto/)
  if (senha) await page.fill('#reaut-senha', 'senha-certa')
  await page.fill('#reaut-justificativa', MOTIVO)
  await page.click('#reaut-btn-confirmar')
}
test.afterEach(async ({ page }) => { expect(page.__erros || []).toEqual([]) })

test('a lista separa o que falta conferir, e o filtro diz quantos são', async ({ page }) => {
  await F.pontos(page)
  await expect(page.locator('#aptp-grupos .imt-linha')).toHaveCount(3)
  await expect(page.locator('#apt-pontos')).toContainText('Falta conferir o lugar')
  await expect(page.locator('#apt-pontos')).not.toContainText('Cidade C')
  await page.getByRole('button', { name: 'Ver os fora de uso (1)' }).click()
  await expect(page.locator('#apt-pontos')).toContainText('Cidade C')
  await page.fill('#aptp-busca', '99999999')                      // o código antigo também acha
  await expect(page.locator('#aptp-grupos .imt-linha')).toHaveCount(1)
  await expect(page.locator('#aptp-grupos')).toContainText('Cidade B')
})

test('mudar um ponto: senha, motivo, a lista do que muda, e só a coluna mudada vai para o banco', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p1' })
  await acao(page, 'editar')
  await page.fill('#pt-nome', 'Cidade A, ponte nova')
  await salvar(page)
  await expect(page.locator('#reaut-mudancas')).toContainText('Nome: de Cidade A para Cidade A, ponte nova')
  await confirmar(page)
  await expect(det(page)).toContainText('Cidade A, ponte nova')
  expect((await pedidos(page, 'agua_atualizar_ponto'))[0].args).toEqual({ p_id: 'p1', p_campos: { nome: 'Cidade A, ponte nova' }, p_justificativa: MOTIVO })
  expect(await pedidos(page, 'agua_pontos_coleta.update')).toEqual([])
})

test('desistir na senha não grava, não acusa erro e mantém o que foi escrito', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p1' })
  await acao(page, 'editar')
  await page.fill('#pt-nome', 'Outro nome')
  await salvar(page)
  await page.locator('#reaut-overlay').getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.locator('#pt-nome')).toHaveValue('Outro nome')
  await expect(page.locator('.toast-error, .toast.error')).toHaveCount(0)
  expect(await pedidos(page, 'agua_atualizar_ponto')).toEqual([])
})

test('ponto novo: o clique no mapa preenche o lugar e a linha entra inteira', async ({ page }) => {
  await F.pontos(page)
  await page.click('[data-cad-novo="aptp"]')
  for (const [k, v] of [['codigo_ana', '12345678'], ['nome', 'Cidade E'], ['municipio', 'Cidade E'], ['rio', 'Rio Acre']]) await page.fill('#pt-' + k, v)
  await salvar(page)
  await expect(page.locator('#pt-lat')).toBeFocused()             // sem lugar não salva
  await page.locator('.cad-mapa').click({ position: { x: 300, y: 130 } })
  await expect(page.locator('#pt-lat')).toHaveValue(/^-\d+\.\d{6}$/)
  await expect(page.locator('.cad-alfinete')).toHaveCount(1)
  const [lat, lng] = [await page.inputValue('#pt-lat'), await page.inputValue('#pt-lng')]
  await salvar(page)
  await expect(page.locator('#aptp-grupos')).toContainText('Cidade E')
  const [x] = await pedidos(page, 'agua_pontos_coleta.insert')
  expect(x.args).toMatchObject({ codigo_ana: '12345678', classe_enquadramento: 'classe_2', bacia: null, coordenada_conferida: false, geom: `SRID=4326;POINT(${Number(lng)} ${Number(lat)})` })
  expect(x.args).not.toHaveProperty('lat')
})

test('código que já é de outro ponto, inclusive o antigo, não passa', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p1' })
  await acao(page, 'editar')
  await page.fill('#pt-codigo_ana', '99999999')
  await salvar(page)
  await expect(page.locator('body')).toContainText('Este código já é de Cidade B.')
  await page.fill('#pt-codigo_ana', '123')
  await salvar(page)
  await expect(page.locator('body')).toContainText('de 6 a 10 números')
  expect(await pedidos(page, 'agua_atualizar_ponto')).toEqual([])
})

test('lugar conferido em campo: mudou só a latitude, a longitude fica; a anotação antiga continua', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p1' })
  await acao(page, 'conferir')
  await expect(page.locator('.cad-alfinete')).toHaveCount(1)
  await page.fill('#cf-lat', '9.98')                              // esqueceu o sinal de menos
  await salvar(page)
  await expect(page.locator('body')).toContainText('fica entre -12 e -7')
  await page.fill('#cf-lat', '-9.98')
  await page.fill('#cf-coordenada_observacao', 'GPS no local.')
  await salvar(page)
  await confirmar(page)
  await expect(det(page)).toContainText('Lugar conferido')
  expect((await pedidos(page, 'agua_atualizar_ponto'))[0].args.p_campos).toEqual({ coordenada_conferida: true, coordenada_observacao: 'Veio da planilha.\nGPS no local.', geom: 'SRID=4326;POINT(-67.8 -9.98)' })
})

test('lugar fora do Acre é avisado antes de salvar', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p1' })
  await acao(page, 'editar')
  await expect(page.locator('[data-cad-lugar]')).toContainText('Lugar marcado')
  await page.fill('#pt-lng', '-63'); await page.locator('#pt-lng').blur()
  await expect(page.locator('[data-cad-lugar]')).toContainText('fora do limite do Acre')
})

test('classe sem limite do CONAMA e laboratório sem gabarito são ditos na ficha', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p4' })
  await expect(det(page)).toContainText('A Classe 1 ainda não tem limites do CONAMA')
  await page.click('[data-modo="labs"]')
  await expect(page.locator('#apt-n-labs')).toHaveText('1')
  await page.locator('#aptl-grupos .imt-abre', { hasText: 'Laboratório Dois' }).click()
  await acao(page, 'gabarito')                                    // leva à outra aba com o laboratório escolhido
  await expect(page.locator('#gab-laboratorio_id')).toHaveValue('l2')
})

test('laboratório: CNPJ com pontos entra só com os números', async ({ page }) => {
  await F.pontos(page, { busca: '?ver=labs' })
  await page.click('[data-cad-novo="aptl"]')
  await page.fill('#lab-nome', 'Laboratório Três')
  await page.fill('#lab-cnpj', '11.222.333/0001')
  await salvar(page)
  await expect(page.locator('body')).toContainText('O CNPJ tem 14 números.')
  await page.fill('#lab-cnpj', '11.222.333/0001-44')
  await salvar(page)
  await expect(page.locator('#aptl-grupos')).toContainText('Laboratório Três')
  expect((await pedidos(page, 'agua_laboratorios.insert'))[0].args.cnpj).toBe('11222333000144')
})

test('sonda: mandar para manutenção pede o motivo; a senha vale para a sessão', async ({ page }) => {
  await F.pontos(page, { busca: '?ver=sondas&item=s1' })
  await det(page).locator('[data-para="manutencao"]').click()
  await expect(page.locator('#reaut-mudancas')).toContainText('Situação: de Em uso para Em manutenção')
  await confirmar(page)
  await expect(det(page)).toContainText('não aparece no app')
  await det(page).locator('[data-para="ativo"]').click()
  await confirmar(page, { senha: false })
  await expect(det(page)).toContainText('aparece no app')
  expect((await pedidos(page, 'agua_atualizar_equipamento')).map(p => p.args.p_campos)).toEqual([{ status: 'manutencao' }, { status: 'ativo' }])
})

test('gabarito: campo que não existe, quadro fora da página e falta de data não passam', async ({ page }) => {
  await F.pontos(page, { busca: '?ver=gabaritos&item=g1' })
  await expect(det(page).locator('.apt-folha rect')).toHaveCount(5)
  await acao(page, 'versao')
  await expect(page.locator('#gab-versao')).toHaveValue('2')
  const q = { top: .3, left: .7, width: .1, height: .02, casas_decimais: 2 }
  for (const [id, texto, frase] of [
    ['campos', '{ "dbo": ', 'não está no formato JSON'], ['campos', JSON.stringify({ dbbo: q }), '“dbbo” não é um campo do Sigabio'], ['campos', JSON.stringify({ dbo: { ...q, left: .95 } }), 'passa da borda'],
    ['campos', JSON.stringify({ dbo: { ...q, casas_decimais: undefined } }), 'falta casas_decimais'], ['campos_identidade', JSON.stringify({ data_coleta: q }), 'Precisa de data_coleta e procedencia']]) {
    const antes = await page.inputValue('#gab-' + id)
    await page.fill('#gab-' + id, texto)
    await salvar(page)
    await expect(page.locator('body')).toContainText(frase)
    await page.fill('#gab-' + id, antes)
  }
  await page.fill('#gab-campos', JSON.stringify({ dbo: q }))
  await salvar(page)
  await expect(page.locator('#aptg-grupos .imt-linha')).toHaveCount(2)
  expect((await pedidos(page, 'agua_laudo_templates.insert'))[0].args).toMatchObject({ laboratorio_id: 'l1', versao: 2, campos: { dbo: q }, campos_identidade: { data_coleta: { top: .1 } } })
})

test('recusa do banco aparece em português e o formulário continua aberto', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p1', erros: { agua_atualizar_ponto: 'REAUTH_NECESSARIA' } })
  await acao(page, 'editar')
  await page.fill('#pt-nome', 'Outro')
  await salvar(page)
  await confirmar(page)
  await expect(page.locator('body')).toContainText('a confirmação da senha venceu')
  await expect(page.locator('#pt-nome')).toHaveValue('Outro')
  await salvar(page)
  await expect(page.locator('#reaut-senha')).toBeVisible()          // pede a senha de novo
})

test('quem só vê não recebe botão de mudar; sem acesso não vê a lista', async ({ page, context }) => {
  await F.pontos(page, { nivel: 'visualizar', busca: '?item=p1' })
  await expect(det(page)).toContainText('Cidade A')
  await expect(page.locator('[data-cad-novo]')).toHaveCount(0)
  await expect(det(page).locator('[data-imt-acao]')).toHaveCount(0)
  const outra = await context.newPage()
  await F.pontos(outra, { nivel: 'sem_acesso' })
  await expect(outra.locator('.fade-in')).toContainText('Você não tem acesso')
})

test('parte que não carregou é dita na tela', async ({ page }) => {
  await F.pontos(page, { busca: '?item=p1', falha: { vw_agua_coletas_detalhe: 'fora do ar' } })
  await expect(page.locator('#cad-falha')).toContainText('As coletas não carregaram')
  await expect(det(page)).toContainText('As coletas não carregaram')
  await expect(page.locator('#aptp-grupos')).not.toContainText('0 coletas')
})

test('etiquetas: buscar, marcar e gerar o PDF; código parado há mais de 30 dias em destaque', async ({ page }) => {
  await F.pontos(page, { busca: '#etiquetas' })                     // link antigo
  await expect(page.locator('#etq-pendentes .imt-alerta')).toHaveText('há 40 dias')
  await expect(page.locator('#etq-btn-gerar')).toBeDisabled()
  await page.click('#etq-form [type=submit]')
  await page.check('#etq-todas')
  await expect(page.locator('#etq-btn-gerar')).toContainText('3 etiquetas')
  await page.locator('#etq-achadas tbody input').first().uncheck()
  await expect(page.locator('#etq-btn-gerar')).toContainText('2 etiquetas')
  const baixa = page.waitForEvent('download')
  await page.click('#etq-btn-gerar')
  expect((await baixa).suggestedFilename()).toBe('etiquetas-2026-12-16.pdf')
})

test('capacitação: título do guia do próprio site, uma linha por pessoa', async ({ page }) => {
  await F.pontos(page, { busca: '?ver=capacitacao' })
  await expect(page.locator('#cap-lista li')).toHaveCount(1)
  await expect(page.locator('#cap-lista')).toContainText('Fazer uma coleta')
  await page.selectOption('#cap-escopo', 'agua-mesa')
  await expect.poll(async () => (await pedidos(page, 'capacitacao_relatorio')).map(p => p.args.p_escopo)).toEqual(['agua-app', 'agua-mesa'])
})

const CASOS = [['pontos', '?item=p1', ''], ['pontos', '?item=p1', 'editar'], ['pontos', '?item=p1', 'conferir'], ['pontos', '', 'novo'], ['pontos', '?ver=labs&item=l1', ''], ['pontos', '?ver=sondas&item=s1', 'editar'],
  ['pontos', '?ver=gabaritos&item=g1', ''], ['pontos', '?ver=gabaritos', 'novo'], ['pontos', '?ver=etiquetas', ''], ['pontos', '?ver=capacitacao', '']]
for (const [largura, tema] of [[1366, 'claro'], [1366, 'escuro'], [390, 'claro'], [320, 'escuro']]) {
  test(`letra, contraste, largura e alvo de toque — ${largura}px ${tema}`, async ({ page }) => {
    test.setTimeout(120000)
    await aparencia(page, F, CASOS, { tema, largura, semLista: /etiquetas|capacitacao/ })
  })
}
