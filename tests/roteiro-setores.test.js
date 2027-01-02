// ── Primeiros cadastros, etapa 2: DEUC, Brigadas, Biomonitor, Água, estações e Diagnóstico ──
// Executar: npx playwright test tests/roteiro-setores.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL com o banco falso de tests/fixtures/roteiro.js. As contas de cada passo são testadas no banco em supabase/tests/roteiro.
//
// O QUE ESTE TESTE TRAVA
// 1. Uma brigada por vez; "Preencher todos" só copia para as linhas, e cada uma pode ser mudada antes de salvar.
// 2. Quem saiu da brigada é encerrado, quem continua ganha data nova; nada é gravado de quem ficou em "Ainda não sei".
// 3. Quem chefia fica com a função Chefe de brigada: sem ela o aplicativo não mostra a brigada inteira.
// 4. A senha provisória aparece mesmo quando outra linha é recusada.
// 5. Cota, posição, datas e contato são gravados pelos campos da tela de origem, com as mesmas recusas.
// 6. No Diagnóstico, nem o Super Admin preenche: a tela diz com quem está.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { roteiro, ID } = require('./fixtures/roteiro.js')
const { pedidos } = require('./fixtures/banco-falso.js')
const textosRuins = require('./fixtures/contraste.js')
const { rotAcaba, rotTemporada } = require('../js/roteiro.js')

const feitos = (...l) => l.map(passo => ({ passo, como: 'dado', em: '2026-12-10T12:00:00Z' }))
const de = (...quem) => ({ eu: [{ super: false, quem }] })
const passo = (page, k) => page.locator(`.rot-item[data-p="${k}"]`), tit = page => page.locator('#rot-tit'), aviso = page => page.locator('.rot-ult'), acao = (page, a) => page.locator(`#rot-passo [data-rot="${a}"]`)
const linha = (page, nome) => page.locator('.rot-l[data-i]', { hasText: nome }), nomes = page => page.locator('.rot-l[data-i] b'), cad = (l, k) => l.locator(`[data-cad="${k}"]`), avisou = page => page.locator('body > div[style*="z-index:9999"], body > div[style*="z-index: 9999"]').last()
const args = async (page, fn) => (await pedidos(page, fn)).map(r => r.args), semErro = page => expect(page.__erros).toEqual([])
const abre = async (page, k) => { await passo(page, k).click(); await page.locator('#rot-passo .rot-acoes').waitFor() }
const funcao = (page, nome, responde) => page.route(`**/functions/v1/${nome}`, r => r.fulfill({ ...responde(r.request().postDataJSON() || {}), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }))

test('datas da temporada: as da última, tantos anos depois quantos faltarem', () => {
  expect(rotAcaba('2027-01-15', '2026-12-16')).toBe(true); expect(rotAcaba('2027-01-16', '2026-12-16')).toBe(false); expect(rotAcaba(null, '2026-12-16')).toBe(true)
  expect(rotTemporada('2026-06-10', '2026-12-31', '2026-12-16')).toEqual({ inicio: '2027-06-10', fim: '2027-12-31' }); expect(rotTemporada('2023-06-10', '2024-02-29', '2026-12-16')).toEqual({ inicio: '2026-06-10', fim: '2027-02-28' }); expect(rotTemporada(null, null, '2026-12-16')).toEqual({ inicio: '', fim: '' })
})

