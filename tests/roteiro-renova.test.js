// ── Primeiros cadastros, etapa 3: foto e telefone, o que vence todo ano, prazos da norma e relatório dos rios ──
// Executar: npx playwright test tests/roteiro-renova.test.js   (servidor estático na raiz, porta 5500)
// Página REAL com o banco falso de tests/fixtures/roteiro.js; a rotina dos avisos é testada no banco (supabase/tests/roteiro).
//
// O QUE ESTE TESTE TRAVA
// 1. Foto e telefone são opcionais: "Não quero informar" vale só para a pessoa, sem motivo, e ela pode voltar atrás.
// 2. O aviso do sino abre a mesma pergunta, sozinha na tela, com quem vence em 30 dias, mesmo com o passo já feito.
// 3. Quem não cuida do assunto não vê a lista. Prazo só é gravado se a pessoa marcar que conferiu.
// 4. Relatório dos rios: escondido enquanto as estações não têm leitura; endereço errado não passa.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const { roteiro, dados, ID, EU } = require('./fixtures/roteiro.js')
const { pedidos } = require('./fixtures/banco-falso.js')
const textosRuins = require('./fixtures/contraste.js')

const feitos = (...l) => l.map(passo => ({ passo, como: 'dado', em: '2026-12-10T12:00:00Z' })), de = (...quem) => ({ eu: [{ super: false, quem }] })
const passo = (page, k) => page.locator(`.rot-item[data-p="${k}"]`), tit = page => page.locator('#rot-tit'), acao = (page, a) => page.locator(`#rot-passo [data-rot="${a}"]`), linha = (page, nome) => page.locator('.rot-l[data-i]', { hasText: nome }), nomes = page => page.locator('.rot-l[data-i] b')
const cad = (l, k) => l.locator(`[data-cad="${k}"]`), avisou = page => page.locator('body > div[style*="z-index:9999"], body > div[style*="z-index: 9999"]').last(), args = async (page, fn) => (await pedidos(page, fn)).map(r => r.args), semErro = page => expect(page.__erros).toEqual([])
const noMenu = page => page.locator('#sidebar .nav-item[href$="/primeiros-cadastros.html"]')

test('foto e telefone: abre Meu perfil e confere sozinho quando a janela fecha', async ({ page }) => {
  await roteiro(page, { x: de(), perfil: 'tecnico' }); await expect(tit(page)).toHaveText('Quer pôr sua foto e seu telefone?'); await expect(page.locator('#rot-passo .cad-itens')).toContainText('Ainda não tem')
  await acao(page, 'fazer').click(); await page.locator('#pf-tel').fill('(68) 5555-0100'); await page.locator('#perfil-overlay').getByRole('button', { name: /Salvar/ }).click()
  await expect(page.locator('#rot-passo .cad-itens')).toContainText('(68) 5555-0100'); await expect(tit(page)).toHaveText('Quer pôr sua foto e seu telefone?')   // falta a foto: continua, mas é opcional
  await acao(page, 'nao').click(); await expect(tit(page)).toHaveText('Tudo pronto'); expect(await args(page, 'roteiro_nao_se_aplica')).toEqual([{ p_passo: 'perfil', p_motivo: null }]); await expect(page.locator('.rot-ult')).toContainText('ficam em Meu perfil')
  await page.locator('.rot-feitos summary').click(); await expect(page.locator('.rot-feitos')).toContainText('você preferiu não informar'); await page.getByRole('button', { name: 'Perguntar de novo: Sua foto e seu telefone' }).click(); await expect(tit(page)).toHaveText('Quer pôr sua foto e seu telefone?'); semErro(page)
})

test('é a última pergunta de cada pessoa, e não trava nada', async ({ page }) => {
  await roteiro(page, { x: de('agua'), perfil: 'tecnico' }); await expect(page.locator('.rot-item').last()).toContainText('Sua foto e seu telefone'); await expect(page.locator('.rot-item').last()).toContainText('Você'); await expect(tit(page)).not.toHaveText('Quer pôr sua foto e seu telefone?')
})

