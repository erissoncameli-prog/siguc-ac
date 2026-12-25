// ── Demandas ao IMAC no Painel do Gestor (migration 388; js/imac-demandas*.js) ──
// Executar: npx playwright test tests/imac-demandas.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL (Painel do Gestor) com o Supabase falso genérico e as consultas/RPCs das demandas
// simuladas em memória. A regra de verdade mora no banco (supabase/tests/car/30_imac_demandas.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. Prazo, próximo passo, filtro e leitura de códigos do CAR (funções puras).
// 2. O quadro põe cada demanda na coluna certa e a faixa "Hoje" conta o que pede ação; clicar filtra.
// 3. O botão do cartão faz o próximo passo (prazo vencido ⇒ cobrança) e manda à RPC o que foi digitado.
// 4. A ficha mostra o próximo passo, o CAR cancelado no SICAR com o intervalo e a linha do tempo; Esc fecha.
// 5. Nova demanda recusa código de CAR inválido e manda os vínculos certos.
// 6. Cancelamentos observados mostra o pedido de origem e abre a ficha dele.
// 7. Celular: nada rola de lado. 8. O sino leva à demanda.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const R = require('../js/imac-demandas.js')

const HOJE = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10)
const dia = n => new Date(Date.parse(HOJE + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const CAR = 'AC-1200500-' + 'A'.repeat(32)

const DEMANDAS = [
  { id: 'd1', protocolo: 'IMAC-2026-0001', assunto: 'car', tipo_documento: 'cancelamento_car', titulo: 'Cancelamento do CAR da ESEC', situacao: 'enviado',
    prazo_em: dia(-4), prazo_dias: 30, enviado_em: dia(-34), uc_id: 'uc1', uc_nome: 'Estação Ecológica Teste', n_vinculos: 1, vinculos: [{ tipo: 'car', ref: CAR, rotulo: CAR }], reiteracoes: 0, atualizado_em: dia(-34),
    sei_processo: '0820.013140.00049/2026-46', sei_documento: '10094128', sei_registrado_em: dia(-30) + 'T12:00:00Z' },
  { id: 'd2', protocolo: 'IMAC-2026-0002', assunto: 'alertas', tipo_documento: 'comunicacao_irregularidade', titulo: 'Desmatamento no Antimary', situacao: 'rascunho',
    uc_id: 'uc2', uc_nome: 'Floresta Estadual do Antimary', n_vinculos: 0, vinculos: [], atualizado_em: dia(-1) },
  { id: 'd3', protocolo: 'IMAC-2026-0003', assunto: 'car', tipo_documento: 'oficio', titulo: 'Ofício sobre CAR sobreposto', situacao: 'conferir_sicar',
    uc_id: 'uc1', uc_nome: 'Estação Ecológica Teste', n_vinculos: 1, vinculos: [], atualizado_em: dia(-2) },
  { id: 'd4', protocolo: 'IMAC-2026-0004', assunto: 'embargos', tipo_documento: 'pedido_informacao', titulo: 'Situação do embargo 123', situacao: 'concluido',
    concluido_em: dia(-3), atualizado_em: dia(-3), uc_id: null, uc_nome: null, n_vinculos: 0, vinculos: [] },
]
const DETALHE = {
  ...DEMANDAS[0], responsavel_nome: 'Pessoa de Teste', numero_oficio: 'OF 1/2026',
  vinculos_detalhe: [{ tipo: 'car', ref: CAR, rotulo: CAR, sicar_no_envio: { situacao: 'AT' },
    sicar_atual: { situacao: 'CA', situacao_desde: dia(-1) + 'T12:00:00Z', situacao_desde_min: dia(-2) + 'T12:00:00Z' } }],
  eventos: [{ tipo: 'criada', descricao: 'Demanda registrada', por_nome: 'Pessoa de Teste', em: dia(-35) + 'T12:00:00Z' },
            { tipo: 'sicar', descricao: 'SICAR: CAR cancelado', por_nome: 'Sistema', em: dia(-1) + 'T13:00:00Z' }],
}
const CANC = [
  { cod_imovel: CAR, situacao_desde_min: dia(-2), situacao_desde: dia(-1), tipo_imovel: 'IRU', municipio: 'Xapuri', uc_nome: 'Estação Ecológica Teste',
    demanda_id: 'd1', protocolo: 'IMAC-2026-0001', tipo_documento: 'cancelamento_car', enviado_em: dia(-34), resposta_resultado: null },
  { cod_imovel: 'AC-1200500-' + 'B'.repeat(32), situacao_desde_min: dia(-5), situacao_desde: dia(-4), tipo_imovel: 'IRU', uc_nome: 'Floresta Estadual do Antimary', demanda_id: null },
]

// Lista de quem pode acompanhar (imac_acompanhantes_lista, migration 390)
const ACOMP = [
  { usuario_id: 'u-chefe', nome: 'Chefia de Teste', no_deuc: true, chefia: true, ucs: ['Floresta Estadual do Afluente'], acompanhamento: null },
  { usuario_id: 'u-tec1', nome: 'Técnica Um', no_deuc: true, chefia: false, ucs: [], acompanhamento: null },
  { usuario_id: 'u-tec2', nome: 'Técnico Dois', no_deuc: true, chefia: false, ucs: [],
    acompanhamento: { id: 'a2', motivo: 'Acompanha os ofícios ao IMAC', valido_ate: null, concedido_em: dia(-3) + 'T12:00:00Z', concedido_por: 'Chefia de Teste', vencido: false } },
]

async function abrir(page, { largura = 1366, url = 'painel-gestor.html?visao=imac', tema = 'claro', veTudo = true, visao = null } = {}) {
  await page.setViewportSize({ width: largura, height: 860 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', route => {
    const u = new URL(route.request().url())
    return u.origin === new URL(BASE).origin ? route.continue() : route.abort()
  })
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(([dem, det, canc, tema, visao, acomp]) => {
    localStorage.setItem('siguc_tema', tema)
    window.__RPC = []
    const tabelas = { vw_imac_demandas: dem, vw_imac_cancelamentos_observados: canc,
      unidades_conservacao: [{ id: 'uc1', nome: 'Estação Ecológica Teste', gestor_id: 'outra-pessoa' }, { id: 'uc2', nome: 'Floresta Estadual do Antimary', gestor_id: '00000000-0000-4000-8000-000000000001' }],
      usuarios: [{ id: '00000000-0000-4000-8000-000000000001', nome_completo: 'Pessoa de Teste', perfil: 'gestor', ativo: true, email: 'teste@exemplo.invalid' }] }
    const cadeia = dados => {
      const p = new Proxy(function () {}, {
        get(_, k) {
          if (k === 'then') return (ok, er) => Promise.resolve({ data: dados, error: null }).then(ok, er)
          if (k === 'single' || k === 'maybeSingle') return () => Promise.resolve({ data: dados[0] || null, error: null })
          return () => p
        },
      })
      return p
    }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => {
      const c = orig(...a)
      return new Proxy(c, {
        get(t, k) {
          if (k === 'from') return nome => (tabelas[nome] ? cadeia(tabelas[nome]) : t.from(nome))
          if (k !== 'rpc') return t[k]
          return (fn, args) => {
            if (!/^(imac_|pode_)/.test(fn)) return t.rpc(fn, args)
            window.__RPC.push({ fn, args })
            if (fn === 'pode_editar') return Promise.resolve({ data: true, error: null })
            if (fn === 'imac_minha_visao') return Promise.resolve({ data: visao, error: null })
            if (fn === 'imac_acompanhantes_lista') return Promise.resolve({ data: acomp, error: null })
            if (fn === 'imac_demanda_detalhe') return Promise.resolve({ data: args.p_id === 'd1' ? det : { ...dem.find(d => d.id === args.p_id), vinculos_detalhe: [], eventos: [] }, error: null })
            if (fn === 'imac_demanda_salvar') return Promise.resolve({ data: 'd9', error: null })
            return Promise.resolve({ data: null, error: null })
          }
        },
      })
    }
  }, [DEMANDAS, DETALHE, CANC, tema, visao || (veTudo ? { chefia: true, acompanha: false } : { chefia: false, acompanha: false }), ACOMP])
  await page.goto(`${BASE}/pages/${url}`)
}

test('regras: prazo, próximo passo, filtro e códigos do CAR', () => {
  expect(R.imdPrazo({ situacao: 'enviado', prazo_em: dia(-4) }, HOJE)).toMatchObject({ nivel: 'vencido', dias: -4 })
  expect(R.imdPrazo({ situacao: 'enviado', prazo_em: dia(3) }, HOJE).nivel).toBe('breve')
  expect(R.imdPrazo({ situacao: 'enviado', prazo_em: dia(20) }, HOJE).nivel).toBe('ok')
  expect(R.imdPrazo({ situacao: 'concluido', prazo_em: dia(-4) }, HOJE)).toBeNull()   // concluída não cobra prazo
  expect(R.imdProximoPasso({ situacao: 'enviado', prazo_em: dia(-1) }, HOJE)).toMatchObject({ acao: 'reiterar', urgente: true })
  expect(R.imdProximoPasso({ situacao: 'enviado', prazo_em: dia(9) }, HOJE).acao).toBe('responder')
  expect(R.imdProximoPasso({ situacao: 'rascunho' }).acao).toBe('enviar')
  expect(R.imdProximoPasso({ situacao: 'respondido', resposta_resultado: 'pede_complemento' }).acao).toBe('enviar')
  expect(R.imdProximoPasso({ situacao: 'atendido_sicar' }).acao).toBe('concluir')
  expect(R.imdProximoPasso({ situacao: 'arquivado' })).toBeNull()
  expect(R.imdHojeContagem(DEMANDAS, HOJE)).toEqual({ cobrar: 1, conferir: 1, enviar: 1, concluir: 0, sei: 2 })
  expect(R.imdFiltrar(DEMANDAS, { rapido: 'sei' }, HOJE).map(d => d.id)).toEqual(['d2', 'd3'])   // abertas sem processo SEI
  expect(R.imdFiltrar(DEMANDAS, { busca: '10094128' }, HOJE).map(d => d.id)).toEqual(['d1'])
  expect(R.imdSeiProcessoOk('0820.013140.00049/2026-46')).toBe(true)
  expect(R.imdSeiProcessoOk(' 00000.000000/2026-00 ')).toBe(true)
  expect(R.imdSeiProcessoOk('Ofício 12/2026')).toBe(false)
  expect(R.imdSeiDocumentoOk('10.094.128')).toBe(true)
  expect(R.imdSeiDocumentoOk('12a45')).toBe(false)
  expect(R.imdFiltrar(DEMANDAS, { assunto: 'car' }, HOJE).map(d => d.id)).toEqual(['d1', 'd3'])
  expect(R.imdFiltrar(DEMANDAS, { busca: 'antimary' }, HOJE).map(d => d.id)).toEqual(['d2'])
  expect(R.imdFiltrar(DEMANDAS, { busca: CAR.toLowerCase().slice(0, 20) }, HOJE).map(d => d.id)).toEqual(['d1'])
  const c = R.imdLerCodigosCar(`${CAR.toLowerCase()}\nAC-1200500–${'B'.repeat(32)}, xyz`)
  expect(c.validos).toEqual([CAR, 'AC-1200500-' + 'B'.repeat(32)])   // minúsculas e hífen tipográfico
  expect(c.invalidos).toEqual(['XYZ'])
  expect(R.imdSicarFrase(DETALHE.vinculos_detalhe[0])).toMatchObject({ nivel: 'ok' })
  expect(R.imdSicarFrase(DETALHE.vinculos_detalhe[0]).texto).toContain('Cancelado no SICAR entre')
})

test('quadro: colunas, faixa "Hoje" e próximo passo do cartão', async ({ page }) => {
  await abrir(page)
  const col = n => page.locator('.imd-col').nth(n)
  await expect(col(0)).toContainText('IMAC-2026-0002', { timeout: 20_000 })   // rascunho → Para enviar
  await expect(col(1)).toContainText('IMAC-2026-0001')                         // enviado → Aguardando
  await expect(col(1)).toContainText('Vencido há 4 dias')
  await expect(col(2)).toContainText('IMAC-2026-0003')                         // conferir → Para concluir
  await expect(col(3)).toContainText('IMAC-2026-0004')
  await expect(page.locator('.imd-modo-b.on')).toHaveText(/Demandas ao IMAC/)
  // faixa Hoje: 3 cartões (cobrar, conferir, enviar); clicar filtra
  await expect(page.locator('.imd-hoje-c')).toHaveCount(4)
  await page.click('[data-imd-rapido="cobrar"]')
  await expect(page.locator('.imd-card')).toHaveCount(1)
  await page.click('.imd-hoje [data-imd-rapido=""]')
  await expect(page.locator('.imd-card')).toHaveCount(4)
  // filtro por assunto
  await page.click('[data-imd-assunto="alertas"]')
  await expect(page.locator('.imd-card')).toHaveCount(1)
  await page.click('[data-imd-assunto=""]')
  // cartão vencido oferece a cobrança e manda o número digitado
  const btn = page.locator('.imd-card[data-imd-abrir="d1"] .imd-card-acao')
  await expect(btn).toHaveText('Registrar cobrança')
  await btn.click()
  await expect(page.locator('.modal-overlay.aberto')).toContainText('IMAC-2026-0001')
  await page.fill('#imd-a-num', 'Ofício nº 50/2026')
  await page.click('.modal-overlay.aberto [data-ok]')
  await expect(page.locator('.modal-overlay.aberto')).toHaveCount(0)
  const acao = await page.evaluate(() => window.__RPC.find(r => r.fn === 'imac_demanda_acao').args)
  expect(acao).toMatchObject({ p_id: 'd1', p_acao: 'reiterar', p: { numero: 'Ofício nº 50/2026', prazo_dias: '30' } })
})

test('ficha: próximo passo, CAR cancelado no SICAR, linha do tempo e Esc', async ({ page }) => {
  await abrir(page)
  await page.click('.imd-card[data-imd-abrir="d1"] .imd-card-tit', { timeout: 20_000 })
  const f = page.locator('#imd-ficha')
  await expect(f).toHaveClass(/aberta/)
  // a gaveta ocupa a altura toda da janela (dentro do .fade-in ela saía cortada — transform vira containing block)
  await expect.poll(async () => { const r = await f.boundingBox(); return r && Math.round(r.y) === 0 && Math.round(r.height) === 860 }).toBe(true)
  await expect(f.locator('.imd-prox')).toContainText('Próximo passo')
  await expect(f.locator('.imd-prox button')).toHaveText('Registrar cobrança')
  await expect(f.locator('.imd-sicar')).toContainText('Cancelado no SICAR entre')
  await expect(f.locator('.imd-evs li').first()).toContainText('SICAR: CAR cancelado')   // mais recente primeiro
  expect(page.url()).toContain('demanda=d1')
  await page.keyboard.press('Escape')
  await expect(f).not.toHaveClass(/aberta/)
})

test('nova demanda: recusa CAR inválido e manda os vínculos', async ({ page }) => {
  await abrir(page)
  await page.click('[data-imd="nova"]', { timeout: 20_000 })
  const j = page.locator('.modal-overlay.aberto')
  await expect(j.locator('#imd-n-tipo option').first()).toHaveText('Pedido de cancelamento de CAR')
  await page.fill('#imd-n-tit', 'Cancelamento de CAR na ESEC')
  await page.fill('#imd-n-car', 'AC-123')
  await page.click('.modal-overlay.aberto [data-ok]')
  expect(await page.evaluate(() => window.__RPC.filter(r => r.fn === 'imac_demanda_salvar').length)).toBe(0)
  await page.fill('#imd-n-car', CAR.toLowerCase())
  await expect(j.locator('#imd-n-car-av')).toContainText('1 CAR reconhecido')
  await page.click('.modal-overlay.aberto [data-ok]')
  await expect.poll(() => page.evaluate(() => window.__RPC.filter(r => r.fn === 'imac_demanda_salvar').length)).toBe(1)
  const p = await page.evaluate(() => window.__RPC.find(r => r.fn === 'imac_demanda_salvar').args.p)
  expect(p).toMatchObject({ assunto: 'car', tipo_documento: 'cancelamento_car', vinculos: [{ tipo: 'car', ref: CAR }] })
})

test('SEI: cartão mostra o número, ficha copia e corrige, faixa Hoje lembra o que falta', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.imd-card', { hasText: 'IMAC-2026-0001' })).toContainText('SEI 0820.013140.00049/2026-46', { timeout: 20_000 })
  await expect(page.locator('.imd-card', { hasText: 'IMAC-2026-0002' })).toContainText('Sem registro no SEI')
  await page.click('[data-imd-rapido="sei"]')
  await expect(page.locator('.imd-card')).toHaveCount(2)
  await page.click('.imd-hoje [data-imd-rapido=""]')
  // ficha: número e botão Corrigir; formato errado não chega ao banco; certo chega normalizado
  await page.click('[data-imd-abrir="d1"]')
  const f = page.locator('#imd-ficha')
  await expect(f).toContainText('0820.013140.00049/2026-46')
  await expect(f.locator('[data-imd-copiar="10094128"]')).toBeVisible()
  await f.locator('.imd-sec [data-imd-acao="sei"]').click()
  await page.fill('#imd-s-seiproc', 'Ofício 1/2026')
  await page.click('.modal-overlay.aberto [data-ok]')
  expect(await page.evaluate(() => window.__RPC.filter(r => r.fn === 'imac_demanda_sei').length)).toBe(0)
  await page.fill('#imd-s-seiproc', ' 0820.013140.00050/2026-11 ')
  await page.fill('#imd-s-seidoc', '10.094.200')
  await page.click('.modal-overlay.aberto [data-ok]')
  await expect.poll(() => page.evaluate(() => window.__RPC.find(r => r.fn === 'imac_demanda_sei')?.args))
    .toEqual({ p_id: 'd1', p_processo: '0820.013140.00050/2026-11', p_documento: '10094200' })
})

test('nova demanda com nº do SEI grava o registro depois de salvar', async ({ page }) => {
  await abrir(page)
  await page.click('[data-imd="nova"]', { timeout: 20_000 })
  await page.locator('#imd-n-ass [data-v="outro"]').click()
  await page.fill('#imd-n-tit', 'Ofício sobre a ESEC')
  await page.fill('#imd-n-seiproc', '0820.013140.00049/2026-46')
  await page.click('.modal-overlay.aberto [data-ok]')
  await expect.poll(() => page.evaluate(() => window.__RPC.find(r => r.fn === 'imac_demanda_sei')?.args))
    .toEqual({ p_id: 'd9', p_processo: '0820.013140.00049/2026-46', p_documento: '' })
})

test('escopo da chefia: vê todas as UCs', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.imd-escopo')).toContainText('todas as UCs', { timeout: 20_000 })
  await page.click('[data-imd="nova"]')
  await expect(page.locator('#imd-n-uc option')).toHaveCount(3)          // Sem UC + as duas
})

