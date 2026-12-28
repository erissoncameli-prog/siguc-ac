// ── SIGUC · Diagnóstico Socioeconômico, mesa: campanhas, fichas, números e planilha (js/socio-campanhas.js, js/socio-fichas.js, js/socio-indicadores.js) ──
// Executar: npx playwright test tests/socio-mesa-fase4.test.js   (servidor estático na raiz, porta 5500)
//
// Acesso, transições de situação e o que a identificação esconde moram no BANCO (supabase/tests/socio). O QUE ESTE TESTE TRAVA é a tela:
// 1. Campanha: com ficha enviada, versão e início não mudam; encerrada com o prazo vencido não oferece reabrir (o banco recusaria).
// 2. Ficha: respostas com a estrutura aplicada, devolver exige motivo, validar passa para a seguinte, comunidade nova num passo só.
// 3. Leitor não vê identificação, foto nem botão de validação. Lista sem o corte de 1.000 da API.
// 4. Números: menos de 5 fichas = só a contagem; texto escrito nunca aparece. Planilha com rótulos, nunca com o código interno.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
test.use({ timezoneId: 'America/Rio_Branco' })
const F = require('./fixtures/socio-mesa.js')
const { pedidos, dia, em } = F

const det = page => page.locator('.imt-det').filter({ visible: true })
const acao = (page, a) => det(page).locator(`[data-imt-acao="${a}"]`).first().click()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).click()
const dialogo = page => page.locator('.jan-dialogo')
const avisa = (page, t) => expect(page.getByText(t).last()).toBeVisible()
const ultimo = async (page, fn) => (await pedidos(page, fn)).at(-1)?.args
const leitor = t => { t.cat = [F.quest('q1', 'DSA', 'Diagnóstico de domicílios', { pode_gerir: false })] }
test.afterEach(async ({ page }) => { expect(page.__erros || []).toEqual([]) })

// ── Campanhas ──
test('campanhas: o grupo diz o que fazer, e nova campanha envia o lugar marcado', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=campanhas' })
  const g = n => page.locator('#socc-grupos .imt-grupo', { hasText: n })
  await expect(g('O período acabou')).toContainText('Campanha antiga')
  await expect(g('Para abrir')).toContainText('Campanha Purus')
  await expect(g('Em campo')).toContainText('Campanha Juruá')
  await page.locator('[data-cad-novo="socc"]').filter({ visible: true }).click()
  await page.fill('#sc-nome', 'Campanha nova')
  await page.fill('#sc-inicio', dia(1)); await page.fill('#sc-fim', dia(0))
  await page.locator('#sc-municipios .imt-check', { hasText: 'Rio Branco' }).locator('input').check()
  await salvar(page)
  await avisa(page, 'O fim não pode ser antes do início')
  await page.fill('#sc-fim', dia(30))
  await salvar(page)
  await expect(det(page)).toContainText('Montar a equipe')
  expect(await ultimo(page, 'socio_salvar_campanha')).toEqual({ p_id: null, p_instrumento: 'q1', p_questionario: 'v1', p_nome: 'Campanha nova', p_inicio: dia(1), p_fim: dia(30), p_exige_municipio: true, p_exige_uc: false, p_municipios: ['1200401'], p_ucs: [] })
})

test('campanha com ficha enviada: versão e início travados, e o resto do cadastro vai junto', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=campanhas&item=c1' })
  await acao(page, 'editar')
  await expect(page.locator('#sc-questionario_id')).toBeDisabled()
  await expect(page.locator('#sc-inicio')).toBeDisabled()
  await page.fill('#sc-fim', dia(45))
  await salvar(page)
  await expect.poll(() => ultimo(page, 'socio_salvar_campanha')).toMatchObject({ p_id: 'c1', p_questionario: 'v1', p_nome: 'Campanha Juruá', p_inicio: dia(-20), p_fim: dia(45), p_municipios: ['1200203'] })
})

test('equipe: só quem entrou ou saiu vai ao banco; com equipe, dá para abrir', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=campanhas&item=c2' })
  await expect(det(page)).toContainText('Sem equipe, ninguém vê')
  await page.locator('#socc-passo [data-imt-acao="equipe"]').click()
  await page.locator('#se-quem .imt-check', { hasText: 'Pessoa Três' }).locator('input').check()
  await salvar(page)
  await expect(det(page).locator('[data-imt-acao="abrir"]')).toBeVisible()
  expect((await pedidos(page, 'socio_definir_aplicador')).map(r => r.args)).toEqual([{ p_campanha: 'c2', p_usuario: 'u3', p_incluir: true }])
  await acao(page, 'abrir')
  await expect(dialogo(page)).toContainText('1 pessoa passa a ver')
  await dialogo(page).getByRole('button', { name: 'Abrir' }).click()
  await expect.poll(() => ultimo(page, 'socio_situacao_campanha')).toEqual({ p_id: 'c2', p_situacao: 'aberta' })
})

