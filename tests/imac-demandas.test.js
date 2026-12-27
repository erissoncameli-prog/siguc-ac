// ── Demandas ao IMAC no Painel do Gestor (migration 388; js/imac-demandas*.js) ──
// Executar: npx playwright test tests/imac-demandas.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL (Painel do Gestor) com o Supabase falso genérico e as consultas/RPCs das demandas
// simuladas em memória. A regra de verdade mora no banco (supabase/tests/car/30_imac_demandas.sql).
//
// O QUE ESTE TESTE TRAVA
// 1. Prazo, próximo passo, grupos, contagem dos filtros e leitura de códigos do CAR (funções puras).
// 2. A lista agrupa pelo que falta fazer, a mais urgente aberta no detalhe; o número de cada filtro = as linhas depois do clique.
// 3. A ação é registrada no próprio detalhe, sem janela por cima; mudar de demanda com algo digitado pergunta antes.
// 4. O detalhe mostra o próximo passo (um só botão principal), o CAR cancelado com o intervalo e a linha do tempo.
// 5. Em tela média ou no celular o detalhe vira gaveta; Esc fecha primeiro o formulário, depois a gaveta.
// 6. Nova demanda recusa código de CAR inválido e manda os vínculos certos.
// 7. Cancelamentos observados separa com e sem pedido da SEMA, e o botão leva à demanda de origem.
// 8. Celular: nada rola de lado e o que se toca tem 44 px. 9. O sino leva à demanda.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const R = require('../js/imac-demandas.js')
const L = require('../js/lista-detalhe.js')
const textosRuins = require('./fixtures/contraste.js')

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

async function abrir(page, { largura = 1366, altura = 860, url = 'painel-gestor.html?visao=imac', tema = 'claro', veTudo = true, visao = null, canc = CANC } = {}) {
  await page.setViewportSize({ width: largura, height: altura })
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
  }, [DEMANDAS, DETALHE, canc, tema, visao || (veTudo ? { chefia: true, acompanha: false } : { chefia: false, acompanha: false }), ACOMP])
  await page.goto(`${BASE}/pages/${url}`)
}

