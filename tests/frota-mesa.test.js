// Telas de mesa da Frota em colunas: Abastecimentos, Manutenção, Viagens, Avisos do transporte, Solicitar e a moldura Administrar.
// Página real + banco falso com memória (tests/fixtures/frota-mesa.js, dados inventados).
// Executar: npx playwright test tests/frota-mesa.test.js   (servidor estático na raiz, porta 5500)
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
test.use({ timezoneId: 'America/Rio_Branco' })
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } })
const F = require('./fixtures/frota-mesa.js')
const textosRuins = require('./fixtures/contraste.js')
const { em } = F

const linha = (page, id) => page.locator(`[data-imt-abrir="${id}"]`).first()
const acao = (page, a) => page.locator(`[data-imt-acao="${a}"]`).first()
const ok = page => page.locator('.imt-form [data-ok]')
const janela = page => page.locator('.imt-ov')
const toast = (page, t) => expect(page.locator('body > div[style*="z-index: 9999"]', { hasText: t }).first()).toBeVisible()
const chamou = async (page, fn) => (await F.pedidos(page)).filter(r => r.fn === fn).map(r => r.args)
const responder = (page, nome) => page.getByRole('button', { name: nome, exact: true }).last().click()
test.afterEach(({ page }) => { expect(page.__erros || []).toEqual([]) })

// ── Abastecimentos ──────────────────────────────────────────────────
test('abastecimento: contrato obrigatório, ajuste vai junto e o próximo da fila abre sozinho', async ({ page }) => {
  await F.abrir(page, 'frota-abastecimentos', { abastecimentos: [F.abastecimento('b1', { data_hora: em(-1) }), F.abastecimento('b2', { data_hora: em(-2) })] })
  await linha(page, 'b1').click()
  await acao(page, 'validar').click()
  await ok(page).click()
  await toast(page, 'Escolha o contrato')
  expect(await chamou(page, 'frota_validar_abastecimento')).toEqual([])
  await page.selectOption('#fab-contrato', 'c2')
  await expect(page.locator('#fab-fonte')).toContainText('F-2')
  await page.fill('#fab-litros', '38.5')
  await ok(page).click()
  await toast(page, 'Abastecimento validado')
  expect(await chamou(page, 'frota_validar_abastecimento')).toEqual([{ p_id: 'b1', p_contrato_id: 'c2', p_litros_ajust: 38.5, p_valor_ajust: null }])
  await expect(page.locator('.imt-atual [data-imt-abrir="b2"], [data-imt-abrir="b2"][aria-current="true"]')).toHaveCount(1)
  await page.locator('[data-modo="totais"]').click()
  await expect(page.locator('#fab-t-contratos')).toContainText('38,5')     // o total usa o número ajustado
})

test('abastecimento: rejeitar pede motivo; recusa do banco deixa o que foi digitado', async ({ page }) => {
  await F.abrir(page, 'frota-abastecimentos', { abastecimentos: [F.abastecimento('b1')], erros: { frota_rejeitar_abastecimento: 'Sem permissão.' } })
  await linha(page, 'b1').click()
  await acao(page, 'rejeitar').click()
  await ok(page).click()
  await toast(page, 'Escreva o motivo')
  await page.fill('#fab-motivo', 'Foto ilegível')
  await ok(page).click()
  await toast(page, 'Sem permissão')
  await expect(page.locator('#fab-motivo')).toHaveValue('Foto ilegível')
  await linha(page, 'b1').click()                                          // sair com texto digitado pergunta antes
  await responder(page, 'Continuar digitando')
  await expect(page.locator('#fab-motivo')).toHaveValue('Foto ilegível')
})