test('encerrada com o prazo vencido não oferece reabrir; dentro do prazo, sim', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=campanhas&item=c4', mudar: t => t.camps.push(F.campanha('c5', 'q1', 'Encerrada cedo', { situacao: 'encerrada' })) })
  await expect(det(page)).toContainText('crie outra campanha')
  await expect(det(page).locator('[data-imt-acao="abrir"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver as encerradas (2)' }).click()
  await page.locator('#socc-grupos .imt-abre', { hasText: 'Encerrada cedo' }).click()
  await expect(det(page).locator('[data-imt-acao="abrir"]')).toHaveText('Reabrir a campanha')
})

// ── Fichas ──
test('conferir pelo questionário abre as fichas já recortadas, as mais antigas primeiro', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q1' })
  await page.locator('#socq-passo').getByRole('button', { name: 'Conferir as fichas' }).click()
  await expect(page.locator('#socf-grupos .imt-linha')).toHaveCount(2)
  await expect(page.locator('#socf-grupos .imt-linha').first()).toContainText('DSA-F1')
  await expect(page.locator('#socf-grupos .imt-linha').first()).toContainText('1 em branco, comunidade para ligar')
})

test('abrir a aba Fichas ou Números direto carrega a lista, uma vez só', async ({ page }) => {
  await F.questionarios(page)
  await expect(page.locator('#socq-grupos .imt-linha').first()).toBeVisible()
  await page.getByRole('tab', { name: /Fichas/ }).click()
  await expect(page.locator('#socf-grupos .imt-linha')).toHaveCount(4)
  await page.getByRole('tab', { name: 'Números' }).click()
  await expect(page.locator('#soc-numeros .kpi-valor').first()).toHaveText('6')
  await page.getByRole('tab', { name: /Fichas/ }).click()
  await expect(page.locator('#socf-grupos .imt-linha')).toHaveCount(4)
  expect((await pedidos(page, 'socio_fichas_lista')).filter(r => r.args.p_instrumento === 'q1').map(r => r.args.p_treino).sort()).toEqual([false, true])
})

test('ficha do gestor: identificação, "Outro" escrito, não respondeu, e a pergunta que não se aplicava fica de fora', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=fichas&item=f1' })
  const d = det(page)
  for (const t of ['Família de Teste', 'Outro: Cacimba', 'Não respondeu', 'Apelido de Teste', 'Uma pergunta não se aplicava', 'P5 em branco']) await expect(d).toContainText(t)
  await expect(d).not.toContainText('É tratada?')
  await expect(d.locator('.imt-fotos img')).toHaveCount(1)
})

test('devolver exige o motivo; validar com pergunta em branco pergunta antes e passa para a seguinte', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=fichas&item=f1' })
  await acao(page, 'devolver')
  await salvar(page)
  await avisa(page, 'Falta preencher: O que precisa corrigir')
  await page.locator('.imt-form [data-imt="cancelar-form"]').click()
  await acao(page, 'validar')
  await expect(dialogo(page)).toContainText('pergunta em branco')
  await dialogo(page).getByRole('button', { name: 'Validar assim mesmo' }).click()
  await expect(det(page).locator('.imt-det-cab')).toContainText('DSA-F2')
  expect(await ultimo(page, 'socio_mudar_status')).toEqual({ p_ficha_id: 'f1', p_status: 'validada', p_motivo: null })
  await acao(page, 'devolver')
  await page.fill('#sf-motivo', 'Faltou perguntar a renda.')
  await salvar(page)
  await expect.poll(() => ultimo(page, 'socio_mudar_status')).toEqual({ p_ficha_id: 'f2', p_status: 'devolvida', p_motivo: 'Faltou perguntar a renda.' })
})

test('comunidade escrita em campo: cadastra e liga num passo só, no município da ficha', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=fichas&item=f1' })
  await acao(page, 'comunidade')
  await expect(page.locator('#sf-com option')).toHaveText(['Escolha…', 'Cadastrar “Vila do Assis”', 'Vila Um'])
  await page.selectOption('#sf-com', 'nova')
  await salvar(page)
  await expect(det(page).locator('[data-imt-acao="comunidade"]')).toHaveCount(0)
  expect(await ultimo(page, 'socio_salvar_comunidade')).toEqual({ p_nome: 'Vila do Assis', p_cd_mun: '1200203', p_uc_id: null })
  expect(await ultimo(page, 'socio_vincular_comunidade')).toEqual({ p_ficha: 'f1', p_comunidade: 'mn' })
})

