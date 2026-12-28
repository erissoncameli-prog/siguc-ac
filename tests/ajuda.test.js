// ── SIGUC · Ajuda da tela (js/ajuda.js + js/ajuda/*.js + balão do js/guia-app.js) ──
// Executar: npx playwright test tests/ajuda.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE TESTE TRAVA
// 1. Conteúdo: toda tela de TELAS tem resumo, partes e guia; palavra citada existe; todo `alvo` está no
//    código da tela; NENHUM passo clica em botão que grava (salvar, enviar, resolver…).
// 2. Botão Ajuda só onde há conteúdo; gaveta abre, busca sem acento, fecha no Esc e devolve o foco.
// 3. "Me mostre" abre a janela do formulário sozinho e a FECHA ao sair, sem gravar nada.
// 4. "Fazer comigo": a tela recebe o clique, o guia avança e a pessoa salva; Esc fecha SÓ o guia e o que
//    foi digitado fica (era o defeito antigo: o Esc fechava o formulário).
// 5. Convite: aparece uma vez, some ao dispensar e não volta; outra pessoa no mesmo aparelho o vê.
// 6. ?guia=<slug> abre o guia; quem só visualiza não vê guia de cadastro.
// 7. Balão inteiro dentro da tela em 1366 e 390 px, claro e escuro, sem rolagem lateral.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const RAIZ = path.join(__dirname, '..')
const { paginasDeMesa } = require('../scripts/inventario-visual.js')
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8')

// Conteúdo carregado fora do navegador
const conteudo = { telas: {}, palavras: {} }
{
  const pecas = new Function('document', 'return ' + ler('js/ajuda.js').match(/const PECAS = (\{[\s\S]*?\n  \})/)[1])({ querySelector: () => null })
  const SigucAjuda = { pecas, registrar: p => { Object.assign(conteudo.telas, p.telas || {}); Object.assign(conteudo.palavras, p.palavras || {}) } }
  for (const f of fs.readdirSync(path.join(RAIZ, 'js/ajuda'))) new Function('SigucAjuda', ler('js/ajuda/' + f))(SigucAjuda)
}
const TELAS = Object.keys(new Function('return ' + ler('js/ajuda.js').match(/const TELAS = (\{[^}]*\})/)[1])())

const DEMANDA = { id: 'd1', protocolo: 'IMAC-2026-0001', assunto: 'car', tipo_documento: 'oficio', titulo: 'Demanda de teste', situacao: 'rascunho',
  uc_id: 'uc1', uc_nome: 'UC de Teste', n_vinculos: 0, vinculos: [], atualizado_em: '2026-12-20', criado_em: '2026-12-20' }
const AVISO = { id: 'a1', tipo: 'ocorrencia', titulo: 'Aviso de teste', mensagem: 'Texto', status: 'enviada', criado_em: '2026-12-20T12:00:00Z' }