// ── Manutenção ──────────────────────────────────────────────────────
test('manutenção: o aviso do motorista vira ordem preenchida e sai da lista', async ({ page }) => {
  await F.abrir(page, 'frota-manutencao', { comunicados: [F.comunicado('c1')] })
  await linha(page, 'd:c1').click()
  await acao(page, 'abrir-os').click()
  await expect(page.locator('#os-veiculo')).toHaveValue('v1')
  await expect(page.locator('#os-descricao')).toHaveValue(/suspensão/)
  await page.fill('#oi-descricao', 'Amortecedor'); await page.fill('#oi-valor', '300')      // peça escrita e não adicionada entra junto
  await page.click('#btn-salvar-os')
  await toast(page, 'Ordem aberta')
  const p = await F.pedidos(page)
  expect(p.find(r => r.fn === 'frota_ordens_servico.insert').args).toMatchObject({ veiculo_id: 'v1', tipo: 'corretiva', status: 'aberta', data_abertura: '2026-12-16' })
  expect(p.find(r => r.fn === 'frota_os_itens.insert').args).toMatchObject([{ descricao: 'Amortecedor', quantidade: 1, valor_unitario: 300 }])
  expect(p.find(r => r.fn === 'frota_comunicados_manutencao.update').args).toMatchObject({ status: 'validado' })
  await expect(linha(page, 'd:c1')).toHaveCount(0)
})

test('manutenção: falha no meio e nova tentativa continuam a MESMA ordem', async ({ page }) => {
  await F.abrir(page, 'frota-manutencao', { falha: { 'frota_os_itens.insert': 'sem sinal' } })
  await page.locator('[data-fmn="os"]').click()
  await page.selectOption('#os-veiculo', 'v2'); await page.fill('#os-descricao', 'Freio')
  await page.fill('#oi-descricao', 'Pastilha'); await page.fill('#oi-valor', '90')
  await page.click('#btn-salvar-os')
  await toast(page, 'as peças não')
  await page.evaluate(() => { window.__FALHA = {} })
  await page.click('#btn-salvar-os')
  await toast(page, 'Ordem aberta')
  expect((await F.pedidos(page)).filter(r => r.fn === 'frota_ordens_servico.insert')).toHaveLength(1)
})

test('manutenção: sem as peças carregadas não dá para editar (salvar apagaria as que existem)', async ({ page }) => {
  await F.abrir(page, 'frota-manutencao', { ordens: [F.ordem('o1')], falha: { frota_os_itens: 'sem sinal' } })
  await linha(page, 'o:o1').click()
  await expect(page.locator('#fmn-ficha')).toContainText('As peças não carregaram')
  await expect(acao(page, 'editar')).toBeDisabled()
})

test('manutenção: concluir guarda o dia do computador, mesmo à noite', async ({ page }) => {
  await F.abrir(page, 'frota-manutencao', { ordens: [F.ordem('o1')] })
  await page.clock.setFixedTime(new Date('2026-12-16T21:30:00-05:00'))      // em Greenwich já é dia 17
  await linha(page, 'o:o1').click()
  await acao(page, 'concluir').click()
  const local = await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-') })
  await expect(page.locator('#fmn-fim')).toHaveValue(local)
  await ok(page).click()
  await toast(page, 'Ordem concluída')
  expect((await chamou(page, 'frota_ordens_servico.update'))[0]).toMatchObject({ status: 'concluida', data_conclusao: local })
})

test('manutenção: quem só visualiza não vê botão de mudar', async ({ page }) => {
  await F.abrir(page, 'frota-manutencao', { comunicados: [F.comunicado('c1')], nivel: 'visualizar' })
  await linha(page, 'd:c1').click()
  await expect(page.locator('#fmn-ficha')).toContainText('Barulho')
  await expect(page.locator('[data-fmn], [data-imt-acao]')).toHaveCount(0)
})

