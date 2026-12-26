// App Frota, motorista: a viagem inteira sem sinal, na página real, com o servidor falso de
// tests/fixtures/frota-servidor-falso.js (que recusa chegada sem saída, leitura menor e reenvio repetido).
const { test, expect } = require('@playwright/test')
const F = require('./fixtures/frota-servidor-falso')
const R = require('../js/frota-campo')

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, actionTimeout: 8000 })
test.describe.configure({ timeout: 45000 })

async function abrir(page, srv = F.criar()) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  await F.instalar(page, srv)
  await F.entrar(page)
  await page.locator('.fin-heroi').waitFor()
  return { srv, erros }
}
const et = page => page.locator('#fm-etapas')
async function conferirTudo(page) {
  await et(page).locator('.fet-it').first().waitFor()
  for (const b of await et(page).locator('.fet-it .ok').all()) await b.click()
}
const seguir = page => et(page).locator('.fet-pe .fca-pri').click()
async function painel(page, numero, tanque = '1/2') {
  for (const d of numero) await et(page).locator(`[data-a="t:${d}"]`).click()
  await et(page).getByRole('button', { name: tanque, exact: true }).click()
}
async function deslizar(page) {
  const k = await et(page).locator('.fet-des button').boundingBox()
  await page.mouse.move(k.x + 20, k.y + 20); await page.mouse.down()
  await page.mouse.move(k.x + 340, k.y + 20, { steps: 6 }); await page.mouse.up()
}
async function sair(page, numero) {
  await page.getByRole('button', { name: 'Iniciar viagem' }).click()
  await conferirTudo(page)
  await seguir(page); await painel(page, numero); await seguir(page); await deslizar(page)
}
async function chegar(page, numero) {
  await page.locator('.fin-heroi .fca-pri').click()
  await painel(page, numero); await seguir(page)
  await et(page).getByRole('button', { name: 'Não' }).click(); await seguir(page)
}
async function abastecer(page, medida) {
  await page.getByRole('button', { name: 'Abastecer' }).click()
  await page.fill('#ab-medida', medida); await page.fill('#ab-litros', '40'); await page.fill('#ab-preco', '6,50')
  await page.locator('#btn-confirmar-abastecimento').click()
}
const curso = page => page.locator('.fin-heroi.curso')
const guardados = page => page.locator('#fin-fila')

test('viagem inteira sem sinal, com o app fechado no meio, sobe em ordem e com a hora certa', async ({ page }) => {
  const { srv, erros } = await abrir(page)
  await F.rede(page, srv, false)
  await expect(page.locator('.fm-rede').first()).toBeVisible()
  await sair(page, '48215')
  await expect(curso(page)).toContainText('Parque Chandless')
  const saiuAs = Date.now()

  await page.reload(); await F.pin(page) // fechou e abriu, ainda sem sinal
  await expect(curso(page)).toContainText('Em viagem desde')
  await abastecer(page, '48300')
  await expect(guardados(page)).toContainText('2 registros guardados')
  await chegar(page, '48575')
  await expect(page.locator('.fin-heroi')).toContainText('Prefeitura de Xapuri')
  await page.locator('[data-tab="viagens"]').click()
  await expect(page.locator('#fm-conteudo')).toContainText('Parque Chandless')
  expect(srv.registros()).toHaveLength(0)

  await page.waitForTimeout(3000)
  await F.rede(page, srv, true)
  await expect.poll(() => srv.viagem(F.V1).status, { timeout: 15000 }).toBe('concluida')
  expect(srv.registros().map(c => c[0])).toEqual(['frota_viagem_saida', 'frota_registrar_abastecimento', 'frota_viagem_chegada'])
  const v = srv.viagem(F.V1)
  expect(Math.abs(new Date(v.checkout_em) - saiuAs)).toBeLessThan(5000)
  expect(srv.registros()[0][1].p_inspecao.itens).toHaveLength(3)
  expect(srv.abastecimentos[0].viagem_id).toBe(F.V1)
  await page.locator('[data-tab="inicio"]').click()
  await expect(guardados(page)).toBeEmpty()
  expect(erros).toEqual([])
})

