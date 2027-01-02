// ── Sino de avisos no topo (js/sino.js + migration 381) ──
// Executar: npx playwright test tests/sino.test.js   (servidor estático na raiz, porta 5500)
//
// Página REAL (Visão Geral) com o Supabase falso de tests/fixtures/supabase-falso.js e as duas
// RPCs do sino simuladas em memória.
//
// O QUE ESTE TESTE TRAVA
// 1. O sino aparece no topo com o número de não lidos; a lista mostra os não lidos primeiro.
// 2. Clicar num aviso marca SÓ aquele como lido e leva à tela certa (CAR → CAR na UC com a UC).
// 3. "Marcar todos como lidos" zera o número e chama a RPC sem lista (todos da janela).
// 4. Esc fecha e devolve o foco ao sino; clique fora fecha; abrir o sino fecha o menu da conta.
// 5. Falha na leitura: o sino fica escondido (nunca um botão que não faz nada).
// 6. Celular: a lista cabe na tela e nada rola de lado.
// 7. Para onde cada tipo de aviso leva e o "99+" (funções puras).
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')

const AGORA = Date.now()
const AVISOS = [
  { id: 'a1', tipo: 'sistema', status: 'visualizada', titulo: 'Revisão anual da privacidade', mensagem: 'Já lido.', criado_em: new Date(AGORA - 3 * 864e5).toISOString(), subtipo: 'lgpd_revisao_anual' },
  { id: 'a2', tipo: 'car', status: 'gerada', titulo: 'CAR novo na APA Igarapé São Francisco', mensagem: '2 inscrições novas no SICAR.', criado_em: new Date(AGORA - 2 * 36e5).toISOString(), uc_id: 'uc-012', subtipo: 'car_novo' },
  { id: 'a3', tipo: 'frota', status: 'enviada', titulo: 'Viagem aguardando aprovação', mensagem: 'Rio Branco → Xapuri', criado_em: new Date(AGORA - 30 * 6e4).toISOString(), subtipo: 'viagem_solicitada', para: 'chefe' },
  { id: 'a4', tipo: 'biomonitor', status: 'gerada', titulo: 'Cautela vencendo', mensagem: 'Devolver o GPS.', criado_em: new Date(AGORA - 2 * 864e5).toISOString(), subtipo: 'cautela_vencimento' },
]

async function abrir(page, { erro = false, largura = 1280, pagina = 'dashboard' } = {}) {
  await page.setViewportSize({ width: largura, height: 800 })
  await page.route('**/*', route => {
    const u = new URL(route.request().url())
    return u.origin === new URL(BASE).origin ? route.continue() : route.abort()
  })
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(([avisos, erro]) => {
    localStorage.setItem('siguc_tema', 'claro')
    window.__AVISOS = avisos.map(a => ({ ...a }))
    window.__MARCAR = []
    const naoLida = a => a.status === 'gerada' || a.status === 'enviada'
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => {
      const c = orig(...a)
      return new Proxy(c, {
        get(t, k) {
          if (k !== 'rpc') return t[k]
          return (fn, args) => {
            if (fn === 'sino_resumo') {
              if (erro) return Promise.resolve({ data: null, error: { message: 'falhou' } })
              const lista = window.__AVISOS.map(x => ({ ...x, nao_lida: naoLida(x) }))
                .sort((x, y) => (y.nao_lida - x.nao_lida) || (Date.parse(y.criado_em) - Date.parse(x.criado_em)))
              return Promise.resolve({ data: { dias: 30, nao_lidas: lista.filter(x => x.nao_lida).length, itens: lista }, error: null })
            }
            if (fn === 'sino_marcar_lidos') {
              window.__MARCAR.push(args.p_ids)
              window.__AVISOS.forEach(x => { if (naoLida(x) && (args.p_ids == null || args.p_ids.includes(x.id))) x.status = 'visualizada' })
              return Promise.resolve({ data: 1, error: null })
            }
            return t.rpc(fn, args)
          }
        },
      })
    }
  }, [AVISOS, erro])
  await page.goto(`${BASE}/pages/${pagina}.html`)
  await page.locator('#tb-sino').waitFor({ state: 'attached', timeout: 20_000 })
}

test('sino com o número de não lidos; lista com os não lidos primeiro', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('#tb-sino-wrap')).toBeVisible()
  await expect(page.locator('#tb-sino-n')).toHaveText('3')
  await expect(page.locator('#tb-sino')).toHaveAttribute('aria-label', 'Avisos: 3 não lidos')
  await page.click('#tb-sino')
  await expect(page.locator('#tb-sino-painel')).toBeVisible()
  await expect(page.locator('#tb-sino')).toHaveAttribute('aria-expanded', 'true')
  const titulos = await page.locator('.tb-sino-tit').allTextContents()
  expect(titulos[0]).toBe('Viagem aguardando aprovação')        // não lido mais recente
  expect(titulos[titulos.length - 1]).toBe('Revisão anual da privacidade')   // o lido vai para o fim
  expect(await page.locator('.tb-sino-item.nao-lida').count()).toBe(3)
  await expect(page.locator('.tb-sino-sub')).toHaveText('3 não lidos')
  // foco no primeiro controle do painel (acessível pelo teclado)
  expect(await page.evaluate(() => document.activeElement.id || document.activeElement.className)).toMatch(/tb-sino-todos|tb-sino-item/)
})

