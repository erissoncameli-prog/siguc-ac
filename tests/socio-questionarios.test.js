// ── SIGUC · Diagnóstico Socioeconômico, mesa: questionários, versões, equipe, pedidos e comunidades (js/socio-mesa.js, js/socio-versoes.js) ──
// Executar: npx playwright test tests/socio-questionarios.test.js   (servidor estático na raiz, porta 5500)
//
// Quem pode o quê é decidido no BANCO (fn_socio_pode_de; supabase/tests/socio/rodar.sh). O QUE ESTE TESTE TRAVA é a tela:
// 1. Cada questionário num grupo só, com o próximo passo certo; sem acesso só se oferece pedir.
// 2. Escrever as perguntas: conferência do banco, publicar só com tudo salvo, e duas pessoas no mesmo rascunho não se apagam.
// 3. Papéis: chefe já é gestor, só o que mudou vai ao banco, administrador diz o motivo, deixar de ser gestor pergunta antes.
// 4. Pedidos: aprovar nunca passa do prazo pedido, recusar exige motivo. Comunidade tirada de uso volta.
// 5. Erro do banco sem o prefixo técnico. Letra, contraste, largura e alvo de toque.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
test.use({ timezoneId: 'America/Rio_Branco' })
const F = require('./fixtures/socio-mesa.js')
const aparencia = require('./fixtures/aparencia.js')
const { pedidos, EU, em, dia } = F

const det = page => page.locator('.imt-det').filter({ visible: true })
const acao = (page, a) => det(page).locator(`[data-imt-acao="${a}"]`).first().click()
const salvar = page => page.locator('.imt-form [data-ok], .imt-janela [data-ok]').filter({ visible: true }).click()
const dialogo = page => page.locator('.jan-dialogo')
const avisa = (page, t) => expect(page.getByText(t).last()).toBeVisible()
const papel = (page, n) => page.locator('#sp-papeis .imt-check', { hasText: n }).locator('input')
const ultimo = async (page, fn) => (await pedidos(page, fn)).at(-1)?.args
test.afterEach(async ({ page }) => { expect(page.__erros || []).toEqual([]) })

test('cada questionário fica num grupo só, e o número do filtro é o das linhas', async ({ page }) => {
  await F.questionarios(page)
  const g = n => page.locator('#socq-grupos .imt-grupo', { hasText: n })
  await expect(g('Fichas para validar')).toContainText('Diagnóstico de domicílios')
  await expect(g('Faltam as perguntas')).toContainText('Renda das famílias')
  await expect(g('Você pode consultar')).toContainText('Turismo de base comunitária')
  await expect(g('Sem acesso')).toContainText('Pesca artesanal')
  await expect(page.locator('#socq-grupos')).not.toContainText('Questionário antigo')
  await expect(page.locator('#soc-n-fichas')).toHaveText('2')
  await expect(page.locator('#soc-n-pedidos')).toHaveText('1')
  await page.click('#socq [data-imt="filtros-abrir"]')
  await page.locator('#socq-filtros [data-imt-op="dono"][data-v="outros"]').click()
  await expect(page.locator('#socq-grupos .imt-linha')).toHaveCount(1)
})

test('sem acesso: não mostra versão nem campanha, e o pedido vai com o motivo e o prazo', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q3' })
  await expect(det(page)).toContainText('O gestor de lá decide quem vê')
  await expect(det(page)).not.toContainText('Versões')
  await acao(page, 'pedir')
  await page.selectOption('#pd-nivel', 'leitor')
  await page.fill('#pd-just', 'curto')
  await salvar(page)
  await avisa(page, 'pelo menos 20 letras')
  await page.fill('#pd-just', 'Cruzar a pesca com o monitoramento de quelônios.')
  await page.fill('#pd-ate', dia(500))
  await salvar(page)
  await avisa(page, 'no máximo até')
  await page.fill('#pd-ate', dia(90))
  await salvar(page)
  await expect(det(page)).toContainText('espera a decisão do gestor')
  expect(await ultimo(page, 'socio_pedir_acesso')).toEqual({ p_instrumento: 'q3', p_nivel: 'leitor', p_justificativa: 'Cruzar a pesca com o monitoramento de quelônios.', p_data_fim: dia(90) })
})