// ── Viagens ─────────────────────────────────────────────────────────
const sair = { status: 'aprovada', veiculo_id: 'v1', motorista_id: 'm1' }
const agenda = () => [
  F.viagem('a1', { data_saida_prevista: em(1), data_retorno_prevista: em(2) }), F.viagem('a2', { data_saida_prevista: em(4), data_retorno_prevista: em(5), passageiros: 6, cidade_destino: 'Feijó' }),
  F.viagem('b1', { ...sair, status: 'em_andamento', data_saida_prevista: em(-4), data_retorno_prevista: em(-2), checkout_em: em(-4) }),
  F.viagem('c1', { ...sair, data_saida_prevista: em(10), data_retorno_prevista: em(12) }), F.viagem('d1', { ...sair, status: 'concluida', data_saida_prevista: em(-9), data_retorno_prevista: em(-8) }),
  F.viagem('e1', { data_saida_prevista: em(-3), data_retorno_prevista: em(-2) }),      // ninguém respondeu e a data passou
]

test('viagens: um grupo por viagem, o mais urgente primeiro, e o número do filtro é o das linhas', async ({ page }) => {
  await F.abrir(page, 'frota-viagens', { viagens: agenda() })
  await expect(page.locator('#fvg-grupos .imt-grupo')).toHaveText([/Sem chegada registrada\s*1/, /Para aprovar\s*2/, /Vão sair\s*1/, /Concluídas\s*1/, /Não aconteceram\s*1/])
  await expect(page.locator('#fvg-n-lista')).toHaveText('3')
  for (const [nome, n] of [['Para aprovar', 2], ['Não aconteceram', 1]]) {
    const b = page.locator('#fvg-filtros button', { hasText: nome })
    await b.click()
    await expect(page.locator('#fvg-grupos .imt-linha')).toHaveCount(n)
    await b.click()
  }
  await page.getByRole('button', { name: 'Quando', exact: true }).click()
  await expect(page.locator('#fvg-grupos .imt-grupo')).toHaveText([/Em andamento\s*1/, /Próximas\s*3/, /Passadas\s*2/])
})

test('viagens: aprovar traz o motorista da vez, avisa da capacidade e segue para o próximo pedido', async ({ page }) => {
  await F.abrir(page, 'frota-viagens', { viagens: agenda(), escala: [{ motorista_id: 'm2', nome: 'Motorista Dois', sugerido: true, total_viagens: 1 }, { motorista_id: 'm1', nome: 'Motorista Um', total_viagens: 9 }] })
  await linha(page, 'a2').click()
  await acao(page, 'aprovar').click()
  await expect(page.locator('#ap-motorista')).toHaveValue('m2')
  await expect(page.locator('#ap-veiculo')).toHaveValue('')
  await expect(page.locator('#ap-motorista option[value="m3"]')).toBeDisabled()      // habilitação vencida
  await expect(page.locator('#ap-veiculo option[value="v4"]')).toBeDisabled()        // na oficina
  await expect(page.locator('#ap-veiculo option[value="v3"]')).toBeDisabled()        // só de um setor
  await page.selectOption('#ap-veiculo', 'v1')
  await expect(page.locator('#ap-aviso-veiculo')).toContainText('leva 4 e a viagem tem 6')
  await ok(page).click()
  await responder(page, 'Aprovar mesmo assim')
  await toast(page, 'Viagem aprovada')
  expect(await chamou(page, 'frota_aprovar_viagem')).toEqual([{ p_viagem_id: 'a2', p_veiculo_id: 'v1', p_motorista_id: 'm2', p_liberar_dedicado: false, p_justificativa: null }])
  await expect(page.locator('#fvg-ficha')).toContainText('Sede da UC a1')
})