test('internet ruim não vira recusa, e resposta perdida não duplica', async ({ page }) => {
  const { srv } = await abrir(page)
  srv.rede = false // o celular acha que tem internet, mas nada chega
  await sair(page, '48215')
  await expect(curso(page)).toBeVisible()
  for (let i = 0; i < 7; i++) await page.evaluate(() => fSyncRodar())
  await expect(guardados(page)).toContainText('1 registro guardado')
  await expect(page.locator('.fin-recusa')).toHaveCount(0)
  srv.rede = true; srv.perderResposta.frota_viagem_saida = 1 // gravou, mas a resposta não voltou
  await page.evaluate(() => fSyncRodar())
  await page.evaluate(() => fSyncRodar())
  await expect(guardados(page)).toBeEmpty()
  expect(srv.registros().filter(c => c[0] === 'frota_viagem_saida').length).toBe(2)
  expect(new Set(srv.registros().map(c => c[1].p_uuid_cliente)).size).toBe(1)
  expect(srv.viagem(F.V1).status).toBe('em_andamento')
})

test('saída recusada segura a chegada, avisa no Início e sobe depois de corrigida', async ({ page }) => {
  const { srv } = await abrir(page)
  await F.rede(page, srv, false)
  await sair(page, '48215'); await expect(curso(page)).toBeVisible()
  await chegar(page, '48575'); await expect(curso(page)).toHaveCount(0)
  srv.veiculos[0].hodometro_km = 48400 // outro motorista rodou com o carro
  await F.rede(page, srv, true)
  const aviso = page.locator('.fin-recusa')
  await expect(aviso).toContainText('A saída (Parque Chandless) não foi aceita', { timeout: 15000 })
  await expect(aviso).toContainText('menor que a última')
  expect(srv.registros().some(c => c[0] === 'frota_viagem_chegada')).toBe(false)
  await aviso.click()
  await expect(page.locator('.fm-folha.aberto').last()).toContainText('1 registro desta viagem espera por este')
  await page.fill('#rc-medida', '48402')
  await page.getByRole('button', { name: 'Corrigir e enviar' }).click()
  await expect.poll(() => srv.viagem(F.V1).status, { timeout: 15000 }).toBe('concluida')
  expect(srv.viagem(F.V1).km_saida).toBe(48402)
  await expect(aviso).toHaveCount(0)
})

test('com internet, a recusa aparece na hora e nada fica na fila', async ({ page }) => {
  const { srv } = await abrir(page)
  srv.recusar.frota_viagem_saida = 'Viagem não encontrada ou não está aprovada'
  await sair(page, '48215')
  await expect(et(page).locator('[role=alert]')).toContainText('não está aprovada')
  expect(await page.evaluate(async () => (await fOfflineListarAcoes()).filter(a => a.status !== 'confirmado').length)).toBe(0)
})

test('celular emprestado: o registro de um não sobe no nome do outro', async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const srv = F.criar()
  const p1 = await c.newPage(); await abrir(p1, srv)
  await F.rede(p1, srv, false)
  await sair(p1, '48215'); await expect(curso(p1)).toBeVisible()
  await p1.close()
  srv.usuario = F.U2; srv.rede = true
  const p2 = await c.newPage(); await F.instalar(p2, srv); await p2.goto(`${F.BASE}/pages/frota-app.html`)
  await p2.evaluate(() => { for (const k of Object.keys(localStorage)) if (/pin/i.test(k)) localStorage.removeItem(k) })
  await p2.reload(); await F.pin(p2)
  await expect(p2.locator('.fin-heroi')).toContainText('Nenhuma viagem marcada')
  await p2.evaluate(() => fSyncRodar())
  expect(srv.registros()).toHaveLength(0)
  await p2.evaluate(() => fOfflineZerarFila()) // a Rita limpa a fila dela
  await p2.close()
  srv.usuario = F.U1
  const p3 = await c.newPage(); await F.instalar(p3, srv); await F.entrar(p3)
  await expect.poll(() => srv.viagem(F.V1).status, { timeout: 15000 }).toBe('em_andamento')
  await c.close()
})