test('sem lotação: diz o porquê, não oferece criar e continua podendo pedir acesso', async ({ page }) => {
  await F.questionarios(page, { mudar: t => { t.deps = []; t.cat = [t.cat[2]]; t.acessos = [] } })
  await expect(page.locator('#soc-semdep')).toContainText('não está lotado')
  await expect(page.locator('[data-cad-novo="socq"]')).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Comunidades' })).toHaveCount(0)
  await expect(det(page).locator('[data-imt-acao="pedir"]')).toBeVisible()
})

test('criar: o código sai em letra grande e sem acento, e a janela das perguntas abre em seguida', async ({ page }) => {
  await F.questionarios(page)
  await page.locator('[data-cad-novo="socq"]').filter({ visible: true }).click()
  await expect(page.locator('#sq-unidade_org_id')).toHaveValue('dep-um')     // só tem um departamento: já vem
  await page.fill('#sq-codigo', 'água')
  await page.fill('#sq-titulo', 'Acesso à água')
  await page.fill('#sq-finalidade', 'Saber de onde vem a água.')
  await salvar(page)
  await expect(page.getByRole('dialog', { name: 'AGUA, nova versão' })).toBeVisible()
  expect(await ultimo(page, 'socio_criar_instrumento')).toEqual({ p_codigo: 'AGUA', p_titulo: 'Acesso à água', p_finalidade: 'Saber de onde vem a água.', p_unidade_analise: 'domicilio', p_unidade_org_id: 'dep-um' })
})

test('código repetido: aparece a frase do banco, sem o prefixo, e o que foi escrito fica', async ({ page }) => {
  await F.questionarios(page, { erros: { socio_criar_instrumento: 'socio:codigo_em_uso: já existe instrumento com o código DSA' } })
  await page.locator('[data-cad-novo="socq"]').filter({ visible: true }).click()
  await page.fill('#sq-codigo', 'DSA'); await page.fill('#sq-titulo', 'Repetido'); await page.fill('#sq-finalidade', 'Teste de código repetido.')
  await salvar(page)
  await avisa(page, 'já existe instrumento com o código DSA')
  await expect(page.getByText('codigo_em_uso')).toHaveCount(0)
  await expect(page.locator('#sq-titulo')).toHaveValue('Repetido')
})

test('perguntas: a prévia fala português, texto quebrado é acusado, e publicar só aparece com tudo salvo', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q2' })
  await acao(page, 'perguntas')
  await expect(page.locator('#ed-previa')).toContainText('Só aparece se P1 é “Rio”')
  await expect(page.locator('#ed-publicar')).toBeVisible()
  await page.fill('#ed-json', '{ "blocos": [')
  await expect(page.locator('#ed-erros')).toContainText('não está no formato JSON')
  await expect(page.locator('#ed-publicar')).toBeHidden()
  await page.fill('#ed-json', '{"blocos":[]}')
  await expect(page.locator('#ed-erros')).toContainText('1 ponto a resolver')
  const boa = { blocos: [{ id: 'b', titulo: 'Bloco', perguntas: [{ n: 1, chave: 'x', tipo: 'texto', texto: 'Pergunta nova?' }] }] }
  await page.fill('#ed-json', JSON.stringify(boa))
  await expect(page.locator('#ed-erros')).toContainText('Salve para poder publicar')
  await expect(page.locator('#ed-publicar')).toBeHidden()
  await salvar(page)
  await expect(page.locator('#ed-publicar')).toBeVisible()
  expect(await ultimo(page, 'socio_salvar_versao')).toEqual({ p_instrumento: 'q2', p_estrutura: boa, p_aviso: 'Aviso lido ao entrevistado antes de começar.', p_questionario_id: 'v2' })
  await page.click('#ed-publicar')
  await dialogo(page).getByRole('button', { name: 'Publicar' }).click()
  await expect(page.locator('.imt-janela')).toHaveCount(0)
  await expect(det(page)).toContainText('Criar a campanha')
  expect(await ultimo(page, 'socio_publicar_versao')).toEqual({ p_questionario_id: 'v2' })
})