test('viagens: grupo grande abre dividido; a soma precisa fechar', async ({ page }) => {
  await F.abrir(page, 'frota-viagens', { viagens: agenda(), sugestao: [{ veiculo_id: 'v1', passageiros_sugeridos: 3, capacidade_passageiros: 4 }, { veiculo_id: 'v2', passageiros_sugeridos: 3, capacidade_passageiros: 4 }],
    escala: [{ motorista_id: 'm2', nome: 'Motorista Dois', sugerido: true }, { motorista_id: 'm1', nome: 'Motorista Um', sugerido: true }] })
  await linha(page, 'a2').click()
  await acao(page, 'aprovar').click()
  const pe = page.locator('[data-campo="passageiros"]')
  await expect(pe).toHaveCount(2)
  await expect(page.locator('[data-campo="motorista_id"]').first()).toHaveValue('m2')
  await pe.first().fill('5')
  await expect(page.locator('#ap-cap-0')).toContainText('leva 4')
  await ok(page).click()
  await toast(page, 'precisam somar 6')
  await pe.first().fill('3')
  await ok(page).click()
  await toast(page, 'aprovada com 2 veículos')
  expect((await chamou(page, 'frota_aprovar_viagem_multipla'))[0].p_alocacoes.map(a => [a.veiculo_id, a.motorista_id, a.passageiros])).toEqual([['v1', 'm2', 3], ['v2', 'm1', 3]])
})

test('viagens: veículo só de um setor precisa ser liberado, com o motivo escrito', async ({ page }) => {
  await F.abrir(page, 'frota-viagens', { viagens: agenda() })
  await linha(page, 'a1').click()
  await acao(page, 'aprovar').click()
  await page.check('#ap-liberar-dedicado')
  await expect(page.locator('#ap-veiculo option[value="v3"]')).toBeEnabled()
  await page.selectOption('#ap-veiculo', 'v3'); await page.selectOption('#ap-motorista', 'm1')
  await ok(page).click()
  await toast(page, 'Escreva por que')
  await page.fill('#ap-justif-dedicado', 'Único carro livre')
  await ok(page).click()
  await toast(page, 'Viagem aprovada')
  expect((await chamou(page, 'frota_aprovar_viagem'))[0]).toMatchObject({ p_veiculo_id: 'v3', p_liberar_dedicado: true, p_justificativa: 'Único carro livre' })
})

test('viagens: necessidade específica aparece antes de escolher o veículo; pedido vencido não se aprova; recusar pede motivo', async ({ page }) => {
  const v = agenda()
  Object.assign(v[0], { passageiros_lista: [{ id: 'x', nome: 'Pessoa Quatro', necessidade_especifica: 'Cadeira de rodas' }] })
  await F.abrir(page, 'frota-viagens', { viagens: v, busca: '?item=e1' })
  await expect(page.locator('#fvg-ficha')).toContainText('Não realizada')
  await expect(page.locator('#fvg-ficha [data-imt-acao]')).toHaveCount(0)
  await linha(page, 'a1').click()
  await acao(page, 'aprovar').click()
  await expect(page.locator('#ap-alerta-necessidades')).toContainText('Cadeira de rodas')
  await page.locator('[data-imt="cancelar-form"]').click()
  await acao(page, 'recusar').click()
  await ok(page).click()
  await toast(page, 'Escreva o motivo')
  await page.fill('#fvg-motivo', 'Sem motorista'); await ok(page).click()
  await toast(page, 'Pedido recusado')
  expect(await chamou(page, 'frota_recusar_viagem')).toEqual([{ p_viagem_id: 'a1', p_motivo: 'Sem motorista' }])
})

