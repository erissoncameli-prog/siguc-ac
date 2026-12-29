// Enquadrar a foto de perfil nos 4 apps de campo (js/foto-ajuste.js), na página real de cada um. Na mesa: tests/foto-ajuste.test.js.
// Executar: npx playwright test tests/foto-ajuste-apps.test.js --config scripts/visual/pw.config.js   (servidor estático na raiz, porta 5500)
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const textosRuins = require('./fixtures/contraste.js')
const { foto, cores } = require('./fixtures/retrato.js')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')

// retrato: onde se toca para abrir o menu · guardada: a foto que ficou no aparelho · voltar: o app trata o botão voltar
const APPS = {
  brigadas: { pagina: 'brigada', build: 'app', arquivo: '#input-foto-perfil', retrato: '#home-avatar', guardada: async () => (await bOfflineGetConfig('brigadista')).foto_url, tabela: 'brigadistas',
    entrar: async () => { await bOfflineInit(); App.brigadista = { id: 'b1', nome_completo: 'Pessoa de Teste' }; App.brigada = { nome: 'Brigada de Teste' }; bSyncTemConexao = async () => navigator.onLine; await entrarHome() } },
  biomonitor: { pagina: 'biomonitor', build: 'app-biomonitor', arquivo: '#bio-input-foto-perfil', retrato: '#bio-config-avatar-btn', guardada: async () => (await bioOfflineGetConfig('monitor')).foto_url, tabela: 'monitores_biodiversidade',
    entrar: async () => { await bioOfflineInit(); BioApp.monitor = { id: 'm1', nome_completo: 'Pessoa de Teste', grupo_id: 'g1', grupo_nome: 'Grupo de Teste' }; BioApp._avisoCampoFeito = true; await bioEntrarNaHome(); document.getElementById('nav-config').click() } },
  frota: { pagina: 'frota-app', build: 'app-frota', semSessao: true, arquivo: '#input-foto', retrato: '.fpf-topo .avatar-foto-wrap', guardada: async () => (await fOfflineGetConfig('usuario_cache')).foto_url, voltar: () => fmVoltar(),
    entrar: () => { document.getElementById('tela-login-frota').hidden = true; _usuario = { id: 'u1', nome_completo: 'Pessoa de Teste' }; _papeis = ['gestor']; _modoAtivo = 'gestor'; montarShell('gestor'); fmAba('perfil') } },
  agua: { pagina: 'agua-app', build: 'app-agua', arquivo: '#input-foto-coletor', retrato: '#home-avatar', guardada: async () => (await aOfflineGetConfig('coletor')).foto_url, voltar: () => agVoltar(),
    entrar: async () => { await aOfflineInit(); App.coletor = { id: 'c1', nome_completo: 'Pessoa de Teste' }; App.pontos = []; await entrarHome() } },
}
const args = (page, fn) => page.evaluate(fn => window.__CHAMOU.filter(c => c[0] === fn).map(c => c[1]), fn)
const janela = page => page.locator('.fja-app .fja'), usar = page => page.getByRole('button', { name: 'Usar esta foto' }).click()
const fechou = page => expect(janela(page)).toHaveCount(0, { timeout: 15000 })

async function abrir(page, a, { largura = 360, altura = 720, tema } = {}) {
  page.__erros = []; page.on('pageerror', e => page.__erros.push(e.stack))
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.origin !== new URL(BASE).origin) return r.abort()
    return u.pathname === '/api/env' ? r.fulfill({ json: { supabaseUrl: 'https://stub.supabase.co', supabaseKey: 'k' } }) : r.continue()
  })
  if (tema) await page.addInitScript(t => localStorage.setItem('siguc_tema', t), tema)
  if (!a.semSessao) await page.addInitScript({ path: FALSO })
  await page.goto(`${BASE}/pages/${a.pagina}.html`)
  await page.waitForFunction(() => [...document.querySelectorAll('.lock:not([hidden]), .lock-screen:not([hidden]), .fm-login-tela:not([hidden]), .bio-lock-screen:not([hidden]), #tela-login, #tela-bloqueio')].some(e => e.checkVisibility()))
  await page.waitForTimeout(400)
  await page.evaluate(a.entrar)
  await page.evaluate(() => {
    document.querySelectorAll('.lgpd-gate-ov, .lgpd-campo-ov, #guia-convite, #guia-fab, #guia-fab-balao').forEach(x => x.remove())
    document.querySelectorAll('.video-mascote-overlay').forEach(x => { x.style.display = 'none' })   // só esconde: o vídeo ainda mexe nele
    const C = window.__CHAMOU = [], A = window.__ARQ = {}; window.__RECUSA = {}
    const balde = b => ({
      upload: async (p, arq) => { if (window.__RECUSA.upload) return { error: { message: window.__RECUSA.upload } }; A[b + '/' + p] = arq; C.push(['upload', b + '/' + p]); return { error: null } },
      download: async p => { C.push(['download', b + '/' + p]); return A[b + '/' + p] ? { data: A[b + '/' + p], error: null } : { data: null, error: { message: 'não existe' } } },
      remove: async l => { C.push(['remove', l]); return { error: null } },
      getPublicUrl: p => ({ data: { publicUrl: `https://stub.supabase.co/storage/v1/object/public/${b}/${p}` } }),
      createSignedUrl: async p => ({ data: { signedUrl: A[b + '/' + p] ? URL.createObjectURL(A[b + '/' + p]) : '' }, error: null }),
    })
    sigucDb = () => ({ storage: { from: balde }, auth: { getUser: async () => ({ data: { user: { id: 'conta-1' } } }) }, rpc: async (fn, a) => { C.push([fn, a]); return { data: null, error: window.__RECUSA.rpc ? { message: window.__RECUSA.rpc } : null } } })
  })
}
async function escolher(page, a, arq) {
  const [e] = await Promise.all([page.waitForEvent('filechooser'), page.locator(a.retrato).click()])
  await e.setFiles(arq || await foto(page))
}