test('regras: prazo, próximo passo, filtro e códigos do CAR', () => {
  const def = R.imdDef(HOJE), agrupar = (...a) => L.imtAgrupar(def, ...a), filtrar = (...a) => L.imtFiltrar(def, ...a)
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
  // todo próximo passo tem um grupo; sem próximo passo = concluídas
  for (const s of Object.keys(R.IMD_SITUACAO)) expect(R.IMD_PASSOS[R.imdPasso({ situacao: s }, HOJE)], s).toBeTruthy()
  expect(R.imdPasso({ situacao: 'respondido', resposta_resultado: 'pede_complemento' }, HOJE)).toBe('enviar')
  expect(agrupar(DEMANDAS, 'passo', []).map(g => [g.id, g.itens.map(d => d.id).join()])).toEqual([['cobrar', 'd1'], ['conferir', 'd3'], ['enviar', 'd2'], ['encerradas', 'd4']])
  expect(agrupar(DEMANDAS, 'passo', ['d2']).map(g => g.id)).toEqual(['fixadas', 'cobrar', 'conferir', 'encerradas'])   // fixada sai do grupo dela
  expect(agrupar(DEMANDAS, 'uc', []).map(g => g.rotulo)).toEqual(['Estação Ecológica Teste', 'Floresta Estadual do Antimary', 'Sem UC'])
  expect(R.imdOrdenar([{ id: 'a', situacao: 'enviado', prazo_em: dia(9) }, { id: 'b', situacao: 'enviado', prazo_em: dia(2) }], HOJE).map(d => d.id)).toEqual(['b', 'a'])
  // a contagem de cada opção vale dentro dos outros filtros
  const fac = L.imtFacetas(def, DEMANDAS, { assunto: 'car' })
  expect(fac.campos.passo.map(o => [o.id, o.n])).toEqual([['cobrar', 1], ['conferir', 1]])
  expect(fac.campos.assunto.map(o => [o.id, o.n])).toEqual([['car', 2], ['alertas', 1], ['embargos', 1]])
  expect(L.imtFacetas(def, DEMANDAS).marcas.semSei).toBe(2)
  // concluída há mais de 30 dias só aparece quando se pede
  expect(filtrar([{ id: 'x', situacao: 'concluido', concluido_em: dia(-40) }], {})).toHaveLength(0)
  expect(filtrar([{ id: 'x', situacao: 'concluido', concluido_em: dia(-40) }], { todas: true })).toHaveLength(1)
  expect(filtrar(DEMANDAS, { semSei: true }).map(d => d.id)).toEqual(['d2', 'd3'])   // abertas sem processo SEI
  expect(filtrar(DEMANDAS, { busca: '10094128' }).map(d => d.id)).toEqual(['d1'])
  expect(R.imdSeiProcessoOk('0820.013140.00049/2026-46')).toBe(true)
  expect(R.imdSeiProcessoOk(' 00000.000000/2026-00 ')).toBe(true)
  expect(R.imdSeiProcessoOk('Ofício 12/2026')).toBe(false)
  expect(R.imdSeiDocumentoOk('10.094.128')).toBe(true)
  expect(R.imdSeiDocumentoOk('12a45')).toBe(false)
  expect(filtrar(DEMANDAS, { assunto: 'car' }).map(d => d.id)).toEqual(['d1', 'd3'])
  expect(filtrar(DEMANDAS, { busca: 'antimary' }).map(d => d.id)).toEqual(['d2'])
  expect(filtrar(DEMANDAS, { busca: CAR.toLowerCase().slice(0, 20) }).map(d => d.id)).toEqual(['d1'])
  const c = R.imdLerCodigosCar(`${CAR.toLowerCase()}\nAC-1200500–${'B'.repeat(32)}, xyz`)
  expect(c.validos).toEqual([CAR, 'AC-1200500-' + 'B'.repeat(32)])   // minúsculas e hífen tipográfico
  expect(c.invalidos).toEqual(['XYZ'])
  expect(R.imdSicarFrase(DETALHE.vinculos_detalhe[0])).toMatchObject({ nivel: 'ok' })
  expect(R.imdSicarFrase(DETALHE.vinculos_detalhe[0]).texto).toContain('Cancelado no SICAR entre')
})

const linha = (page, id) => page.locator(`.imt-linha[data-id="${id}"]`)
const grupo = (page, id) => page.locator(`.imt-grupo[data-grupo="${id}"]`)
const chamadas = (page, fn) => page.evaluate(fn => window.__RPC.filter(r => r.fn === fn).map(r => r.args), fn)

test('lista: agrupada pelo que fazer, filtros com contagem certa e agrupar por UC', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.imt-grupo')).toHaveCount(4, { timeout: 20_000 })   // grupo vazio não aparece
  await expect(grupo(page, 'cobrar')).toContainText('IMAC-2026-0001')
  await expect(grupo(page, 'cobrar')).toContainText('Vencido há 4 dias')
  await expect(grupo(page, 'conferir')).toContainText('IMAC-2026-0003')
  await expect(grupo(page, 'enviar')).toContainText('IMAC-2026-0002')
  await expect(grupo(page, 'encerradas')).toContainText('IMAC-2026-0004')
  await expect(page.locator('.imt-modo.on')).toHaveText(/Demandas ao IMAC/)
  // o número mostrado = linhas depois do clique; clicar de novo desliga
  const ops = await page.locator('#imt-filtros [data-imt-op]').evaluateAll(l => l.map(b => ({ k: b.dataset.k, n: +b.querySelector('.imt-n').textContent })))
  expect(ops.length).toBeGreaterThanOrEqual(9)
  for (const o of ops) {
    const b = page.locator(`#imt-filtros [data-k="${o.k}"]`)
    await b.click()
    await expect(page.locator('.imt-linha'), o.k).toHaveCount(o.n)
    await expect(b).toHaveAttribute('aria-pressed', 'true')
    await expect(b).toBeFocused()                       // a lista é refeita e o foco do teclado fica
    await b.click()
  }
  await expect(page.locator('.imt-linha')).toHaveCount(4)
  // busca sem resultado diz isso e oferece limpar
  await page.fill('#imt-busca', 'nada disso')
  await expect(page.locator('#imt-grupos')).toContainText('Nenhuma demanda com esses filtros')
  await expect(page.locator('#imt-busca')).toBeFocused()
  await page.click('#imt-grupos [data-imt="limpar"]')
  await expect(page.locator('.imt-linha')).toHaveCount(4)
  await page.click('[data-imt-agrupar="uc"]')
  await expect(page.locator('.imt-grupo-h').first()).toContainText('Estação Ecológica Teste')
})