test('comunidade igual a uma do cadastro já vem escolhida, sem oferecer cadastrar de novo', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=fichas&item=f1', mudar: t => { t.fichas[0].comunidade_nova = 'VILA UM' } })
  await acao(page, 'comunidade')
  await expect(page.locator('#sf-com')).toHaveValue('m1')
  await expect(page.locator('#sf-com')).not.toContainText('Cadastrar')
})

test('leitor: sem identificação, sem fotos, sem validar, sem criar campanha', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=fichas&item=f1', mudar: leitor })
  await expect(det(page)).toContainText('só aparecem para o gestor')
  await expect(det(page)).not.toContainText('Família de Teste')
  await expect(det(page)).not.toContainText('Apelido')
  await expect(det(page).locator('.imt-fotos')).toHaveCount(0)
  await expect(det(page).locator('[data-imt-acao]')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Campanhas' }).click()
  await expect(page.locator('[data-cad-novo="socc"]')).toHaveCount(0)
})

test('mais de 1.000 fichas: a lista traz todas; treino fica à parte', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=fichas', mudar: t => { t.fichas = [...Array.from({ length: 1203 }, (_, i) => F.ficha('x' + i, { status: 'validada', enviado_em: em(-i / 24) })), F.ficha('t1', { treino: true })] } })
  await expect(page.locator('#socf-grupos .imt-grupo-h .imt-n')).toHaveText('1203')
  await expect(page.getByRole('button', { name: 'Ver as de treino (1)' })).toBeVisible()
})

// ── Números ──
async function xlsxTexto(download) {
  const zip = await require('jszip').loadAsync(fs.readFileSync(await download.path()))
  return (await Promise.all(Object.keys(zip.files).filter(n => /sharedStrings|sheet\d/.test(n)).map(n => zip.file(n).async('string')))).join('\n')
}

test('números: valor escrito ao lado da barra, sem Fraunces, e resposta escrita nunca aparece', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=numeros' })
  const cx = page.locator('#soc-numeros')
  await expect(cx.locator('.kpi-valor').first()).toHaveText('6')
  expect(await cx.locator('.kpi-valor').first().evaluate(e => getComputedStyle(e).fontFamily)).not.toMatch(/Fraunces/i)
  await expect(cx.locator('.soc-num', { hasText: 'De onde vem a água?' }).locator('li').first()).toContainText('3 · 60%')
  await expect(cx.locator('.soc-num', { hasText: 'Renda mensal?' })).toContainText('1.100')
  await expect(cx.locator('.soc-num', { hasText: 'Observações' })).toContainText('Resposta escrita: não aparece aqui')
})

test('números: com menos de 5 fichas só a contagem, e a planilha avisa que o município não a recorta', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=numeros' })
  await page.selectOption('#sn-cd_mun', '1200401')
  await expect(page.locator('#soc-numeros')).toContainText('Menos de 5 fichas validadas aqui')
  await expect(page.locator('#soc-numeros .soc-barras')).toHaveCount(0)
  await expect(page.locator('#soc-numeros')).toContainText('não recortam a planilha')
  expect(await ultimo(page, 'socio_indicadores')).toEqual({ p_instrumento: 'q1', p_campanha: null, p_cd_mun: '1200401', p_uc: null })
})

test('planilha do leitor: sem identificação, com rótulos e "Não respondeu"', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=numeros', mudar: leitor })
  await expect(page.locator('#sn-ident')).toHaveCount(0)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sn-exportar')])
  expect(dl.suggestedFilename()).toBe('DSA_fichas.xlsx')
  expect(await ultimo(page, 'socio_exportar')).toEqual({ p_instrumento: 'q1', p_campanha: null, p_identificada: false })
  const txt = await xlsxTexto(dl)
  expect(txt).toContain('Rio')                       // rótulo da opção, não o código
  expect(txt).toContain('Não respondeu')
  expect(txt).not.toMatch(/>_nr<|>rio</)
  expect(txt).not.toMatch(/Entrevistado<|Pessoa Dois/)
})

test('planilha identificada: só o gestor, marcando a caixa, com aviso, e o nome do arquivo diz', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=numeros' })
  await page.check('#sn-ident')
  await page.click('#sn-exportar')
  await expect(dialogo(page)).toContainText('Guarde em lugar restrito')
  const [dl] = await Promise.all([page.waitForEvent('download'), dialogo(page).getByRole('button', { name: 'Exportar assim' }).click()])
  expect(dl.suggestedFilename()).toBe('DSA_fichas_IDENTIFICADA.xlsx')
  expect((await ultimo(page, 'socio_exportar')).p_identificada).toBe(true)
  expect(await xlsxTexto(dl)).toContain('Família de Teste')
})