test('contrato dos monitores: quem continua, e só depois o acesso', async ({ page }) => {
  const monitores = [['Fia Monitora', '2026-12-10', ID(625)], ['Gil Monitor', '2026-12-10', ID(625)], ['Hugo Longe', '2027-01-10', null]].map(([nome_completo, data_fim, grupo_id], i) => ({ id: ID(620 + i), nome_completo, data_fim, grupo_id, funcao: 'monitor', status: 'ativo', usuario_id: null }))
  await roteiro(page, { x: { ...de('biomonitor'), monitores }, perfil: 'gestor' }); await expect(tit(page)).toHaveText('Quem continua como monitor?'); await expect(nomes(page)).toHaveText(['Fia Monitora', 'Gil Monitor']); await expect(passo(page, 'acesso-monitor')).toBeDisabled()
  await cad(page.locator('.rot-todos'), 'fica').selectOption('sim'); await expect(cad(linha(page, 'Fia'), 'ate')).toHaveValue('2027-12-20'); await cad(linha(page, 'Gil'), 'fica').selectOption('nao'); await acao(page, 'salvar').click(); await expect(tit(page)).toHaveText('Qual é o e-mail de cada monitor?')
  expect(await args(page, 'monitores_biodiversidade.update')).toEqual([{ data_fim: '2027-12-20' }, { status: 'encerrado' }]); semErro(page)
})

test('do sino: a pergunta abre sozinha, com quem vence em 30 dias, mesmo já feita', async ({ page }) => {
  const x = { ...de('brigadas'), feitos: feitos('temporada', 'contratos-brigada') }, d = dados()
  x.brigadistas = d.brigadistas.map(p => ({ ...p, data_fim: { 'Alda Norte': '2026-12-31', 'Beto Norte': '2027-01-15', 'Caio Sul': '2027-01-16' }[p.nome_completo] || null }))
  await roteiro(page, { x, perfil: 'gestor', busca: '?rever=contratos-brigada' }); await expect(tit(page)).toHaveText('Quem continua na brigada?'); await expect(nomes(page)).toHaveText(['Alda Norte', 'Beto Norte']); await expect(linha(page, 'Alda')).toContainText('termina em 31/12/2026')
  await expect(page.locator('.rot-lista')).toHaveCount(0); await expect(acao(page, 'adiar')).toHaveCount(0); await expect(acao(page, 'nao')).toHaveCount(0)
  await cad(page.locator('.rot-todos'), 'fica').selectOption('sim'); for (const n of ['Alda', 'Beto']) await cad(linha(page, n), 'ate').fill('2027-12-31'); await acao(page, 'salvar').click(); await expect(page.locator('#rot-passo')).toContainText('Nada para renovar agora.'); await expect(acao(page, 'salvar')).toHaveCount(0)
  expect(await args(page, 'brigadistas.update')).toEqual([{ data_fim: '2027-12-31' }, { data_fim: '2027-12-31' }]); expect(new URL(page.url()).searchParams.get('rever')).toBe('contratos-brigada'); semErro(page)
  await roteiro(page, { x: { ...x, eu: [{ super: false, quem: ['agua'] }] }, perfil: 'tecnico', busca: '?rever=contratos-brigada' }); await expect(tit(page)).toHaveText('Este cadastro é de outra pessoa'); await expect(page.locator('.rot-l')).toHaveCount(0)
  await roteiro(page, { x, perfil: 'gestor', busca: '?rever=constructor' }); await expect(page.locator('.rot-lista')).toBeVisible()   // endereço estranho abre o roteiro normal
})