test('grupo recolhe, fixar leva ao topo e as preferências voltam ao reabrir', async ({ page }) => {
  await abrir(page)
  const cab = grupo(page, 'cobrar').locator('.imt-grupo-h button')
  await cab.click({ timeout: 20_000 })
  await expect(cab).toHaveAttribute('aria-expanded', 'false')
  await expect(linha(page, 'd1')).toHaveCount(0)
  await cab.click()
  await linha(page, 'd2').locator('.imt-fixar').click()
  await expect(page.locator('.imt-grupo').first()).toContainText('Fixadas')
  await expect(grupo(page, 'fixadas')).toContainText('IMAC-2026-0002')
  await page.click('#imt-filtros .imt-min')
  await expect(page.locator('#imt-filtros')).toBeHidden()
  await page.reload()
  await expect(grupo(page, 'fixadas')).toContainText('IMAC-2026-0002', { timeout: 20_000 })
  await expect(page.locator('#imt-filtros')).toBeHidden()
  await page.click('.imt-aba-filtros')
  await expect(page.locator('#imt-filtros')).toBeVisible()
})

test('detalhe na 3ª coluna: abre a mais urgente, registra a ação ali mesmo, sem janela', async ({ page }) => {
  await abrir(page)
  const f = page.locator('#imt-vaga #imd-ficha')
  await expect(f.locator('.imt-det-tit')).toHaveText('Cancelamento do CAR da ESEC', { timeout: 20_000 })
  expect(page.url()).not.toContain('demanda=')                                    // escolha da tela não muda o endereço
  await expect(linha(page, 'd1').locator('.imt-abre')).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.imt-btn-ouro')).toHaveCount(1)                      // um botão principal só
  await expect(f.locator('.imt-btn-ouro')).toHaveText('Registrar cobrança')
  await expect(f.locator('.imd-sicar')).toContainText('Cancelado no SICAR entre')
  await expect(f.locator('.imt-evs li').first()).toContainText('SICAR: CAR cancelado')   // mais recente primeiro
  // três colunas lado a lado
  const x = await page.evaluate(() => ['#imt-filtros', '.imt-lista', '#imd-ficha'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top)] }))
  expect(x[0][1]).toBeLessThan(x[1][0]); expect(x[1][1]).toBeLessThan(x[2][0]); expect(x[2][2]).toBe(x[0][2])

  await f.locator('.imt-btn-ouro').click()
  await expect(page.locator('.modal-overlay.aberto')).toHaveCount(0)
  await expect(f.locator('#imd-a-num')).toBeFocused()
  await page.fill('#imd-a-num', 'Ofício nº 50/2026')
  // outra demanda com algo digitado: pergunta antes, e "Continuar digitando" mantém o texto
  await linha(page, 'd2').locator('.imt-abre').click()
  await page.locator('.jan-dialogo').getByRole('button', { name: 'Continuar digitando' }).click()
  await expect(f.locator('#imd-a-num')).toHaveValue('Ofício nº 50/2026')
  await f.locator('[data-ok]').click()
  await expect.poll(async () => (await chamadas(page, 'imac_demanda_acao')).length).toBe(1)
  expect((await chamadas(page, 'imac_demanda_acao'))[0]).toMatchObject({ p_id: 'd1', p_acao: 'reiterar', p: { numero: 'Ofício nº 50/2026', prazo_dias: '30' } })
  await expect(f.locator('.imt-form')).toHaveCount(0)
  // escolha da pessoa: troca o detalhe e o endereço
  await linha(page, 'd2').locator('.imt-abre').click()
  await expect(f.locator('.imt-det-tit')).toHaveText('Desmatamento no Antimary')
  await expect(f.locator('.imt-btn-ouro')).toHaveText('Registrar envio')
  expect(page.url()).toContain('demanda=d2')
  // Esc cancela o formulário sem nada digitado
  await f.locator('.imt-btn-ouro').click()
  await page.keyboard.press('Escape')
  await expect(f.locator('.imt-form')).toHaveCount(0)
  // minimizar dá o espaço à lista; abrir uma demanda traz o detalhe de volta
  await f.locator('.imt-min').click()
  await expect(f).toBeHidden()
  await linha(page, 'd3').locator('.imt-abre').click()
  await expect(f.locator('.imt-det-tit')).toHaveText('Ofício sobre CAR sobreposto')
})