for (const [nome, a] of Object.entries(APPS)) {
  test(`${nome}: a foto em pé sobe com o rosto, vale em todos os apps, e dá para ajustar depois`, async ({ page }) => {
    await abrir(page, a)
    await escolher(page, a); await janela(page).waitFor()
    await usar(page); await fechou(page)
    const up = await args(page, 'upload')
    expect(up).toHaveLength(2)
    expect(up[0]).toMatch(/^avatares\/conta-1\/\d+-5000-2500-10000\.jpg$/); expect(up[1]).toMatch(/-inteira\.jpg$/)
    expect(await cores(page, '-10000', [[.5, .05], [.5, .6]])).toEqual({ w: 512, h: 512, cor: ['vermelho', 'vermelho'] })   // cortando no meio, dava verde
    expect((await args(page, 'perfil_atualizar_foto'))[0].p_url).toContain(up[0])
    await expect.poll(() => page.evaluate(a.guardada)).toContain(up[0])   // o app abre pelo que está no aparelho
    // ajustar: reabre a foto inteira, e a troca apaga as duas de antes
    await page.locator(a.retrato).click(); await page.getByRole('button', { name: 'Ajustar posição' }).filter({ visible: true }).click()
    await janela(page).waitFor()
    expect((await args(page, 'download')).pop()).toBe(up[1])
    await page.locator('.fja-quadro').focus(); for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowDown')
    await usar(page); await fechou(page)
    expect((await args(page, 'upload'))[2]).toMatch(/-5000-7500-10000\.jpg$/)
    expect((await args(page, 'remove')).pop()).toEqual(up.map(u => u.replace('avatares/', '')))
    expect(page.__erros).toEqual([])
  })

  test(`${nome}: recusa aparece dentro da janela; voltar, Esc e Cancelar fecham sem gravar; sem internet não abre`, async ({ page, context }) => {
    await abrir(page, a)
    await escolher(page, a); await janela(page).waitFor()
    await page.evaluate(() => { window.__RECUSA.rpc = 'sem permissão' })
    await usar(page)
    await expect(janela(page).locator('.fja-pe p')).toHaveText('A foto não foi salva: sem permissão')
    expect(await args(page, 'remove')).toEqual([(await args(page, 'upload')).map(u => u.replace('avatares/', ''))])
    if (a.voltar) { expect(await page.evaluate(a.voltar)).toBe(true); await fechou(page) } else { await page.keyboard.press('Escape'); await fechou(page) }
    await escolher(page, a); await page.getByRole('button', { name: 'Cancelar' }).filter({ visible: true }).click(); await fechou(page)
    expect(await args(page, 'upload')).toHaveLength(2)
    await escolher(page, a, { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') })
    await expect(page.getByText('Não abriu. Salve como JPG ou PNG e tente de novo.')).toBeVisible()
    expect(page.__erros).toEqual([])
  })

  for (const [largura, altura, tema] of nome === 'frota' ? [[320, 568, 'claro'], [390, 780, 'escuro']] : [[320, 568], [390, 780]]) {
    test(`${nome}: letra, contraste, alvo de toque e largura — ${largura}px${tema ? ' ' + tema : ''}`, async ({ page }) => {
      await abrir(page, a, { largura, altura, tema })
      await escolher(page, a); await janela(page).waitFor(); await page.waitForTimeout(250)
      expect.soft(await textosRuins(page, '.fja *:not(:disabled)')).toEqual([])
      expect.soft(await page.locator('.fja button').evaluateAll(l => l.filter(e => { const r = e.getBoundingClientRect(); return r.height < 47.5 || r.width < 47.5 }).length)).toBe(0)
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      expect.soft(await page.locator('.fja-corpo').evaluate(e => e.scrollHeight - e.clientHeight), 'a frase e as prévias aparecem sem rolar').toBeLessThanOrEqual(0)
      const c = await janela(page).boundingBox(), b = await page.getByRole('button', { name: 'Usar esta foto' }).boundingBox()
      expect.soft(c.y).toBeGreaterThanOrEqual(0); expect.soft(b.y + b.height).toBeLessThanOrEqual(altura)
      // nada do app por cima: o que está no centro e no pé da janela é ela mesma
      expect.soft(await page.evaluate(() => [...document.querySelectorAll('.fja-quadro, [data-fja="usar"]')].every(e => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) || !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('.fja') }))).toBe(true)
      if (process.env.FOTO_SAIDA) await page.screenshot({ path: `${process.env.FOTO_SAIDA}/app-${nome}-${largura}.png` })
    })
  }

  test(`${nome}: os arquivos vão no cache do app e no pacote do Android`, () => {
    const shell = ler('pwa/sw.js').match(new RegExp(`\\n  ${nome}: \\[([\\s\\S]*?)\\n  \\]`))[1], build = ler(`${a.build}/scripts/build-www.mjs`), pagina = ler(`pages/${a.pagina}.html`)
    for (const f of ['js/foto-ajuste.js', 'css/foto-ajuste.css']) { expect(shell).toContain(`'/${f}'`); expect(build).toContain(f.split('/')[1]); expect(pagina).toContain(f) }
  })
}