test('duas pessoas no mesmo rascunho: quem salva depois é avisado, e Voltar não apaga nada', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q2' })
  await acao(page, 'perguntas')
  await page.fill('#ed-aviso', 'Aviso novo, lido antes de começar a entrevista.')
  await page.evaluate(t => { window.__TAB.versoes.find(v => v.id === 'v2').atualizado_em = t }, em(0, 1))
  await salvar(page)
  await expect(dialogo(page)).toContainText('Outra pessoa mudou este rascunho')
  await dialogo(page).getByRole('button', { name: 'Voltar' }).click()
  expect(await pedidos(page, 'socio_salvar_versao')).toEqual([])
  await expect(page.locator('#ed-aviso')).toHaveValue(/Aviso novo/)
  await salvar(page)
  await dialogo(page).getByRole('button', { name: 'Salvar por cima' }).click()
  await expect.poll(async () => (await pedidos(page, 'socio_salvar_versao')).length).toBe(1)
})

test('fechar com algo não salvo pergunta; depois de salvar, não', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q2' })
  await acao(page, 'perguntas')
  await page.fill('#ed-aviso', 'Outro aviso, com letras suficientes para valer.')
  await page.keyboard.press('Escape')
  await expect(dialogo(page)).toContainText('Descartar')
  await dialogo(page).getByRole('button', { name: 'Continuar digitando' }).click()
  await salvar(page)
  await expect(page.locator('#ed-publicar')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.imt-janela')).toHaveCount(0)
})

test('versão publicada só se vê; nova versão parte dela', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q1' })
  await det(page).getByRole('button', { name: 'Ver a versão 1' }).click()
  await expect(page.locator('.imt-janela')).toContainText('4 perguntas e uma lista')
  await expect(page.locator('.imt-janela textarea')).toHaveCount(0)
  await page.getByRole('button', { name: 'Nova versão a partir desta' }).click()
  await expect(page.getByRole('dialog', { name: 'DSA, nova versão a partir da 1' })).toBeVisible()
  await salvar(page)
  await expect.poll(async () => (await ultimo(page, 'socio_salvar_versao') || {}).p_questionario_id).toBe(null)
})

test('papéis: chefe já é gestor, e só o que mudou vai ao banco', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q1' })
  await det(page).getByRole('button', { name: 'Mudar o papel de Chefe do Departamento' }).click()
  await expect(page.locator('#sp-papeis')).not.toContainText('Gestor:')
  await expect(page.locator('.imt-form')).toContainText('Já é gestor por ser chefe')
  await page.locator('.imt-form [data-imt="cancelar-form"]').click()
  await det(page).getByRole('button', { name: 'Mudar o papel de Pessoa Dois' }).click()
  await papel(page, 'Lê fichas').check()
  await salvar(page)
  await expect.poll(async () => (await pedidos(page, 'socio_definir_papel')).map(r => r.args)).toEqual([{ p_instrumento: 'q1', p_usuario: 'u2', p_papel: 'leitor', p_ativo: true, p_justificativa: null }])
})

test('deixar de ser gestor pergunta antes, e desistir não grava', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q1' })
  await det(page).getByRole('button', { name: 'Mudar o papel de Pessoa de Teste' }).click()
  await papel(page, 'Gestor').uncheck()
  await salvar(page)
  await expect(dialogo(page)).toContainText('Deixar de ser gestor?')
  await dialogo(page).getByRole('button', { name: 'Cancelar' }).click()
  expect(await pedidos(page, 'socio_definir_papel')).toEqual([])
})

test('administrador vê a equipe e acompanha pedidos, mas não decide, e mudar papel pede o motivo', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q1', mudar: t => t.cat.forEach(c => Object.assign(c, { sou_admin: true, pode_gerir: false, pode_ler_fichas: false, pode_ver: true })) })
  await expect(det(page)).toContainText('Administração: perguntas e números, sem as fichas')
  await expect(det(page).locator('[data-imt-acao="versao"][data-o="nova"]')).toHaveCount(0)
  await det(page).getByRole('button', { name: 'Mudar o papel de Pessoa Dois' }).click()
  await papel(page, 'Lê fichas').check()
  await salvar(page)
  await avisa(page, 'Falta preencher: Motivo')
  await page.fill('#sp-motivo', 'O gestor saiu e deixou a equipe errada.')
  await salvar(page)
  await expect.poll(async () => (await ultimo(page, 'socio_definir_papel') || {}).p_justificativa).toBe('O gestor saiu e deixou a equipe errada.')
  await page.getByRole('tab', { name: /Pedidos de acesso/ }).click()
  await expect(page.locator('#soca-grupos')).toContainText('Esperando o gestor')
  await expect(det(page).locator('[data-imt-acao="aprovar"]')).toHaveCount(0)
})