test('resposta atrasada de uma demanda não cobre a que foi aberta depois', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.imt-det-tit')).toBeVisible({ timeout: 20_000 })
  await page.evaluate(() => {
    const rpc = db.rpc
    window.__lento = (fn, a) => fn === 'imac_demanda_detalhe' && a.p_id === 'd3' ? new Promise(ok => setTimeout(() => ok(rpc(fn, a)), 700)) : rpc(fn, a)
    db = new Proxy(db, { get: (t, k) => k === 'rpc' ? window.__lento : t[k] })
  })
  await linha(page, 'd3').locator('.imt-abre').click()
  await linha(page, 'd2').locator('.imt-abre').click()
  await page.waitForTimeout(1000)
  await expect(page.locator('.imt-det-tit')).toHaveText('Desmatamento no Antimary')
})

test('tela média: o detalhe é gaveta; Esc fecha o formulário e depois a gaveta', async ({ page }) => {
  await abrir(page, { largura: 1100 })
  const f = page.locator('body > #imd-ficha')
  await linha(page, 'd1').locator('.imt-abre').click({ timeout: 20_000 })
  await expect(f).toHaveClass(/aberta/)
  // a gaveta ocupa a altura toda da janela (dentro do .fade-in ela saía cortada — transform vira containing block)
  await expect.poll(async () => { const r = await f.boundingBox(); return r && Math.round(r.y) === 0 && Math.round(r.height) === 860 }).toBe(true)
  expect(page.url()).toContain('demanda=d1')
  await f.locator('.imt-btn-ouro').click()
  await page.fill('#imd-a-num', 'Ofício nº 51/2026')
  // alargar a janela com o formulário aberto leva o detalhe para a coluna sem apagar o que foi digitado
  await page.setViewportSize({ width: 1440, height: 860 })
  await expect(page.locator('#imt-vaga #imd-a-num')).toHaveValue('Ofício nº 51/2026')
  await page.setViewportSize({ width: 1100, height: 860 })
  await expect(f.locator('#imd-a-num')).toHaveValue('Ofício nº 51/2026')
  await expect(f).toHaveClass(/aberta/)
  await page.fill('#imd-a-num', '')
  await page.locator('#imd-a-num').press('Escape')
  await page.locator('.jan-dialogo').getByRole('button', { name: 'Descartar' }).click()
  await expect(f.locator('.imt-form')).toHaveCount(0)
  await expect(f).toHaveClass(/aberta/)
  await page.keyboard.press('Escape')
  await expect(f).not.toHaveClass(/aberta/)
  await expect(linha(page, 'd1').locator('.imt-abre')).toBeFocused()              // o foco volta à demanda
  expect(page.url()).not.toContain('demanda=')
})

