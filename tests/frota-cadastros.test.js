// Cadastros da Frota em colunas: Veículos e Motoristas, Contratos de Combustível e Inspeções (abas de Administrar).
// Página real + banco falso com memória (tests/fixtures/frota-cadastros.js, dados inventados).
// Executar: npx playwright test tests/frota-cadastros.test.js   (servidor estático na raiz, porta 5500)
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
test.use({ timezoneId: 'America/Rio_Branco' })
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
const C = require('./fixtures/frota-cadastros.js')
const F = require('./fixtures/frota-mesa.js')
const aparencia = require('./fixtures/aparencia.js')
const { linha, abrirItem, acao, ok, novo, okJanela, toast, args, responder, grupos } = require('./fixtures/passos-lista.js')
test.afterEach(({ page }) => { expect(page.__erros || []).toEqual([]) })
const passo = (page, id) => page.locator(`#${id}-passo`)
const doItem = (page, a, id) => page.locator(`[data-imt-acao="${a}"][data-id="${id}"]`).filter({ visible: true })

// ── Veículos ────────────────────────────────────────────────────────
test('veículos: cada um num grupo só, o vencido primeiro, e o retirado fica escondido', async ({ page }) => {
  await C.veiculos(page)
  await expect(linha(page, 'v1')).toContainText('CRLV: venceu em 11/12/2026')
  expect((await grupos(page)).map(t => t.replace(/ (Pagar|Nos).*/, ''))).toEqual(['Documento vencido 1', 'Revisão atrasada 1', 'Multa pendente 1', 'Documento a vencer 1', 'Faltam dados do cadastro 1'])
  await expect(page.locator('#fve-frase')).toHaveText('5 veículos · 3 disponíveis agora · 1 em viagem · 1 em manutenção · 4 motoristas')
  await expect(linha(page, 'v3')).toContainText('Falta Renavam, vencimento do licenciamento')
  await expect(linha(page, 'v5')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver os baixados e retirados (1)' }).click()
  await expect(linha(page, 'v5')).toContainText('Retirado do cadastro')
  for (const [nome, n] of [['Disponível', 4], ['Em viagem', 1]]) {      // o número do filtro é o das linhas
    const b = page.locator('#fvei-filtros button', { hasText: nome })
    await expect(b).toContainText(String(n))
    await b.click()
    await expect(page.locator('#fvei-grupos .imt-linha')).toHaveCount(n)
    await b.click()
  }
})

test('veículos: mudar a observação não mexe no hodômetro nem na situação', async ({ page }) => {
  await C.veiculos(page)
  await abrirItem(page, 'v1')
  await page.evaluate(() => { window.__TAB.veiculos[0].hodometro_km = 46000 })      // o app registrou uma chegada com a ficha aberta
  await acao(page, 'editar').click()
  await page.fill('#vei-observacoes', 'Pneu novo')
  await ok(page).click()
  await toast(page, 'Veículo atualizado')
  expect(await args(page, 'frota_veiculos.update')).toEqual([{ observacoes: 'Pneu novo' }])
  await expect(page.locator('#fvei-ficha')).toContainText('46.000 km')
})

test('veículos: leitura menor que a guardada pergunta antes; situação em viagem também', async ({ page }) => {
  await C.veiculos(page)
  await abrirItem(page, 'v1')
  await acao(page, 'editar').click()
  await page.fill('#vei-hodometro_km', '4520')
  await ok(page).click()
  await responder(page, 'Cancelar')
  await toast(page, 'a leitura não foi mudada')
  expect(await args(page, 'frota_veiculos.update')).toEqual([])
  await page.fill('#vei-hodometro_km', '45900')
  await ok(page).click()
  await toast(page, 'Veículo atualizado')
  expect(await args(page, 'frota_veiculos.update')).toEqual([{ hodometro_km: 45900 }])
  await abrirItem(page, 'v2')
  await acao(page, 'editar').click()
  await expect(page.locator('#vei-status option:checked')).toHaveText('Em viagem')
  await page.selectOption('#vei-status', 'disponivel')
  await ok(page).click()
  await expect(page.getByText('O veículo está em viagem')).toBeVisible()
  await responder(page, 'Mudar mesmo assim')
  await toast(page, 'Veículo atualizado')
})

test('veículos: trocar o medidor guarda o que o outro marcava', async ({ page }) => {
  await C.veiculos(page)
  await abrirItem(page, 'v1')
  await acao(page, 'editar').click()
  await expect(page.locator('#vei-horimetro_horas')).toBeHidden()
  await page.selectOption('#vei-medidor', 'horimetro')
  await expect(page.locator('#vei-hodometro_km')).toBeHidden()
  await page.fill('#vei-horimetro_horas', '12.5')
  await ok(page).click()
  await toast(page, 'Veículo atualizado')
  expect(await args(page, 'frota_veiculos.update')).toEqual([{ medidor: 'horimetro', horimetro_horas: 12.5 }])
})

test('veículos: cadastro novo confere a placa, escolhe o medidor do barco e abre a ficha', async ({ page }) => {
  await C.veiculos(page)
  await novo(page).click()
  await page.fill('#vei-placa', 'tst5-e05')
  await page.fill('#vei-modelo', 'Barco Novo')
  await okJanela(page).click()
  await toast(page, 'é de um veículo retirado do cadastro')
  await page.fill('#vei-placa', 'tst-1a01')
  await okJanela(page).click()
  await toast(page, 'Já existe um veículo com essa placa')
  await page.fill('#vei-placa', 'BARCO02')
  await page.selectOption('#vei-tipo', 'embarcacao')
  await expect(page.locator('#vei-medidor')).toHaveValue('horimetro')
  await page.fill('#vei-horimetro_horas', '3')
  await okJanela(page).click()
  await toast(page, 'Veículo cadastrado')
  const [x] = await args(page, 'frota_veiculos.insert')
  expect(x).toMatchObject({ placa: 'BARCO02', modelo: 'Barco Novo', tipo: 'embarcacao', medidor: 'horimetro', horimetro_horas: 3, status: 'disponivel' })
  expect('hodometro_km' in x).toBe(false)      // a coluna não aceita vazio: o banco põe zero
  await expect(page.locator('#fvei-ficha .imt-det-tit')).toHaveText('Barco Novo')
})

test('veículos: renovar o documento vencido muda a data dele, e o veículo sai do grupo', async ({ page }) => {
  await C.veiculos(page)
  await acao(page, 'renovar').click()
  await page.fill('#doc-data_vencimento', '2027-12-11')
  await ok(page).click()
  await toast(page, 'Documento atualizado')
  expect(await args(page, 'frota_veiculo_documentos.update')).toEqual([{ data_vencimento: '2027-12-11' }])
  await expect(page.locator('#fvei-grupos')).not.toContainText('Documento vencido')
})

test('veículos: a multa muda de situação sem ser apagada; excluir recusado é dito', async ({ page }) => {
  await C.veiculos(page, { recusa: ['frota_veiculo_documentos'] })
  await abrirItem(page, 'v6')
  await expect(passo(page, 'fvei')).toContainText('Estacionar em local proibido. Pagar até 21/12/2026')
  await acao(page, 'multa-pendente').click()
  await page.selectOption('#mul-status', 'paga')
  await ok(page).click()
  await toast(page, 'Multa atualizada')
  expect(await args(page, 'frota_multas.update')).toEqual([{ status: 'paga' }])
  await doItem(page, 'doc-tirar', 'd5').click()
  await responder(page, 'Excluir')
  await toast(page, 'você não pode mudar este cadastro')
})

test('veículos: retirar confere as viagens antes; de volta com um clique', async ({ page }) => {
  await C.veiculos(page, { tab: { viagens: [{ id: 'g1', veiculo_id: 'v2', status: 'em_andamento' }, { id: 'g2', veiculo_id: 'v1', status: 'aprovada', status_efetivo: 'aprovada' }, { id: 'g3', veiculo_id: 'v1', status: 'aprovada', status_efetivo: 'nao_realizada' }] } })
  await abrirItem(page, 'v2')
  await acao(page, 'retirar').click()
  await toast(page, 'TST2B02 está em viagem')
  await abrirItem(page, 'v1')
  await acao(page, 'retirar').click()
  await expect(page.getByText('1 viagem aprovada conta com TST1A01')).toBeVisible()
  await responder(page, 'Retirar')
  await toast(page, 'Veículo retirado do cadastro')
  expect(await args(page, 'frota_veiculos.update')).toEqual([{ ativo: false }])
  await page.getByRole('button', { name: /Ver os baixados/ }).click()
  await abrirItem(page, 'v5')
  await acao(page, 'voltar').click()
  await toast(page, 'Veículo de volta ao cadastro')
  expect((await args(page, 'frota_veiculos.update'))[1]).toEqual({ ativo: true })
})

test('veículos: quem dirige, consumo e o que falhou aparecem na ficha', async ({ page }) => {
  await C.veiculos(page, { falha: { vw_frota_os_detalhe: 'sem sinal' } })
  const f = page.locator('#fvei-ficha')
  await expect(f).toContainText("Ana D'Ávila Teste")
  await expect(f).toContainText('10 km/L')                    // 400 km ÷ 40 litros (o 1º abastecimento não conta)
  await expect(f.locator('section', { hasText: 'Manutenção' }).first()).toContainText('Não carregou')
  await doItem(page, 'desliberar', 'm2').click()
  await responder(page, 'Excluir')
  await toast(page, 'Liberação retirada')
  await acao(page, 'liberar').click()
  await expect(page.locator('#lib-motorista_id option')).toHaveText(['Escolha…', 'Dora Teste', 'Caio Teste', 'Enzo Teste'])
  await page.selectOption('#lib-motorista_id', 'm3')
  await ok(page).click()
  await toast(page, 'Motorista liberado')
  expect(await args(page, 'frota_veiculo_motoristas.insert')).toEqual([{ motorista_id: 'm3', veiculo_id: 'v1', concedido_por: C.EU }])
})

test('veículos: a foto nova sobe reduzida e é gravada no cadastro', async ({ page }) => {
  await C.veiculos(page)
  const [e] = await Promise.all([page.waitForEvent('filechooser'), acao(page, 'foto').click()])
  await e.setFiles('tests/fixtures/agua-teste.jpg')
  await toast(page, 'Foto trocada')
  const [sobe] = await args(page, 'storage.upload'), [grava] = await args(page, 'frota_veiculos.update')
  expect(sobe.balde).toBe('frota-veiculos')
  expect(grava.foto_url).toContain(sobe.caminho)
})

// ── Motoristas ──────────────────────────────────────────────────────
const MOT = { busca: '?ver=motoristas' }
test('motoristas: habilitação vencida e sem acesso vêm antes, com o número na aba', async ({ page }) => {
  await C.veiculos(page, MOT)
  await expect(linha(page, 'm2')).toContainText('CNH: venceu em 06/12/2026')
  expect((await grupos(page)).map(t => t.replace(/ Não.*/, ''))).toEqual(['Habilitação vencida 1', 'Sem acesso ao app 1', 'Falta a habilitação 1', 'Em dia 1'])
  await expect(page.locator('#fve-n-motoristas')).toHaveText('2')
  await expect(passo(page, 'fmo')).toContainText('não pode ser escalado')
  await expect(page.locator('#fmo-ficha')).toContainText('Entra com o CPF')
})

test('motoristas: editar um terceirizado não tira o acesso dele ao app', async ({ page }) => {
  await C.veiculos(page, MOT)
  await abrirItem(page, 'm1')
  await acao(page, 'editar').click()
  await expect(page.locator('#mot-usuario_id')).toHaveValue('p1')
  await page.fill('#mot-telefone', '(68) 90000-0099')
  await ok(page).click()
  await toast(page, 'Cadastro atualizado')
  expect(await args(page, 'frota_motoristas.update')).toEqual([{ telefone: '(68) 90000-0099' }])
})

test('motoristas: quem já tem conta usa a dela; o e-mail de outra pessoa é recusado', async ({ page }) => {
  await C.veiculos(page, { ...MOT, respostas: { 'gerar-login-motorista': { nome: 'Caio Teste', login: 'caio@exemplo.invalid', senha_temp: 'Provis123' } } })
  await abrirItem(page, 'm3')
  await acao(page, 'acesso').click()
  await expect(page.locator('#mot-usuario_id option')).toHaveText(['Não: criar uma agora', 'Pessoa de Teste', 'Beto Teste'])      // a da Ana já é de outro motorista
  await ok(page).click()
  await toast(page, 'Informe o e-mail')
  await page.fill('#mot-email', 'BETO@exemplo.invalid')
  await ok(page).click()
  await toast(page, 'já é de uma conta do Sigabio')
  expect(page.__servidor).toEqual([])
  await page.selectOption('#mot-usuario_id', 'p2')
  await expect(page.locator('#mot-email')).toBeHidden()
  await ok(page).click()
  await toast(page, 'Acesso liberado')
  expect(await args(page, 'frota_motoristas.update')).toEqual([{ usuario_id: 'p2' }])
  expect(page.__servidor).toEqual([])
})

test('motoristas: conta nova vai ao servidor e a senha aparece uma vez', async ({ page }) => {
  await C.veiculos(page, { ...MOT, respostas: { 'gerar-login-motorista': { nome: 'Caio Teste', login: 'caio@exemplo.invalid', senha_temp: 'Provis123' } } })
  await abrirItem(page, 'm3')
  await acao(page, 'acesso').click()
  await page.fill('#mot-email', 'caio@exemplo.invalid')
  await ok(page).click()
  await expect(page.locator('.imt-janela')).toContainText('Provis123')
  expect(page.__servidor).toEqual([{ fn: 'gerar-login-motorista', args: { motorista_id: 'm3', email: 'caio@exemplo.invalid', senha_temp: null } }])
})

test('motoristas: cadastro novo cria o acesso junto e diz quando ele falhou', async ({ page }) => {
  await C.veiculos(page, { ...MOT, respostas: { 'gerar-login-motorista': { error: 'sem e-mail e sem CPF válido na ficha' } } })
  await novo(page).click()
  await page.fill('#mot-nome', 'Gil Teste')
  await page.fill('#mot-cpf', '123')
  await okJanela(page).click()
  await toast(page, 'O CPF tem 11 números')
  await page.fill('#mot-cpf', '')
  await okJanela(page).click()
  await toast(page, 'Cadastrado, mas o acesso ao app não foi criado')
  const [x] = await args(page, 'frota_motoristas.insert')
  expect(x).toMatchObject({ nome: 'Gil Teste', vinculo: 'servidor', status: 'ativo' })
  expect('acesso' in x).toBe(false)
})

test('motoristas: a foto de quem tem conta vale em todos os apps; sem conta, fica no cadastro', async ({ page }) => {
  await C.veiculos(page, MOT)
  const trocar = async () => { const [e] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.avatar-foto-wrap').filter({ visible: true }).click()]); await e.setFiles('tests/fixtures/agua-teste.jpg'); await page.getByRole('button', { name: 'Usar esta foto' }).click(); await toast(page, 'Foto trocada') }
  await abrirItem(page, 'm1')
  await trocar()
  expect((await args(page, 'admin_atualizar_foto_usuario'))[0].p_usuario_id).toBe('p1')
  await abrirItem(page, 'm3')
  await trocar()
  await expect.poll(async () => (await args(page, 'storage.upload')).length).toBe(4)   // a enquadrada e a inteira, para cada pessoa
  expect((await args(page, 'storage.upload'))[2].caminho).toMatch(/^m3\/\d+-\d+-\d+-\d+\.jpg$/)
  expect((await args(page, 'frota_motoristas.update'))[0].foto_url).toContain('/frota-motoristas/m3/')
})

// ── Contratos ───────────────────────────────────────────────────────
test('contratos: o terminado vem primeiro e pede para prorrogar', async ({ page }) => {
  await C.contratos(page)
  await expect(linha(page, 'c2')).toContainText('Terminou em 13/12/2026')
  expect((await grupos(page)).map(t => t.replace(/ (Prorrogar|Resta).*/, ''))).toEqual(['Vigência terminada 1', 'Saldo no fim 1', 'Termina em 60 dias 1', 'Em vigor 1'])
  await expect(page.locator('#fco-frase')).toHaveText(/4 contratos ativos · R\$\s16\.200,00 de saldo · 2 fontes em uso/)
  await acao(page, 'prorrogar').click()
  await page.fill('#con-vigencia_fim', '2026-12-01')
  await ok(page).click()
  await toast(page, 'Precisa ser depois de 13/12/2026')
  await page.fill('#con-vigencia_fim', '2027-12-13')
  await ok(page).click()
  await toast(page, 'Vigência prorrogada')
  expect(await args(page, 'frota_contratos_combustivel.update')).toEqual([{ vigencia_fim: '2027-12-13' }])
})

test('contratos: o aditivo aumenta o saldo na mesma medida', async ({ page }) => {
  await C.contratos(page)
  await abrirItem(page, 'c3')
  await acao(page, 'aditivo').click()
  await page.fill('#con-valor_global', '8000')
  await ok(page).click()
  await toast(page, 'Aditivo registrado')
  expect(await args(page, 'frota_contratos_combustivel.update')).toEqual([{ valor_global: 8000, saldo_atual: 3200 }])      // 8.000 − 4.800 já gastos
  await expect(page.locator('#fcoc-ficha')).toContainText(/Saldo\s*R\$\s3\.200,00/)
})

test('contratos: se alguém validou no meio, o aditivo não passa por cima', async ({ page }) => {
  await C.contratos(page)
  await abrirItem(page, 'c3')
  await acao(page, 'aditivo').click()
  await page.fill('#con-valor_global', '8000')
  // outra pessoa valida um abastecimento entre a leitura do saldo e a gravação
  await page.evaluate(() => { const c = window.__TAB.contratos.find(x => x.id === 'c3'); let n = c.saldo_atual, lidas = 0; Object.defineProperty(c, 'saldo_atual', { enumerable: true, get: () => ++lidas === 1 ? n : 100, set: v => { n = v } }) })
  await ok(page).click()
  await toast(page, 'o saldo mudou agora há pouco')
  await expect(page.locator('#con-valor_global')).toHaveValue('8000')
})

test('contratos: ganhar valor pela primeira vez desconta o que já foi gasto', async ({ page }) => {
  await C.contratos(page)
  await abrirItem(page, 'c4')
  await acao(page, 'editar').click()
  await page.fill('#con-valor_global', '1000')
  await ok(page).click()
  await toast(page, 'Contrato atualizado')
  expect(await args(page, 'frota_contratos_combustivel.update')).toEqual([{ valor_global: 1000, saldo_atual: 300 }, { saldo_atual: 300 }])
})

test('contratos: encerrar pergunta; a fonte desativada não aparece em contrato novo', async ({ page }) => {
  await C.contratos(page)
  await abrirItem(page, 'c1')
  await acao(page, 'encerrar').click()
  await responder(page, 'Encerrar')
  await toast(page, 'Contrato encerrado')
  expect(await args(page, 'frota_contratos_combustivel.update')).toEqual([{ ativo: false }])
  await novo(page).click()
  await expect(page.locator('#con-fonte_recurso_id option')).toHaveCount(3)      // Escolha…, FR-1 e FR-2
  await okJanela(page).click()
  await toast(page, 'Falta preencher: Número')
})

test('contratos: só o setor de transporte entra', async ({ page }) => {
  await C.contratos(page, { nivel: 'visualizar' })
  await expect(page.locator('.frm-negado')).toContainText('só do setor de transporte')
})

// ── Inspeções ───────────────────────────────────────────────────────
test('inspeções: quem só visualiza entra, vê o problema com a foto e não vê botão de mudar', async ({ page }) => {
  await C.inspecoes(page, { nivel: 'visualizar' })
  await expect(linha(page, 'i2')).toContainText('2 problemas')
  expect((await grupos(page)).map(t => t.replace(/ Põe.*/, ''))).toEqual(['Problema em item crítico 1', 'Com problema 1', 'Tudo certo 1'])
  const f = page.locator('#fisf-ficha')
  await expect(f).toContainText('Pedal <baixo>')
  await expect(f.locator('.imt-fotos img')).toHaveAttribute('src', /foto-falsa/)
  await expect(f.getByRole('link', { name: 'Abrir o defeito em Manutenção' })).toHaveAttribute('href', 'frota-administrar.html#manutencao?item=d%3Ak1')
  await page.locator('[data-modo="itens"]').click()
  await expect(linha(page, 'q2')).toContainText('Crítico')
  await expect(page.locator('[data-cad-novo], [data-imt-acao]')).toHaveCount(0)
})

test('inspeções: item novo grava quando aparece e para quais veículos', async ({ page }) => {
  await C.inspecoes(page, { busca: '?ver=itens' })
  await novo(page).click()
  await page.fill('#it-item', 'Extintor')
  await page.selectOption('#it-quando', 'ambos')
  await page.locator('#it-tipos_veiculo label', { hasText: 'Ônibus' }).click()
  await okJanela(page).click()
  await toast(page, 'Item cadastrado')
  const [x] = await args(page, 'frota_checklist_itens.insert')
  expect(x).toMatchObject({ item: 'Extintor', na_saida: true, na_chegada: true, tipos_veiculo: ['onibus'], critico: false, ordem: 100 })
  expect('quando' in x).toBe(false)
  await abrirItem(page, 'q2')
  await acao(page, 'editar').click()
  for (const t of ['Carro', 'Caminhonete']) await page.locator('#it-tipos_veiculo label', { hasText: new RegExp(`^\\s*${t}\\s*$`) }).click()
  await ok(page).click()
  await toast(page, 'Item atualizado')
  expect((await args(page, 'frota_checklist_itens.update'))[0]).toEqual({ tipos_veiculo: null })      // nenhum = todos
})

// ── Dentro de Administrar ───────────────────────────────────────────
test('administrar: do veículo para a revisão dele, sem sair da página', async ({ page }) => {
  await F.abrir(page, 'frota-administrar', { planos: [F.plano('p1', { restante_uso: -300 })], busca: '#veiculos?item=v1' })
  const v = page.frameLocator('#fa-frame-veiculos')
  await expect(v.locator('#fvei-passo')).toContainText('Troca de óleo')
  await v.getByRole('link', { name: 'Abrir a revisão em Manutenção' }).click()
  await expect(page.locator('#fa-tab-manutencao')).toHaveAttribute('aria-selected', 'true')
  await expect(page.frameLocator('#fa-frame-manutencao').locator('#fmn-ficha')).toContainText('Troca de óleo')
  expect(new URL(page.url()).hash).toBe('#manutencao')
})

// ── Aparência ───────────────────────────────────────────────────────
const CASOS = [['veiculos', '?item=v1', null], ['veiculos', '?item=v3', 'editar'], ['veiculos', '?item=v6', 'multa-pendente'], ['veiculos', '', 'novo'], ['veiculos', '?ver=motoristas&item=m1', null], ['veiculos', '?ver=motoristas&item=m3', 'acesso'], ['veiculos', '?ver=motoristas', 'novo'],
  ['contratos', '?item=c3', null], ['contratos', '?item=c3', 'aditivo'], ['contratos', '', 'novo'], ['contratos', '?ver=fontes&item=f1', null], ['inspecoes', '?item=i2', null], ['inspecoes', '?ver=itens&item=q2', 'editar'], ['inspecoes', '?ver=itens', 'novo']]
for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) {
  test(`letra, contraste, largura e alvo de toque — ${largura}px ${tema}`, async ({ page }) => { test.setTimeout(120000); await aparencia(page, C, CASOS, { tema, largura }) })
}