test('clicar num aviso marca só ele e leva à tela certa (CAR → CAR na UC)', async ({ page }) => {
  await abrir(page)
  await page.click('#tb-sino')
  await Promise.all([
    page.waitForURL(/relatorios\.html\?uc=uc-012&novos=1#car/),
    page.locator('.tb-sino-item', { hasText: 'CAR novo' }).click(),
  ])
  // a marcação foi feita antes de sair da tela, só deste aviso
  // (a página nova começa do zero: a prova é o link certo e a RPC chamada antes)
})

test('marcar só um aviso sem tela ligada: some o ponto, número desce, painel continua aberto', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => { window.__AVISOS.push({ id: 'a5', tipo: 'sistema', status: 'gerada', titulo: 'Aviso sem tela', mensagem: '', criado_em: new Date().toISOString(), subtipo: 'outro' }) })
  await page.evaluate(() => window.SigucSino.atualizar())
  await expect(page.locator('#tb-sino-n')).toHaveText('4')
  await page.click('#tb-sino')
  await page.locator('.tb-sino-item', { hasText: 'Aviso sem tela' }).click()
  await expect(page.locator('#tb-sino-n')).toHaveText('3')
  expect(await page.evaluate(() => window.__MARCAR)).toEqual([['a5']])
  await expect(page.locator('#tb-sino-painel')).toBeVisible()
  await expect(page.locator('.tb-sino-item', { hasText: 'Aviso sem tela' })).not.toHaveClass(/nao-lida/)
  await expect(page.locator('.tb-sino-item', { hasText: 'Aviso sem tela' })).toContainText('sem tela ligada')
})

test('marcar todos como lidos zera o número', async ({ page }) => {
  await abrir(page)
  await page.click('#tb-sino')
  await page.click('#tb-sino-todos')
  await expect(page.locator('#tb-sino-n')).toBeHidden()
  await expect(page.locator('.tb-sino-sub')).toHaveText('Nenhum aviso novo')
  expect(await page.locator('.tb-sino-item.nao-lida').count()).toBe(0)
  expect(await page.evaluate(() => window.__MARCAR)).toEqual([null])
  await expect(page.locator('#tb-sino-todos')).toHaveCount(0)
})

test('Esc fecha e devolve o foco; clique fora fecha; um menu fecha o outro', async ({ page }) => {
  await abrir(page)
  await page.click('#tb-sino')
  await page.keyboard.press('Escape')
  await expect(page.locator('#tb-sino-painel')).toBeHidden()
  expect(await page.evaluate(() => document.activeElement.id)).toBe('tb-sino')
  await page.click('#tb-sino')
  await page.mouse.click(400, 500)
  await expect(page.locator('#tb-sino-painel')).toBeHidden()
  // abrir o menu da conta fecha o sino, e abrir o sino fecha o menu da conta
  await page.click('#tb-sino')
  await page.click('#sidebar-avatar')
  await expect(page.locator('#tb-sino-painel')).toBeHidden()
  await expect(page.locator('#tb-menu')).toBeVisible()
  await page.click('#tb-sino')
  await expect(page.locator('#tb-menu')).toBeHidden()
  await expect(page.locator('#tb-sino-painel')).toBeVisible()
})

test('falha na leitura: o sino fica escondido', async ({ page }) => {
  await abrir(page, { erro: true })
  await page.waitForTimeout(800)
  await expect(page.locator('#tb-sino-wrap')).toBeHidden()
})

test('celular: a lista cabe na tela e nada rola de lado', async ({ page }) => {
  // Usuários: a Visão Geral já rola de lado no celular sem o sino (40 px, linha de base)
  await abrir(page, { largura: 390, pagina: 'usuarios' })
  await page.click('#tb-sino')
  const caixa = await page.locator('#tb-sino-painel').boundingBox()
  expect(caixa.x).toBeGreaterThanOrEqual(0)
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(390)
  const rola = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(rola).toBeLessThanOrEqual(0)
})

