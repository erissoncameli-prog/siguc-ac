// App Frota, entrega "cara de app": abertura rápida, último perfil, botão voltar, tema, e as telas de quem
// pede e de quem aprova. Página real + servidor falso. O trabalho sem sinal do motorista está em frota-campo.test.js.
const { test, expect } = require('@playwright/test')
const F = require('./fixtures/frota-servidor-falso')

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, actionTimeout: 8000 })
test.describe.configure({ timeout: 60000 })

const pedido = (id, x) => ({ id, status: 'solicitada', solicitante_id: 'outra', solicitante_nome: 'Maria Souza', setor_sigla: 'DEUC', solicitante_telefone: '(68) 90000-0000', finalidade: 'Vistoria', cidade_origem: 'Rio Branco', cidade_destino: 'Rio Branco', passageiros: 2, data_saida_prevista: F.H(30), data_retorno_prevista: F.H(40), criado_em: F.H(-3), ...x })
// quem: 'motorista' | 'gestor' | 'solicitante' | 'motorista gestor'
function servidor(quem) {
  const srv = F.criar()
  srv.veiculos.forEach(v => { v.capacidade_passageiros = 4 })
  if (/gestor/.test(quem)) srv.nivel = 'editar'
  if (!/motorista/.test(quem)) srv.motoristas[0].usuario_id = 'outra-pessoa'
  srv.viagens.push(pedido('p1', { destino: 'Sede do IBAMA' }),
    pedido('p2', { destino: 'Comunidade Porongaba', cidade_destino: 'Brasiléia', intermunicipal: true, passageiros: 6, data_saida_prevista: F.H(50), data_retorno_prevista: F.H(70),
      passageiros_lista: [1, 2, 3, 4, 5, 6].map(i => ({ id: 'x' + i, nome: 'Pessoa ' + i, ...(i === 2 ? { necessidade_especifica: 'Cadeira de rodas' } : {}) })) }),
    { ...pedido('c1', { destino: 'Sena Madureira' }), status: 'em_andamento', motorista_id: 'm2', veiculo_id: F.C2, data_saida_prevista: F.H(-30), data_retorno_prevista: F.H(-6), checkout_em: F.H(-30), km_saida: 90000 })
  srv.sugestao = { p2: [F.C1, F.C2].map(v => ({ veiculo_id: v, capacidade_passageiros: 4, passageiros_sugeridos: 3 })) }
  srv.comunicados.push({ id: 'd1', status: 'pendente', veiculo_modelo: 'Hilux 4x4', veiculo_placa: 'QLX1A23', motorista_nome: 'Rita Campos', descricao: 'Barulho na roda ao frear', criado_em: F.H(-5), fotos_urls: [] })
  srv.planos.push({ item: 'Troca de óleo', modelo: 'L200 Triton', placa: 'NAB4C56', restante_uso: -120, intervalo_km: 10000, restante_dias: null })
  return srv
}
async function abrir(page, quem, { srv = servidor(quem), tema, nativo } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  if (tema) await page.addInitScript(t => localStorage.setItem('siguc_tema', t), tema)
  await page.addInitScript(() => { window.__vibrou = 0; Object.defineProperty(navigator, 'vibrate', { value: () => { window.__vibrou++; return true } }) })
  if (nativo) await page.addInitScript(() => { window.__min = 0; window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener: (n, f) => { if (n === 'backButton') window.__voltar = f }, minimizeApp: () => { window.__min++ } }, SystemBars: { setStyle: async o => { (window.__barras = window.__barras || {})[o.bar] = o.style } } } } })
  await F.instalar(page, srv)
  await F.entrar(page)
  return { srv, erros }
}
const aba = (page, a) => page.locator(`.fm-aba[data-tab="${a}"]`).click()
const linha = (page, t) => page.locator('.fin-ln', { hasText: t }).first()
const folha = page => page.locator('.fm-folha.aberto').last()
const botao = (page, n) => folha(page).getByRole('button', { name: n, exact: true })
const sessao = (page, s) => page.evaluate(x => sessionStorage.setItem('__sessao', x), s)
const chamada = (srv, rpc) => srv.chamadas.filter(c => c[0] === rpc).map(c => c[1])