test('escopo do gestor comum: frase das suas UCs e só elas no formulário', async ({ page }) => {
  await abrir(page, { veTudo: false })
  await expect(page.locator('.imd-escopo')).toContainText('da UC que gere (Floresta Estadual do Antimary)', { timeout: 20_000 })
  await page.click('[data-imd="nova"]')
  await expect(page.locator('#imd-n-uc option')).toHaveCount(2)          // Sem UC + a que gere
  await expect(page.locator('#imd-n-uc')).not.toContainText('Estação Ecológica Teste')
})

test('chefia: "Quem acompanha" lista o DEUC, libera e revoga com motivo', async ({ page }) => {
  await abrir(page)
  await page.click('[data-imd="acompanhantes"]', { timeout: 20_000 })
  const li = page.locator('.imd-acomp-li')
  await expect(li).toHaveCount(3)
  await expect(page.locator('.imd-janela .modal-footer [data-fechar]')).toHaveCount(0)   // só "Pronto"
  await expect(li.nth(0)).toContainText('Vê tudo pelo cargo')
  await expect(li.nth(0).locator('button')).toHaveCount(0)                 // chefia não se libera
  await expect(li.nth(2)).toContainText('Acompanha tudo')
  // liberar: motivo curto não chega ao banco; motivo e prazo certos chegam
  await li.nth(1).locator('[data-ac="liberar"]').click()
  await page.fill('#imd-ac-motivo', 'curto')
  await page.locator('.imd-janela').last().locator('[data-ok]').click()
  expect(await page.evaluate(() => window.__RPC.filter(r => r.fn === 'imac_acompanhante_salvar').length)).toBe(0)
  await page.fill('#imd-ac-motivo', 'Técnica do DEUC que prepara os ofícios')
  await page.fill('#imd-ac-ate', dia(60))
  await page.locator('.imd-janela').last().locator('[data-ok]').click()
  await expect.poll(() => page.evaluate(() => window.__RPC.find(r => r.fn === 'imac_acompanhante_salvar')?.args))
    .toEqual({ p_usuario: 'u-tec1', p_motivo: 'Técnica do DEUC que prepara os ofícios', p_valido_ate: dia(60) })
  // revogar manda o id da designação
  await li.nth(2).locator('[data-ac="revogar"]').click()
  await page.fill('#imd-ac-rmotivo', 'Mudou de função no departamento')
  await page.locator('.imd-janela').last().locator('[data-ok]').click()
  await expect.poll(() => page.evaluate(() => window.__RPC.find(r => r.fn === 'imac_acompanhante_revogar')?.args))
    .toEqual({ p_id: 'a2', p_motivo: 'Mudou de função no departamento' })
})