test('prazos da norma: só vai o que foi marcado; depois dá para corrigir pelo mesmo endereço', async ({ page }) => {
  await roteiro(page, { x: de('pesquisa'), perfil: 'gestor' }); await expect(tit(page)).toHaveText('Os prazos da pesquisa estão como na norma?'); await expect(nomes(page)).toHaveText(['A SEMA analisa o pedido', 'O pesquisador entrega os termos assinados']); await expect(linha(page, 'termos')).toContainText('A norma não fixa: quem decide é a SEMA')
  await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Marque os prazos que você conferiu'); const l = linha(page, 'analisa o pedido'); await cad(l, 'dias').fill('400'); await cad(l, 'conferido').check(); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('de 1 a 365'); await cad(l, 'dias').fill('45'); await cad(l, 'uteis').selectOption('sim'); await acao(page, 'salvar').click()
  await expect(nomes(page)).toHaveText(['O pesquisador entrega os termos assinados']); expect(await args(page, 'pesq_prazo_conferir')).toEqual([{ p_chave: 'analise', p_dias: 45, p_uteis: true }])
  await page.locator('[data-rot-todas]').check(); await acao(page, 'salvar').click(); await expect(page.locator('.rot-ult')).toContainText('Prazos da norma de pesquisa: feito')
  await roteiro(page, { x: { ...de('pesquisa'), feitos: feitos('prazos-pesquisa') }, perfil: 'gestor', busca: '?rever=prazos-pesquisa' }); await expect(nomes(page)).toHaveCount(3); await expect(linha(page, 'ida a campo')).toContainText('conferido'); semErro(page)
})

test('relatório dos rios: só pergunta com leitura; endereço errado não passa; a lista pode ficar vazia depois', async ({ page }) => {
  await roteiro(page, { x: de('bacias'), perfil: 'tecnico' }); await expect(page.locator('.rot-item')).toHaveCount(3); await expect(passo(page, 'relatorio-rios')).toHaveCount(0)
  await roteiro(page, { x: { ...de('bacias'), leituras: 1 }, perfil: 'tecnico' }); await passo(page, 'relatorio-rios').click(); const c = page.locator('#ro-emails'); await c.fill('setor@exemplo.invalid\nsem arroba'); await acao(page, 'salvar').click(); await expect(avisou(page)).toContainText('Confira o e-mail: sem arroba')
  await c.fill('setor@exemplo.invalid\noutro@exemplo.invalid'); await acao(page, 'salvar').click(); await expect(page.locator('.rot-ult')).toContainText('feito'); expect((await args(page, 'rh_relatorio_emails_salvar'))[0]).toEqual({ p_emails: ['setor@exemplo.invalid', 'outro@exemplo.invalid'] })
  await roteiro(page, { x: { ...de('bacias'), emails: ['setor@exemplo.invalid'] }, perfil: 'tecnico', busca: '?rever=relatorio-rios' }); await expect(c).toHaveValue('setor@exemplo.invalid'); await c.fill(''); await acao(page, 'salvar').click(); await expect(c).toHaveValue(''); expect((await args(page, 'rh_relatorio_emails_salvar'))[0]).toEqual({ p_emails: [] }); semErro(page)
})

test('quem não cadastra nada e já tem foto e telefone não vê o item no menu', async ({ page }) => {
  const d = dados(), usuarios = d.usuarios.map(u => u.id === EU ? { ...u, foto_url: 'x', telefone: '1' } : u)
  await roteiro(page, { x: { ...de(), usuarios }, perfil: 'tecnico', tela: 'dashboard' }); await expect(page.locator('#vg-kpis .kpi-valor').first()).not.toHaveText('—'); await expect(noMenu(page)).toBeHidden()
})

for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390]) test(`aparência ${tema} ${largura}px`, async ({ page }) => {
  test.slow()
  const ver = async k => {
    await page.locator('#rot-passo .rot-acoes').waitFor(); await page.waitForTimeout(260); expect.soft(await textosRuins(page, '.fade-in *:not(:disabled, :disabled *)'), k).toEqual([]); expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${k} rola de lado`).toBeLessThanOrEqual(0)
    if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/e3-${k}-${tema}-${largura}.png`, fullPage: true })
  }
  await roteiro(page, { tema, largura, x: { ...de('pesquisa', 'bacias'), leituras: 1 }, perfil: 'gestor' }); for (const k of ['prazos-pesquisa', 'relatorio-rios', 'perfil']) { await passo(page, k).click(); await ver(k) }
  await roteiro(page, { tema, largura, x: { ...de('brigadas'), feitos: feitos('temporada', 'contratos-brigada') }, perfil: 'gestor', busca: '?rever=temporada' }); await ver('rever-temporada')
})