// ── Entrada ──
test('sessão vencida e sem sinal: abre na hora, no Início, com as viagens guardadas', async ({ page }) => {
  const { srv, erros } = await abrir(page, 'motorista')
  await expect(page.locator('.fin-heroi')).toContainText('Parque Chandless')
  await F.rede(page, srv, false); await sessao(page, 'vencida')
  const t0 = Date.now()
  await page.reload(); await page.locator('#fm-pin-tela').waitFor()
  expect(Date.now() - t0).toBeLessThan(4000) // com a espera pela sessão eram 25 s, e caía no login
  await F.pin(page)
  await expect(page.locator('.fin-heroi')).toContainText('Parque Chandless')
  await expect(page.locator('.fm-rede').first()).toHaveText('Sem sinal. Pode usar normalmente.')
  expect(erros).toEqual([])
})

test('sessão encerrada: o motorista continua no app e é chamado a entrar; a gestão vai para o login', async ({ page, browser }) => {
  const { srv, erros } = await abrir(page, 'motorista'), conferir = p => p.evaluate(() => { _conferidoEm = 0; return fConferirAcesso() })
  await sessao(page, 'acabou'); await conferir(page)
  await expect(page.locator('.fin-recusa')).toContainText('Entre de novo no app')
  await expect(page.locator('.fin-heroi')).toBeVisible()
  await F.rede(page, srv, false); await page.reload(); await F.pin(page) // fechou e abriu no campo: não fica trancado para fora
  await expect(page.locator('.fin-heroi')).toContainText('Parque Chandless')
  await F.rede(page, srv, true)
  await page.locator('.fin-recusa').click()
  await expect(page.locator('#tela-login-frota')).toBeVisible()
  expect(erros).toEqual([])
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } }), p3 = await c.newPage(); await abrir(p3, 'gestor')
  await sessao(p3, 'acabou')
  await conferir(p3)
  await expect(p3.locator('#lf-erro')).toContainText('Sua sessão terminou')
  await c.close()
})

test('quem tem dois perfis escolhe uma vez; depois abre direto no último', async ({ page }) => {
  await abrir(page, 'motorista gestor')
  await expect(page.locator('.fep')).toContainText('Como você vai usar agora?')
  await page.locator('.fep button', { hasText: 'Gestão da frota' }).click()
  await expect(page.locator('.fin-heroi')).toContainText('2 pedidos esperam resposta')
  await page.reload(); await F.pin(page)
  await expect(page.locator('.fin-heroi')).toContainText('2 pedidos esperam resposta')
  await expect(page.locator('.fep')).toHaveCount(0)
  // Pedir uma viagem é uma visita: não vira o perfil de abertura, e tem volta
  await aba(page, 'perfil'); await linha(page, 'Pedir uma viagem').click()
  await expect(page.locator('.fcs-volta')).toHaveText(/Voltar para Gestão da frota/)
  await page.reload(); await F.pin(page)
  await expect(page.locator('.fin-heroi')).toContainText('pedidos esperam resposta')
  await aba(page, 'perfil'); await linha(page, 'Trocar de perfil').click()
  await expect(page.locator('.fep')).toBeVisible()
})

test('desistir de trocar o PIN não sai da conta nem troca nada', async ({ page }) => {
  await abrir(page, 'motorista')
  await aba(page, 'perfil'); await linha(page, 'Trocar o PIN').click()
  for (const d of '9876') await page.locator(`.fm-pin-key[data-v="${d}"]`).click()
  await expect(page.locator('#fm-pin-sub')).toHaveText('Digite de novo para confirmar')
  await page.locator('#fm-pin-esqueci').click()
  await expect(page.locator('#fm-pin-tela')).toBeHidden()
  await page.reload(); await F.pin(page) // o PIN antigo (1234) continua valendo
  await expect(page.locator('.fin-heroi')).toBeVisible()
})

test('esquecer o PIN pergunta antes de sair da conta', async ({ page }) => {
  await abrir(page, 'motorista')
  await page.reload(); await page.locator('#fm-pin-tela').waitFor()
  await page.locator('#fm-pin-esqueci').click()
  await expect(folha(page)).toContainText('Você vai precisar da sua senha')
  await botao(page, 'Voltar').click()
  await F.pin(page); await expect(page.locator('.fin-heroi')).toBeVisible()
})