test('acompanhante: frase própria, vê todas as UCs e não libera ninguém', async ({ page }) => {
  await abrir(page, { visao: { chefia: false, acompanha: true, valido_ate: dia(30) } })
  const [a, m, d] = dia(30).split('-')
  await expect(page.locator('.imd-escopo')).toContainText(`acompanha as demandas de todas as UCs, liberado pela chefia até ${d}/${m}/${a}`, { timeout: 20_000 })
  await expect(page.locator('[data-imd="acompanhantes"]')).toHaveCount(0)
  await page.click('[data-imd="nova"]')
  await expect(page.locator('#imd-n-uc option')).toHaveCount(3)
})

test('cancelamentos observados: pedido de origem e "sem pedido da SEMA"', async ({ page }) => {
  await abrir(page, { url: 'painel-gestor.html?visao=cancelamentos' })
  const t = page.locator('.imd-tab')
  await expect(t.locator('tbody tr')).toHaveCount(2, { timeout: 20_000 })
  await expect(t).toContainText('Sem pedido da SEMA')
  await expect(t).toContainText('sem resposta oficial')
  await page.click('[data-imd-canc]')
  await expect(t.locator('tbody tr')).toHaveCount(1)
  await t.locator('[data-imd-abrir="d1"]').click()
  await expect(page.locator('#imd-ficha')).toHaveClass(/aberta/)
})

test('celular: o quadro empilha e nada rola de lado', async ({ page }) => {
  await abrir(page, { largura: 390 })
  await expect(page.locator('.imd-card').first()).toBeVisible({ timeout: 20_000 })
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (sobra > 1) console.log(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > 392).slice(0, 12).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right))))
  expect(sobra).toBeLessThanOrEqual(1)
})

test('sino: aviso de demanda leva ao Painel do Gestor com a demanda aberta', async ({ page }) => {
  await abrir(page)
  const link = await page.evaluate(() => window.SigucSino && window.SigucSino.link
    ? window.SigucSino.link({ tipo: 'sistema', subtipo: 'imac_prazo', demanda_id: 'd1' }) : null)
  if (link !== null) expect(link).toContain('painel-gestor.html?visao=imac&demanda=d1')
  else expect(fs.readFileSync(path.join(__dirname, '..', 'js', 'sino.js'), 'utf8')).toContain("sub.indexOf('imac_') === 0")
})