test('linha do tempo: a barra começa embaixo do dia certo, mesmo rolada, e abre a viagem', async ({ page }) => {
  await F.abrir(page, 'frota-viagens', { viagens: [F.viagem('c1', { ...sair, data_saida_prevista: '2026-12-26T00:00:00-05:00', data_retorno_prevista: em(12) }), F.viagem('c2', { ...sair, veiculo_id: 'v2', viagem_pai_id: 'c1', data_saida_prevista: em(10), data_retorno_prevista: em(12) })], busca: '?ver=linha' })
  await page.evaluate(() => { document.querySelector('.frota-tl-wrap').scrollLeft = 200 })
  const d = await page.evaluate(() => {
    const barra = document.querySelector('.frota-tl-bar[data-v="c1"]').getBoundingClientRect(), v = FVG.lista.find(x => x.id === 'c1'), s = new Date(v.data_saida_prevista)
    const nome = s.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), c = [...document.querySelectorAll('.frota-tl-day')].find(x => x.textContent.trim() === nome).getBoundingClientRect()
    return { esperado: c.left + c.width * (s.getHours() / 24), real: barra.left }
  })
  expect(Math.abs(d.real - d.esperado)).toBeLessThan(2)
  await page.locator('[data-fvl-modo="divididas"]').click()
  await expect(page.locator('.frota-tl-row')).toHaveCount(1)
  const [t1, t2] = await page.locator('.frota-tl-bar').evaluateAll(l => l.map(b => b.getBoundingClientRect().top))
  expect(Math.abs(t1 - t2)).toBeGreaterThan(30)                                        // as partes não ficam uma sobre a outra
  await page.locator('.frota-tl-bar[data-v="c2"]').click()
  await expect(page.locator('#fvg-ficha')).toContainText('TST2B02')
  expect(new URL(page.url()).searchParams.get('item')).toBe('c2')
})

test('veículos livres: consulta não reserva nem pergunta ao fechar', async ({ page }) => {
  await F.abrir(page, 'frota-viagens', { viagens: agenda() })
  await page.locator('[data-fvg="livres"]').click()
  await page.fill('#disp-inicio', '2026-12-20T08:00'); await page.fill('#disp-fim', '2026-12-21T08:00')
  await page.click('#disp-consultar')
  await expect(page.locator('#disp-resultado')).toContainText('2 veículos livres')
  await expect(page.locator('#disp-resultado li', { hasText: 'Carro Branco' })).toContainText('Só de um setor')
  await page.keyboard.press('Escape')
  await expect(janela(page)).toHaveCount(0)
})

// ── Avisos do transporte (frota-tarefas) ──────────────────────────────────────────────────
test('avisos: só o clique marca como vista; o botão leva ao item certo; concluir tira da fila', async ({ page }) => {
  await F.abrir(page, 'frota-tarefas', { avisos: [F.aviso('n1', 'viagem_solicitada', { meta: { para: 'chefe', viagem_id: 'a1' } }), F.aviso('n2', 'defeito', { criado_em: em(-2), meta: { para: 'chefe', comunicado_id: 'c9' } })] })
  await expect(page.locator('#fta-ficha')).toContainText('Aviso n1')                   // a tela mostrou sozinha
  expect(await chamou(page, 'avancar_notificacao')).toEqual([])
  await expect(page.locator('#fta-frase')).toContainText('2 avisos novos')
  await linha(page, 'n2').click()
  await expect(page.locator('#fta-frase')).toContainText('1 aviso novo · 1 para concluir')
  expect(await chamou(page, 'avancar_notificacao')).toEqual([{ p_notificacao_id: 'n2', p_novo_status: 'visualizada' }])
  await acao(page, 'concluir').click()
  await toast(page, 'Aviso concluído')
  await linha(page, 'n1').click()
  await acao(page, 'ir').click()
  await page.waitForURL(/frota-viagens\.html\?item=a1/)
})

test('avisos: cada assunto leva à tela que o resolve', async ({ page }) => {
  await F.abrir(page, 'frota-tarefas')
  await expect(page.locator('#fta-lista')).toContainText('Nenhum aviso para você')
  const r = await page.evaluate(() => [{ subtipo: 'viagem_aprovada', para: 'solicitante', viagem_id: 'v' }, { subtipo: 'viagem_recusada' }, { subtipo: 'viagem_aprovada', para: 'motorista', viagem_id: 'v' }, { subtipo: 'manutencao', plano_id: 'p', para: 'chefe' },
    { subtipo: 'sla_atrasado', origem: 'abastecimento', ref_id: 'b' }, { subtipo: 'sla_atrasado', origem: 'comunicado', ref_id: 'c' }, { subtipo: 'vencimento', origem: 'cnh', para: 'chefe' }, { subtipo: 'outro' }].map(meta => (ftaDestino({ meta }) || [null])[0]))
  expect(r).toEqual(['frota-solicitar.html?item=v', 'frota-solicitar.html?ver=minhas', 'frota-app.html', 'frota-manutencao.html?item=p%3Ap', 'frota-abastecimentos.html?item=b', 'frota-manutencao.html?item=d%3Ac', 'frota-administrar.html#veiculos', null])
})