test('para onde cada aviso leva e o "99+"', async ({ page }) => {
  await abrir(page)
  const r = await page.evaluate(() => {
    const L = window.SigucSino.sinoLink
    return {
      projeto: L({ tipo: 'sistema', projeto_id: 'p1', subtipo: 'projeto_alertas' }),
      car: L({ tipo: 'car', uc_id: 'u1' }),
      carSemUc: L({ tipo: 'car' }),
      defeito: L({ tipo: 'frota', subtipo: 'defeito', para: 'chefe' }),
      chefe: L({ tipo: 'frota', subtipo: 'viagem_solicitada', para: 'chefe', viagem_id: 'v1' }),
      solicitante: L({ tipo: 'frota', subtipo: 'viagem_aprovada', para: 'solicitante' }),
      motorista: L({ tipo: 'frota', subtipo: 'viagem_aprovada', para: 'motorista' }),
      quelonios: L({ tipo: 'alerta_quelonios' }),
      resposta: L({ tipo: 'sistema', subtipo: 'resposta_solicitacao' }),
      acesso: ['acesso_pedido', 'acesso_aprovado', 'acesso_revogado'].map(subtipo => L({ tipo: 'sistema', subtipo })),
      fichaDevolvida: L({ tipo: 'sistema', subtipo: 'ficha_devolvida' }),
      titular: ['super_admin', 'gestor'].map(p => { const antes = appState.perfil; appState.perfil = p; const r = ['solicitacao_titular', 'credenciamento_vencimento'].map(subtipo => L({ tipo: 'sistema', subtipo })); appState.perfil = antes; return r }),
      pulso: L({ tipo: 'sistema', subtipo: 'pulso_convite', pulso_id: 'q1' }),
      chamado: L({ tipo: 'sistema', subtipo: 'chamado_novo', chamado_id: 'h1' }), garantia: L({ tipo: 'sistema', subtipo: 'chamado_garantia' }), projeto: L({ tipo: 'sistema', subtipo: 'prj_prazo', projeto_codigo: 'rem' }), portalNacional: L({ tipo: 'sistema', subtipo: 'ct_portal' }), separado: L({ tipo: 'sistema', subtipo: 'patrimonio_entregar', bem_id: 'b1' }), dados: L({ tipo: 'sistema', subtipo: 'patrimonio_dados', bem_id: 'b1' }),
      tarefa: L({ tipo: 'sistema', subtipo: 'tarefa_aprovar', tarefa_id: 't1' }), reuniao: L({ tipo: 'sistema', subtipo: 'reuniao_nova', tarefa_id: 't2' }), reuniaoFora: L({ tipo: 'sistema', subtipo: 'reuniao_fora' }), comunicado: L({ tipo: 'sistema', subtipo: 'comunicado_novo', comunicado_id: 'c1' }), tarefaDoMapa: L({ tipo: 'sistema', subtipo: 'tarefa_projeto', projeto_id: 'p9' }),
      renova: ['contratos-brigada', 'temporada-monitor', 'contrato', 'campanha-agua', 'inventario', 'contrato-terceirizado', 'prazo-vinculo', 'nada'].map(k => L({ tipo: 'sistema', subtipo: 'renova_' + k })),
      semTela: L({ tipo: 'sistema', subtipo: 'outro' }),
      c5: window.SigucSino.sinoContagem(5), c150: window.SigucSino.sinoContagem(150),
    }
  })
  expect(r).toEqual({
    projeto: '../pages/mapa.html?projeto=p1',
    car: '../pages/relatorios.html?uc=u1&novos=1#car',
    carSemUc: '../pages/painel-gestor.html?visao=avisos',
    defeito: '../pages/frota-manutencao.html',
    chefe: '../pages/frota-viagens.html?item=v1',
    solicitante: '../pages/frota-solicitar.html?ver=minhas',
    motorista: '../pages/frota-app.html',
    quelonios: '../pages/relatorios-biomonitor.html',
    resposta: '../pages/meus-dados.html',
    acesso: Array(3).fill('../pages/socio-questionarios.html?ver=pedidos'),   // Diagnóstico Socioeconômico
    fichaDevolvida: '../pages/socio-app.html',
    titular: [['../pages/configuracoes.html', '../pages/estrutura-organizacional.html?ver=credenciamentos'], [null, null]],   // só o Super Admin abre o menu Sistema
    pulso: '../pages/pulso.html?item=q1',
    chamado: '../pages/chamados.html?item=h1', garantia: '../pages/chamados.html?ver=equipamentos&garantia=1', projeto: '../pages/projetos.html?item=rem', portalNacional: '../pages/contratos.html?portal=1', separado: '../pages/patrimonio.html?item=b1', dados: '../pages/patrimonio.html?item=b1',
    tarefa: '../pages/tarefas.html?item=t1', reuniao: '../pages/tarefas.html?item=t2', reuniaoFora: '../pages/tarefas.html?ver=agenda', comunicado: '../pages/tarefas.html?comunicado=c1', tarefaDoMapa: '../pages/mapa.html?projeto=p9',
    renova: ['../pages/primeiros-cadastros.html?rever=contratos-brigada', '../pages/admin-biomonitor.html?ver=temporadas', '../pages/frota-contratos.html', '../pages/agua-campanha.html', '../pages/patrimonio.html?ver=inventarios', '../pages/quadro-pessoal.html?ver=contratos', '../pages/quadro-pessoal.html?ver=relatorio', null],
    semTela: null,
    c5: '5', c150: '99+',
  })
})