test('primeira abertura mostra que está buscando, nunca "nenhuma viagem"', async ({ page }) => {
  const srv = servidor('motorista'); srv.atraso = 900
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await F.instalar(page, srv); await F.entrar(page)
  await expect(page.locator('.fcs-esq')).toBeVisible()
  expect(await page.locator('#fm-conteudo').innerText()).not.toContain('Nenhuma')
  await expect(page.locator('.fin-heroi')).toContainText('Parque Chandless', { timeout: 15000 })
})

// ── Botão voltar ──
test('voltar no Android: folha, etapa, aba e, no Início, app em segundo plano', async ({ page }) => {
  await abrir(page, 'motorista', { nativo: true })
  const voltar = () => page.evaluate(() => window.__voltar()), min = () => page.evaluate(() => window.__min)
  await page.getByRole('button', { name: 'Iniciar viagem' }).click()
  await page.locator('#fm-etapas .fet-it').first().waitFor()
  for (const b of await page.locator('#fm-etapas .fet-it .ok').all()) await b.click()
  await page.locator('#fm-etapas .fet-pe .fca-pri').click()
  await expect(page.locator('#fm-etapas output')).toBeVisible()
  await voltar(); await expect(page.locator('#fm-etapas .fet-it').first()).toBeVisible()
  await voltar(); await expect(page.locator('#fm-etapas')).toHaveCount(0)
  await aba(page, 'viagens'); await linha(page, 'Parque Chandless').click()
  await expect(folha(page)).toBeVisible()
  await voltar(); await expect(page.locator('.fm-folha.aberto')).toHaveCount(0)
  await expect(page.locator('.fm-aba[aria-current]')).toHaveText(/Viagens/)
  await voltar(); await expect(page.locator('.fin-heroi')).toBeVisible()
  expect(await min()).toBe(0)
  await voltar(); expect(await min()).toBe(1)
  // Com o PIN na tela, o voltar não entra no app: só o tira da frente
  await page.reload(); await page.locator('#fm-pin-tela').waitFor()
  await voltar(); expect(await min()).toBe(1); await expect(page.locator('#fm-pin-tela')).toBeVisible()
})
test('voltar no navegador (CloseWatcher): fecha a folha e depois vai ao Início', async ({ page }) => {
  await abrir(page, 'motorista')
  test.skip(await page.evaluate(() => typeof CloseWatcher !== 'function'), 'navegador sem CloseWatcher')
  await aba(page, 'resumo'); await page.waitForTimeout(150)
  await page.keyboard.press('Escape')
  await expect(page.locator('.fin-heroi')).toBeVisible()
  await aba(page, 'viagens'); await linha(page, 'Parque Chandless').click(); await page.waitForTimeout(150)
  await page.keyboard.press('Escape'); await expect(page.locator('.fm-folha.aberto')).toHaveCount(0)
  await expect(page.locator('.fm-aba[aria-current]')).toHaveText(/Viagens/)
})