test('Brigadas, do começo ao fim: temporada, quem continua, chefe, equipe, contato e acesso', async ({ page }) => {
  test.slow()
  await roteiro(page, { x: de('brigadas'), perfil: 'gestor' }); await expect(tit(page)).toHaveText('Quando é a próxima temporada de cada brigada?'); await expect(passo(page, 'contratos-brigada')).toBeDisabled(); await expect(passo(page, 'equipe-brigada')).toContainText('depois de contrato')
  // temporada: vem com as datas do ano seguinte; data que acaba logo é recusada
  const norte = linha(page, 'Brigada Norte'); await expect(norte).toContainText('Termina em 31/12/2026'); await expect(cad(norte, 'temporada_inicio')).toHaveValue('2027-06-10'); await cad(norte, 'temporada_fim').fill('2027-01-10'); await acao(page, 'salvar').click()
  await expect(avisou(page)).toContainText('vem antes do início'); await cad(norte, 'temporada_inicio').fill('2027-01-02'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('termina em menos de 30 dias'); expect(await args(page, 'brigadas.update')).toEqual([])
  await cad(norte, 'temporada_inicio').fill('2027-07-01'); await cad(norte, 'temporada_fim').fill('2027-11-30'); await acao(page, 'salvar').click()
  await expect(tit(page)).toHaveText('Quem continua na brigada?'); expect(await args(page, 'brigadas.update')).toEqual([{ temporada_inicio: '2027-07-01', temporada_fim: '2027-11-30' }, { temporada_inicio: '2027-06-10', temporada_fim: '2027-12-31' }])
  // contratos: uma brigada por vez, "todos" copia e a diferença é na linha
  await expect(page.locator('#ro-parte option')).toHaveText(['Brigada Norte (2)', 'Brigada Sul (1)']); await expect(nomes(page)).toHaveText(['Alda Norte', 'Beto Norte']); await expect(linha(page, 'Alda')).toContainText('terminou em 10/12/2026')
  await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Diga de pelo menos uma pessoa se ela continua')
  await expect(cad(linha(page, 'Alda'), 'ate')).toBeHidden(); await cad(page.locator('.rot-todos'), 'fica').selectOption('sim'); await expect(cad(linha(page, 'Alda'), 'ate')).toHaveValue('2027-11-30'); await cad(linha(page, 'Beto'), 'fica').selectOption('nao'); await expect(cad(linha(page, 'Beto'), 'ate')).toBeHidden()
  await acao(page, 'salvar').click(); await expect(nomes(page)).toHaveText(['Caio Sul']); expect(await args(page, 'brigadistas.update')).toEqual([{ data_fim: '2027-11-30' }, { status: 'encerrado' }]); await expect(page.locator('#ro-parte')).toHaveCount(0); await expect(page.locator('.rot-todos')).toHaveCount(0)
  await cad(linha(page, 'Caio'), 'fica').selectOption('sim'); await cad(linha(page, 'Caio'), 'ate').fill('2026-12-01'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('já passou'); await cad(linha(page, 'Caio'), 'ate').fill('2027-12-31'); await acao(page, 'salvar').click()
  // chefe: só gente da brigada, e quem não tinha a função passa a ter
  await expect(tit(page)).toHaveText('Quem chefia cada brigada?'); await expect(nomes(page)).toHaveText(['Brigada Sul']); await expect(page.getByLabel('Chefe da Brigada Sul').locator('option')).toHaveText(['Ainda não sei', 'Caio Sul (Brigadista)', 'Dina Sul (Brigadista)', 'Edu Sul (Motorista)'])
  await page.getByLabel('Chefe da Brigada Sul').selectOption(ID(613)); await acao(page, 'salvar').click(); await expect(tit(page)).toHaveText('Qual é a equipe de cada brigadista?')
  expect((await args(page, 'brigadistas.update')).at(-1)).toEqual({ funcao: 'chefe_brigada' }); expect((await args(page, 'brigadas.update')).at(-1)).toEqual({ chefe_id: ID(613) })
  await expect(nomes(page)).toHaveText(['Caio Sul']); await expect(page.getByLabel('Equipe de Caio Sul').locator('option')).toHaveText(['Sem equipe', 'Equipe A', 'Equipe B']); await page.getByLabel('Equipe de Caio Sul').selectOption(ID(607)); await acao(page, 'salvar').click()
  // contato: o telefone é o que vale
  await expect(tit(page)).toHaveText('Quem avisar se acontecer algo em campo?'); await cad(linha(page, 'Alda'), 'contato_emergencia_nome').fill('Irmã da Alda'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Telefone')
  await cad(linha(page, 'Alda'), 'contato_emergencia_telefone').fill('(68) 5555-0100'); await acao(page, 'salvar').click(); await expect(nomes(page)).toHaveText(['Caio Sul', 'Dina Sul', 'Edu Sul']); expect((await args(page, 'brigadistas.update')).at(-1)).toEqual({ contato_emergencia_nome: 'Irmã da Alda', contato_emergencia_telefone: '(68) 5555-0100' })
  semErro(page)
})

test('trocar de brigada com algo digitado pergunta antes; sem nada, troca direto', async ({ page }) => {
  await roteiro(page, { x: { ...de('brigadas'), feitos: feitos('temporada') }, perfil: 'gestor' }); await page.locator('#ro-parte').selectOption('Brigada Sul'); await expect(nomes(page)).toHaveText(['Caio Sul']); await cad(linha(page, 'Caio'), 'fica').selectOption('nao')
  await page.locator('#ro-parte').selectOption('Brigada Norte'); await page.getByRole('button', { name: 'Continuar digitando' }).click(); await expect(page.locator('#ro-parte')).toHaveValue('Brigada Sul'); await expect(cad(linha(page, 'Caio'), 'fica')).toHaveValue('nao')
  await page.locator('#ro-parte').selectOption('Brigada Norte'); await page.getByRole('button', { name: 'Descartar' }).click(); await expect(nomes(page)).toHaveText(['Alda Norte', 'Beto Norte']); await expect(page.locator('#ro-parte')).toBeFocused(); semErro(page)
})

test('acessos: a senha provisória aparece, mesmo quando outra pessoa é recusada', async ({ page }) => {
  const x = { ...de('brigadas', 'biomonitor'), feitos: feitos('temporada', 'contratos-brigada') }
  await roteiro(page, { x, perfil: 'gestor' }); await funcao(page, 'gerar-login-brigadista', b => ({ json: { nome: 'Dina Sul', login: '00000000191', login_por_cpf: true, senha_temp: 'prov-' + b.brigadista_id.slice(-3) } }))
  await abre(page, 'acesso-brigada'); await expect(nomes(page)).toHaveText(['Dina Sul']); await expect(page.locator('.rot-l')).toContainText('Brigadista · Brigada Sul'); await acao(page, 'salvar').click(); await expect(page.locator('.imt-janela')).toContainText('prov-613'); await expect(page.locator('.imt-janela')).toContainText('00000000191'); semErro(page)
  await roteiro(page, { x: { ...x, monitores: [{ id: ID(620), nome_completo: 'Fia Monitora', grupo_id: ID(625), funcao: 'monitor', status: 'ativo', usuario_id: null }, { id: ID(621), nome_completo: 'Gil Monitor', grupo_id: null, status: 'ativo', usuario_id: null }, { id: ID(622), nome_completo: 'Hugo Vencido', grupo_id: null, status: 'ativo', usuario_id: null, data_fim: '2026-12-15' }], feitos: feitos('temporada', 'contratos-brigada', 'contratos-monitor') }, perfil: 'gestor' })
  await funcao(page, 'gerar-login-monitor', b => b.email.startsWith('fia') ? { json: { nome: 'Fia Monitora', email: b.email, senha_temp: 'prov-fia' } } : { status: 409, json: { error: 'Este e-mail já é de outra conta.' } })
  await abre(page, 'acesso-monitor'); await expect(nomes(page)).toHaveText(['Fia Monitora', 'Gil Monitor']); await expect(linha(page, 'Fia')).toContainText('Grupo do Rio'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Escreva o e-mail de pelo menos uma pessoa')
  await page.getByLabel('E-mail de Fia Monitora').fill('fia.exemplo'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Confira o e-mail: fia.exemplo'); await page.getByLabel('E-mail de Fia Monitora').fill('fia@exemplo.invalid'); await page.getByLabel('E-mail de Gil Monitor').fill('gil@exemplo.invalid'); await acao(page, 'salvar').click()
  await expect(page.locator('.imt-janela')).toContainText('prov-fia'); await expect(page.locator('.imt-janela')).toContainText('fia@exemplo.invalid'); await expect(linha(page, 'Gil').locator('.rot-l-erro')).toContainText('já é de outra conta')
})

test('estações: só a que tem cota, com a mesma recusa da tela; a posição vai como ponto', async ({ page }) => {
  await roteiro(page, { x: de('bacias'), perfil: 'tecnico' }); await expect(tit(page)).toHaveText('Em que nível cada rio vira risco de cheia?'); await expect(nomes(page)).toHaveText(['Porto de Teste'])
  const l = linha(page, 'Porto'); await cad(l, 'cota_atencao_cm').fill('1300'); await cad(l, 'cota_alerta_cm').fill('1200'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('A cota de alerta precisa ser maior'); expect(await args(page, 'rh_estacoes.update')).toEqual([])
  await cad(l, 'cota_alerta_cm').fill('1350'); await acao(page, 'salvar').click(); await expect(tit(page)).toHaveText('Onde fica cada estação?'); expect(await args(page, 'rh_estacoes.update')).toEqual([{ cota_atencao_cm: 1300, cota_alerta_cm: 1350 }])
  await expect(nomes(page)).toHaveText(['Porto de Teste', 'Só Chuva']); const c = linha(page, 'Só Chuva').locator('input[data-cad]'); await c.first().fill('-9.97'); await acao(page, 'salvar').click(); expect(await args(page, 'rh_estacoes.update')).toHaveLength(1)   // só a latitude não serve
  await c.nth(1).fill('-67.81'); await acao(page, 'salvar').click(); await expect(nomes(page)).toHaveText(['Porto de Teste']); expect((await args(page, 'rh_estacoes.update'))[1]).toEqual({ geom: 'SRID=4326;POINT(-67.81 -9.97)' }); semErro(page)
})

test('água: os pontos abrem na tela deles; a campanha só aceita datas da época', async ({ page }) => {
  await roteiro(page, { x: de('agua'), perfil: 'tecnico' }); await expect(tit(page)).toHaveText('Alguém já conferiu estes pontos em campo?'); await expect(page.getByRole('link', { name: 'Abrir Ponto da Ponte' })).toHaveAttribute('href', `agua-pontos.html?item=${ID(640)}&roteiro=1`)
  await abre(page, 'campanha-agua'); const c = k => page.locator(`#ro-${k}`); await c('inicio').fill('2020-01-01'); await c('fim').fill('2020-01-05'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Para esta campanha, use datas de'); expect(await args(page, 'agua_campanha_salvar')).toEqual([])
  const de2 = (await avisou(page).textContent()).match(/de (\d\d)\/(\d\d)\/(\d{4}) a/), dia = `${de2[3]}-${de2[2]}-${de2[1]}`; await c('inicio').fill(dia); await c('fim').fill(dia); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('Datas da próxima campanha: feito')
  expect((await args(page, 'agua_campanha_salvar'))[0]).toMatchObject({ p_inicio: dia, p_fim: dia, p_pontos: null }); semErro(page)
})

test('unidades: só a situação que mudou, contato de trabalho e o ano do plano', async ({ page }) => {
  await roteiro(page, { x: de('unidades', 'monitoramento'), perfil: 'gestor' }); await expect(tit(page)).toHaveText('O Jurídico já revisou os textos dos pedidos ao IMAC?'); await expect(page.locator('#rot-passo .cad-itens li')).toHaveCount(2); await expect(page.locator('#rot-passo .cad-itens')).toContainText('Minuta, versão 2')
  await abre(page, 'situacao-uc'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('use “Não se aplica”'); await page.getByLabel('Situação de Parque de Teste').selectOption('regularizada'); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('Situação das unidades estaduais: feito'); expect(await args(page, 'unidades_conservacao.update')).toEqual([{ status: 'regularizada' }])
  await abre(page, 'contato-uc'); await cad(linha(page, 'APA Lago'), 'telefone_contato').fill('(68) 3333-0000'); await cad(linha(page, 'Parque'), 'email_contato').fill('sem arroba'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText(/e-mail/i); await cad(linha(page, 'Parque'), 'email_contato').fill('parque@exemplo.invalid'); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('feito')
  await abre(page, 'plano-manejo'); await expect(nomes(page)).toHaveText(['Parque de Teste']); await cad(linha(page, 'Parque'), 'plano_manejo_ano').fill('20'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Confira o ano'); await cad(linha(page, 'Parque'), 'plano_manejo_ano').fill('2010'); await acao(page, 'salvar').click(); await expect(aviso(page)).toContainText('feito')
  expect((await args(page, 'unidades_conservacao.update')).slice(1)).toEqual([{ telefone_contato: '(68) 3333-0000' }, { email_contato: 'parque@exemplo.invalid' }, { plano_manejo_ano: 2010 }]); semErro(page)
})

test('Diagnóstico: quem gere abre a tela; o Super Admin só acompanha', async ({ page }) => {
  await roteiro(page, { x: de('socio'), perfil: 'tecnico' }); await expect(page.locator('#rot-passo a.btn-primary')).toHaveAttribute('href', 'socio-questionarios.html?roteiro=1'); await expect(passo(page, 'campanha-socio')).toBeDisabled()
  await roteiro(page, { x: { gente: [{ quem: 'socio', id: ID(3), nome: 'Bruno Reis' }] } }); await abre(page, 'questionario'); await expect(page.locator('#rot-passo')).toContainText('Está com Bruno Reis. Só quem cuida do questionário pode fazer.'); await expect(page.locator('#rot-passo .btn-primary')).toHaveCount(0); await expect(acao(page, 'passar')).toBeVisible()
  await roteiro(page); await abre(page, 'questionario'); await expect(page.locator('#rot-passo')).toContainText('Ninguém cuida deste levantamento ainda'); await expect(page.locator('#rot-passo a.btn-primary')).toHaveText('Abrir Questionários'); semErro(page)
})

test('faixa nos módulos que ainda não dá para usar', async ({ page }) => {
  for (const [tela, texto] of [['admin-brigadas', 'Brigadas: faltam 3 cadastros'], ['admin-biomonitor', 'Biomonitor: falta 1 cadastro'], ['rh-estacoes', 'Plataformas de Coleta: falta 1 cadastro']]) { await roteiro(page, { tela }); await expect(page.locator('#rot-faixa'), tela).toContainText(texto) }
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390]) test(`aparência ${tema} ${largura}px`, async ({ page }) => {
  test.slow(); await roteiro(page, { tema, largura, x: { feitos: feitos('temporada', 'contratos-brigada') } })
  const ver = async k => {
    await page.waitForTimeout(260); expect.soft(await textosRuins(page, '.fade-in *:not(:disabled, :disabled *)'), k).toEqual([]); expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${k} rola de lado`).toBeLessThanOrEqual(0)
    if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/${k}-${tema}-${largura}.png`, fullPage: true })
  }
  for (const k of ['chefe-brigada', 'equipe-brigada', 'contato-emergencia', 'acesso-brigada', 'acesso-monitor', 'cotas', 'lugar-estacao', 'lugar-ponto', 'campanha-agua', 'situacao-uc', 'contato-uc', 'modelos-imac', 'questionario']) { await abre(page, k); await ver(k) }
  await roteiro(page, { tema, largura, x: { feitos: feitos('temporada') } }); await abre(page, 'contratos-brigada'); await cad(page.locator('.rot-todos'), 'fica').selectOption('sim'); await ver('contratos-brigada')
})