// ── Solicitar ───────────────────────────────────────────────────────
const preencher = async page => {
  await page.selectOption('#f-setor', 's1'); await page.fill('#f-passageiros', '5'); await page.fill('#f-cidade-destino', 'Xapuri'); await page.fill('#f-destino', 'Sede da UC'); await page.fill('#f-finalidade', 'Vistoria')
  await page.fill('#f-saida', '2026-12-20T08:00'); await page.fill('#f-retorno', '2026-12-21T18:00'); await page.locator('#f-retorno').blur()
}
test('solicitar: aberta a todos, cobra o que falta, avisa sem veículo livre e abre a viagem nova', async ({ page }) => {
  await F.abrir(page, 'frota-solicitar', { nivel: 'sem_acesso', livres: [], viagens: [F.viagem('z9')] })
  await page.click('#btn-solicitar')
  await toast(page, 'Preencha a cidade de destino')
  await expect(page.locator('#f-cidade-destino')).toBeFocused()
  await preencher(page)
  await expect(page.locator('#aviso-passageiros')).toBeVisible()
  await expect(page.locator('#aviso-intermunicipal')).toBeVisible()
  await expect(page.locator('#aviso-disponibilidade')).toContainText('Nenhum veículo livre')
  await page.click('#btn-solicitar')
  await responder(page, 'Pedir mesmo assim')
  await toast(page, 'Pedido enviado')
  expect((await chamou(page, 'frota_solicitar_viagem'))[0]).toMatchObject({ p_setor_id: 's1', p_cidade_origem: 'Rio Branco', p_cidade_destino: 'Xapuri', p_destino: 'Sede da UC', p_uc_destino_id: null, p_finalidade: 'Vistoria', p_passageiros: 5, p_lista_pax: [] })
  await expect(page.locator('#fso-grupos .imt-linha')).toHaveCount(1)                  // só as minhas
  await expect(page.locator('#fso-ficha')).toContainText('ainda não respondeu')
  await page.locator('[data-modo="pedir"]').click()
  await expect(page.locator('#f-destino')).toHaveValue('')
})

test('solicitar: pedir de novo copia tudo menos as datas; pedido começado não some sem perguntar; cancelar', async ({ page }) => {
  const minha = { solicitante_id: F.EU, setor_solicitante_id: 's1' }
  await F.abrir(page, 'frota-solicitar', { viagens: [F.viagem('a1', minha), F.viagem('d1', { ...minha, ...sair, status: 'concluida', passageiros: 3, data_saida_prevista: em(-9), data_retorno_prevista: em(-8) })] })
  await page.fill('#f-destino', 'Rascunho')
  await page.locator('[data-modo="minhas"]').click()
  await linha(page, 'd1').click()
  await acao(page, 'repetir').click()
  await responder(page, 'Cancelar')
  expect(await page.locator('#f-destino').inputValue()).toBe('Rascunho')
  await acao(page, 'repetir').click()
  await responder(page, 'Trocar')
  await expect(page.locator('#f-destino')).toHaveValue('Sede da UC d1')
  await expect(page.locator('#f-passageiros')).toHaveValue('3')
  await expect(page.locator('#f-saida')).toHaveValue('')
  await page.locator('[data-modo="minhas"]').click()
  await linha(page, 'a1').click()
  await acao(page, 'cancelar').click()
  await ok(page).click()
  await toast(page, 'Viagem cancelada')
  expect(await chamou(page, 'frota_cancelar_viagem')).toEqual([{ p_viagem_id: 'a1', p_motivo: null }])
})