// ── Quem pede ──
async function preencher(page) {
  await page.fill('#f-cidade-destino', 'Xapuri'); await page.fill('#f-destino', 'Sede da RESEX'); await page.fill('#f-finalidade', 'Reunião do conselho')
  await page.click('#btn-solicitar')
  await page.fill('#f-saida', '2027-02-10T08:00'); await page.fill('#f-retorno', '2027-02-11T17:00')
  await expect(page.locator('#aviso-disponibilidade')).toHaveText('3 veículos livres nesses dias.')
  await page.click('#btn-solicitar')
}
test('pedir viagem em etapas: cobra o que falta, guarda o rascunho e envia uma vez', async ({ page }) => {
  const { srv, erros } = await abrir(page, 'solicitante')
  await aba(page, 'pedir')
  await page.click('#btn-solicitar')
  await expect(page.locator('#fm-aviso')).toHaveText('Diga a cidade de destino.')
  await preencher(page)
  await page.fill('#fp-nome', 'Ana Lima'); await page.click('#btn-solicitar') // nome digitado e não adicionado
  await expect(page.locator('#fm-aviso')).toContainText('Adicionar passageiro')
  await page.getByRole('button', { name: 'Adicionar passageiro' }).click()
  await page.waitForTimeout(400)
  await page.reload(); await F.pin(page)
  await aba(page, 'pedir')
  await expect(page.locator('#ped-rascunho')).toContainText('Continuando de onde você parou')
  await expect(page.locator('#f-destino')).toHaveValue('Sede da RESEX')
  for (let i = 0; i < 3; i++) await page.click('#btn-solicitar')
  await expect(page.locator('#ped-resumo')).toContainText('Rio Branco até Xapuri')
  await expect(page.locator('#ped-resumo')).toContainText('Ana Lima')
  await expect(page.locator('#preview-escala')).toContainText('Motorista da vez')
  // Sem sinal: diz que não foi e não perde nada
  await F.rede(page, srv, false); await page.click('#btn-solicitar')
  await expect(page.locator('#fm-aviso')).toContainText('Sem sinal. O pedido ficou guardado')
  await F.rede(page, srv, true); await page.click('#btn-solicitar')
  await expect(page.locator('#fm-pedido')).toHaveCount(0)
  await expect(linha(page, 'Sede da RESEX')).toContainText('Esperando resposta')
  expect(srv.pedidos).toHaveLength(1)
  expect(srv.pedidos[0]).toMatchObject({ p_cidade_origem: 'Rio Branco', p_cidade_destino: 'Xapuri', p_passageiros: 1, p_lista_pax: [{ nome: 'Ana Lima' }] })
  expect(await page.evaluate(() => window.__vibrou)).toBeGreaterThan(0)
  await aba(page, 'pedir'); await expect(page.locator('#f-destino')).toHaveValue('') // rascunho gasto
  expect(erros).toEqual([])
})
test('cancelar com motivo, e pedir de novo copia tudo menos as datas', async ({ page }) => {
  const srv = servidor('solicitante')
  Object.assign(srv.viagem('p1'), { solicitante_id: F.U1, passageiros_lista: [{ id: 'q', nome: 'Carlos Lima' }] })
  await abrir(page, 'solicitante', { srv })
  await aba(page, 'viagens'); await linha(page, 'Sede do IBAMA').click()
  await botao(page, 'Pedir de novo').click()
  await expect(page.locator('#f-destino')).toHaveValue('Sede do IBAMA')
  await expect(page.locator('#f-saida')).toHaveValue('')
  expect(await page.evaluate(() => fpPayload().map(p => p.nome))).toEqual(['Carlos Lima'])
  await page.keyboard.press('Escape')
  await linha(page, 'Sede do IBAMA').click(); await botao(page, 'Cancelar viagem').click()
  await folha(page).locator('textarea').fill('Reunião adiada'); await botao(page, 'Cancelar viagem').click()
  await expect(linha(page, 'Sede do IBAMA')).toContainText('Cancelada')
  expect(chamada(srv, 'frota_cancelar_viagem')).toEqual([{ p_viagem_id: 'p1', p_motivo: 'Reunião adiada' }])
})