test('conferência nasce em branco, exige o que há de errado e guarda o rascunho', async ({ page }) => {
  const { srv } = await abrir(page)
  await page.getByRole('button', { name: 'Iniciar viagem' }).click()
  const pe = et(page).locator('.fet-pe .fca-pri')
  await expect(pe).toBeDisabled(); await expect(pe).toHaveText('Faltam 3 itens')
  await page.getByRole('button', { name: 'Freios com defeito' }).click()
  await page.getByRole('button', { name: 'Pneus e estepe em ordem' }).click()
  await page.getByRole('button', { name: 'Luzes e setas em ordem' }).click()
  await pe.click()
  await expect(page.locator('#fm-aviso')).toContainText('Conte o que há de errado: Freios')
  await page.getByLabel('O que há de errado em Freios').fill('Chiando ao frear')
  await pe.click()
  await et(page).locator('[data-a="t:4"]').click(); await et(page).locator('[data-a="t:8"]').click()
  await page.waitForTimeout(400)
  await page.reload(); await F.pin(page)
  await page.getByRole('button', { name: 'Iniciar viagem' }).click()
  await expect(et(page)).toContainText('Continuando de onde você parou')
  await expect(page.getByLabel('O que há de errado em Freios')).toHaveValue('Chiando ao frear')
  await seguir(page)
  await expect(et(page).locator('output')).toHaveText('48')
  await painel(page, '215'); await seguir(page)
  await expect(et(page)).toContainText('Defeito em item de segurança: Freios')
  await et(page).locator('.fet-des button').click() // toque simples não inicia
  await page.waitForTimeout(300)
  expect(srv.registros()).toHaveLength(0)
  await et(page).locator('.fet-des button').focus(); await page.keyboard.press('Enter')
  await expect(curso(page)).toBeVisible()
  expect(srv.viagem(F.V1).inspecao.itens.find(i => i.item_nome === 'Freios')).toMatchObject({ conforme: false, observacao: 'Chiando ao frear', critico: true })
})

test('saída sem viagem marcada e sem sinal: abastece, conclui, e tudo sobe ligado a ela', async ({ page }) => {
  const { srv } = await abrir(page)
  await page.waitForTimeout(800) // a lista de veículos é guardada sozinha
  await F.rede(page, srv, false)
  await page.locator('.fin-ln', { hasText: 'Sair sem viagem marcada' }).click()
  await page.selectOption('#nv-veiculo', F.C3)
  await page.fill('#nv-destino', 'Sena Madureira'); await page.fill('#nv-finalidade', 'Buscar equipamento')
  await page.fill('#nv-medida', '30510'); await page.selectOption('#nv-combustivel', '75')
  await page.locator('#btn-abrir-nv').click()
  await expect(curso(page)).toContainText('Sena Madureira')
  await abastecer(page, '30550')
  await expect(page.locator('#modal-abastecimento')).toBeHidden()
  await page.evaluate(() => { abrirAvulsa() }) // em viagem, não abre outra
  await expect(page.locator('.fm-folha.aberto')).toContainText('Conclua a viagem para Sena Madureira')
  await page.keyboard.press('Escape')
  await chegar(page, '30700')
  await F.rede(page, srv, true)
  await expect.poll(() => srv.viagens.at(-1).status, { timeout: 15000 }).toBe('concluida')
  expect(srv.viagens).toHaveLength(3)
  expect(srv.abastecimentos[0].viagem_id).toBe(srv.viagens[2].id)
})

test('leitura menor que a última não passa; salto grande avisa e deixa', async ({ page }) => {
  await abrir(page, F.criar({ itens: 0 })) // sem item no catálogo, começa direto no painel
  await page.getByRole('button', { name: 'Iniciar viagem' }).click()
  const pe = et(page).locator('.fet-pe .fca-pri')
  await painel(page, '48000'); await expect(pe).toBeDisabled()
  await expect(et(page).locator('.fet-av')).toHaveClass(/baixa/)
  for (let i = 0; i < 5; i++) await et(page).locator('[data-a="t:x"]').click()
  await painel(page, '84215'); await expect(pe).toBeEnabled(); await expect(pe).toHaveText('Está certo, continuar')
})

test('abastecimento e defeito fechados sem enviar voltam preenchidos', async ({ page }) => {
  const { srv } = await abrir(page)
  await page.getByRole('button', { name: 'Avisar defeito' }).click()
  await page.selectOption('#df-veiculo', F.C1); await page.fill('#df-descricao', 'Barulho na roda')
  await page.locator('#modal-defeito .modal-close').click()
  await page.reload(); await F.pin(page)
  await page.getByRole('button', { name: 'Avisar defeito' }).click()
  await expect(page.locator('#df-descricao')).toHaveValue('Barulho na roda')
  await expect(page.locator('#df-veiculo')).toHaveValue(F.C1)
  await page.locator('#btn-confirmar-defeito').click()
  await expect.poll(() => srv.defeitos.length).toBe(1)
  await page.getByRole('button', { name: 'Avisar defeito' }).click()
  await expect(page.locator('#df-descricao')).toHaveValue('')
})