test('pedidos: aprovar não passa do prazo pedido, recusar exige motivo', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=pedidos&item=a1' })
  await acao(page, 'aprovar')
  await expect(page.locator('#sa-ate')).toHaveValue(dia(60))
  await page.fill('#sa-ate', dia(61))
  await salvar(page)
  await avisa(page, 'O pedido vai só até')
  await page.locator('.imt-form [data-imt="cancelar-form"]').click()
  await dialogo(page).getByRole('button', { name: 'Descartar' }).click()
  await acao(page, 'recusar')
  await salvar(page)
  await avisa(page, 'Falta preencher: Motivo')
  await page.fill('#sa-texto', 'As fichas ainda não foram validadas.')
  await salvar(page)
  await expect(page.locator('#soc-n-pedidos')).toBeHidden()
  expect(await ultimo(page, 'socio_decidir_acesso')).toEqual({ p_acesso: 'a1', p_aprovar: false, p_parecer: 'As fichas ainda não foram validadas.', p_data_fim: null })
})

test('comunidade tirada de uso continua na tela e volta', async ({ page }) => {
  await F.questionarios(page, { busca: '?ver=comunidades' })
  await expect(page.locator('#socm-grupos')).not.toContainText('Vila Fechada')
  await page.getByRole('button', { name: 'Ver as fora de uso (1)' }).click()
  await page.locator('#socm-grupos .imt-abre', { hasText: 'Vila Fechada' }).click()
  await acao(page, 'ligar')
  await expect.poll(() => ultimo(page, 'socio_salvar_comunidade')).toEqual({ p_nome: 'Vila Fechada', p_cd_mun: '1200203', p_uc_id: null, p_id: 'm3', p_ativo: true })
})

test('arquivar com campanha em campo avisa; parte que não carregou é dita', async ({ page }) => {
  await F.questionarios(page, { busca: '?item=q1', falha: { socio_comunidades: 'fora do ar' } })
  await expect(page.locator('#cad-falha')).toContainText('As comunidades não carregaram')
  await acao(page, 'ligar')
  await expect(dialogo(page)).toContainText('campanha em campo')
  await dialogo(page).getByRole('button', { name: 'Arquivar' }).click()
  await expect.poll(async () => (await ultimo(page, 'socio_atualizar_instrumento') || {}).p_ativo).toBe(false)
})

const V = { q: (page, o) => F.questionarios(page, o) }
const CASOS = [['q', ''], ['q', '?item=q1'], ['q', '?item=q1', 'papel'], ['q', '?item=q1', 'editar'], ['q', '?item=q2', 'perguntas'], ['q', '?item=q3', 'pedir'], ['q', '', 'novo'], ['q', '?ver=campanhas'], ['q', '?ver=campanhas&item=c1'], ['q', '?ver=campanhas&item=c2', 'equipe'], ['q', '?ver=campanhas', 'novo'],
  ['q', '?ver=fichas'], ['q', '?ver=fichas&item=f1'], ['q', '?ver=fichas&item=f1', 'devolver'], ['q', '?ver=numeros'], ['q', '?ver=pedidos&item=a1'], ['q', '?ver=pedidos&item=a1', 'aprovar'], ['q', '?ver=comunidades', 'novo']]
for (const [largura, tema] of [[1366, 'claro'], [1366, 'escuro'], [390, 'claro'], [390, 'escuro']]) {
  for (const parte of [0, 1]) test(`letra, contraste, largura e toque: ${largura}px ${tema} (${parte + 1})`, async ({ page }) => {
    test.setTimeout(110000)
    await aparencia(page, V, CASOS.filter((_, i) => i % 2 === parte), { tema, largura, semLista: /ver=numeros/ })
  })
}