// ── Gestão ──
test('aprovar com um veículo, e recusar exige o motivo', async ({ page }) => {
  const { srv, erros } = await abrir(page, 'gestor')
  await aba(page, 'viagens'); await linha(page, 'Sede do IBAMA').click(); await botao(page, 'Aprovar').click()
  const ap = page.locator('#btn-confirmar-aprovar')
  await expect(ap).toBeEnabled(); await ap.click()
  await expect(page.locator('#fm-aviso')).toHaveText('Escolha o veículo e o motorista.')
  await folha(page).locator('[data-c="veiculo_id"]').selectOption(F.C1); await folha(page).locator('[data-c="motorista_id"]').selectOption('m2')
  await ap.click()
  await expect(linha(page, 'Sede do IBAMA')).toHaveCount(0)
  expect(chamada(srv, 'frota_aprovar_viagem')).toEqual([{ p_viagem_id: 'p1', p_veiculo_id: F.C1, p_motorista_id: 'm2', p_liberar_dedicado: false, p_justificativa: null }])
  await linha(page, 'Porongaba').click(); await botao(page, 'Recusar').click(); await botao(page, 'Recusar').click()
  await expect(page.locator('#fm-aviso')).toHaveText('Conte o motivo da recusa.')
  await folha(page).locator('textarea').fill('Sem veículo'); await botao(page, 'Recusar').click()
  await expect(linha(page, 'Porongaba')).toHaveCount(0)
  expect(chamada(srv, 'frota_recusar_viagem')).toEqual([{ p_viagem_id: 'p2', p_motivo: 'Sem veículo' }])
  expect(erros).toEqual([])
})
test('grupo que não cabe abre dividido, com o rodízio e a necessidade à vista', async ({ page }) => {
  const { srv } = await abrir(page, 'gestor')
  await aba(page, 'viagens'); await linha(page, 'Porongaba').click(); await botao(page, 'Aprovar').click()
  const f = folha(page)
  await expect(f.locator('.fap-l')).toHaveCount(2)
  await expect(f).toContainText('1 passageiro tem necessidade específica'); await expect(f).toContainText('6 passageiros não cabem em um veículo só')
  await expect(f.locator('[data-c="veiculo_id"]').first()).toHaveValue(F.C1)
  await expect(f.locator('[data-c="motorista_id"]').first()).toHaveValue('m1')
  await f.locator('[data-c="motorista_id"]').nth(1).selectOption('m2')
  await f.locator('select[onchange*="x1"]').selectOption('1') // passa a Pessoa 1 para o segundo veículo
  await expect(f.locator('[data-total]')).toHaveText('6 de 6 pessoas distribuídas.')
  await page.locator('#btn-confirmar-aprovar').click()
  await expect.poll(() => chamada(srv, 'frota_aprovar_viagem_multipla').length).toBe(1)
  const al = chamada(srv, 'frota_aprovar_viagem_multipla')[0].p_alocacoes
  expect(al.map(a => [a.veiculo_id, a.motorista_id, a.passageiros])).toEqual([[F.C1, 'm1', 2], [F.C2, 'm2', 4]])
  expect(al[1].passageiro_ids).toContain('x1')
})
test('veículo de um setor só entra com liberação e justificativa', async ({ page }) => {
  const srv = servidor('gestor'); Object.assign(srv.veiculos[2], { dedicado_setor: true, setor: { sigla: 'DEBIO' } })
  await abrir(page, 'gestor', { srv })
  await aba(page, 'viagens'); await linha(page, 'Sede do IBAMA').click(); await botao(page, 'Aprovar').click()
  const f = folha(page), op = f.locator(`option[value="${F.C3}"]`)
  await expect(op).toHaveAttribute('disabled', '')
  await f.locator('[data-c="liberar"]').check()
  await expect(op).not.toHaveAttribute('disabled', '')
  await f.locator('[data-c="veiculo_id"]').selectOption(F.C3); await f.locator('[data-c="motorista_id"]').selectOption('m2')
  await page.locator('#btn-confirmar-aprovar').click()
  await expect(page.locator('#fm-aviso')).toContainText('Conte por que liberar')
  await f.locator('[data-c="justif"]').fill('Único com tração'); await page.locator('#btn-confirmar-aprovar').click()
  await expect.poll(() => chamada(srv, 'frota_aprovar_viagem')[0]).toMatchObject({ p_veiculo_id: F.C3, p_liberar_dedicado: true, p_justificativa: 'Único com tração' })
})
test('defeito avisado: descartar guarda o motivo e quem decidiu', async ({ page }) => {
  const { srv } = await abrir(page, 'gestor')
  await aba(page, 'veiculos'); await linha(page, 'Barulho na roda').click()
  await botao(page, 'Descartar o aviso').click(); await folha(page).locator('textarea').fill('Era pedra no pneu'); await botao(page, 'Descartar').click()
  await expect(linha(page, 'Barulho na roda')).toHaveCount(0)
  expect(srv.comunicados[0]).toMatchObject({ status: 'descartado', motivo_descarte: 'Era pedra no pneu', validado_por: F.U1 })
})
test('gestão sem sinal vê o que estava guardado; dado de saúde não fica no celular dela', async ({ page }) => {
  const { srv } = await abrir(page, 'gestor')
  await expect(page.locator('.fin-heroi')).toContainText('2 pedidos'); await page.waitForTimeout(500)
  await F.rede(page, srv, false); await page.reload(); await F.pin(page)
  await expect(page.locator('.fm-rede').first()).toHaveText('Sem sinal. Mostrando o que estava guardado.')
  await expect(page.locator('.fin-heroi')).toContainText('2 pedidos')
  const guardado = await page.evaluate(async () => JSON.stringify(await fOfflineGetConfig('gestor_cache')))
  expect(guardado).toContain('Pessoa 2'); expect(guardado).not.toContain('Cadeira de rodas')
  await aba(page, 'viagens'); await linha(page, 'Sede do IBAMA').click(); await botao(page, 'Aprovar').click()
  await expect(folha(page)).toContainText('Sem sinal para ver os veículos livres')
})