test('sinal fraco: a folha abre na hora com a lista guardada, e a lista nova não desfaz a escolha', async ({ page }) => {
  const { srv } = await abrir(page)
  await expect.poll(() => page.evaluate(() => fOfflineGetConfig('veiculos_ativos_cache').then(x => x?.length || 0))).toBeGreaterThan(0)
  srv.atraso = 4000
  srv.veiculos.push({ ...srv.veiculos.find(v => v.id === F.C1), id: 'novo-1', placa: 'NOV0A00' })
  for (const [botao, prefixo] of [['Avisar defeito', 'df'], ['Abastecer', 'ab']]) {
    const antes = Date.now()
    await page.getByRole('button', { name: botao }).click()
    await page.selectOption(`#${prefixo}-veiculo`, F.C1)
    expect(Date.now() - antes).toBeLessThan(2500)
    await page.fill(prefixo === 'df' ? '#df-descricao' : '#ab-posto', 'Texto que fica')
    await expect(page.locator(`#${prefixo}-veiculo option[value="novo-1"]`)).toHaveCount(1, { timeout: 9000 })
    await expect(page.locator(`#${prefixo}-veiculo`)).toHaveValue(F.C1)
    await expect(page.locator(prefixo === 'df' ? '#df-descricao' : '#ab-posto')).toHaveValue('Texto que fica')
    await page.locator('.modal-overlay.aberto .modal-close').click()
    await expect(page.locator('.modal-overlay.aberto')).toHaveCount(0)
    await page.evaluate(async () => { const c = await fOfflineGetConfig('veiculos_ativos_cache'); await fOfflineSetConfig('veiculos_ativos_cache', c.filter(v => v.id !== 'novo-1')) })
  }
})

for (const [w, h] of [[320, 568], [360, 640], [430, 932]]) {
  test(`${w}×${h}: nada passa da largura, e o rodapé da etapa fica à vista`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await abrir(page)
    const larg = () => page.evaluate(() => document.documentElement.scrollWidth)
    expect(await larg()).toBeLessThanOrEqual(w)
    await page.getByRole('button', { name: 'Iniciar viagem' }).click()
    await conferirTudo(page)
    await seguir(page); await painel(page, '48215')
    const pe = await et(page).locator('.fet-pe').boundingBox()
    expect(pe.y + pe.height).toBeLessThanOrEqual(h + 1)
    expect(await larg()).toBeLessThanOrEqual(w)
    // Alvo de toque: 44 px no que se usa com uma mão, dirigindo ou no sol.
    for (const b of await et(page).locator('button:visible').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(43.5)
  })
}

test('a mesa diz quando o registro chegou depois', async ({ page }) => {
  await abrir(page)
  const r = await page.evaluate(() => [fvRecebidoDepois('2026-12-26T12:00:00Z', '2026-12-26T18:30:00Z'), fvRecebidoDepois('2026-12-26T12:00:00Z', '2026-12-26T12:03:00Z'), fvRecebidoDepois('2026-08-18T14:00:00Z', null)])
  expect(r[0]).toContain('sem sinal, recebido em 26/12/26'); expect(r[1] + r[2]).toBe('')
})

// ── Regras puras ──
test('resposta do servidor pedida antes da ação não desfaz o que foi feito no celular', () => {
  const v = { id: 'v', status: 'aprovada', veiculo_id: 'c', veiculo_medidor: 'hodometro', veiculo_hodometro_km: 100, data_saida_prevista: F.H(1), data_retorno_prevista: F.H(5) }
  const saida = { uuid_cliente: 'u', tipo: 'checkout', status: 'confirmado', ordem: 1, criado_em: F.H(-0.02), sincronizado_em: F.H(-0.005), payload: { p_viagem_id: 'v', p_medida: 120, p_ocorrido_em: F.H(-0.02) } }
  expect(R.fcpProjetarViagens([v], [saida], { salvoEm: F.H(-0.01) })[0].status).toBe('em_andamento')
  expect(R.fcpProjetarViagens([v], [saida], { salvoEm: F.H(0) })[0].status).toBe('aprovada') // lista mais nova manda
})
test('erro de rede em qualquer navegador é reconhecido, e recusa não é erro de rede', () => {
  for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'The Internet connection appears to be offline.']) expect(R.fcpErroDeRede({ message: m })).toBe(true)
  expect(R.fcpErroDeRede({ message: 'Viagem não está aprovada', code: 'P0001' })).toBe(false)
})