// ── Acesso, moldura e aparência ─────────────────────────────────────
test('sem permissão de editar, Viagens e Abastecimentos dizem por quê', async ({ page }) => {
  await F.abrir(page, 'frota-viagens', { viagens: agenda(), nivel: 'visualizar' })
  await expect(page.locator('.frm-negado')).toContainText('só do setor de transporte')
  await expect(page.locator('#fvg-lista')).toHaveCount(0)
})

test('administrar: a aba em colunas ocupa a janela, sem segunda barra de rolagem na página', async ({ page }) => {
  await F.abrir(page, 'frota-administrar', { comunicados: Array.from({ length: 30 }, (_, i) => F.comunicado('c' + i)), busca: '#manutencao' })
  const q = page.frameLocator('iframe[src*="frota-manutencao"]')
  await expect(q.locator('#fmn-grupos .imt-linha').first()).toBeVisible()
  await expect(page.locator('#fa-loading')).toBeHidden()
  const m = await page.evaluate(() => { const r = document.querySelector('iframe[src*="frota-manutencao"]').getBoundingClientRect(); return { pe: r.bottom, janela: innerHeight, rola: document.documentElement.scrollHeight - innerHeight } })
  expect(m.pe).toBeLessThanOrEqual(m.janela + 1)
  expect(m.pe).toBeGreaterThan(m.janela - 60)
  expect(m.rola).toBeLessThanOrEqual(1)
})

const cheia = {
  escala: [{ motorista_id: 'm2', nome: 'Motorista Dois', sugerido: true }, { motorista_id: 'm1', nome: 'Motorista Um' }],
  viagens: [...agenda(), F.viagem('m1', { solicitante_id: F.EU }), F.viagem('m2', { solicitante_id: F.EU, ...sair, dedicado_liberado: true, avarias: 'Risco na porta' })],
  abastecimentos: [F.abastecimento('b1'), F.abastecimento('b2', { status: 'rejeitado', motivo_rejeicao: 'Foto ilegível' }), F.abastecimento('b3', { cupom_repetido: 'ABAST-2026-b1' })],
  comunicados: [F.comunicado('c1')], ordens: [F.ordem('o1')], planos: [F.plano('p1', { restante_uso: -200, restante_dias: 3 }), F.plano('p2')], avisos: [F.aviso('n1', 'viagem_solicitada', { meta: { para: 'chefe', viagem_id: 'a1' } }), F.aviso('n2', 'vencimento', { status: 'resolvida', resolvido_em: em(-1) })],
}
const CASOS = [['frota-abastecimentos', 'b1', 'validar'], ['frota-manutencao', 'o:o1', 'concluir'], ['frota-viagens', 'a1', 'aprovar'], ['frota-tarefas', 'n1', null], ['frota-solicitar', 'm1', 'cancelar', '?ver=minhas'], ['frota-solicitar', null, null], ['frota-viagens', null, null, '?ver=linha'], ['frota-abastecimentos', null, null, '?ver=totais']]
for (const tema of ['claro', 'escuro']) for (const largura of [1366, 390, 320]) {
  test(`letra, contraste e largura nas cinco telas — ${largura}px ${tema}`, async ({ page }) => {
    test.setTimeout(120000)
    for (const [tela, item, a, busca = ''] of CASOS) {
      await F.abrir(page, tela, { ...cheia, tema, largura, busca })
      await page.locator('.imt-alto').waitFor()
      if (item) await linha(page, item).click()
      if (a) { await acao(page, a).click(); await expect(ok(page)).toBeVisible() }
      await page.waitForTimeout(250)
      // as iniciais ficam sobre um degradê, que a medida não enxerga
      expect.soft(await textosRuins(page, ':is(.fade-in, .imt-gaveta, .imt-ov) *:not(.sidebar-avatar)'), `${tela} ${item || busca}`).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${tela} rola de lado`).toBeLessThanOrEqual(0)
    }
  })
}