// ── Avisos ──
test('aviso novo aparece no Perfil, leva ao lugar certo e some depois de lido', async ({ page }) => {
  const srv = servidor('motorista')
  srv.avisos.push({ id: 'n1', titulo: 'Viagem aprovada', mensagem: 'A de Xapuri foi aprovada.', status: 'gerada', criado_em: F.H(-2), meta: { subtipo: 'viagem_aprovada', para: 'motorista', viagem_id: F.V2 } },
    { id: 'n0', titulo: 'Antigo', mensagem: '', status: 'gerada', criado_em: F.H(-24 * 60), meta: {} }) // de 60 dias: não acende o número
  await abrir(page, 'motorista', { srv })
  const selo = page.locator('.fm-aba[data-tab="perfil"] .fm-selo')
  await expect(selo).toHaveText('1')
  await aba(page, 'perfil'); await linha(page, 'Avisos').click()
  await folha(page).locator('.fin-ln', { hasText: 'Viagem aprovada' }).click(); await botao(page, 'Abrir').click()
  await expect(folha(page)).toContainText('Prefeitura de Xapuri')
  await expect(selo).toBeHidden()
})

// ── Aparência: os três perfis, nos dois temas ──
// Contraste medido na cor pintada: 4,5:1 (3:1 para letra grande). Menor letra: 14 px, fora a placa.
// A barra de botões é de vidro e tem teste próprio (barra-vidro.test.js), que mede o contraste no desenho da tela.
const medir = page => page.evaluate(() => {
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number), lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
  const topo = [...document.querySelectorAll('.fm-folha.aberto, .fet')].pop(), ruins = []
  for (const el of document.querySelectorAll('body *')) {
    if (topo ? !topo.contains(el) : false) continue
    const s = getComputedStyle(el)
    if (!el.offsetParent && s.position !== 'fixed' || el.closest('[hidden], [aria-hidden=true], option, .fm-aviso, .barra-vidro') || s.visibility === 'hidden') continue
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue
    const px = parseFloat(s.fontSize), nome = `${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 24)}"`
    if (px < 14 && !el.closest('.fin-placa')) ruins.push(`${nome} ${px}px`)
    if (el.disabled || el.closest('.avatar-foto, .sidebar-avatar')) continue
    let f = el, fundo = [255, 255, 255]
    for (; f; f = f.parentElement) { const b = rgb(getComputedStyle(f).backgroundColor); if (b.length === 3 || b[3] === 1) { fundo = b.slice(0, 3); break } }
    const a = lum(rgb(s.color).slice(0, 3)), b = lum(fundo), c = (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
    if (c < (px >= 24 || (px >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5)) ruins.push(`${nome} ${c.toFixed(2)}:1`)
  }
  if (document.documentElement.scrollWidth > innerWidth) ruins.push(`rola ${document.documentElement.scrollWidth - innerWidth}px de lado`)
  return ruins
})
for (const tema of ['claro', 'escuro']) for (const [quem, abas, w] of [['motorista', ['inicio', 'viagens', 'resumo', 'perfil'], 320], ['solicitante', ['inicio', 'viagens', 'perfil'], 360], ['gestor', ['inicio', 'viagens', 'veiculos', 'perfil'], 320]]) {
  test(`${quem}, tema ${tema}, ${w}px: contraste, tamanho da letra e largura`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 640 })
    const srv = servidor(quem); srv.viagens.filter(v => v.id[0] === 'p').forEach(v => { if (quem === 'solicitante') v.solicitante_id = F.U1 })
    await abrir(page, quem, { srv, tema })
    await page.locator('.fin-heroi').waitFor()
    const ruins = {}, ver = async n => { await page.waitForTimeout(250); const r = await medir(page); if (r.length) ruins[n] = r }
    for (const a of abas) { await aba(page, a); await ver(a) }
    if (quem === 'motorista') {
      await aba(page, 'inicio'); await page.getByRole('button', { name: 'Abastecer' }).click(); await ver('abastecer'); await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Ver detalhes' }).click(); await ver('detalhe'); await page.keyboard.press('Escape')
      await linha(page, 'Sair sem viagem').click(); await ver('avulsa'); await page.keyboard.press('Escape')
      await page.locator('.fin-heroi .fca-pri').click(); await page.locator('.fet-it').first().waitFor(); await ver('conferir')
    } else if (quem === 'solicitante') {
      await aba(page, 'viagens'); await linha(page, 'Porongaba').click(); await ver('detalhe'); await page.keyboard.press('Escape')
      await aba(page, 'pedir'); await ver('onde'); await preencher(page); await ver('quem'); await page.click('#btn-solicitar'); await ver('conferir')
    } else {
      await aba(page, 'viagens'); await linha(page, 'Porongaba').click(); await ver('pedido'); await botao(page, 'Aprovar').click()
      await folha(page).locator('.fap-l').first().waitFor(); await ver('aprovar')
    }
    expect(ruins).toEqual({})
  })
}
test('trocar o tema no Perfil vale na hora, fica guardado e acerta as barras do aparelho', async ({ page }) => {
  await abrir(page, 'motorista', { nativo: true, tema: 'claro' })
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-area-inset-top', '28px')) // WebView que deixa pintar atrás das barras
  await aba(page, 'perfil')
  const fundo = () => page.evaluate(() => getComputedStyle(document.querySelector('.fm-shell')).backgroundColor)
  expect(await fundo()).toBe('rgb(255, 255, 255)')
  expect(await page.evaluate(() => window.__barras)).toEqual({ StatusBar: 'LIGHT', NavigationBar: 'LIGHT' })
  await page.getByRole('button', { name: 'Escuro' }).click()
  expect(await fundo()).toBe('rgb(11, 18, 14)')
  expect(await page.evaluate(() => [localStorage.getItem('siguc_tema'), window.__barras])).toEqual(['escuro', { StatusBar: 'DARK', NavigationBar: 'DARK' }])
  expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toBe('rgb(11, 18, 14)')
})