test('link com a demanda abre ela no detalhe', async ({ page }) => {
  await abrir(page, { url: 'painel-gestor.html?visao=imac&demanda=d3' })
  await expect(page.locator('.imt-det-tit')).toHaveText('Ofício sobre CAR sobreposto', { timeout: 20_000 })
  await expect(linha(page, 'd3')).toHaveClass(/sel/)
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

test('SEI: a lista diz o que falta, o detalhe copia e corrige', async ({ page }) => {
  await abrir(page)
  await expect(linha(page, 'd1')).toContainText('Registrada no SEI', { timeout: 20_000 })
  await expect(linha(page, 'd2')).toContainText('Sem registro no SEI')
  await page.locator('[data-imt-marca="semSei"]').check()
  await expect(page.locator('.imt-linha')).toHaveCount(2)
  await page.locator('[data-imt-marca="semSei"]').uncheck()
  // detalhe: número e botão Corrigir; formato errado não chega ao banco; certo chega normalizado
  await linha(page, 'd1').locator('.imt-abre').click()
  const f = page.locator('#imd-ficha')
  await expect(f).toContainText('0820.013140.00049/2026-46')
  await expect(f.locator('[data-imt-copiar="10094128"]')).toBeVisible()
  await f.locator('.imt-sec [data-imt-acao="sei"]').click()
  await page.fill('#imd-s-seiproc', 'Ofício 1/2026')
  await page.click('#imd-ficha [data-ok]')
  expect(await page.evaluate(() => window.__RPC.filter(r => r.fn === 'imac_demanda_sei').length)).toBe(0)
  await page.fill('#imd-s-seiproc', ' 0820.013140.00050/2026-11 ')
  await page.fill('#imd-s-seidoc', '10.094.200')
  await page.click('#imd-ficha [data-ok]')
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
  await expect(page.locator('.imt-janela .modal-footer [data-fechar]')).toHaveCount(0)   // só "Pronto"
  await expect(li.nth(0)).toContainText('Vê tudo pelo cargo')
  await expect(li.nth(0).locator('button')).toHaveCount(0)                 // chefia não se libera
  await expect(li.nth(2)).toContainText('Acompanha tudo')
  // liberar: motivo curto não chega ao banco; motivo e prazo certos chegam
  await li.nth(1).locator('[data-ac="liberar"]').click()
  await page.fill('#imd-ac-motivo', 'curto')
  await page.locator('.imt-janela').last().locator('[data-ok]').click()
  expect(await page.evaluate(() => window.__RPC.filter(r => r.fn === 'imac_acompanhante_salvar').length)).toBe(0)
  await page.fill('#imd-ac-motivo', 'Técnica do DEUC que prepara os ofícios')
  await page.fill('#imd-ac-ate', dia(60))
  await page.locator('.imt-janela').last().locator('[data-ok]').click()
  await expect.poll(() => page.evaluate(() => window.__RPC.find(r => r.fn === 'imac_acompanhante_salvar')?.args))
    .toEqual({ p_usuario: 'u-tec1', p_motivo: 'Técnica do DEUC que prepara os ofícios', p_valido_ate: dia(60) })
  // revogar manda o id da designação
  await li.nth(2).locator('[data-ac="revogar"]').click()
  await page.fill('#imd-ac-rmotivo', 'Mudou de função no departamento')
  await page.locator('.imt-janela').last().locator('[data-ok]').click()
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

test('cancelamentos observados: com e sem pedido da SEMA, e o botão leva à demanda', async ({ page }) => {
  await abrir(page, { url: 'painel-gestor.html?visao=cancelamentos' })
  const g = id => page.locator(`#can .imt-grupo[data-grupo="${id}"]`), f = page.locator('#can-ficha')
  await expect(page.locator('#can .imt-linha')).toHaveCount(2, { timeout: 20_000 })
  await expect(g('com')).toContainText('IMAC-2026-0001 · sem resposta oficial')
  await expect(g('sem')).toContainText('Floresta Estadual do Antimary')
  await expect(g('com').locator('.imt-sit')).toContainText(dia(-2).split('-').reverse().join('/'))     // o intervalo, nunca uma data só
  // o detalhe traz o código inteiro e o pedido de origem
  await expect(f).toContainText(CAR)
  await expect(f.locator('.imt-sec', { hasText: 'Pedido de origem' })).toContainText('Sem resposta oficial')
  await g('sem').locator('.imt-abre').click()
  await expect(f).toContainText('Nenhuma demanda da SEMA pediu este cancelamento')
  await expect(f.locator('.imt-btn-ouro')).toHaveCount(0)
  await page.locator('[data-imt-marca="semResposta"]').check()
  await expect(page.locator('#can .imt-linha')).toHaveCount(1)
  await g('com').locator('.imt-abre').click()
  await f.locator('.imt-btn-ouro').click()
  await expect(page.locator('.imt-modo.on')).toHaveText(/Demandas ao IMAC/)
  await expect(page.locator('#imd-ficha .imt-det-tit')).toHaveText('Cancelamento do CAR da ESEC')
  await expect(page).toHaveURL(/visao=imac&demanda=d1/)
  await expect(page.locator('#pg-cancelamentos')).toBeHidden()
})

test('cancelamentos observados: sem nenhum, a página diz isso e não mostra colunas vazias', async ({ page }) => {
  await abrir(page, { url: 'painel-gestor.html?visao=cancelamentos', canc: [] })
  await expect(page.locator('#can-grupos')).toContainText('Nenhum cancelamento observado', { timeout: 20_000 })
  await expect(page.locator('#can-filtros')).toBeHidden()
  await expect(page.locator('#can-ficha')).toBeHidden()
})

test('celular: nada rola de lado, alvos de 44 px e próximo passo preso no pé', async ({ page }) => {
  await abrir(page, { largura: 390, altura: 740 })
  await expect(page.locator('.imt-linha').first()).toBeVisible({ timeout: 20_000 })
  const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(await sobra()).toBeLessThanOrEqual(1)
  await expect(page.locator('#imt-filtros')).toBeHidden()
  const baixos = await page.evaluate(() => [...document.querySelectorAll('#imd-raiz button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => b.className + ' ' + b.textContent.trim().slice(0, 20)))
  expect(baixos).toEqual([])
  await page.click('.imt-atalho[data-v="enviar"]')
  await expect(page.locator('.imt-linha')).toHaveCount(1)
  await page.click('.imt-atalho[data-v=""]')
  await page.click('[data-imt="filtros-abrir"]')
  await expect(page.locator('#imt-filtros')).toBeVisible()
  expect(await sobra()).toBeLessThanOrEqual(1)
  await page.click('#imt-filtros .imt-min')
  await expect(page.locator('#imt-filtros')).toBeHidden()
  await linha(page, 'd1').locator('.imt-abre').click()
  const b = page.locator('#imd-ficha.aberta .imt-btn-ouro')
  await expect.poll(async () => { const r = await b.boundingBox(); return r && r.x >= 0 && r.x + r.width <= 390 && r.y + r.height <= 740 && r.y > 600 }).toBe(true)
  // preso no pé, nada do que rola por trás pode aparecer por cima (a linha do tempo aparecia)
  const porCima = await page.evaluate(() => {
    const c = document.querySelector('#imd-ficha .imt-det-corpo'), p = document.getElementById('imt-passo'), out = new Set()
    for (let y = 0; y <= c.scrollHeight - c.clientHeight; y += 12) {
      c.scrollTop = y
      const r = p.getBoundingClientRect()
      for (let px = 20; px < 380; px += 30) for (let py = r.top + 3; py < r.bottom; py += 14) { const e = document.elementFromPoint(px, py); if (e && !p.contains(e)) out.add(e.className) }
    }
    return [...out]
  })
  expect(porCima).toEqual([])
  await b.click()
  await expect(page.locator('#imd-a-num')).toBeInViewport()
  await expect(page.locator('#imd-ficha .imt-form [data-ok]')).toBeVisible()
  expect(await sobra()).toBeLessThanOrEqual(1)
})

test('contraste e letra: claro e escuro', async ({ page }) => {
  for (const tema of ['claro', 'escuro']) {
    await abrir(page, { tema })
    await expect(page.locator('.imt-det-tit')).toBeVisible({ timeout: 20_000 })
    expect(await textosRuins(page, '#imd-raiz *, #imd-acoes *'), tema).toEqual([])
  }
})

test('sino: aviso de demanda leva ao Painel do Gestor com a demanda aberta', async ({ page }) => {
  await abrir(page)
  const link = await page.evaluate(() => window.SigucSino && window.SigucSino.link
    ? window.SigucSino.link({ tipo: 'sistema', subtipo: 'imac_prazo', demanda_id: 'd1' }) : null)
  if (link !== null) expect(link).toContain('painel-gestor.html?visao=imac&demanda=d1')
  else expect(fs.readFileSync(path.join(__dirname, '..', 'js', 'sino.js'), 'utf8')).toContain("sub.indexOf('imac_') === 0")
})