async function abrir(page, url, { largura = 1366, tema = 'claro', perms = null, usuario = null } = {}) {
  await page.setViewportSize({ width: largura, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  if (usuario) await page.addInitScript(u => { window.__USUARIO_TESTE = u }, usuario)
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(([tema, dem, perms, aviso]) => {
    localStorage.setItem('siguc_tema', tema)
    window.__RPC = []
    const tabelas = { vw_imac_demandas: [dem], notificacoes: [aviso], minhas_permissoes: perms, unidades_conservacao: [{ id: 'uc1', nome: 'UC de Teste' }] }
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => {
      const c = base(...a)
      return new Proxy(c, { get(o, k) {
        if (k === 'rpc') return (fn, args) => { window.__RPC.push([fn, args]); return fn === 'imac_minha_visao' ? Promise.resolve({ data: { chefia: true }, error: null })
          : fn === 'imac_demanda_detalhe' ? Promise.resolve({ data: { ...dem, vinculos_detalhe: [], eventos: [] }, error: null })
          : fn === 'imac_demanda_salvar' ? Promise.resolve({ data: 'd1', error: null }) : o.rpc(fn, args) }
        if (k === 'from') return t => {
          if (!tabelas[t]) return o.from(t)
          const p = new Proxy(function () {}, { get: (_, m) => m === 'then' ? (f, g) => Promise.resolve({ data: tabelas[t], error: null }).then(f, g) : () => p })
          return p
        }
        return o[k]
      } })
    }
  }, [tema, DEMANDA, perms, AVISO])
  await page.goto(`${BASE}/pages/${url}`)
  await page.locator('#topbar-guia').waitFor({ state: 'attached', timeout: 15000 })
}
const abrirAjuda = async page => { await page.locator('#topbar-guia').click(); await expect(page.locator('#aju-gaveta')).toBeVisible() }
const guia = (page, nome, botao) => page.locator('.aju-guia', { hasText: nome }).getByRole('button', { name: botao })
const titulo = page => page.locator('#guia-raiz .guia-titulo')
const prox = page => page.locator('[data-guia-prox]')
const gravou = page => page.evaluate(() => window.__RPC.filter(r => /_salvar|demanda_acao|demanda_sei|avancar/.test(r[0])).map(r => r[0]))

test('conteúdo completo: toda tela de mesa tem ajuda', () => {
  const SEM_AJUDA = ['brigadas', 'frota-app']   // sem entrada no menu · app de campo (só usa os helpers do layout)
  const mesa = paginasDeMesa().map(f => path.basename(f, '.html'))
  expect(mesa).toEqual(expect.arrayContaining(['painel-gestor', 'pesquisas']))      // montadas por js/<tela>.js: não podem escapar daqui
  expect(mesa.filter(t => !TELAS.includes(t) && !SEM_AJUDA.includes(t))).toEqual([])
})

test('conteúdo completo, alvos existem e nenhum passo clica em botão que grava', () => {
  const layout = ler('js/layout.js') + ler('js/tema.js')
  for (const t of TELAS) {
    const c = conteudo.telas[t]
    expect(c, `sem conteúdo: ${t}`).toBeTruthy()
    expect(c.resumo && c.partes.length && c.guias.length, t).toBeTruthy()
    expect(c.escopo).toMatch(/^[a-z0-9-]{3,40}$/)
    for (const p of c.palavras) expect(conteudo.palavras[p], `palavra "${p}"`).toBeTruthy()
    const html = ler(`pages/${t}.html`)
    const scripts = [...html.matchAll(/src="\.\.\/(js\/[^"?]+)"/g)].map(m => ler(m[1])).join('\n')
    // os ids da peça comum nascem do nome que cada tela dá a ela
    const pref = (/id: '(\w+)' \+ id/.exec(scripts) || [])[1]
    const montados = pref ? [...scripts.matchAll(/comum\('(\w+)'/g)].map(m => [0, pref + m[1]]) : [...scripts.matchAll(/\{ id: '(\w+)', tabela/g)]
    const codigo = layout + html + scripts + [...montados, ...scripts.matchAll(/(?:imtCriar\(|cadTela\(|aguaFilaMontar\([^{]*)\{\s*(?:\.\.\.comum, )?id: '(\w+)'/g)].map(m => ler('js/lista-detalhe.js').replaceAll('${id}', m[1])).join('\n')
    const passos = [...c.partes, ...c.guias.flatMap(g => g.passos)]
    for (const p of passos) for (const sel of [p.alvo, p.clicavel, ...Object.values(p.dentro || {})].filter(Boolean)) {
      // campo dos cadastros (js/cadastro.js): #<prefixo>-<coluna>; a tela real confere em ajuda-telas
      const tem = x => codigo.includes(x) || /^[a-z]+-\w+$/.test(x) && codigo.includes(`'${x.split('-')[0]}'`) && codigo.includes(x.split('-')[1])
      const existe = sel.split(',').some(s => [...s.matchAll(/[#.]([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)].every(m => tem(m[1] || m[2]) && (!m[3] || codigo.includes(m[3]))))
      expect(existe, `${t} · "${p.titulo}": ${sel}`).toBe(true)
    }
    for (const p of passos) for (const sel of [/clique/.test(p.acao || '') && p.alvo, p.dentro && p.dentro.abrir].filter(Boolean)) {
      expect(sel, `passo "${p.titulo}" clicaria em algo que grava`).not.toMatch(/data-ok|salvar|enviar|aprovar|resolver|excluir|apagar|imt-acao|btn-ouro/i)
    }
    for (const g of c.guias) {
      expect(g.slug).toMatch(/^[a-z0-9-]{2,60}$/)
      expect(g.passos.length, g.slug).toBeLessThanOrEqual(8)
      if (!g.soMostrar) for (const p of g.passos.filter(x => x.acao)) expect(p.faca, `"${p.titulo}" sem a frase do Sua vez`).toBeTruthy()
    }
  }
})

test('botão só onde há conteúdo; gaveta, busca sem acento e Esc', async ({ page }) => {
  await abrir(page, 'painel-gestor.html')
  await expect(page.locator('#imt')).toBeVisible()
  await abrirAjuda(page)
  await expect(page.locator('#aju-gaveta')).toContainText('Registrar uma demanda ao IMAC')
  // ao lado, não por cima: o conteúdo da página termina antes da gaveta
  const g = await page.locator('#aju-gaveta').boundingBox(), q = await page.locator('#imt').boundingBox()
  expect(q.x + q.width).toBeLessThanOrEqual(g.x + 1)
  await page.fill('#aju-busca', 'cobranca')
  await expect(page.locator('#aju-corpo')).toContainText('Acompanhar uma demanda até o fim')
  await page.fill('#aju-busca', 'passeio conhecer')
  await page.fill('#aju-busca', 'zzzz')
  await expect(page.locator('#aju-corpo')).toContainText('Nada encontrado')
  await page.keyboard.press('Escape')
  await expect(page.locator('#aju-gaveta')).toBeHidden()
  await expect(page.locator('#topbar-guia')).toBeFocused()

  await abrir(page, 'brigadas.html')   // única tela de mesa sem ajuda: nenhuma outra leva até ela
  await page.waitForTimeout(400)
  await expect(page.locator('#topbar-guia')).toBeHidden()
})

test('"Me mostre" abre o formulário sozinho, fecha ao sair e não grava', async ({ page }) => {
  await abrir(page, 'painel-gestor.html')
  await abrirAjuda(page)
  await guia(page, 'Registrar uma demanda', 'Me mostre').click()
  await expect(titulo(page)).toHaveText('Abra uma demanda nova')
  await expect(page.locator('.guia-vez')).toHaveCount(0)
  await prox(page).click()
  await expect(titulo(page)).toHaveText('Escolha o assunto')
  await expect(page.locator('.imt-ov')).toBeVisible()
  await page.locator('[data-guia-ant]').click()               // voltar para fora da janela a fecha
  await expect(titulo(page)).toHaveText('Abra uma demanda nova')
  await expect(page.locator('.imt-ov')).toHaveCount(0)
  for (let i = 0; i < 7; i++) await prox(page).click()
  await expect(titulo(page)).toHaveText('Agora é com você')
  await prox(page).click()
  await expect(page.locator('.imt-ov')).toHaveCount(0)
  await expect(page.locator('#aju-gaveta')).toBeVisible()
  await expect(page.locator('.aju-guia', { hasText: 'Registrar uma demanda' })).toContainText('feito')
  expect(await gravou(page)).toEqual([])
  expect(await page.evaluate(() => window.__RPC.filter(r => r[0] === 'capacitacao_registrar_conclusao').map(r => [r[1].p_escopo, r[1].p_guia])))
    .toEqual([['monitoramento-mesa', 'nova-demanda-imac']])
})

test('"Fazer comigo": a pessoa clica na tela, o guia avança e só ela salva', async ({ page }) => {
  await abrir(page, 'painel-gestor.html')
  await abrirAjuda(page)
  await guia(page, 'Registrar uma demanda', 'Fazer comigo').click()
  await expect(page.locator('.guia-vez')).toContainText('Nova demanda')
  await page.locator('[data-imd="nova"]').click()
  await expect(titulo(page)).toHaveText('Escolha o assunto')
  await page.locator('#imd-n-ass [data-v="outro"]').click()
  await expect(titulo(page)).toHaveText('Tipo de documento')
  await prox(page).click()
  await expect(prox(page)).toHaveText('Pular este passo')
  await expect(page.locator('#imd-n-tit')).toBeFocused()
  await page.keyboard.type('Pedido de teste')
  await expect(prox(page)).toHaveText('Continuar')
  await prox(page).click(); await prox(page).click()
  await expect(titulo(page)).toHaveText('Já foi enviado?')      // assunto "outro" não tem itens: passo pulado
  await prox(page).click()
  await expect(titulo(page)).toHaveText('Agora é com você')
  expect(await gravou(page)).toEqual([])
  await page.locator('.imt-ov [data-ok]').click()
  await expect(page.locator('#guia-raiz')).toBeHidden()
  expect(await gravou(page)).toContain('imac_demanda_salvar')
  expect(await page.evaluate(() => window.__RPC.some(r => r[0] === 'capacitacao_registrar_conclusao'))).toBe(true)
})

test('Esc fecha só o guia: o formulário e o que foi digitado ficam', async ({ page }) => {
  await abrir(page, 'painel-gestor.html')
  await abrirAjuda(page)
  await guia(page, 'Registrar uma demanda', 'Fazer comigo').click()
  await page.locator('[data-imd="nova"]').click()
  await expect(titulo(page)).toHaveText('Escolha o assunto')
  await page.fill('#imd-n-tit', 'Não pode sumir')
  await page.keyboard.press('Escape')
  await expect(page.locator('#guia-raiz')).toBeHidden()
  await expect(page.locator('#imd-n-tit')).toHaveValue('Não pode sumir')
  await page.keyboard.press('Escape')                            // sem guia, o Esc volta a ser da janela, que pergunta antes de descartar
  await page.getByRole('button', { name: 'Descartar' }).click()
  await expect(page.locator('.imt-ov')).toHaveCount(0)
})

test('fechar a janela no meio encerra o guia sem marcar como feito', async ({ page }) => {
  await abrir(page, 'painel-gestor.html')
  await abrirAjuda(page)
  await guia(page, 'Registrar uma demanda', 'Fazer comigo').click()
  await page.locator('[data-imd="nova"]').click()
  await expect(titulo(page)).toHaveText('Escolha o assunto')
  await page.locator('.imt-ov .modal-close').click()
  await expect(page.locator('#guia-raiz')).toBeHidden()
  expect(await page.evaluate(() => window.__RPC.some(r => r[0] === 'capacitacao_registrar_conclusao'))).toBe(false)
})

test('"Ver na tela" troca de aba e destaca a parte', async ({ page }) => {
  await abrir(page, 'painel-gestor.html')
  await abrirAjuda(page)
  const parte = page.locator('.aju-item', { has: page.locator('summary', { hasText: /^Avisos$/ }) })
  await parte.locator('summary').click()
  await parte.getByRole('button', { name: 'Ver na tela' }).click()
  await expect(page.locator('#avi-grupos')).toBeVisible()
  await expect(page.locator('.guia-spot')).toBeVisible()
  await prox(page).click()
  await expect(page.locator('#aju-gaveta')).toBeVisible()
})

test('convite: dispensado não volta, e outra pessoa no mesmo aparelho o vê', async ({ page, context }) => {
  await abrir(page, 'dashboard.html')
  await expect(page.locator('#aju-convite')).toBeVisible()
  await page.getByRole('button', { name: 'Agora não' }).click()
  await expect(page.locator('#aju-convite')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('#topbar-guia')).toBeVisible()
  await page.waitForTimeout(300)
  await expect(page.locator('#aju-convite')).toHaveCount(0)

  const outra = await context.newPage()
  await abrir(outra, 'dashboard.html', { usuario: { id: '00000000-0000-4000-8000-0000000000ff', nome_completo: 'Outra Pessoa', email: 'o@exemplo.invalid', perfil: 'gestor', ativo: true } })
  await outra.getByRole('button', { name: 'Ver o passeio' }).click()
  await expect(titulo(outra)).toHaveText('Vamos conhecer o Sigabio')
})

test('?guia= abre direto; quem só visualiza não vê guia de cadastro', async ({ page, context }) => {
  await abrir(page, 'painel-gestor.html?guia=nova-demanda-imac&modo=fazer')
  await expect(titulo(page)).toHaveText('Abra uma demanda nova')
  await expect(page.locator('.guia-vez')).toBeVisible()

  const p2 = await context.newPage()
  await abrir(p2, 'painel-gestor.html', { perms: [{ chave: 'monitoramento', nivel: 'visualizar' }],
    usuario: { id: '00000000-0000-4000-8000-0000000000fe', nome_completo: 'Só Vê', email: 'v@exemplo.invalid', perfil: 'visualizador', ativo: true } })
  await abrirAjuda(p2)
  await expect(p2.locator('#aju-gaveta')).not.toContainText('Registrar uma demanda ao IMAC')
  await expect(p2.locator('#aju-gaveta')).toContainText('Acompanhar uma demanda até o fim')
})

for (const [largura, tema] of [[1366, 'claro'], [1366, 'escuro'], [390, 'claro'], [390, 'escuro']]) {
  test(`todos os passos cabem na tela — ${largura}px ${tema}`, async ({ page }) => {
    test.setTimeout(90000)
    await abrir(page, 'painel-gestor.html', { largura, tema })
    await expect(page.locator('#imt')).toBeVisible()
    await abrirAjuda(page)
    const saida = process.env.AJUDA_FOTOS
    if (saida) await page.screenshot({ path: `${saida}/gaveta-${largura}-${tema}.png` })
    await page.keyboard.press('Escape')
    for (const slug of ['nova-demanda-imac', 'acompanhar-demanda', 'tratar-aviso', 'conhecer-o-siguc']) {
      await page.locator('#topbar-guia').click()
      await page.locator(`[data-aju-guia="${slug}"]:not([data-fazer])`).click()
      await expect(page.locator('#guia-raiz .guia-painel')).toBeVisible()          // trocar de aba leva um instante
      for (let i = 0; i < 9 && await page.locator('#guia-raiz .guia-painel').isVisible(); i++) {
        await page.waitForTimeout(260)
        const m = await page.evaluate(() => {
          const p = document.querySelector('.guia-painel').getBoundingClientRect(), s = document.querySelector('.guia-spot')
          const r = s.hidden ? null : s.getBoundingClientRect()
          const cobre = r && !(p.right <= r.left || p.left >= r.right || p.bottom <= r.top || p.top >= r.bottom)
          return { t: document.querySelector('.guia-titulo').textContent, dentro: p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight,
            cobre, alvoPequeno: r && r.height < innerHeight * .45, fundo: getComputedStyle(document.querySelector('.guia-painel')).backgroundColor }
        })
        expect(m.dentro, `${slug}: "${m.t}" fora da tela`).toBe(true)
        if (m.alvoPequeno) expect(m.cobre, `${slug}: "${m.t}" cobre o elemento que explica`).toBe(false)
        expect(m.fundo === 'rgb(255, 255, 255)', `${slug}: fundo do balão no tema ${tema}`).toBe(tema === 'claro')
        if (saida) await page.screenshot({ path: `${saida}/${slug}-${i}-${largura}-${tema}.png` })
        await prox(page).click()
        await page.waitForTimeout(120)
      }
      await page.keyboard.press('Escape')
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura)
    expect(await gravou(page)).toEqual([])                       // nem abrir um aviso (isso o marca como visto)
  })
}