test('no APK, o aviso da viagem toca de novo quando muda, no lugar do anterior', async ({ page }) => {
  const srv = servidor('motorista')
  srv.avisos = [{ id: 'n1', titulo: 'Você foi escalado', mensagem: 'Xapuri', status: 'gerada', criado_em: F.H(-2), meta: { subtipo: 'viagem_aprovada', para: 'motorista', viagem_id: F.V2 } }]
  await page.addInitScript(() => {
    window.__tocou = []
    window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener() {}, minimizeApp() {} }, LocalNotifications: {
      checkPermissions: async () => ({ display: 'granted' }), addListener() {}, cancel: async () => {}, getPending: async () => ({ notifications: [] }),
      schedule: async o => { window.__tocou.push(...o.notifications.filter(n => n.extra?.notif_id).map(n => [n.id, n.title])) } } } }
  })
  await abrir(page, 'motorista', { srv })
  const tocou = () => page.evaluate(() => window.__tocou)
  await expect.poll(async () => (await tocou()).map(x => x[1])).toEqual(['Você foi escalado'])
  await page.evaluate(() => fmChecarNotifNativas()); expect(await tocou()).toHaveLength(1)
  Object.assign(srv.avisos[0], { titulo: 'Sua viagem está chegando', criado_em: F.H(0) })
  await page.evaluate(() => fmChecarNotifNativas())
  const [a, b] = await tocou()
  expect(b).toEqual([a[0], 'Sua viagem está chegando']) // mesmo número: troca na barra do celular
})
